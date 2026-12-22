// Subscription management routes. Restaurant owners: view current subscription,
// change plan, view invoices, pay an invoice (M-Pesa), cancel/reactivate.
// Platform super admins: manage the plan catalogue, suspend/reactivate accounts,
// and view subscription analytics. No payment is ever faked: an M-Pesa invoice
// starts unpaid and is settled by a real Daraja callback or a super-admin record.
import { Router } from "express";
import { z } from "zod";
import { prisma } from "../config/db.js";
import {
  authRequired,
  roleRequired,
  tenantRequired,
} from "../middleware/auth.js";
import { toNum } from "../utils/money.js";
import { auditFromReq } from "../services/audit.service.js";
import {
  getSubscription,
  addPeriod,
  issueInvoice,
  markInvoicePaid,
} from "../services/subscription.service.js";
import {
  stkPush,
  normalizePhone,
  isConfigured,
} from "../services/mpesa.service.js";

const router = Router();
router.use(
  authRequired,
  roleRequired("RESTAURANT_OWNER", "RESTAURANT_ADMIN", "PLATFORM_SUPER_ADMIN"),
);

// ---------- Restaurant: current subscription ----------
router.get("/current", tenantRequired, async (req, res, next) => {
  try {
    const data = await getSubscription(req.tenantId);
    const plans = await prisma.subscriptionPlan.findMany({
      where: { isActive: true },
      orderBy: { price: "asc" },
    });
    res.json({ ...data, plans });
  } catch (e) {
    next(e);
  }
});

// Start/change to a plan. Starts a trial when the plan defines one and the
// restaurant has never been subscribed, otherwise begins an active period with
// a PENDING invoice (paid = real payment).
router.post("/subscribe", tenantRequired, async (req, res, next) => {
  try {
    const { planId } = z.object({ planId: z.string().uuid() }).parse(req.body);
    const plan = await prisma.subscriptionPlan.findFirst({
      where: { id: planId, isActive: true },
    });
    if (!plan) return res.status(404).json({ error: "Plan not found" });

    const existing = await prisma.subscription.findUnique({
      where: { restaurantId: req.tenantId },
    });
    const now = new Date();

    let sub;
    if (existing) {
      sub = await prisma.subscription.update({
        where: { id: existing.id },
        data: {
          planId: plan.id,
          status: "ACTIVE",
          currentPeriodStart: now,
          currentPeriodEnd: addPeriod(now, plan.interval),
          cancelAtPeriodEnd: false,
        },
        include: { plan: true },
      });
    } else {
      const trialEndsAt =
        plan.trialDays > 0
          ? new Date(now.getTime() + plan.trialDays * 86400_000)
          : null;
      sub = await prisma.subscription.create({
        data: {
          restaurantId: req.tenantId,
          planId: plan.id,
          status: trialEndsAt ? "TRIALING" : "ACTIVE",
          trialEndsAt,
          currentPeriodStart: now,
          currentPeriodEnd: trialEndsAt || addPeriod(now, plan.interval),
        },
        include: { plan: true },
      });
    }
    // Trial periods do not generate a payable invoice until the trial ends.
    let invoice = null;
    if (sub.status !== "TRIALING") invoice = await issueInvoice(sub, plan);
    auditFromReq(req, "SUBSCRIPTION_CHANGE", "Subscription", sub.id, {
      plan: plan.name,
    });
    res.json({ subscription: sub, invoice });
  } catch (e) {
    next(e);
  }
});

// Cancel at period end (keeps access until the period lapses).
router.post("/cancel", tenantRequired, async (req, res, next) => {
  try {
    const sub = await prisma.subscription.findUnique({
      where: { restaurantId: req.tenantId },
    });
    if (!sub) return res.status(404).json({ error: "No subscription" });
    const updated = await prisma.subscription.update({
      where: { id: sub.id },
      data: { cancelAtPeriodEnd: true },
    });
    auditFromReq(req, "SUBSCRIPTION_CANCEL", "Subscription", sub.id);
    res.json({ subscription: updated });
  } catch (e) {
    next(e);
  }
});

router.post("/resume", tenantRequired, async (req, res, next) => {
  try {
    const sub = await prisma.subscription.findUnique({
      where: { restaurantId: req.tenantId },
    });
    if (!sub) return res.status(404).json({ error: "No subscription" });
    const updated = await prisma.subscription.update({
      where: { id: sub.id },
      data: { cancelAtPeriodEnd: false },
    });
    res.json({ subscription: updated });
  } catch (e) {
    next(e);
  }
});

// Create (or fetch) the PENDING invoice for the current billing period.
router.post("/invoices", tenantRequired, async (req, res, next) => {
  try {
    const sub = await prisma.subscription.findUnique({
      where: { restaurantId: req.tenantId },
      include: { plan: true },
    });
    if (!sub) return res.status(404).json({ error: "No subscription" });
    const invoice = await issueInvoice(sub, sub.plan);
    res.json({ invoice });
  } catch (e) {
    next(e);
  }
});

// Pay an invoice via M-Pesa STK push (real Daraja; no fake success).
router.post("/invoices/:id/pay", tenantRequired, async (req, res, next) => {
  try {
    const invoice = await prisma.subscriptionInvoice.findFirst({
      where: {
        id: req.params.id,
        subscription: { restaurantId: req.tenantId },
      },
    });
    if (!invoice) return res.status(404).json({ error: "Invoice not found" });
    if (invoice.status === "PAID")
      return res.status(409).json({ error: "Invoice already paid" });

    const { phone } = z
      .object({ phone: z.string().min(9).max(20) })
      .parse(req.body);
    if (!isConfigured())
      return res.status(503).json({
        error: "M-Pesa not configured on the server. Invoice remains unpaid.",
      });
    const normalized = normalizePhone(phone);
    if (!normalized)
      return res.status(400).json({ error: "Valid phone required" });
    const resp = await stkPush({
      phone: normalized,
      amount: toNum(invoice.amount),
      reference: invoice.reference.slice(0, 11),
      description: "SaaS subscription",
    });
    if (String(resp.ResponseCode) !== "0")
      return res
        .status(502)
        .json({ error: resp.ResponseDescription || "STK push failed" });
    await prisma.subscriptionInvoice.update({
      where: { id: invoice.id },
      data: { mpesaCheckoutRequestId: resp.CheckoutRequestID },
    });
    res.json({
      ok: true,
      checkoutRequestId: resp.CheckoutRequestID,
      message: "STK push sent. Enter your PIN to complete.",
    });
  } catch (e) {
    next(e);
  }
});

// ---------- Super admin: plan catalogue + platform analytics ----------
router.get("/plans", async (req, res, next) => {
  try {
    const plans = await prisma.subscriptionPlan.findMany({
      orderBy: { price: "asc" },
    });
    res.json({ plans });
  } catch (e) {
    next(e);
  }
});

router.post(
  "/plans",
  roleRequired("PLATFORM_SUPER_ADMIN"),
  async (req, res, next) => {
    try {
      const data = z
        .object({
          name: z.string().min(2).max(40),
          description: z.string().max(300).optional().nullable(),
          price: z.coerce.number().nonnegative(),
          interval: z.enum(["MONTHLY", "YEARLY"]).default("MONTHLY"),
          trialDays: z.coerce.number().int().min(0).max(90).default(14),
          maxProducts: z.coerce.number().int().positive().optional().nullable(),
          maxBranches: z.coerce.number().int().positive().optional().nullable(),
          maxStaff: z.coerce.number().int().positive().optional().nullable(),
          features: z.array(z.string().max(60)).optional(),
        })
        .parse(req.body);
      const plan = await prisma.subscriptionPlan.create({ data });
      res.status(201).json({ plan });
    } catch (e) {
      next(e);
    }
  },
);

router.patch(
  "/plans/:id",
  roleRequired("PLATFORM_SUPER_ADMIN"),
  async (req, res, next) => {
    try {
      const data = z
        .object({
          price: z.coerce.number().nonnegative().optional(),
          trialDays: z.coerce.number().int().min(0).max(90).optional(),
          isActive: z.boolean().optional(),
          description: z.string().max(300).optional().nullable(),
          features: z.array(z.string().max(60)).optional(),
        })
        .parse(req.body);
      const plan = await prisma.subscriptionPlan.update({
        where: { id: req.params.id },
        data,
      });
      res.json({ plan });
    } catch (e) {
      next(e);
    }
  },
);

// Super-admin: suspend / reactivate / mark-paid a restaurant subscription.
router.patch(
  "/:restaurantId/status",
  roleRequired("PLATFORM_SUPER_ADMIN"),
  async (req, res, next) => {
    try {
      const { status } = z
        .object({
          status: z.enum([
            "TRIALING",
            "ACTIVE",
            "PAST_DUE",
            "CANCELLED",
            "SUSPENDED",
          ]),
        })
        .parse(req.body);
      const sub = await prisma.subscription.findUnique({
        where: { restaurantId: req.params.restaurantId },
      });
      if (!sub) return res.status(404).json({ error: "No subscription" });
      const updated = await prisma.subscription.update({
        where: { id: sub.id },
        data: { status },
      });
      // Suspending a subscription also suspends the storefront tenant.
      if (status === "SUSPENDED")
        await prisma.restaurant.update({
          where: { id: req.params.restaurantId },
          data: { isSuspended: true },
        });
      if (status === "ACTIVE")
        await prisma.restaurant.update({
          where: { id: req.params.restaurantId },
          data: { isSuspended: false },
        });
      auditFromReq(req, "SUBSCRIPTION_STATUS", "Subscription", sub.id, {
        status,
      });
      res.json({ subscription: updated });
    } catch (e) {
      next(e);
    }
  },
);

// Super-admin: record a manual payment against an invoice (e.g. bank transfer).
router.post(
  "/invoices/:id/record-payment",
  roleRequired("PLATFORM_SUPER_ADMIN"),
  async (req, res, next) => {
    try {
      const invoice = await prisma.subscriptionInvoice.findUnique({
        where: { id: req.params.id },
        include: { subscription: true },
      });
      if (!invoice) return res.status(404).json({ error: "Invoice not found" });
      const paid = await markInvoicePaid({
        invoiceId: invoice.id,
        restaurantId: invoice.subscription.restaurantId,
        mpesaReceiptNumber: req.body?.receipt || null,
      });
      res.json({ invoice: paid });
    } catch (e) {
      next(e);
    }
  },
);

router.get(
  "/analytics",
  roleRequired("PLATFORM_SUPER_ADMIN"),
  async (req, res, next) => {
    try {
      const [subscriptions, plans, restaurants] = await Promise.all([
        prisma.subscription.findMany({
          include: { restaurant: { select: { name: true } }, plan: true },
        }),
        prisma.subscriptionPlan.findMany(),
        prisma.restaurant.count(),
      ]);
      const mrr = subscriptions
        .filter((s) => ["ACTIVE", "TRIALING"].includes(s.status))
        .reduce((sum, s) => {
          const monthly =
            s.plan.interval === "YEARLY"
              ? toNum(s.plan.price) / 12
              : toNum(s.plan.price);
          return sum + (s.status === "ACTIVE" ? monthly : 0);
        }, 0);
      const byStatus = subscriptions.reduce(
        (acc, s) => ((acc[s.status] = (acc[s.status] || 0) + 1), acc),
        {},
      );
      const paidInvoices = await prisma.subscriptionInvoice.aggregate({
        where: { status: "PAID" },
        _sum: { amount: true },
        _count: true,
      });
      res.json({
        mrr: Math.round(mrr * 100) / 100,
        arr: Math.round(mrr * 12 * 100) / 100,
        restaurants,
        subscriptions: subscriptions.length,
        byStatus,
        byPlan: plans.map((p) => ({
          plan: p.name,
          count: subscriptions.filter((s) => s.planId === p.id).length,
          revenue: subscriptions
            .filter((s) => s.planId === p.id && s.status === "ACTIVE")
            .reduce((sum, s) => sum + toNum(s.plan.price), 0),
        })),
        lifetimeInvoiceRevenue: toNum(paidInvoices._sum.amount),
        paidInvoiceCount: paidInvoices._count,
        list: subscriptions.map((s) => ({
          restaurantId: s.restaurantId,
          restaurant: s.restaurant.name,
          plan: s.plan.name,
          status: s.status,
          trialEndsAt: s.trialEndsAt,
          currentPeriodEnd: s.currentPeriodEnd,
        })),
      });
    } catch (e) {
      next(e);
    }
  },
);

// Invoice payment callback reconciliation for subscriptions (M-Pesa).
export async function reconcileSubscriptionCallback(
  checkoutRequestId,
  success,
  receipt,
) {
  const invoice = await prisma.subscriptionInvoice.findUnique({
    where: { mpesaCheckoutRequestId: checkoutRequestId },
    include: { subscription: true },
  });
  if (!invoice) return false;
  if (invoice.status === "PAID") return true;
  if (!success) {
    await prisma.subscriptionInvoice.update({
      where: { id: invoice.id },
      data: { status: "FAILED" },
    });
    return true;
  }
  await markInvoicePaid({
    invoiceId: invoice.id,
    restaurantId: invoice.subscription.restaurantId,
    mpesaReceiptNumber: receipt || null,
  });
  return true;
}

export default router;
