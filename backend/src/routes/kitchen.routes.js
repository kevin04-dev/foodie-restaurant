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
  roleRequired(
    "KITCHEN_STAFF",
    "RESTAURANT_OWNER",
    "RESTAURANT_ADMIN",
    "CASHIER",
  ),
  tenantRequired,
);

router.get("/orders", async (req, res, next) => {
  try {
    const orders = await prisma.order.findMany({
      where: {
        restaurantId: req.tenantId,
        status: {
          in: [
            "CONFIRMED",
            "PREPARING",
            "READY_FOR_PICKUP",
            "OUT_FOR_DELIVERY",
          ],
        },
      },
      orderBy: { createdAt: "asc" },
      include: { items: true },
    });
    res.json({ orders });
  } catch (e) {
    next(e);
  }
});

router.patch("/orders/:id/status", async (req, res, next) => {
  try {
    const { status } = statusSchema.parse(req.body);
    const order = await prisma.order.findFirst({
      where: { id: req.params.id, restaurantId: req.tenantId },
    });
    if (!order) return res.status(404).json({ error: "Order not found" });
    const allowed = [
      "CONFIRMED",
      "PREPARING",
      "READY_FOR_PICKUP",
      "OUT_FOR_DELIVERY",
      "DELIVERED",
    ];
    if (!allowed.includes(status))
      return res.status(400).json({ error: "Status not allowed from kitchen" });
    const updated = await prisma.order.update({
      where: { id: order.id },
      data: { status },
    });
    await addStatusHistory(order.id, status, req.user.id, "Updated by kitchen");
    emitOrderUpdate(updated);
    io.to(`kitchen:${req.tenantId}`).emit("kitchen:update", updated);
    res.json({ order: updated });
  } catch (e) {
    next(e);
  }
});

export default router;
