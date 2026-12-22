// Employee management: staff records + role permissions, attendance (clock
// in/out), shift scheduling, and per-staff activity logs (from the audit trail).
import { Router } from "express";
import { z } from "zod";
import bcrypt from "bcryptjs";
import { prisma } from "../config/db.js";
import {
  authRequired,
  roleRequired,
  tenantRequired,
} from "../middleware/auth.js";
import { auditFromReq } from "../services/audit.service.js";

const router = Router();
const MANAGER = ["RESTAURANT_OWNER", "RESTAURANT_ADMIN"];
router.use(
  authRequired,
  roleRequired(...MANAGER, "CASHIER", "KITCHEN_STAFF", "DELIVERY_STAFF"),
  tenantRequired,
);

// Which capability groups each role can access (mirrors backend enforcement).
const ROLE_PERMISSIONS = {
  RESTAURANT_OWNER: [
    "dashboard",
    "orders",
    "products",
    "inventory",
    "customers",
    "reports",
    "analytics",
    "staff",
    "settings",
    "pos",
    "loyalty",
    "branches",
    "employees",
    "subscription",
    "ai",
  ],
  RESTAURANT_ADMIN: [
    "dashboard",
    "orders",
    "products",
    "inventory",
    "customers",
    "reports",
    "analytics",
    "staff",
    "settings",
    "pos",
    "loyalty",
    "branches",
    "employees",
    "ai",
  ],
  CASHIER: ["dashboard", "orders", "pos", "customers", "reports"],
  KITCHEN_STAFF: ["kitchen"],
  DELIVERY_STAFF: ["delivery"],
};

function startOfDay(d = new Date()) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

// ---------- Staff + permissions ----------
router.get("/", async (req, res, next) => {
  try {
    const staff = await prisma.staff.findMany({
      where: { restaurantId: req.tenantId },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            role: true,
            isActive: true,
            branchId: true,
            createdAt: true,
          },
        },
      },
      orderBy: { createdAt: "asc" },
    });
    const ids = staff.map((s) => s.staffUserId).filter(Boolean);
    // Today's attendance per staff (single query).
    const today = await prisma.attendance.findMany({
      where: { restaurantId: req.tenantId, date: startOfDay() },
    });
    const attendanceByStaff = Object.fromEntries(
      today.map((a) => [a.staffId, a]),
    );
    res.json({
      staff: staff.map((s) => ({
        ...s,
        permissions: ROLE_PERMISSIONS[s.role] || [],
        todayAttendance: attendanceByStaff[s.id] || null,
      })),
      roles: ROLE_PERMISSIONS,
      staffUserIds: ids,
    });
  } catch (e) {
    next(e);
  }
});

router.post("/", roleRequired(...MANAGER), async (req, res, next) => {
  try {
    const data = z
      .object({
        name: z.string().min(2).max(80),
        email: z.string().email(),
        phone: z.string().max(20).optional().nullable(),
        role: z.enum([
          "RESTAURANT_ADMIN",
          "CASHIER",
          "KITCHEN_STAFF",
          "DELIVERY_STAFF",
        ]),
        password: z.string().min(8),
        branchId: z.string().uuid().optional().nullable(),
      })
      .parse(req.body);
    const exists = await prisma.user.findUnique({
      where: { email: data.email.toLowerCase() },
    });
    if (exists) return res.status(409).json({ error: "Email already in use" });
    const user = await prisma.user.create({
      data: {
        name: data.name,
        email: data.email.toLowerCase(),
        phone: data.phone || null,
        role: data.role,
        restaurantId: req.tenantId,
        branchId: data.branchId || null,
        passwordHash: await bcrypt.hash(data.password, 12),
      },
    });
    const staff = await prisma.staff.create({
      data: {
        restaurantId: req.tenantId,
        staffUserId: user.id,
        role: data.role,
        phone: data.phone || null,
      },
    });
    auditFromReq(req, "EMPLOYEE_CREATE", "Staff", staff.id, {
      email: user.email,
      role: data.role,
    });
    res
      .status(201)
      .json({
        staff: {
          ...staff,
          user: {
            id: user.id,
            name: user.name,
            email: user.email,
            role: user.role,
          },
        },
      });
  } catch (e) {
    next(e);
  }
});

router.patch("/:id", roleRequired(...MANAGER), async (req, res, next) => {
  try {
    const staff = await prisma.staff.findFirst({
      where: { id: req.params.id, restaurantId: req.tenantId },
      include: { user: true },
    });
    if (!staff) return res.status(404).json({ error: "Employee not found" });
    const data = z
      .object({
        name: z.string().min(2).max(80).optional(),
        phone: z.string().max(20).optional().nullable(),
        role: z
          .enum([
            "RESTAURANT_ADMIN",
            "CASHIER",
            "KITCHEN_STAFF",
            "DELIVERY_STAFF",
          ])
          .optional(),
        isActive: z.boolean().optional(),
        branchId: z.string().uuid().optional().nullable(),
      })
      .parse(req.body);
    await prisma.$transaction(async (tx) => {
      await tx.staff.update({
        where: { id: staff.id },
        data: {
          phone: data.phone === undefined ? undefined : data.phone,
          role: data.role,
          isActive: data.isActive,
        },
      });
      if (staff.staffUserId) {
        await tx.user.update({
          where: { id: staff.staffUserId },
          data: {
            name: data.name,
            phone: data.phone === undefined ? undefined : data.phone,
            role: data.role,
            isActive: data.isActive,
            branchId: data.branchId === undefined ? undefined : data.branchId,
          },
        });
      }
    });
    auditFromReq(req, "EMPLOYEE_UPDATE", "Staff", staff.id, data);
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});

// ---------- Attendance ----------
router.get("/attendance", async (req, res, next) => {
  try {
    const date = req.query.date ? new Date(req.query.date) : new Date();
    const day = startOfDay(date);
    const records = await prisma.attendance.findMany({
      where: { restaurantId: req.tenantId, date: day },
      include: { staff: { include: { user: { select: { name: true } } } } },
      orderBy: { createdAt: "asc" },
    });
    res.json({ date: day, records });
  } catch (e) {
    next(e);
  }
});

// Clock in / out. Staff may clock themselves; managers may clock anyone.
router.post("/attendance", async (req, res, next) => {
  try {
    const { action, staffId } = z
      .object({
        action: z.enum(["IN", "OUT"]),
        staffId: z.string().uuid().optional().nullable(),
      })
      .parse(req.body);

    let target = staffId
      ? await prisma.staff.findFirst({
          where: { id: staffId, restaurantId: req.tenantId },
        })
      : await prisma.staff.findFirst({
          where: { staffUserId: req.user.id, restaurantId: req.tenantId },
        });

    // Only managers may clock someone else; others clock themselves.
    if (staffId && staffId !== target?.id)
      return res.status(404).json({ error: "Employee not found" });
    if (
      staffId &&
      !MANAGER.includes(req.user.role) &&
      target?.staffUserId !== req.user.id
    )
      return res
        .status(403)
        .json({ error: "Not allowed to clock in another employee" });
    if (!target)
      return res
        .status(404)
        .json({ error: "No employee record for this account" });

    const day = startOfDay();
    const now = new Date();
    const existing = await prisma.attendance.findUnique({
      where: { staffId_date: { staffId: target.id, date: day } },
    });

    if (action === "IN") {
      if (existing?.clockIn)
        return res.status(409).json({ error: "Already clocked in today" });
      const record = await prisma.attendance.upsert({
        where: { staffId_date: { staffId: target.id, date: day } },
        create: {
          restaurantId: req.tenantId,
          staffId: target.id,
          date: day,
          clockIn: now,
          status: "PRESENT",
        },
        update: { clockIn: now, status: "PRESENT" },
      });
      auditFromReq(req, "ATTENDANCE_IN", "Attendance", record.id);
      return res.status(201).json({ record });
    }

    if (!existing?.clockIn)
      return res.status(409).json({ error: "Clock in first" });
    if (existing.clockOut)
      return res.status(409).json({ error: "Already clocked out today" });
    const record = await prisma.attendance.update({
      where: { id: existing.id },
      data: { clockOut: now },
    });
    auditFromReq(req, "ATTENDANCE_OUT", "Attendance", record.id);
    res.json({ record });
  } catch (e) {
    next(e);
  }
});

// ---------- Shifts ----------
router.get("/shifts", async (req, res, next) => {
  try {
    const from = req.query.from ? new Date(req.query.from) : new Date();
    const to = req.query.to
      ? new Date(req.query.to)
      : new Date(Date.now() + 14 * 86400_000);
    const shifts = await prisma.shift.findMany({
      where: { restaurantId: req.tenantId, startsAt: { gte: from, lte: to } },
      include: {
        staff: { include: { user: { select: { name: true } } } },
        branch: { select: { name: true } },
      },
      orderBy: { startsAt: "asc" },
    });
    res.json({ shifts });
  } catch (e) {
    next(e);
  }
});

router.post("/shifts", roleRequired(...MANAGER), async (req, res, next) => {
  try {
    const data = z
      .object({
        staffId: z.string().uuid(),
        startsAt: z.string().datetime(),
        endsAt: z.string().datetime(),
        role: z.string().max(40).optional().nullable(),
        branchId: z.string().uuid().optional().nullable(),
        notes: z.string().max(300).optional().nullable(),
      })
      .parse(req.body);
    const staff = await prisma.staff.findFirst({
      where: { id: data.staffId, restaurantId: req.tenantId },
    });
    if (!staff) return res.status(404).json({ error: "Employee not found" });
    if (new Date(data.endsAt) <= new Date(data.startsAt))
      return res.status(400).json({ error: "Shift end must be after start" });
    const shift = await prisma.shift.create({
      data: {
        restaurantId: req.tenantId,
        staffId: staff.id,
        startsAt: new Date(data.startsAt),
        endsAt: new Date(data.endsAt),
        role: data.role || staff.role,
        branchId: data.branchId || null,
        notes: data.notes || null,
      },
    });
    auditFromReq(req, "SHIFT_CREATE", "Shift", shift.id, { staffId: staff.id });
    res.status(201).json({ shift });
  } catch (e) {
    next(e);
  }
});

router.patch(
  "/shifts/:id",
  roleRequired(...MANAGER),
  async (req, res, next) => {
    try {
      const shift = await prisma.shift.findFirst({
        where: { id: req.params.id, restaurantId: req.tenantId },
      });
      if (!shift) return res.status(404).json({ error: "Shift not found" });
      const data = z
        .object({
          status: z
            .enum(["SCHEDULED", "IN_PROGRESS", "COMPLETED", "MISSED"])
            .optional(),
          notes: z.string().max(300).optional().nullable(),
        })
        .parse(req.body);
      const updated = await prisma.shift.update({
        where: { id: shift.id },
        data,
      });
      res.json({ shift: updated });
    } catch (e) {
      next(e);
    }
  },
);

router.delete(
  "/shifts/:id",
  roleRequired(...MANAGER),
  async (req, res, next) => {
    try {
      const deleted = await prisma.shift.deleteMany({
        where: { id: req.params.id, restaurantId: req.tenantId },
      });
      if (!deleted.count)
        return res.status(404).json({ error: "Shift not found" });
      res.json({ ok: true });
    } catch (e) {
      next(e);
    }
  },
);

// ---------- Activity logs ----------
router.get("/activity", roleRequired(...MANAGER), async (req, res, next) => {
  try {
    const staffUserIds = (
      await prisma.staff.findMany({
        where: { restaurantId: req.tenantId, staffUserId: { not: null } },
        select: { staffUserId: true },
      })
    ).map((s) => s.staffUserId);
    const logs = await prisma.auditLog.findMany({
      where: { userId: { in: staffUserIds } },
      include: { user: { select: { name: true, role: true } } },
      orderBy: { createdAt: "desc" },
      take: 200,
    });
    res.json({ logs });
  } catch (e) {
    next(e);
  }
});

export default router;
