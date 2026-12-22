import { Router } from "express";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "../config/db.js";
import { registerSchema, loginSchema } from "../validators/schemas.js";
import { signAccess, signRefresh, authRequired } from "../middleware/auth.js";
import { sendEmail } from "../services/email.service.js";
import cryptoUtils from "crypto";

const router = Router();
const isProd = process.env.NODE_ENV === "production";

const cookieOpts = {
  httpOnly: true,
  sameSite: isProd ? "strict" : "lax",
  secure: isProd,
  maxAge: 7 * 24 * 3600 * 1000,
  path: "/",
};

function publicUser(u) {
  const { passwordHash, resetToken, resetTokenExpiry, ...rest } = u;
  return rest;
}

router.post("/register", async (req, res, next) => {
  try {
    const { password, ...userData } = registerSchema.parse(req.body);
    const exists = await prisma.user.findUnique({
      where: { email: userData.email },
    });
    if (exists)
      return res.status(409).json({ error: "Email already registered" });
    const passwordHash = await bcrypt.hash(password, 12);
    const user = await prisma.$transaction(async (tx) => {
      const createdUser = await tx.user.create({
        data: { ...userData, passwordHash, role: "CUSTOMER" },
      });
      await tx.customer.create({ data: { userId: createdUser.id } });
      return createdUser;
    });
    const access = signAccess(user);
    const refresh = signRefresh(user);
    res.cookie("fp_access", access, cookieOpts);
    res.cookie("fp_refresh", refresh, cookieOpts);
    sendEmail(
      user.email,
      "Welcome to Foodie Pro",
      `Hi ${user.name}, welcome!`,
    ).catch(() => {});
    res.status(201).json({ token: access, user: publicUser(user) });
  } catch (e) {
    if (e.code === "P2002")
      return res.status(409).json({ error: "Email already registered" });
    next(e);
  }
});

router.post("/login", async (req, res, next) => {
  try {
    const { email, password } = loginSchema.parse(req.body);
    const user = await prisma.user.findUnique({ where: { email } });
    if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
      return res.status(401).json({ error: "Invalid email or password" });
    }
    if (!user.isActive)
      return res.status(403).json({ error: "Account disabled" });
    const access = signAccess(user);
    res.cookie("fp_access", access, cookieOpts);
    res.cookie("fp_refresh", signRefresh(user), cookieOpts);
    res.json({ token: access, user: publicUser(user) });
  } catch (e) {
    next(e);
  }
});

router.post("/logout", (_req, res) => {
  res.clearCookie("fp_access", { path: "/", httpOnly: true, sameSite: isProd ? "strict" : "lax", secure: isProd });
  res.clearCookie("fp_refresh", { path: "/", httpOnly: true, sameSite: isProd ? "strict" : "lax", secure: isProd });
  res.json({ ok: true });
});

router.post("/forgot-password", async (req, res, next) => {
  try {
    const { email } = z.object({ email: z.string().email() }).parse(req.body);
    const user = await prisma.user.findUnique({ where: { email } });
    if (user) {
      const token = cryptoUtils.randomBytes(32).toString("hex");
      await prisma.user.update({
        where: { id: user.id },
        data: {
          resetToken: token,
          resetTokenExpiry: new Date(Date.now() + 3600_000),
        },
      });
      sendEmail(
        user.email,
        "Password reset",
        `Use this token to reset your password: ${token}`,
      ).catch(() => {});
    }
    res.json({
      ok: true,
      message: "If the email exists, a reset link has been sent.",
    });
  } catch (e) {
    next(e);
  }
});

router.post("/reset-password", async (req, res, next) => {
  try {
    const { token, password } = z
      .object({ token: z.string().min(10), password: z.string().min(8) })
      .parse(req.body);
    const user = await prisma.user.findFirst({
      where: { resetToken: token, resetTokenExpiry: { gt: new Date() } },
    });
    if (!user)
      return res.status(400).json({ error: "Invalid or expired reset token" });
    const passwordHash = await bcrypt.hash(password, 12);
    await prisma.user.update({
      where: { id: user.id },
      data: { passwordHash, resetToken: null, resetTokenExpiry: null },
    });
    res.cookie("fp_access", "", { ...cookieOpts, maxAge: 0 });
    res.cookie("fp_refresh", "", { ...cookieOpts, maxAge: 0 });
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});

router.get("/me", authRequired, async (req, res, next) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.user.id } });
    res.json({ user: publicUser(user) });
  } catch (e) {
    next(e);
  }
});

router.patch("/me", authRequired, async (req, res, next) => {
  try {
    const data = z
      .object({
        name: z.string().min(2).optional(),
        phone: z.string().optional(),
      })
      .parse(req.body);
    const user = await prisma.user.update({ where: { id: req.user.id }, data });
    res.json({ user: publicUser(user) });
  } catch (e) {
    next(e);
  }
});

// Refresh token via httpOnly cookie
router.post("/refresh", async (req, res, next) => {
  try {
    if (!req.cookies?.fp_refresh)
      return res.status(401).json({ error: "No refresh token" });
    const jwt = await import("jsonwebtoken");
    let decoded;
    try {
      decoded = jwt.default.verify(
        req.cookies.fp_refresh,
        process.env.JWT_REFRESH_SECRET || "dev-refresh",
      );
    } catch {
      return res.status(401).json({ error: "Invalid refresh token" });
    }
    const user = await prisma.user.findUnique({ where: { id: decoded.id } });
    if (!user) return res.status(401).json({ error: "User not found" });
    const access = signAccess(user);
    res.cookie("fp_access", access, cookieOpts);
    res.json({ token: access, user: publicUser(user) });
  } catch (e) {
    next(e);
  }
});

// Customer addresses
router.get("/addresses", authRequired, async (req, res, next) => {
  try {
    const customer = await prisma.customer.findUnique({
      where: { userId: req.user.id },
    });
    const addresses = await prisma.address.findMany({
      where: { OR: [{ userId: req.user.id }, { customerId: customer?.id }] },
    });
    res.json({ addresses });
  } catch (e) {
    next(e);
  }
});

router.post("/addresses", authRequired, async (req, res, next) => {
  try {
    const data = z
      .object({
        label: z.string().min(1),
        line1: z.string().min(3),
        line2: z.string().optional().nullable(),
        city: z.string().min(2),
        notes: z.string().optional().nullable(),
        isDefault: z.boolean().optional(),
      })
      .parse(req.body);
    const address = await prisma.address.create({
      data: { ...data, userId: req.user.id },
    });
    res.status(201).json({ address });
  } catch (e) {
    next(e);
  }
});

router.delete("/addresses/:id", authRequired, async (req, res, next) => {
  try {
    await prisma.address.deleteMany({
      where: { id: req.params.id, userId: req.user.id },
    });
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});

export default router;
