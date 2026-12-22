// Loyalty programme engine. All points math is server-side from real order
// totals; the client never submits a point amount it can inflate.
import crypto from "crypto";
import { prisma } from "../config/db.js";
import { toNum, round2 } from "../utils/money.js";

const DEFAULTS = {
  isActive: true,
  pointsPerCurrency: 100,
  pointValue: 1,
  minRedeemPoints: 100,
  silverThreshold: 1000,
  goldThreshold: 5000,
  platinumThreshold: 15000,
  referralBonus: 200,
  pointsExpiryDays: 365,
};

export async function getProgram(restaurantId) {
  const existing = await prisma.loyaltyProgram.findUnique({
    where: { restaurantId },
  });
  if (existing) return existing;
  // Lazily create sensible defaults so a restaurant can start earning without
  // a separate "enable loyalty" step.
  return prisma.loyaltyProgram.create({
    data: { restaurantId, ...DEFAULTS },
  });
}

export function tierForPoints(program, lifetimePoints) {
  if (lifetimePoints >= program.platinumThreshold) return "PLATINUM";
  if (lifetimePoints >= program.goldThreshold) return "GOLD";
  if (lifetimePoints >= program.silverThreshold) return "SILVER";
  return "BRONZE";
}

function referralCode() {
  return `REF-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
}

export async function getOrCreateAccount(restaurantId, customerId) {
  let acct = await prisma.loyaltyAccount.findUnique({
    where: { restaurantId_customerId: { restaurantId, customerId } },
  });
  if (acct) return acct;
  // Retry on referral-code collision (extremely unlikely, but the code is unique).
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      acct = await prisma.loyaltyAccount.create({
        data: { restaurantId, customerId, referralCode: referralCode() },
      });
      return acct;
    } catch (e) {
      if (e.code !== "P2002") throw e;
    }
  }
  throw new Error("Could not allocate a unique referral code");
}

// Operates directly on the given client (`prisma` or an interactive-transaction
// `tx`). Callers that need atomicity pass a tx client; standalone callers use
// applyPoints which opens a transaction for them.
async function applyPointsOn(db, accountId, { type, delta, reason, orderId }) {
  const acct = await db.loyaltyAccount.findUnique({
    where: { id: accountId },
  });
  if (!acct)
    throw Object.assign(new Error("Loyalty account not found"), { status: 404 });
  const balanceAfter = acct.points + delta;
  if (balanceAfter < 0)
    throw Object.assign(new Error("Insufficient points"), { status: 409 });
  const updated = await db.loyaltyAccount.update({
    where: { id: accountId },
    data: {
      points: balanceAfter,
      lifetimePoints: delta > 0 ? { increment: delta } : undefined,
    },
  });
  await db.pointTransaction.create({
    data: { accountId, type, points: delta, balanceAfter, reason, orderId },
  });
  // Re-evaluate tier on any earn.
  if (delta > 0) {
    const program = await db.loyaltyProgram.findUnique({
      where: { restaurantId: updated.restaurantId },
    });
    const tier = tierForPoints(program || DEFAULTS, updated.lifetimePoints);
    if (tier !== updated.tier)
      await db.loyaltyAccount.update({
        where: { id: accountId },
        data: { tier },
      });
  }
  return updated;
}

function applyPoints(client, accountId, change) {
  // When a transaction client is supplied, run inside it (no nested
  // transaction). The plain prisma client opens one transaction.
  if (client && client.$transaction) {
    return client.$transaction((tx) => applyPointsOn(tx, accountId, change));
  }
  return applyPointsOn(client, accountId, change);
}

// Award points for a completed/paid order. Idempotent per order via a check on
// existing PointTransaction(orderId, EARN).
export async function awardOrderPoints(order) {
  if (!order.customerId) return null;
  const program = await getProgram(order.restaurantId);
  if (!program.isActive) return null;
  const already = await prisma.pointTransaction.findFirst({
    where: { orderId: order.id, type: "EARN" },
  });
  if (already) return null;
  const baseline = Math.max(
    0,
    toNum(order.totalAmount) - toNum(order.loyaltyDiscount),
  );
  const points = Math.floor(
    baseline / Math.max(1, toNum(program.pointsPerCurrency)),
  );
  if (points <= 0) return null;
  const acct = await getOrCreateAccount(order.restaurantId, order.customerId);
  const updated = await applyPoints(prisma, acct.id, {
    type: "EARN",
    delta: points,
    reason: `Order ${order.orderNumber}`,
    orderId: order.id,
  });
  await prisma.order.update({
    where: { id: order.id },
    data: { loyaltyPointsEarned: { increment: points } },
  });
  return { points, account: updated };
}

// Compute the discount and points cost for redeeming N points against an order.
export async function redemptionQuote(restaurantId, points) {
  const program = await getProgram(restaurantId);
  if (!program.isActive)
    throw Object.assign(new Error("Loyalty programme inactive"), {
      status: 400,
    });
  if (!Number.isInteger(points) || points < program.minRedeemPoints)
    throw Object.assign(
      new Error(`Minimum redemption is ${program.minRedeemPoints} points`),
      { status: 400 },
    );
  const value = round2(points * toNum(program.pointValue));
  return { points, value };
}

// Deduct redeemed points. Runs inside the checkout transaction.
export async function redeemPoints(
  tx,
  { restaurantId, customerId, points, orderId },
) {
  const acct = await getOrCreateAccount(restaurantId, customerId);
  const quote = await redemptionQuote(restaurantId, points);
  const updated = await applyPoints(tx, acct.id, {
    type: "REDEEM",
    delta: -points,
    reason: `Redeemed ${points} pts (value ${quote.value}) on order ${orderId || ""}`.trim(),
    orderId,
  });
  return { account: updated, value: quote.value };
}

export async function maxRedeemablePoints(restaurantId, customerId) {
  const program = await getProgram(restaurantId);
  const account = await getOrCreateAccount(restaurantId, customerId);
  return {
    points: account.points,
    pointValue: toNum(program.pointValue),
    minRedeemPoints: program.minRedeemPoints,
    value: round2(account.points * toNum(program.pointValue)),
    tier: account.tier,
    referralCode: account.referralCode,
  };
}

// Attach a new customer to a referrer using the referral code and settle the
// bonus once the referee places their first order (called from checkout).
export async function applyReferral(restaurantId, newCustomerId, code) {
  if (!code) return null;
  const program = await getProgram(restaurantId);
  const referrer = await prisma.loyaltyAccount.findUnique({
    where: { referralCode: String(code).trim().toUpperCase() },
  });
  if (!referrer || referrer.restaurantId !== restaurantId) return null;
  const referee = await getOrCreateAccount(restaurantId, newCustomerId);
  if (referee.id === referrer.id || referee.referredById) return null;
  await prisma.loyaltyAccount.update({
    where: { id: referee.id },
    data: { referredById: referrer.id },
  });
  await prisma.referral.create({
    data: {
      referrerAccountId: referrer.id,
      refereeAccountId: referee.id,
      status: "PENDING",
      bonusPoints: program.referralBonus,
    },
  });
  return referee;
}

export async function settleReferralForFirstOrder(order) {
  if (!order.customerId) return null;
  const acct = await prisma.loyaltyAccount.findFirst({
    where: {
      restaurantId: order.restaurantId,
      customerId: order.customerId,
      referredById: { not: null },
    },
    include: { referralReceived: true },
  });
  if (
    !acct ||
    !acct.referralReceived ||
    acct.referralReceived.status !== "PENDING"
  )
    return null;
  const program = await getProgram(order.restaurantId);
  const referral = acct.referralReceived;
  await prisma.$transaction(async (tx) => {
    await applyPoints(tx, referral.referrerAccountId, {
      type: "REFERRAL",
      delta: program.referralBonus,
      reason: `Referral bonus (${order.orderNumber})`,
    });
    await applyPoints(tx, acct.id, {
      type: "REFERRAL",
      delta: program.referralBonus,
      reason: "Welcome referral bonus",
    });
  });
  await prisma.referral.update({
    where: { id: referral.id },
    data: { status: "COMPLETED", completedAt: new Date() },
  });
  return { bonus: program.referralBonus };
}
