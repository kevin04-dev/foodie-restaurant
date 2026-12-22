import { Router } from "express";
import { prisma } from "../config/db.js";
import { authRequired } from "../middleware/auth.js";
import { checkoutSchema } from "../validators/schemas.js";
import { toNum, round2 } from "../utils/money.js";
import { emitOrderUpdate } from "../services/order.service.js";
import { createOrder } from "../services/checkout.service.js";
import { awardOrderPoints } from "../services/loyalty.service.js";
import { sendEmail } from "../services/email.service.js";
import { invoicePdf } from "../services/invoice.service.js";

const router = Router();
router.use(authRequired);

const LINE_ITEMS = {
  productName: true,
  variantName: true,
  extrasNames: true,
  unitPrice: true,
  quantity: true,
  lineTotal: true,
  productId: true,
  id: true,
  orderId: true,
};

function orderInclude() {
  return {
    items: true,
    restaurant: {
      select: {
        name: true,
        phone: true,
        address: true,
        primaryColor: true,
        logoUrl: true,
        currency: true,
        slug: true,
      },
    },
    table: { select: { id: true, label: true } },
    branch: { select: { id: true, name: true } },
    payments: { orderBy: { createdAt: "desc" }, take: 1 },
    statusHistory: true,
    deliveryAssignments: {
      include: { staff: { include: { user: { select: { name: true, phone: true } } } } },
    },
  };
}

router.get("/mine", async (req, res, next) => {
  try {
    const customer = await prisma.customer.findUnique({
      where: { userId: req.user.id },
    });
    const orders = await prisma.order.findMany({
      where: {
        customerId: customer?.id ?? undefined,
        ...(customer ? {} : { customerId: "___none___" }),
      },
      orderBy: { createdAt: "desc" },
      include: {
        items: true,
        payments: { orderBy: { createdAt: "desc" }, take: 1 },
      },
    });
    res.json({ orders });
  } catch (e) {
    next(e);
  }
});

// Place an order from the persisted server-side cart. All totals computed via
// the shared checkout service (same engine used by the POS).
router.post("/checkout", async (req, res, next) => {
  try {
    const data = checkoutSchema.parse(req.body);
    const cart = await prisma.cart.findUnique({
      where: { userId: req.user.id },
      include: { items: { include: { product: true } } },
    });
    if (!cart || cart.items.length === 0)
      return res.status(400).json({ error: "Cart is empty" });
    if (cart.restaurantId !== data.restaurantId)
      return res.status(400).json({ error: "Cart restaurant mismatch" });

    const customer = await prisma.customer.findUnique({
      where: { userId: req.user.id },
    });

    // Dine-in table order: prefer the explicitly supplied token, otherwise the
    // token the cart was bound to when the guest scanned the QR.
    const tableToken = data.tableToken || cart.tableToken || null;
    let tableId = null;
    let orderType = "DELIVERY";
    let deliveryAddress = data.deliveryAddress;
    let branchId = null;
    if (tableToken) {
      const table = await prisma.restaurantTable.findFirst({
        where: { qrToken: tableToken, restaurantId: data.restaurantId, status: { not: "INACTIVE" } },
        include: { branch: true },
      });
      if (!table) return res.status(400).json({ error: "Invalid table QR code" });
      tableId = table.id;
      branchId = table.branchId;
      orderType = "DINE_IN";
      deliveryAddress = `Dine-in · Table ${table.label}`;
    } else if (data.orderType === "PICKUP") {
      orderType = "PICKUP";
      deliveryAddress = data.deliveryAddress || "Pickup";
    }
    const orderTypeAllowed =
      !tableToken || data.orderType === "DINE_IN" || !data.orderType;
    if (!orderTypeAllowed)
      return res.status(400).json({ error: "Table orders must be dine-in" });

    const result = await createOrder({
      restaurantId: data.restaurantId,
      items: cart.items.map((i) => ({
        productId: i.productId,
        quantity: i.quantity,
        variantId: i.variantId,
        extraIds: i.extraIds,
        optionIds: i.optionIds,
        notes: i.notes,
        removedIngredients: i.removedIngredients,
      })),
      deliveryZoneId: data.deliveryZoneId,
      paymentMethod: data.paymentMethod,
      couponCode: data.couponCode || cart.couponCode,
      deliveryAddress,
      deliveryInstructions: data.deliveryInstructions,
      notes: data.notes,
      customerId: customer?.id || null,
      userId: req.user.id,
      orderType,
      tableId,
      branchId,
      redeemLoyaltyPoints: data.redeemLoyaltyPoints || 0,
      source: "STOREFRONT",
    });

    // Clear cart
    await prisma.$transaction([
      prisma.cartItem.deleteMany({ where: { cartId: cart.id } }),
      prisma.cart.update({
        where: { id: cart.id },
        data: { restaurantId: null, couponCode: null, tableToken: null },
      }),
    ]);

    const full = await prisma.order.findUnique({
      where: { id: result.orderId },
      include: orderInclude(),
    });
    emitOrderUpdate(full);
    // Award points for orders that are already paid (COD collected on delivery is
    // settled later by the kitchen/delivery flow). Prepaid M-Pesa orders earn on
    // the paid callback. awardOrderPoints is idempotent per order.
    if (full.paymentStatus === "PAID" || full.paymentMethod === "CASH_ON_DELIVERY")
      awardOrderPoints(full).catch(() => {});
    sendEmail(
      req.user.email,
      `Order ${result.orderNumber} received`,
      `Thank you! Your order total is ${result.totalAmount}.`,
    ).catch(() => {});

    res.status(201).json({
      order: full,
      orderNumber: result.orderNumber,
      orderId: result.orderId,
      paymentMethod: data.paymentMethod,
    });
  } catch (e) {
    next(e);
  }
});

router.get("/:id", async (req, res, next) => {
  try {
    const order = await prisma.order.findUnique({
      where: { id: req.params.id },
      include: orderInclude(),
    });
    if (!order) return res.status(404).json({ error: "Order not found" });
    // Tenant/auth isolation: customers only see own; staff only their restaurant
    if (req.user.role === "CUSTOMER") {
      const customer = await prisma.customer.findUnique({
        where: { userId: req.user.id },
      });
      if (order.customerId !== customer?.id)
        return res.status(403).json({ error: "Forbidden" });
    } else if (
      req.user.role !== "PLATFORM_SUPER_ADMIN" &&
      order.restaurantId !== req.user.restaurantId
    ) {
      return res.status(403).json({ error: "Forbidden" });
    }
    res.json({ order });
  } catch (e) {
    next(e);
  }
});

// Receipt / invoice PDF (branded, with transaction reference + tax)
router.get("/:id/receipt", async (req, res, next) => {
  try {
    const order = await prisma.order.findUnique({
      where: { id: req.params.id },
      include: {
        items: true,
        restaurant: { include: { settings: true } },
        customer: { include: { user: { select: { name: true, email: true, phone: true } } } },
        table: true,
        payments: { orderBy: { createdAt: "desc" }, take: 1 },
      },
    });
    if (!order) return res.status(404).json({ error: "Order not found" });
    if (req.user.role === "CUSTOMER") {
      const customer = await prisma.customer.findUnique({
        where: { userId: req.user.id },
      });
      if (order.customerId !== customer?.id)
        return res.status(403).json({ error: "Forbidden" });
    } else if (
      req.user.role !== "PLATFORM_SUPER_ADMIN" &&
      order.restaurantId !== req.user.restaurantId
    ) {
      return res.status(403).json({ error: "Forbidden" });
    }
    // Derive tax and footer from settings for a complete tax invoice.
    const taxRate = toNum(order.restaurant?.settings?.taxRate);
    const taxAmount = round2((toNum(order.subtotal) - toNum(order.discountAmount) - toNum(order.loyaltyDiscount)) * taxRate);
    const receiptFooter = order.restaurant?.settings?.receiptFooter;
    const pdf = await invoicePdf(
      { ...order, taxRate, taxAmount, receiptFooter },
      order.items,
      order.restaurant,
    );
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename=receipt-${order.transactionRef || order.orderNumber}.pdf`,
    );
    res.send(pdf);
  } catch (e) {
    next(e);
  }
});

// Cancel eligible order (customer, before preparation starts)
router.post("/:id/cancel", async (req, res, next) => {
  try {
    const order = await prisma.order.findUnique({
      where: { id: req.params.id },
    });
    if (!order) return res.status(404).json({ error: "Order not found" });
    const customer = await prisma.customer.findUnique({
      where: { userId: req.user.id },
    });
    if (order.customerId !== customer?.id)
      return res.status(403).json({ error: "Forbidden" });
    if (!["PENDING", "CONFIRMED"].includes(order.status))
      return res
        .status(409)
        .json({ error: "Order can no longer be cancelled" });
    const updated = await prisma.$transaction(async (tx) => {
      const u = await tx.order.update({
        where: { id: order.id },
        data: { status: "CANCELLED", cancelReason: "Cancelled by customer" },
        include: orderInclude(),
      });
      await tx.orderStatusHistory.create({
        data: {
          orderId: order.id,
          status: "CANCELLED",
          changedBy: req.user.id,
          note: "Cancelled by customer",
        },
      });
      if (order.paymentStatus === "PAID") {
        await tx.order.update({
          where: { id: order.id },
          data: { paymentStatus: "REFUNDED" },
        });
        const payment = await tx.payment.findFirst({
          where: { orderId: order.id },
          orderBy: { createdAt: "desc" },
        });
        if (payment)
          await tx.refund.create({
            data: {
              paymentId: payment.id,
              amount: order.totalAmount,
              reason: "Order cancelled",
            },
          });
      }
      return u;
    });
    emitOrderUpdate(updated);
    res.json({ order: updated });
  } catch (e) {
    next(e);
  }
});

export default router;
