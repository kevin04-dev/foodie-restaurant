// Customer-facing loyalty endpoints. Everything is scoped to the signed-in
// customer; point balances are read from the DB and redemptions are only
// consumed inside order checkout (see checkout.service.js).
import { Router } from "express";
import { z } from "zod";
import { prisma } from "../config/db.js";
import { authRequired } from "../middleware/auth.js";
import {
  getProgram,
  getOrCreateAccount,
  maxRedeemablePoints,
  applyReferral,
} from "../services/loyalty.service.js";

const router = Router();
router.use(authRequired);

async function customerAccount(req) {
  const customer = await prisma.customer.findUnique({
    where: { userId: req.user.id },
  });
  if (!customer) return null;
  return customer;
}

// Current restaurant for the storefront. Falls back to the active storefront
// tenant (ACTIVE_STORE_SLUG, default foodie-kitchen) — never a different tenant.
const DEFAULT_SLUG = process.env.ACTIVE_STORE_SLUG || "foodie-kitchen";
async function currentRestaurant(req) {
  const slug = req.query.slug || DEFAULT_SLUG;
  return prisma.restaurant.findUnique({
    where: { slug },
    select: { id: true, currency: true, slug: true },
  });
}

router.get("/", async (req, res, next) => {
  try {
    const customer = await customerAccount(req);
    if (!customer)
      return res.status(400).json({ error: "No customer profile" });
    const restaurant = await currentRestaurant(req);
    if (!restaurant)
      return res.status(404).json({ error: "Restaurant not found" });

    const program = await getProgram(restaurant.id);
    const account = await getOrCreateAccount(restaurant.id, customer.id);
    const rewards = await prisma.reward.findMany({
      where: { restaurantId: restaurant.id, isActive: true },
      orderBy: { pointsCost: "asc" },
    });
    const history = await prisma.pointTransaction.findMany({
      where: { accountId: account.id },
      orderBy: { createdAt: "desc" },
      take: 50,
    });
    const referrals = await prisma.referral.findMany({
      where: { referrerAccountId: account.id },
      orderBy: { createdAt: "desc" },
    });

    const nextTier = (() => {
      if (account.lifetimePoints < program.silverThreshold)
        return { name: "SILVER", at: program.silverThreshold };
      if (account.lifetimePoints < program.goldThreshold)
        return { name: "GOLD", at: program.goldThreshold };
      if (account.lifetimePoints < program.platinumThreshold)
        return { name: "PLATINUM", at: program.platinumThreshold };
      return null;
    })();

    res.json({
      program: {
        pointsPerCurrency: Number(program.pointsPerCurrency),
        pointValue: Number(program.pointValue),
        minRedeemPoints: program.minRedeemPoints,
        referralBonus: program.referralBonus,
      },
      account: {
        points: account.points,
        lifetimePoints: account.lifetimePoints,
        tier: account.tier,
        referralCode: account.referralCode,
        nextTier,
        progress: nextTier
          ? Math.min(
              100,
              Math.round((account.lifetimePoints / nextTier.at) * 100),
            )
          : 100,
      },
      rewards,
      history,
      referrals,
    });
  } catch (e) {
    next(e);
  }
});

// Quote a redemption against the customer's current cart subtotal.
router.post("/quote", async (req, res, next) => {
  try {
    const customer = await customerAccount(req);
    if (!customer)
      return res.status(400).json({ error: "No customer profile" });
    const restaurant = await currentRestaurant(req);
    const { points } = z
      .object({ points: z.coerce.number().int().min(1) })
      .parse(req.body);
    const quote = await maxRedeemablePoints(restaurant.id, customer.id);
    if (points > quote.points)
      return res.status(400).json({ error: "Not enough points" });
    if (points < quote.minRedeemPoints)
      return res
        .status(400)
        .json({ error: `Minimum ${quote.minRedeemPoints} points` });
    res.json({ points, value: Number((points * quote.pointValue).toFixed(2)) });
  } catch (e) {
    next(e);
  }
});

// Redeem points for a reward. This issues a coupon code usable at checkout.
router.post("/redeem", async (req, res, next) => {
  try {
    const customer = await customerAccount(req);
    if (!customer)
      return res.status(400).json({ error: "No customer profile" });
    const restaurant = await currentRestaurant(req);
    const { rewardId } = z
      .object({ rewardId: z.string().uuid() })
      .parse(req.body);

    const reward = await prisma.reward.findFirst({
      where: { id: rewardId, restaurantId: restaurant.id, isActive: true },
    });
    if (!reward) return res.status(404).json({ error: "Reward not found" });

    const account = await getOrCreateAccount(restaurant.id, customer.id);
    if (account.points < reward.pointsCost)
      return res
        .status(400)
        .json({ error: "Not enough points for this reward" });

    const result = await prisma.$transaction(async (tx) => {
      const updated = await tx.loyaltyAccount.update({
        where: { id: account.id },
        data: { points: { decrement: reward.pointsCost } },
      });
      await tx.pointTransaction.create({
        data: {
          accountId: account.id,
          type: "REDEEM",
          points: -reward.pointsCost,
          balanceAfter: updated.points,
          reason: `Reward: ${reward.name}`,
        },
      });

      let couponCode = null;
      if (reward.type === "DISCOUNT" && reward.discountValue) {
        // Issue a single-use coupon equal to the reward discount.
        const code = `RW-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
        await tx.coupon.create({
          data: {
            restaurantId: restaurant.id,
            code,
            discountType: reward.discountType || "FIXED",
            discountValue: reward.discountValue,
            maxUses: 1,
            expiresAt: new Date(Date.now() + 30 * 86400_000),
            isActive: true,
          },
        });
        couponCode = code;
      }

      const redemption = await tx.rewardRedemption.create({
        data: {
          accountId: account.id,
          rewardId: reward.id,
          pointsUsed: reward.pointsCost,
          couponCode,
        },
      });
      return { updated, couponCode, redemption };
    });

    res.status(201).json({
      ok: true,
      balance: result.updated.points,
      couponCode: result.couponCode,
      reward: { name: reward.name, pointsCost: reward.pointsCost },
    });
  } catch (e) {
    next(e);
  }
});

// Register a referral from a friend's code at account setup (optional step).
router.post("/referral", async (req, res, next) => {
  try {
    const customer = await customerAccount(req);
    if (!customer)
      return res.status(400).json({ error: "No customer profile" });
    const restaurant = await currentRestaurant(req);
    const { code } = z
      .object({ code: z.string().min(4).max(32) })
      .parse(req.body);
    const result = await applyReferral(restaurant.id, customer.id, code);
    if (!result)
      return res
        .status(400)
        .json({ error: "Invalid or already-used referral code" });
    res.json({
      ok: true,
      message: "Referral applied — bonus is credited after your first order.",
    });
  } catch (e) {
    next(e);
  }
});

// Public: validate a referral code exists at a restaurant (safe, no PII).
router.get("/referral/:code/check", async (req, res, next) => {
  try {
    const slug = req.query.slug || DEFAULT_SLUG;
    const restaurant = await prisma.restaurant.findUnique({
      where: { slug },
      select: { id: true },
    });
    if (!restaurant)
      return res.status(404).json({ error: "Restaurant not found" });
    const acct = await prisma.loyaltyAccount.findUnique({
      where: { referralCode: req.params.code.toUpperCase() },
      select: { restaurantId: true },
    });
    res.json({ valid: Boolean(acct && acct.restaurantId === restaurant.id) });
  } catch (e) {
    next(e);
  }
});

export default router;
