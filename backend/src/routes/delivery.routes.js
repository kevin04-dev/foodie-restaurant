import { Router } from "express";
import { prisma } from "../config/db.js";
import {
  authRequired,
  roleRequired,
  tenantRequired,
} from "../middleware/auth.js";
import { statusSchema } from "../validators/schemas.js";
import {
  emitOrderUpdate,
  addStatusHistory,
} from "../services/order.service.js";
import { io } from "../sockets/io.js";

const router = Router();
router.use(
  authRequired,
  roleRequired("DELIVERY_STAFF", "RESTAURANT_OWNER", "RESTAURANT_ADMIN"),
  tenantRequired,
);

router.get("/mine", async (req, res, next) => {
  try {
    const staff = await prisma.staff.findFirst({
      where: { staffUserId: req.user.id },
    });
    if (!staff) return res.json({ deliveries: [] });
    const deliveries = await prisma.order.findMany({
      where: {
        restaurantId: req.tenantId,
        assignedDeliveryStaffId: staff.id,
        status: { in: ["READY_FOR_PICKUP", "OUT_FOR_DELIVERY", "DELIVERED"] },
      },
      orderBy: { createdAt: "desc" },
      include: { items: true },
    });
    res.json({ deliveries });
  } catch (e) {
    next(e);
  }
});

router.patch("/:orderId/status", async (req, res, next) => {
  try {
    const { status } = statusSchema.parse(req.body);
    const staff = await prisma.staff.findFirst({
      where: { staffUserId: req.user.id },
    });
    if (!staff && req.user.role === "DELIVERY_STAFF")
      return res.status(403).json({ error: "No staff record" });
    const order = await prisma.order.findFirst({
      where: {
        id: req.params.orderId,
        restaurantId: req.tenantId,
        ...(staff ? { assignedDeliveryStaffId: staff.id } : {}),
      },
    });
    if (!order) return res.status(404).json({ error: "Delivery not found" });
    if (!["OUT_FOR_DELIVERY", "DELIVERED"].includes(status))
      return res.status(400).json({ error: "Invalid delivery status" });
    const updated = await prisma.order.update({
      where: { id: order.id },
      data: { status },
    });
    await addStatusHistory(
      order.id,
      status,
      req.user.id,
      "Updated by delivery staff",
    );
    if (
      status === "DELIVERED" &&
      order.paymentMethod === "CASH_ON_DELIVERY" &&
      order.paymentStatus !== "PAID"
    ) {
      await prisma.order.update({
        where: { id: order.id },
        data: { paymentStatus: "PAID" },
      });
      await prisma.payment.updateMany({
        where: { orderId: order.id },
        data: { status: "PAID", paidAt: new Date() },
      });
    }
    emitOrderUpdate(updated);
    res.json({ order: updated });
  } catch (e) {
    next(e);
  }
});

export default router;
