import { Router } from "express";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "../config/db.js";
import {
  authRequired,
  roleRequired,
  tenantRequired,
} from "../middleware/auth.js";
import { toNum } from "../utils/money.js";

const router = Router();
router.use(authRequired, roleRequired("PLATFORM_SUPER_ADMIN"));

router.get("/restaurants", async (req, res, next) => {
  try {
    const restaurants = await prisma.restaurant.findMany({
      include: {
        _count: { select: { products: true, orders: true, users: true } },
      },
      orderBy: { createdAt: "desc" },
    });
    res.json({ restaurants });
  } catch (e) {
    next(e);
  }
});

router.post("/restaurants", async (req, res, next) => {
  try {
    const data = z
      .object({
        name: z.string().min(2),
        slug: z
          .string()
          .min(2)
          .regex(/^[a-z0-9-]+$/),
        description: z.string().optional(),
        ownerEmail: z.string().email(),
        ownerName: z.string().min(2),
        ownerPassword: z.string().min(8),
        phone: z.string().optional(),
        address: z.string().optional(),
      })
      .parse(req.body);
    const slugExists = await prisma.restaurant.findUnique({
      where: { slug: data.slug },
    });
    if (slugExists)
      return res.status(409).json({ error: "Slug already taken" });
    const emailExists = await prisma.user.findUnique({
      where: { email: data.ownerEmail },
    });
    if (emailExists)
      return res.status(409).json({ error: "Owner email already registered" });
    const restaurant = await prisma.restaurant.create({
      data: {
        name: data.name,
        slug: data.slug,
        description: data.description,
        phone: data.phone,
        address: data.address,
      },
    });
    await prisma.user.create({
      data: {
        name: data.ownerName,
        email: data.ownerEmail,
        role: "RESTAURANT_OWNER",
        restaurantId: restaurant.id,
        passwordHash: await bcrypt.hash(data.ownerPassword, 12),
      },
    });
    await prisma.restaurantSettings.create({
      data: { restaurantId: restaurant.id },
    });
    res.status(201).json({ restaurant });
  } catch (e) {
    next(e);
  }
});

router.patch("/restaurants/:id", async (req, res, next) => {
  try {
    const { isSuspended } = z
      .object({ isSuspended: z.boolean() })
      .parse(req.body);
    const updated = await prisma.restaurant.update({
      where: { id: req.params.id },
      data: { isSuspended },
    });
    res.json({ restaurant: updated });
  } catch (e) {
    next(e);
  }
});

router.get("/stats", async (req, res, next) => {
  try {
    const [restaurants, orders, users, revenue] = await Promise.all([
      prisma.restaurant.count(),
      prisma.order.count(),
      prisma.user.count(),
      prisma.order.aggregate({
        where: { status: "DELIVERED" },
        _sum: { totalAmount: true },
      }),
    ]);
    res.json({
      stats: {
        restaurants,
        orders,
        users,
        revenue: toNum(revenue._sum.totalAmount),
      },
    });
  } catch (e) {
    next(e);
  }
});

// Audit log
router.get("/audit-logs", async (req, res, next) => {
  try {
    res.json({
      logs: await prisma.auditLog.findMany({
        orderBy: { createdAt: "desc" },
        take: 100,
        include: { user: { select: { name: true, email: true, role: true } } },
      }),
    });
  } catch (e) {
    next(e);
  }
});

export default router;
