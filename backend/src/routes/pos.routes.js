// Restaurant POS: walk-in orders, cash + M-Pesa payment capture, cashier
// sessions (drawer), and daily reconciliation. POS orders go through the same
// checkout engine so totals/pricing are identical to online orders.
import { Router } from "express";
import { z } from "zod";
import { prisma } from "../config/db.js";
import {
  authRequired,
  roleRequired,
  tenantRequired,
} from "../middleware/auth.js";
import { toNum, round2 } from "../utils/money.js";
import { createOrder } from "../services/checkout.service.js";
import { emitOrderUpdate } from "../services/order.service.js";
import { awardOrderPoints } from "../services/loyalty.service.js";
import { auditFromReq } from "../services/audit.service.js";
import { invoicePdf } from "../services/invoice.service.js";
import {
  stkPush,
  normalizePhone,
  isConfigured,
} from "../services/mpesa.service.js";

const router = Router();
router.use(
  authRequired,
  roleRequired("CASHIER", "RESTAURANT_OWNER", "RESTAURANT_ADMIN"),
  tenantRequired,
);

// ---------- Cashier sessions (drawer) ----------
router.get("/session", async (req, res, next) => {
  try {
    const session = await prisma.posSession.findFirst({
      where: {
        restaurantId: req.tenantId,
        cashierUserId: req.user.id,
        status: "OPEN",
      },
      orderBy: { openedAt: "desc" },
    });
    res.json({ session });
  } catch (e) {
    next(e);
  }
});

router.post("/session/open", async (req, res, next) => {
  try {
    const { openingFloat = 0, branchId } = z
      .object({
        openingFloat: z.coerce.number().nonnegative().optional(),
        branchId: z.string().uuid().optional().nullable(),
      })
      .parse(req.body);
    const existing = await prisma.posSession.findFirst({
      where: {
        restaurantId: req.tenantId,
        cashierUserId: req.user.id,
        status: "OPEN",
      },
    });
    if (existing)
      return res
        .status(409)
        .json({ error: "A session is already open", session: existing });
    const session = await prisma.posSession.create({
      data: {
        restaurantId: req.tenantId,
        cashierUserId: req.user.id,
        branchId: branchId || null,
        openingFloat,
      },
    });
    auditFromReq(req, "POS_SESSION_OPEN", "PosSession", session.id, {
      openingFloat,
    });
    res.status(201).json({ session });
  } catch (e) {
    next(e);
  }
});

// Live summary of the open session (recomputed from real POS orders).
async function sessionSummary(session) {
  const orders = await prisma.order.findMany({
    where: { posSessionId: session.id },
    select: {
      paymentMethod: true,
      paymentStatus: true,
      totalAmount: true,
      status: true,
    },
  });
  const cash = orders
    .filter((o) => o.paymentMethod === "CASH" && o.paymentStatus === "PAID")
    .reduce((s, o) => s + toNum(o.totalAmount), 0);
  const mpesa = orders
    .filter((o) => o.paymentMethod === "MPESA" && o.paymentStatus === "PAID")
    .reduce((s, o) => s + toNum(o.totalAmount), 0);
  const expectedCash = round2(toNum(session.openingFloat) + cash);
  return {
    orderCount: orders.length,
    cashTotal: round2(cash),
    mpesaTotal: round2(mpesa),
    expectedCash,
    unpaid: orders.filter((o) => o.paymentStatus !== "PAID").length,
  };
}

router.get("/session/:id", async (req, res, next) => {
  try {
    const session = await prisma.posSession.findFirst({
      where: { id: req.params.id, restaurantId: req.tenantId },
    });
    if (!session) return res.status(404).json({ error: "Session not found" });
    res.json({ session, summary: await sessionSummary(session) });
  } catch (e) {
    next(e);
  }
});

router.post("/session/:id/close", async (req, res, next) => {
  try {
    const session = await prisma.posSession.findFirst({
      where: { id: req.params.id, restaurantId: req.tenantId, status: "OPEN" },
    });
    if (!session)
      return res.status(404).json({ error: "Open session not found" });
    const { closingCount, notes } = z
      .object({
        closingCount: z.coerce.number().nonnegative(),
        notes: z.string().max(500).optional(),
      })
      .parse(req.body);
    const summary = await sessionSummary(session);
    const variance = round2(closingCount - summary.expectedCash);
    const closed = await prisma.posSession.update({
      where: { id: session.id },
      data: {
        status: "CLOSED",
        closedAt: new Date(),
        closingCount,
        expectedCash: summary.expectedCash,
        varianceAmount: variance,
        cashTotal: summary.cashTotal,
        mpesaTotal: summary.mpesaTotal,
        orderCount: summary.orderCount,
      },
    });
    auditFromReq(req, "POS_SESSION_CLOSE", "PosSession", closed.id, {
      variance,
    });
    res.json({ session: closed, summary, variance });
  } catch (e) {
    next(e);
  }
});

// Reconciliation history (closed sessions) — the daily reconciliation view.
router.get("/reconciliation", async (req, res, next) => {
  try {
    const { from, to } = req.query;
    const start = from ? new Date(from) : new Date(Date.now() - 30 * 86400_000);
    const end = to ? new Date(`${to}T23:59:59.999Z`) : new Date();
    const sessions = await prisma.posSession.findMany({
      where: {
        restaurantId: req.tenantId,
        status: "CLOSED",
        closedAt: { gte: start, lte: end },
      },
      include: {
        cashierUser: { select: { name: true } },
        branch: { select: { name: true } },
      },
      orderBy: { closedAt: "desc" },
    });
    const totals = sessions.reduce(
      (acc, s) => {
        acc.cashTotal = round2(acc.cashTotal + toNum(s.cashTotal));
        acc.mpesaTotal = round2(acc.mpesaTotal + toNum(s.mpesaTotal));
        acc.variance = round2(acc.variance + toNum(s.varianceAmount));
        acc.orders += s.orderCount;
        return acc;
      },
      { cashTotal: 0, mpesaTotal: 0, variance: 0, orders: 0 },
    );
    res.json({ sessions, totals });
  } catch (e) {
    next(e);
  }
});

// ---------- POS order creation ----------
router.post("/orders", async (req, res, next) => {
  try {
    const data = z
      .object({
        items: z
          .array(
            z.object({
              productId: z.string().uuid(),
              quantity: z.coerce.number().int().min(1).max(100),
              variantId: z.string().uuid().optional().nullable(),
              extraIds: z.array(z.string().uuid()).optional(),
              optionIds: z.array(z.string().uuid()).max(30).optional(),
              notes: z.string().max(200).optional().nullable(),
              removedIngredients: z.array(z.string().max(60)).optional(),
            }),
          )
          .min(1),
        paymentMethod: z.enum(["CASH", "MPESA"]),
        orderType: z.enum(["DINE_IN", "PICKUP", "DELIVERY"]).default("DINE_IN"),
        tableId: z.string().uuid().optional().nullable(),
        branchId: z.string().uuid().optional().nullable(),
        deliveryAddress: z.string().max(200).optional().nullable(),
        customerPhone: z.string().max(20).optional().nullable(),
        customerName: z.string().max(80).optional().nullable(),
        couponCode: z.string().max(30).optional().nullable(),
        notes: z.string().max(300).optional().nullable(),
        mpesaPhone: z.string().max(20).optional().nullable(),
      })
      .parse(req.body);

    const session = await prisma.posSession.findFirst({
      where: {
        restaurantId: req.tenantId,
        cashierUserId: req.user.id,
        status: "OPEN",
      },
    });
    if (!session)
      return res
        .status(409)
        .json({ error: "Open a cashier session before creating orders" });

    if (data.tableId) {
      const table = await prisma.restaurantTable.findFirst({
        where: { id: data.tableId, restaurantId: req.tenantId },
      });
      if (!table) return res.status(400).json({ error: "Invalid table" });
    }

    const result = await createOrder({
      restaurantId: req.tenantId,
      items: data.items,
      deliveryZoneId: null,
      paymentMethod: data.paymentMethod,
      couponCode: data.couponCode,
      deliveryAddress:
        data.deliveryAddress ||
        (data.orderType === "DINE_IN" ? "Dine-in (POS)" : "Walk-in pickup"),
      notes: data.notes,
      customerId: null,
      userId: req.user.id,
      orderType: data.orderType,
      tableId: data.tableId || null,
      branchId: data.branchId || session.branchId || null,
      posSessionId: session.id,
      cashierUserId: req.user.id,
      source: "POS",
    });

    const full = await prisma.order.findUnique({
      where: { id: result.orderId },
      include: { items: true, restaurant: true, table: true },
    });
    emitOrderUpdate(full);
    awardOrderPoints(full).catch(() => {});
    auditFromReq(req, "POS_ORDER_CREATE", "Order", full.id, {
      total: result.totalAmount,
      method: data.paymentMethod,
    });

    // M-Pesa: send an STK push to the customer's phone. The order stays unpaid
    // until the Daraja callback reconciles the real transaction.
    if (data.paymentMethod === "MPESA") {
      if (!isConfigured()) {
        return res.status(201).json({
          order: full,
          payment: {
            status: "UNPAID",
            message:
              "M-Pesa not configured on server. Record payment manually once received.",
          },
        });
      }
      const phone = normalizePhone(data.mpesaPhone || data.customerPhone);
      if (!phone)
        return res
          .status(400)
          .json({ error: "Valid M-Pesa phone required", order: full });
      const payment = await prisma.payment.findFirst({
        where: { orderId: full.id, method: "MPESA" },
      });
      const resp = await stkPush({
        phone,
        amount: result.totalAmount,
        reference: full.orderNumber.slice(0, 11),
        description: `POS order ${full.orderNumber}`,
      });
      if (String(resp.ResponseCode) !== "0")
        return res
          .status(502)
          .json({
            error: resp.ResponseDescription || "STK push failed",
            order: full,
          });
      await prisma.payment.update({
        where: { id: payment.id },
        data: {
          mpesaCheckoutRequestId: resp.CheckoutRequestID,
          callbackPayload: { stkInitiated: resp },
        },
      });
      return res.status(201).json({
        order: full,
        payment: {
          status: "AWAITING_CALLBACK",
          checkoutRequestId: resp.CheckoutRequestID,
        },
      });
    }

    // Cash: collected at the counter now; mark the payment done and confirm.
    await prisma.$transaction([
      prisma.payment.updateMany({
        where: { orderId: full.id, method: "CASH" },
        data: { status: "PAID", paidAt: new Date() },
      }),
      prisma.order.update({
        where: { id: full.id },
        data: { paymentStatus: "PAID" },
      }),
    ]);
    const paid = await prisma.order.findUnique({
      where: { id: full.id },
      include: { items: true, restaurant: true, table: true },
    });
    emitOrderUpdate(paid);
    res.status(201).json({ order: paid, payment: { status: "PAID" } });
  } catch (e) {
    next(e);
  }
});

// Mark an M-Pesa POS order as paid manually (cashier confirms receipt was received).
router.post("/orders/:id/mark-paid", async (req, res, next) => {
  try {
    const { mpesaReceiptNumber } = z
      .object({ mpesaReceiptNumber: z.string().max(30).optional().nullable() })
      .parse(req.body || {});
    const order = await prisma.order.findFirst({
      where: { id: req.params.id, restaurantId: req.tenantId },
    });
    if (!order) return res.status(404).json({ error: "Order not found" });
    if (order.paymentStatus === "PAID")
      return res.status(409).json({ error: "Order already paid" });
    await prisma.$transaction([
      prisma.payment.updateMany({
        where: { orderId: order.id },
        data: {
          status: "PAID",
          paidAt: new Date(),
          mpesaReceiptNumber: mpesaReceiptNumber || null,
        },
      }),
      prisma.order.update({
        where: { id: order.id },
        data: {
          paymentStatus: "PAID",
          status: order.status === "PENDING" ? "CONFIRMED" : order.status,
        },
      }),
    ]);
    auditFromReq(req, "POS_MARK_PAID", "Order", order.id, {
      mpesaReceiptNumber,
    });
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});

// POS receipt (same branded PDF as receipts).
router.get("/orders/:id/receipt", async (req, res, next) => {
  try {
    const order = await prisma.order.findFirst({
      where: { id: req.params.id, restaurantId: req.tenantId },
      include: {
        items: true,
        restaurant: { include: { settings: true } },
        table: true,
        payments: { orderBy: { createdAt: "desc" }, take: 1 },
      },
    });
    if (!order) return res.status(404).json({ error: "Order not found" });
    const taxRate = toNum(order.restaurant?.settings?.taxRate);
    const taxAmount = round2(
      (toNum(order.subtotal) -
        toNum(order.discountAmount) -
        toNum(order.loyaltyDiscount)) *
        taxRate,
    );
    const pdf = await invoicePdf(
      {
        ...order,
        taxRate,
        taxAmount,
        receiptFooter: order.restaurant?.settings?.receiptFooter,
      },
      order.items,
      order.restaurant,
    );
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename=pos-${order.transactionRef || order.orderNumber}.pdf`,
    );
    res.send(pdf);
  } catch (e) {
    next(e);
  }
});

// Today's POS orders for the cashier screen.
router.get("/orders", async (req, res, next) => {
  try {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    const orders = await prisma.order.findMany({
      where: {
        restaurantId: req.tenantId,
        createdAt: { gte: start },
        posSessionId: { not: null },
      },
      orderBy: { createdAt: "desc" },
      include: {
        items: true,
        table: { select: { label: true } },
        payments: { take: 1 },
      },
      take: 100,
    });
    res.json({ orders });
  } catch (e) {
    next(e);
  }
});

// Product catalogue for the POS grid (tenant-scoped, available products).
router.get("/catalog", async (req, res, next) => {
  try {
    const products = await prisma.product.findMany({
      where: { restaurantId: req.tenantId, isAvailable: true },
      include: {
        category: { select: { id: true, name: true } },
        variants: { where: { isAvailable: true } },
        extras: { where: { isAvailable: true } },
      },
      orderBy: [{ category: { displayOrder: "asc" } }, { name: "asc" }],
    });
    const categories = await prisma.category.findMany({
      where: { restaurantId: req.tenantId, isActive: true },
      orderBy: { displayOrder: "asc" },
    });
    res.json({ products, categories });
  } catch (e) {
    next(e);
  }
});

export default router;
