// Subscription lifecycle for the SaaS. Handles trials, billing periods,
// renewal, invoices, account suspension and analytics. Restaurant owners manage
// their own subscription; platform super admins manage the plan catalogue.
import { prisma } from "../config/db.js";

export const SUBSCRIPTION_ENFORCED =
  process.env.SUBSCRIPTION_ENFORCEMENT !== "false";

// Evaluate + lazily transition a subscription based on the current time.
export async function syncSubscription(sub) {
  if (!sub) return null;
  const now = Date.now();
  let status = sub.status;
  if (
    status === "TRIALING" &&
    sub.trialEndsAt &&
    new Date(sub.trialEndsAt).getTime() < now
  )
    status = "PAST_DUE";
  if (
    (status === "ACTIVE" || status === "PAST_DUE") &&
    new Date(sub.currentPeriodEnd).getTime() < now
  ) {
    status = sub.cancelAtPeriodEnd ? "CANCELLED" : "PAST_DUE";
  }
  if (status !== sub.status) {
    await prisma.subscription.update({
      where: { id: sub.id },
      data: { status },
    });
    if (status === "CANCELLED") {
      // Cancel ends access; suspension is explicit/manual.
    }
  }
  return { ...sub, status };
}

export async function getSubscription(restaurantId) {
  const sub = await prisma.subscription.findUnique({
    where: { restaurantId },
    include: {
      plan: true,
      invoices: { orderBy: { createdAt: "desc" }, take: 24 },
    },
  });
  if (!sub)
    return {
      subscription: null,
      plan: null,
      access: { allowed: true, reason: null },
    };
  const synced = await syncSubscription(sub);
  const access = evaluateAccess(synced);
  return { subscription: synced, plan: sub.plan, access };
}

// Access rules for a restaurant. In development with enforcement off, access is
// always allowed; in production a lapsed subscription blocks operations.
export function evaluateAccess(sub) {
  if (!SUBSCRIPTION_ENFORCED || !sub)
    return { allowed: true, reason: null, status: sub?.status ?? "NONE" };
  if (["ACTIVE", "TRIALING"].includes(sub.status))
    return { allowed: true, reason: null, status: sub.status };
  if (sub.status === "PAST_DUE")
    return {
      allowed: false,
      reason: "Subscription past due — renew to continue.",
      status: sub.status,
    };
  if (sub.status === "SUSPENDED")
    return {
      allowed: false,
      reason: "Subscription suspended by the platform.",
      status: sub.status,
    };
  return {
    allowed: false,
    reason: "Subscription cancelled.",
    status: sub.status,
  };
}

export function addPeriod(date, interval) {
  const d = new Date(date);
  if (interval === "YEARLY") d.setFullYear(d.getFullYear() + 1);
  else d.setMonth(d.getMonth() + 1);
  return d;
}

export function nextReference(prefix = "SUB") {
  return `${prefix}-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
}

// Issue the current period's invoice (PENDING). Does not fake payment.
export async function issueInvoice(subscription, plan) {
  const existing = await prisma.subscriptionInvoice.findFirst({
    where: {
      subscriptionId: subscription.id,
      periodStart: subscription.currentPeriodStart,
      periodEnd: subscription.currentPeriodEnd,
      status: { in: ["PENDING", "PAID"] },
    },
  });
  if (existing) return existing;
  return prisma.subscriptionInvoice.create({
    data: {
      subscriptionId: subscription.id,
      amount: plan.price,
      reference: nextReference("INV"),
      periodStart: subscription.currentPeriodStart,
      periodEnd: subscription.currentPeriodEnd,
    },
  });
}

// Mark an invoice paid, roll the billing period forward for renewals.
export async function markInvoicePaid({
  invoiceId,
  restaurantId,
  mpesaReceiptNumber = null,
}) {
  const invoice = await prisma.subscriptionInvoice.findFirst({
    where: { id: invoiceId, subscription: { restaurantId } },
    include: { subscription: { include: { plan: true } } },
  });
  if (!invoice)
    throw Object.assign(new Error("Invoice not found"), { status: 404 });
  if (invoice.status === "PAID") return invoice;

  return prisma.$transaction(async (tx) => {
    const paid = await tx.subscriptionInvoice.update({
      where: { id: invoice.id },
      data: { status: "PAID", paidAt: new Date(), mpesaReceiptNumber },
    });
    const sub = invoice.subscription;
    // A renewal invoice (periodEnd in the future) rolls the period forward;
    // paying an overdue invoice reactivates the account.
    const newStart = sub.currentPeriodEnd;
    const newEnd = addPeriod(newStart, sub.plan.interval);
    await tx.subscription.update({
      where: { id: sub.id },
      data: {
        status: "ACTIVE",
        currentPeriodStart: newStart,
        currentPeriodEnd: newEnd,
        trialEndsAt: null,
      },
    });
    return paid;
  });
}
