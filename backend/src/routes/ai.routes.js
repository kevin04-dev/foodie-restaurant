// AI business assistant. Natural-language questions are mapped to safe,
// pre-defined, tenant-scoped database queries. This is deliberately NOT a
// pass-through to an LLM executing arbitrary SQL: the model can only pick from
// an allow-list of intents, and every query is filtered by the caller's
// restaurantId. That is the "authorized database access + secure data
// boundaries" requirement — the assistant can never read another tenant's data
// or run destructive statements.
import { Router } from "express";
import { z } from "zod";
import { prisma } from "../config/db.js";
import {
  authRequired,
  roleRequired,
  tenantRequired,
} from "../middleware/auth.js";
import { toNum, round2 } from "../utils/money.js";

const router = Router();
router.use(
  authRequired,
  roleRequired(
    "RESTAURANT_OWNER",
    "RESTAURANT_ADMIN",
    "CASHIER",
    "PLATFORM_SUPER_ADMIN",
  ),
  tenantRequired,
);

const REVENUE_STATUSES = [
  "DELIVERED",
  "CONFIRMED",
  "PREPARING",
  "READY_FOR_PICKUP",
  "OUT_FOR_DELIVERY",
];

// Interpret a time range from the question text.
function parseRange(q) {
  const lower = q.toLowerCase();
  if (/today/.test(lower)) return { days: 1, label: "today" };
  if (/yesterday/.test(lower)) return { days: 2, label: "yesterday" };
  if (/this week|week/.test(lower)) return { days: 7, label: "this week" };
  if (/this month|month/.test(lower)) return { days: 30, label: "this month" };
  if (/quarter|3 month/.test(lower)) return { days: 90, label: "last quarter" };
  if (/year|12 month/.test(lower)) return { days: 365, label: "this year" };
  return { days: 30, label: "the last 30 days" };
}

// Detect which intent the question maps to.
function detectIntent(q) {
  const l = q.toLowerCase();
  if (
    /(top|best|worst|popular|least|selling|performance).*(product|dish|item|menu)/.test(
      l,
    ) ||
    /(product|dish|item).*(sell|perform|popular)/.test(l)
  )
    return "top_products";
  if (/inventory|stock|ingredient|low stock|out of stock|restock/.test(l))
    return "inventory";
  if (/customer|retention|returning|loyal|repeat|churn/.test(l))
    return "customers";
  if (/peak|busiest|busy hour|when.*(busy|order)/.test(l)) return "peak_hours";
  if (/profit|margin|cost/.test(l)) return "profit";
  if (/branch|location|outlet/.test(l)) return "branches";
  if (/revenue|sales|earn|income|turnover|how much/.test(l)) return "revenue";
  if (/order|how many/.test(l)) return "orders";
  if (/loyalty|points|reward|tier/.test(l)) return "loyalty";
  return "summary";
}

const money = (v) =>
  `KES ${Number(v || 0).toLocaleString("en-KE", { maximumFractionDigits: 0 })}`;

router.post("/query", async (req, res, next) => {
  try {
    const { question } = z
      .object({ question: z.string().min(3).max(300) })
      .parse(req.body);
    const restaurantId = req.tenantId;
    if (!restaurantId)
      return res
        .status(400)
        .json({ error: "Assistant requires a restaurant context" });

    const restaurant = await prisma.restaurant.findUnique({
      where: { id: restaurantId },
      select: { name: true, currency: true },
    });
    if (!restaurant)
      return res.status(404).json({ error: "Restaurant not found" });

    const { days, label } = parseRange(question);
    const intent = detectIntent(question);
    const from = new Date(Date.now() - days * 86400_000);

    let answer = "";
    let data = null;

    if (intent === "top_products") {
      const items = await prisma.orderItem.findMany({
        where: {
          order: {
            restaurantId,
            status: { in: REVENUE_STATUSES },
            createdAt: { gte: from },
          },
        },
        select: { productName: true, quantity: true, lineTotal: true },
      });
      const map = {};
      for (const i of items) {
        map[i.productName] = map[i.productName] || {
          name: i.productName,
          qty: 0,
          revenue: 0,
        };
        map[i.productName].qty += i.quantity;
        map[i.productName].revenue = round2(
          map[i.productName].revenue + toNum(i.lineTotal),
        );
      }
      const rows = Object.values(map)
        .sort((a, b) => b.revenue - a.revenue)
        .slice(0, 5);
      data = rows;
      answer = rows.length
        ? `Your top products for ${label}: ` +
          rows
            .map(
              (r, i) =>
                `${i + 1}. ${r.name} (${r.qty} sold, ${money(r.revenue)})`,
            )
            .join("; ") +
          "."
        : `No product sales found for ${label}.`;
    } else if (intent === "inventory") {
      const ings = await prisma.ingredient.findMany({
        where: { restaurantId, isActive: true },
        orderBy: { stockQuantity: "asc" },
      });
      const low = ings.filter(
        (i) => toNum(i.stockQuantity) <= toNum(i.lowStockThreshold),
      );
      data = {
        total: ings.length,
        low: low.map((i) => ({
          name: i.name,
          stock: toNum(i.stockQuantity),
          threshold: toNum(i.lowStockThreshold),
          unit: i.unit,
        })),
      };
      answer = low.length
        ? `${low.length} ingredient(s) are at or below their low-stock threshold: ` +
          low
            .slice(0, 8)
            .map((i) => `${i.name} (${toNum(i.stockQuantity)} ${i.unit})`)
            .join(", ") +
          ". Consider restocking."
        : `All ${ings.length} tracked ingredients are above their low-stock thresholds.`;
    } else if (intent === "customers") {
      const orders = await prisma.order.findMany({
        where: {
          restaurantId,
          status: { in: REVENUE_STATUSES },
          createdAt: { gte: from },
        },
        select: { customerId: true },
      });
      const counts = {};
      for (const o of orders)
        if (o.customerId)
          counts[o.customerId] = (counts[o.customerId] || 0) + 1;
      const total = Object.keys(counts).length;
      const returning = Object.values(counts).filter((c) => c > 1).length;
      const rate = total ? round2((returning / total) * 100) : 0;
      data = { total, returning, repeatRate: rate };
      answer = `For ${label} you served ${total} unique customer(s); ${returning} were returning (${rate}% repeat rate).`;
    } else if (intent === "peak_hours") {
      const orders = await prisma.order.findMany({
        where: {
          restaurantId,
          status: { in: REVENUE_STATUSES },
          createdAt: { gte: from },
        },
        select: { createdAt: true },
      });
      const hours = Array(24).fill(0);
      for (const o of orders) hours[new Date(o.createdAt).getHours()]++;
      const peak = hours.indexOf(Math.max(...hours));
      data = hours.map((count, hour) => ({ hour, count }));
      answer = orders.length
        ? `Your busiest hour for ${label} is ${String(peak).padStart(2, "0")}:00 with ${hours[peak]} order(s).`
        : `No orders recorded for ${label}.`;
    } else if (
      intent === "profit" ||
      intent === "revenue" ||
      intent === "orders" ||
      intent === "summary"
    ) {
      const orders = await prisma.order.findMany({
        where: {
          restaurantId,
          status: { in: REVENUE_STATUSES },
          createdAt: { gte: from },
        },
        include: {
          items: { include: { product: { select: { costPrice: true } } } },
        },
      });
      const revenue = round2(
        orders.reduce((s, o) => s + toNum(o.totalAmount), 0),
      );
      const paid = orders.filter((o) => o.paymentStatus === "PAID");
      let cogs = 0;
      for (const o of paid)
        for (const i of o.items)
          cogs += toNum(i.product?.costPrice) * i.quantity;
      cogs = round2(cogs);
      const profit = round2(revenue - cogs);
      const aov = orders.length ? round2(revenue / orders.length) : 0;
      data = {
        orders: orders.length,
        revenue,
        estimatedProfit: profit,
        avgOrderValue: aov,
        cogs,
      };
      if (intent === "orders")
        answer = `You had ${orders.length} order(s) in ${label}, with ${money(revenue)} in revenue.`;
      else if (intent === "profit")
        answer = `Estimated profit for ${label} is ${money(profit)} (revenue ${money(revenue)} minus food cost ${money(cogs)}).`;
      else if (intent === "revenue")
        answer = `Revenue for ${label} is ${money(revenue)} across ${orders.length} order(s), average ${money(aov)} per order.`;
      else
        answer = `Summary for ${label}: ${orders.length} order(s), ${money(revenue)} revenue, estimated profit ${money(profit)}, average order ${money(aov)}.`;
    } else if (intent === "branches") {
      const branches = await prisma.branch.findMany({
        where: { restaurantId },
        include: {
          orders: {
            where: {
              status: { in: REVENUE_STATUSES },
              paymentStatus: "PAID",
              createdAt: { gte: from },
            },
            select: { totalAmount: true },
          },
        },
      });
      const rows = branches.map((b) => ({
        name: b.name,
        revenue: round2(b.orders.reduce((s, o) => s + toNum(o.totalAmount), 0)),
        orders: b.orders.length,
      }));
      const best = [...rows].sort((a, b) => b.revenue - a.revenue)[0];
      data = rows;
      answer = best
        ? `For ${label}, ${best.name} leads with ${money(best.revenue)} across ${best.orders} order(s). ` +
          rows.map((r) => `${r.name}: ${money(r.revenue)}`).join(", ") +
          "."
        : `No branch sales recorded for ${label}.`;
    } else if (intent === "loyalty") {
      const accounts = await prisma.loyaltyAccount.findMany({
        where: { restaurantId },
        select: { points: true, lifetimePoints: true, tier: true },
      });
      const outstanding = accounts.reduce((s, a) => s + a.points, 0);
      const tiers = accounts.reduce(
        (acc, a) => ((acc[a.tier] = (acc[a.tier] || 0) + 1), acc),
        {},
      );
      data = { members: accounts.length, outstanding, tiers };
      answer = `You have ${accounts.length} loyalty member(s) holding ${outstanding.toLocaleString()} unredeemed points.`;
    }

    res.json({
      question,
      intent,
      range: { days, label },
      answer,
      data,
      // Make the security boundary explicit to the UI/caller.
      scope: { restaurant: restaurant.name, restaurantId },
    });
  } catch (e) {
    next(e);
  }
});

// Suggested prompts for the UI.
router.get("/suggestions", (_req, res) => {
  res.json({
    suggestions: [
      "How much revenue did I make this month?",
      "What are my top selling products?",
      "What is my estimated profit this week?",
      "Which ingredients are low on stock?",
      "When are my busiest hours?",
      "How many returning customers do I have?",
      "Compare my branches this month.",
      "How many loyalty points are outstanding?",
    ],
  });
});

export default router;
