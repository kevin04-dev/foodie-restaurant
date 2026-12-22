import { prisma } from "../config/db.js";
import { io } from "../sockets/io.js";
import { toNum } from "../utils/money.js";
import { dispatchOrderNotifications } from "./notify.service.js";

export async function addStatusHistory(orderId, status, changedBy, note) {
  await prisma.orderStatusHistory.create({
    data: { orderId, status, changedBy, note },
  });
}

export async function emitOrderUpdate(order) {
  const payload = { orderId: order.id, status: order.status, orderNumber: order.orderNumber, updatedAt: new Date().toISOString() };
  io.to(`restaurant:${order.restaurantId}`).emit("order:update", payload);
  io.to(`kitchen:${order.restaurantId}`).emit("order:update", payload);
  const customer = order.customer?.userId
    ? order.customer
    : order.customerId
      ? await prisma.customer.findUnique({ where: { id: order.customerId }, select: { userId: true } })
      : null;
  if (customer?.userId) io.to(`user:${customer.userId}`).emit("order:status", payload);
  io.to(`restaurant:${order.restaurantId}`).emit("order:new", order);
  io.to(`kitchen:${order.restaurantId}`).emit("order:new", order); // KDS only receives restaurant-scoped events
  io.to(`order:${order.id}`).emit("order:status", payload); // public tracking room
  io.to(`delivery:${order.restaurantId}`).emit("delivery:update", payload);
  // WhatsApp + web push for meaningful customer-facing events.
  dispatchOrderNotifications(order, { status: order.status });
}

// Validates a coupon server-side and returns discount amount.
export async function resolveCoupon(restaurantId, code, subtotal) {
  if (!code) return { discount: 0, coupon: null };
  const coupon = await prisma.coupon.findUnique({
    where: { restaurantId_code: { restaurantId, code } },
  });
  if (!coupon || !coupon.isActive)
    return { discount: 0, coupon: null, error: "Invalid coupon code" };
  if (coupon.expiresAt && coupon.expiresAt < new Date())
    return { discount: 0, coupon: null, error: "Coupon expired" };
  if (coupon.maxUses && coupon.usedCount >= coupon.maxUses)
    return { discount: 0, coupon: null, error: "Coupon usage limit reached" };
  if (toNum(subtotal) < toNum(coupon.minOrderAmount))
    return {
      discount: 0,
      coupon: null,
      error: `Minimum order ${toNum(coupon.minOrderAmount)}`,
    };
  const discount =
    coupon.discountType === "PERCENTAGE"
      ? Math.min(
          (toNum(subtotal) * toNum(coupon.discountValue)) / 100,
          toNum(subtotal),
        )
      : Math.min(toNum(coupon.discountValue), toNum(subtotal));
  return { discount: Math.round(discount * 100) / 100, coupon };
}

// Deducts ingredients for each product in the order when recipes exist.
export async function deductInventory(orderId, restaurantId) {
  // Claim once per order, so duplicate status transitions/callbacks cannot double-deduct.
  await prisma.$transaction(async (tx) => {
    const order = await tx.order.findFirst({ where: { id: orderId, restaurantId, inventoryDeductedAt: null } });
    if (!order) return;
    const items = await tx.orderItem.findMany({ where: { orderId } });
    for (const item of items) {
    const recipes = await prisma.productIngredient.findMany({
      where: { productId: item.productId },
    });
    for (const r of recipes) {
      const need = toNum(r.quantityPerUnit) * item.quantity;
      const ing = await prisma.ingredient.findFirst({
        where: { id: r.ingredientId, restaurantId },
      });
      if (!ing) continue;
      const changed = await tx.ingredient.updateMany({ where: { id: ing.id, restaurantId, stockQuantity: { gte: need } }, data: { stockQuantity: { decrement: need } } });
      if (!changed.count) throw Object.assign(new Error(`Insufficient stock for ingredient ${ing.name}`), { status: 409 });
      await tx.inventoryMovement.create({
        data: { ingredientId: ing.id, type: "DEDUCT", quantity: need, reason: "Order confirmed", orderId },
      });
    }
    }
    await tx.order.update({ where: { id: orderId }, data: { inventoryDeductedAt: new Date() } });
  });
}
