import { Router } from "express";
import { prisma } from "../config/db.js";
import { authRequired } from "../middleware/auth.js";
import {
  stkPush,
  normalizePhone,
  isConfigured,
} from "../services/mpesa.service.js";
import {
  emitOrderUpdate,
  addStatusHistory,
} from "../services/order.service.js";
import { sendEmail } from "../services/email.service.js";

const router = Router();

// Initiate STK push for an existing order. Order is NOT marked paid here.
router.post("/mpesa/stk/:orderId", authRequired, async (req, res, next) => {
  try {
    const order = await prisma.order.findUnique({
      where: { id: req.params.orderId },
      include: { restaurant: true },
    });
    if (!order) return res.status(404).json({ error: "Order not found" });
    const customer = await prisma.customer.findUnique({
      where: { userId: req.user.id },
    });
    if (order.customerId !== customer?.id)
      return res.status(403).json({ error: "Forbidden" });
    if (order.paymentMethod !== "MPESA")
      return res.status(400).json({ error: "Order is not M-Pesa" });
    if (order.paymentStatus === "PAID")
      return res.status(409).json({ error: "Order already paid" });

    const phone = normalizePhone(req.body?.phone || req.user.phone);
    if (!phone)
      return res
        .status(400)
        .json({ error: "Valid M-Pesa phone required (e.g. 07XXXXXXXX)" });

    const payment = await prisma.payment.findFirst({
      where: { orderId: order.id, method: "MPESA" },
      orderBy: { createdAt: "desc" },
    });
    if (!payment)
      return res.status(400).json({ error: "No pending payment record" });

    if (!isConfigured()) {
      // Real integration present, but credentials unset: document, don't fake.
      return res
        .status(503)
        .json({
          error:
            "M-Pesa not configured on the server. Set MPESA_* environment variables. Order remains PENDING.",
        });
    }

    const resp = await stkPush({
      phone,
      amount: order.totalAmount,
      reference: order.orderNumber.slice(0, 11),
      description: `Foodie Pro order ${order.orderNumber}`,
    });
    if (String(resp.ResponseCode) !== "0") {
      return res
        .status(502)
        .json({ error: resp.ResponseDescription || "STK push failed", resp });
    }
    await prisma.payment.update({
      where: { id: payment.id },
      data: {
        mpesaCheckoutRequestId: resp.CheckoutRequestID,
        callbackPayload: { stkInitiated: resp },
      },
    });
    res.json({
      message: "STK push sent. Enter your M-Pesa PIN to complete payment.",
      checkoutRequestId: resp.CheckoutRequestID,
    });
  } catch (e) {
    next(e);
  }
});

// Callback endpoint. Verifies & reconciles payment, with duplicate protection.
router.post("/mpesa/callback", async (req, res, next) => {
  try {
    const body = req.body?.Body?.stkCallback;
    if (!body)
      return res.status(400).json({ error: "Invalid callback payload" });
    const checkoutRequestId = body.CheckoutRequestID;
    const payment = await prisma.payment.findUnique({
      where: { mpesaCheckoutRequestId: checkoutRequestId },
    });
    if (!payment) {
      // Could be a SaaS subscription invoice rather than an order payment.
      const { reconcileSubscriptionCallback } = await import(
        "./subscription.routes.js"
      );
      const receiptNo = body.CallbackMetadata?.Item?.find(
        (i) => i.Name === "MpesaReceiptNumber",
      )?.Value;
      const handled = await reconcileSubscriptionCallback(
        checkoutRequestId,
        body.ResultCode === 0,
        receiptNo,
      );
      if (!handled) return res.status(404).json({ error: "Unknown transaction" });
      return res.json({ ResultCode: 0, ResultDesc: "Subscription invoice processed" });
    }
    if (payment.status === "PAID")
      return res.json({ ResultCode: 0, ResultDesc: "Already processed" }); // duplicate protection

    const resultCode = body.ResultCode;
    const success = resultCode === 0;
    const amountItem = body.CallbackMetadata?.Item?.find(
      (i) => i.Name === "Amount",
    );
    const receipt = body.CallbackMetadata?.Item?.find(
      (i) => i.Name === "MpesaReceiptNumber",
    )?.Value;

    if (
      success &&
      amountItem &&
      Number(amountItem.Value) < Number(payment.amount)
    ) {
      // Amount mismatch: reconcile as FAILED (underpayment)
      await prisma.payment.update({
        where: { id: payment.id },
        data: {
          status: "FAILED",
          mpesaResultDesc: "Amount mismatch",
          callbackPayload: req.body,
        },
      });
      return res.json({
        ResultCode: 0,
        ResultDesc: "Received (amount mismatch recorded)",
      });
    }

    if (success) {
      await prisma.$transaction([
        prisma.payment.update({
          where: { id: payment.id },
          data: {
            status: "PAID",
            mpesaReceiptNumber: receipt || null,
            mpesaResultDesc: body.ResultDesc,
            paidAt: new Date(),
            callbackPayload: req.body,
          },
        }),
        prisma.order.update({
          where: { id: payment.orderId },
          data: { paymentStatus: "PAID", status: "CONFIRMED" },
        }),
      ]);
      await addStatusHistory(
        payment.orderId,
        "CONFIRMED",
        "mpesa-callback",
        `Paid via M-Pesa ${receipt}`,
      );
      const order = await prisma.order.findUnique({
        where: { id: payment.orderId },
        include: { restaurant: true, items: true, payments: true },
      });
      emitOrderUpdate(order);
      // Deduct inventory now that payment confirmed
      const { deductInventory } = await import("../services/order.service.js");
      deductInventory(order.id, order.restaurantId).catch((e) =>
        console.error("Inventory deduction failed:", e.message),
      );
      // Award loyalty points now that the order is genuinely paid.
      const { awardOrderPoints } = await import("../services/loyalty.service.js");
      awardOrderPoints(order).catch(() => {});
      sendEmail(
        order.restaurant.email,
        `Payment received: ${order.orderNumber}`,
        `M-Pesa receipt ${receipt}, amount ${order.totalAmount}`,
      ).catch(() => {});
    } else {
      await prisma.payment.update({
        where: { id: payment.id },
        data: {
          status: "FAILED",
          mpesaResultDesc: body.ResultDesc,
          callbackPayload: req.body,
        },
      });
    }
    res.json({ ResultCode: 0, ResultDesc: "Accepted" });
  } catch (e) {
    next(e);
  }
});

// Payment status polling for the customer
router.get("/status/:orderId", authRequired, async (req, res, next) => {
  try {
    const order = await prisma.order.findUnique({
      where: { id: req.params.orderId },
      include: { payments: { orderBy: { createdAt: "desc" } } },
    });
    if (!order) return res.status(404).json({ error: "Order not found" });
    const customer = await prisma.customer.findUnique({
      where: { userId: req.user.id },
    });
    if (req.user.role === "CUSTOMER" && order.customerId !== customer?.id)
      return res.status(403).json({ error: "Forbidden" });
    res.json({
      paymentStatus: order.paymentStatus,
      payments: order.payments.map((p) => ({
        id: p.id,
        status: p.status,
        receipt: p.mpesaReceiptNumber,
        amount: p.amount,
      })),
    });
  } catch (e) {
    next(e);
  }
});

export default router;
