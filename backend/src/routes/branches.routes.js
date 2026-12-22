// Restaurant-admin multi-branch management, QR dining tables, and the loyalty
// configuration + rewards management. All tenant-scoped to req.tenantId.
import { Router } from "express";
import { z } from "zod";
import { prisma } from "../config/db.js";
import {
  authRequired,
  roleRequired,
  tenantRequired,
} from "../middleware/auth.js";
import {
  newTableToken,
  tableUrl,
  tableQrDataUrl,
  tableQrPngBuffer,
} from "../services/qr.service.js";
import { getProgram } from "../services/loyalty.service.js";
import { auditFromReq } from "../services/audit.service.js";

const router = Router();
const STAFF = ["RESTAURANT_OWNER", "RESTAURANT_ADMIN", "CASHIER"];
router.use(authRequired, roleRequired(...STAFF), tenantRequired);

// ---------- Branches ----------
router.get("/branches", async (req, res, next) => {
  try {
    const branches = await prisma.branch.findMany({
      where: { restaurantId: req.tenantId },
      orderBy: [{ isMain: "desc" }, { createdAt: "asc" }],
      include: {
        _count: { select: { tables: true, orders: true, staffUser: true } },
      },
    });
    res.json({ branches });
  } catch (e) {
    next(e);
  }
});

router.post(
  "/branches",
  roleRequired("RESTAURANT_OWNER", "RESTAURANT_ADMIN"),
  async (req, res, next) => {
    try {
      const data = z
        .object({
          name: z.string().min(2).max(80),
          code: z
            .string()
            .min(2)
            .max(12)
            .regex(/^[A-Z0-9-]+$/i),
          address: z.string().max(200).optional().nullable(),
          phone: z.string().max(30).optional().nullable(),
          isMain: z.boolean().optional(),
        })
        .parse(req.body);
      const exists = await prisma.branch.findFirst({
        where: { restaurantId: req.tenantId, code: data.code.toUpperCase() },
      });
      if (exists)
        return res.status(409).json({ error: "Branch code already in use" });
      // Only one main branch per restaurant.
      if (data.isMain)
        await prisma.branch.updateMany({
          where: { restaurantId: req.tenantId, isMain: true },
          data: { isMain: false },
        });
      const branch = await prisma.branch.create({
        data: {
          restaurantId: req.tenantId,
          name: data.name,
          code: data.code.toUpperCase(),
          address: data.address || null,
          phone: data.phone || null,
          isMain: Boolean(data.isMain),
        },
      });
      auditFromReq(req, "BRANCH_CREATE", "Branch", branch.id, {
        name: branch.name,
      });
      res.status(201).json({ branch });
    } catch (e) {
      next(e);
    }
  },
);

router.patch(
  "/branches/:id",
  roleRequired("RESTAURANT_OWNER", "RESTAURANT_ADMIN"),
  async (req, res, next) => {
    try {
      const existing = await prisma.branch.findFirst({
        where: { id: req.params.id, restaurantId: req.tenantId },
      });
      if (!existing) return res.status(404).json({ error: "Branch not found" });
      const data = z
        .object({
          name: z.string().min(2).max(80).optional(),
          address: z.string().max(200).optional().nullable(),
          phone: z.string().max(30).optional().nullable(),
          isActive: z.boolean().optional(),
          isMain: z.boolean().optional(),
        })
        .parse(req.body);
      if (data.isMain)
        await prisma.branch.updateMany({
          where: { restaurantId: req.tenantId, isMain: true },
          data: { isMain: false },
        });
      const branch = await prisma.branch.update({
        where: { id: existing.id },
        data,
      });
      auditFromReq(req, "BRANCH_UPDATE", "Branch", branch.id, data);
      res.json({ branch });
    } catch (e) {
      next(e);
    }
  },
);

// ---------- Tables / QR ----------
router.get("/tables", async (req, res, next) => {
  try {
    const baseUrl =
      process.env.CLIENT_URL?.split(",")[0] || "http://localhost:5173";
    const restaurant = await prisma.restaurant.findUnique({
      where: { id: req.tenantId },
      select: { slug: true },
    });
    const tables = await prisma.restaurantTable.findMany({
      where: { restaurantId: req.tenantId },
      orderBy: { label: "asc" },
      include: {
        branch: { select: { id: true, name: true } },
        orders: {
          where: { status: { notIn: ["DELIVERED", "CANCELLED"] } },
          select: {
            id: true,
            orderNumber: true,
            status: true,
            totalAmount: true,
          },
        },
      },
    });
    const withQr = await Promise.all(
      tables.map(async (t) => {
        const url = tableUrl(baseUrl, restaurant?.slug, t.qrToken);
        return { ...t, url, qrDataUrl: await tableQrDataUrl(url) };
      }),
    );
    const branches = await prisma.branch.findMany({
      where: { restaurantId: req.tenantId },
      select: { id: true, name: true },
    });
    res.json({ tables: withQr, branches });
  } catch (e) {
    next(e);
  }
});

router.post(
  "/tables",
  roleRequired("RESTAURANT_OWNER", "RESTAURANT_ADMIN", "CASHIER"),
  async (req, res, next) => {
    try {
      const data = z
        .object({
          label: z.string().min(1).max(40),
          seats: z.coerce.number().int().min(1).max(50).optional(),
          branchId: z.string().uuid(),
        })
        .parse(req.body);
      const branch = await prisma.branch.findFirst({
        where: { id: data.branchId, restaurantId: req.tenantId },
      });
      if (!branch) return res.status(404).json({ error: "Branch not found" });
      const table = await prisma.restaurantTable.create({
        data: {
          restaurantId: req.tenantId,
          branchId: branch.id,
          label: data.label,
          seats: data.seats || 4,
          qrToken: newTableToken(),
        },
      });
      auditFromReq(req, "TABLE_CREATE", "RestaurantTable", table.id, {
        label: table.label,
      });
      res.status(201).json({ table });
    } catch (e) {
      next(e);
    }
  },
);

router.patch("/tables/:id", async (req, res, next) => {
  try {
    const existing = await prisma.restaurantTable.findFirst({
      where: { id: req.params.id, restaurantId: req.tenantId },
    });
    if (!existing) return res.status(404).json({ error: "Table not found" });
    const data = z
      .object({
        label: z.string().min(1).max(40).optional(),
        seats: z.coerce.number().int().min(1).max(50).optional(),
        status: z
          .enum(["AVAILABLE", "OCCUPIED", "RESERVED", "INACTIVE"])
          .optional(),
      })
      .parse(req.body);
    const table = await prisma.restaurantTable.update({
      where: { id: existing.id },
      data,
    });
    res.json({ table });
  } catch (e) {
    next(e);
  }
});

// Rotate a table's QR token (invalidates the old printed code).
router.post(
  "/tables/:id/rotate",
  roleRequired("RESTAURANT_OWNER", "RESTAURANT_ADMIN"),
  async (req, res, next) => {
    try {
      const existing = await prisma.restaurantTable.findFirst({
        where: { id: req.params.id, restaurantId: req.tenantId },
      });
      if (!existing) return res.status(404).json({ error: "Table not found" });
      const table = await prisma.restaurantTable.update({
        where: { id: existing.id },
        data: { qrToken: newTableToken() },
      });
      auditFromReq(req, "TABLE_QR_ROTATE", "RestaurantTable", table.id);
      res.json({ table });
    } catch (e) {
      next(e);
    }
  },
);

router.delete(
  "/tables/:id",
  roleRequired("RESTAURANT_OWNER", "RESTAURANT_ADMIN"),
  async (req, res, next) => {
    try {
      const deleted = await prisma.restaurantTable.deleteMany({
        where: { id: req.params.id, restaurantId: req.tenantId },
      });
      if (!deleted.count)
        return res.status(404).json({ error: "Table not found" });
      res.json({ ok: true });
    } catch (e) {
      next(e);
    }
  },
);

// Downloadable PNG for printing a single table QR.
router.get("/tables/:id/qr.png", async (req, res, next) => {
  try {
    const table = await prisma.restaurantTable.findFirst({
      where: { id: req.params.id, restaurantId: req.tenantId },
    });
    const restaurant = await prisma.restaurant.findUnique({
      where: { id: req.tenantId },
      select: { slug: true },
    });
    if (!table) return res.status(404).json({ error: "Table not found" });
    const baseUrl =
      process.env.CLIENT_URL?.split(",")[0] || "http://localhost:5173";
    const png = await tableQrPngBuffer(
      tableUrl(baseUrl, restaurant.slug, table.qrToken),
    );
    res.setHeader("Content-Type", "image/png");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename=table-${table.label}.png`,
    );
    res.send(png);
  } catch (e) {
    next(e);
  }
});

// ---------- Loyalty configuration + rewards ----------
router.get("/loyalty/settings", async (req, res, next) => {
  try {
    const program = await getProgram(req.tenantId);
    const rewards = await prisma.reward.findMany({
      where: { restaurantId: req.tenantId },
      orderBy: { pointsCost: "asc" },
    });
    const accounts = await prisma.loyaltyAccount.findMany({
      where: { restaurantId: req.tenantId },
      include: {
        customer: {
          include: {
            user: { select: { name: true, email: true, phone: true } },
          },
        },
      },
      orderBy: { lifetimePoints: "desc" },
      take: 100,
    });
    const totals = await prisma.loyaltyAccount.aggregate({
      where: { restaurantId: req.tenantId },
      _sum: { points: true, lifetimePoints: true },
      _count: true,
    });
    const issued = await prisma.pointTransaction.aggregate({
      where: { account: { restaurantId: req.tenantId }, type: "EARN" },
      _sum: { points: true },
    });
    const redeemed = await prisma.pointTransaction.aggregate({
      where: { account: { restaurantId: req.tenantId }, type: "REDEEM" },
      _sum: { points: true },
    });
    res.json({
      program,
      rewards,
      accounts,
      stats: {
        members: totals._count,
        pointsOutstanding: totals._sum.points || 0,
        pointsIssued: issued._sum.points || 0,
        pointsRedeemed: Math.abs(redeemed._sum.points || 0),
      },
    });
  } catch (e) {
    next(e);
  }
});

router.patch(
  "/loyalty/settings",
  roleRequired("RESTAURANT_OWNER", "RESTAURANT_ADMIN"),
  async (req, res, next) => {
    try {
      const data = z
        .object({
          isActive: z.boolean().optional(),
          pointsPerCurrency: z.coerce.number().positive().optional(),
          pointValue: z.coerce.number().positive().optional(),
          minRedeemPoints: z.coerce.number().int().nonnegative().optional(),
          silverThreshold: z.coerce.number().int().nonnegative().optional(),
          goldThreshold: z.coerce.number().int().nonnegative().optional(),
          platinumThreshold: z.coerce.number().int().nonnegative().optional(),
          referralBonus: z.coerce.number().int().nonnegative().optional(),
          pointsExpiryDays: z.coerce.number().int().positive().optional(),
        })
        .parse(req.body);
      await getProgram(req.tenantId);
      const program = await prisma.loyaltyProgram.update({
        where: { restaurantId: req.tenantId },
        data,
      });
      auditFromReq(
        req,
        "LOYALTY_SETTINGS_UPDATE",
        "LoyaltyProgram",
        program.id,
        data,
      );
      res.json({ program });
    } catch (e) {
      next(e);
    }
  },
);

router.post(
  "/loyalty/rewards",
  roleRequired("RESTAURANT_OWNER", "RESTAURANT_ADMIN"),
  async (req, res, next) => {
    try {
      const data = z
        .object({
          name: z.string().min(2).max(80),
          description: z.string().max(300).optional().nullable(),
          type: z.enum(["DISCOUNT", "FREE_ITEM"]),
          pointsCost: z.coerce.number().int().positive(),
          discountValue: z.coerce.number().nonnegative().optional().nullable(),
          discountType: z.enum(["PERCENTAGE", "FIXED"]).optional(),
        })
        .parse(req.body);
      if (data.type === "DISCOUNT" && !data.discountValue)
        return res.status(400).json({ error: "Discount rewards need a value" });
      const reward = await prisma.reward.create({
        data: {
          restaurantId: req.tenantId,
          name: data.name,
          description: data.description || null,
          type: data.type,
          pointsCost: data.pointsCost,
          discountValue: data.discountValue ?? null,
          discountType: data.discountType || "FIXED",
        },
      });
      auditFromReq(req, "REWARD_CREATE", "Reward", reward.id, {
        name: reward.name,
      });
      res.status(201).json({ reward });
    } catch (e) {
      next(e);
    }
  },
);

router.patch(
  "/loyalty/rewards/:id",
  roleRequired("RESTAURANT_OWNER", "RESTAURANT_ADMIN"),
  async (req, res, next) => {
    try {
      const existing = await prisma.reward.findFirst({
        where: { id: req.params.id, restaurantId: req.tenantId },
      });
      if (!existing) return res.status(404).json({ error: "Reward not found" });
      const data = z
        .object({
          name: z.string().min(2).max(80).optional(),
          description: z.string().max(300).optional().nullable(),
          pointsCost: z.coerce.number().int().positive().optional(),
          discountValue: z.coerce.number().nonnegative().optional().nullable(),
          isActive: z.boolean().optional(),
        })
        .parse(req.body);
      const reward = await prisma.reward.update({
        where: { id: existing.id },
        data,
      });
      res.json({ reward });
    } catch (e) {
      next(e);
    }
  },
);

router.delete(
  "/loyalty/rewards/:id",
  roleRequired("RESTAURANT_OWNER", "RESTAURANT_ADMIN"),
  async (req, res, next) => {
    try {
      const deleted = await prisma.reward.deleteMany({
        where: { id: req.params.id, restaurantId: req.tenantId },
      });
      if (!deleted.count)
        return res.status(404).json({ error: "Reward not found" });
      res.json({ ok: true });
    } catch (e) {
      next(e);
    }
  },
);

export default router;
