// Advanced analytics: revenue, estimated profit, product performance, customer
// retention, peak hours, branch comparison, and exportable reports. Every
// number is aggregated from PostgreSQL over real orders — nothing is hardcoded.
import { Router } from "express";
import { prisma } from "../config/db.js";
import {
  authRequired,
  roleRequired,
  tenantRequired,
} from "../middleware/auth.js";
import { toNum, round2 } from "../utils/money.js";
import { csv } from "../utils/csv.js";

const router = Router();
router.use(
  authRequired,
  roleRequired(
    "RESTAURANT_OWNER",
    "RESTAURANT_ADMIN",
    "PLATFORM_SUPER_ADMIN",
    "CASHIER",
  ),
  tenantRequired,
);

function range(req) {
  const days = Math.min(365, Math.max(1, Number(req.query.days || 30)));
  const from = new Date(Date.now() - days * 86400_000);
  const to = new Date();
  const branchId = req.query.branchId || undefined;
  // PLATFORM_SUPER_ADMIN with no restaurantId falls back to the first restaurant.
  return { days, from, to, branchId, restaurantId: req.tenantId };
}

async function ensureRestaurantId(req, res) {
  if (req.tenantId) return req.tenantId;
  // Super admin must specify restaurantId for tenant analytics.
  if (req.query.restaurantId) return req.query.restaurantId;
  res
    .status(400)
    .json({ error: "Specify restaurantId for platform analytics" });
  return null;
}

// Orders that count as revenue: anything delivered or paid (POS walk-ins paid).
const REVENUE_STATUSES = [
  "DELIVERED",
  "CONFIRMED",
  "PREPARING",
  "READY_FOR_PICKUP",
  "OUT_FOR_DELIVERY",
];

router.get("/overview", async (req, res, next) => {
  try {
    const restaurantId = await ensureRestaurantId(req, res);
    if (!restaurantId) return;
    const { days, from, to, branchId } = range(req);
    const branchFilter = branchId ? { branchId } : {};

    const paidOrders = await prisma.order.findMany({
      where: {
        restaurantId,
        ...branchFilter,
        status: { in: REVENUE_STATUSES },
        paymentStatus: "PAID",
        createdAt: { gte: from },
      },
      include: {
        items: { include: { product: { select: { costPrice: true } } } },
      },
    });

    const revenue = round2(
      paidOrders.reduce((s, o) => s + toNum(o.totalAmount), 0),
    );
    let cogs = 0;
    for (const o of paidOrders)
      for (const i of o.items) cogs += toNum(i.product?.costPrice) * i.quantity;
    cogs = round2(cogs);
    const deliveryFees = round2(
      paidOrders.reduce((s, o) => s + toNum(o.deliveryFee), 0),
    );
    const discounts = round2(
      paidOrders.reduce(
        (s, o) => s + toNum(o.discountAmount) + toNum(o.loyaltyDiscount),
        0,
      ),
    );
    const grossProfit = round2(revenue - cogs);
    const margin = revenue > 0 ? round2((grossProfit / revenue) * 100) : 0;

    // Previous period for comparison.
    const prevFrom = new Date(from.getTime() - days * 86400_000);
    const prevOrders = await prisma.order.findMany({
      where: {
        restaurantId,
        ...branchFilter,
        status: { in: REVENUE_STATUSES },
        paymentStatus: "PAID",
        createdAt: { gte: prevFrom, lt: from },
      },
      select: { totalAmount: true },
    });
    const prevRevenue = round2(
      prevOrders.reduce((s, o) => s + toNum(o.totalAmount), 0),
    );
    const revenueGrowth =
      prevRevenue > 0
        ? round2(((revenue - prevRevenue) / prevRevenue) * 100)
        : null;

    const orderCount = paidOrders.length;
    const avgOrderValue = orderCount ? round2(revenue / orderCount) : 0;

    // Peak hours (delivered/paid orders by hour of day).
    const hourMap = Array.from({ length: 24 }, (_, h) => ({
      hour: h,
      orders: 0,
      revenue: 0,
    }));
    for (const o of paidOrders) {
      const h = new Date(o.createdAt).getHours();
      hourMap[h].orders += 1;
      hourMap[h].revenue = round2(hourMap[h].revenue + toNum(o.totalAmount));
    }

    // Revenue by day for the chart.
    const dayMap = {};
    for (const o of paidOrders) {
      const key = new Date(o.createdAt).toISOString().slice(0, 10);
      dayMap[key] = dayMap[key] || {
        date: key,
        revenue: 0,
        orders: 0,
        profit: 0,
      };
      dayMap[key].revenue = round2(dayMap[key].revenue + toNum(o.totalAmount));
      dayMap[key].orders += 1;
      for (const i of o.items)
        dayMap[key].profit = round2(
          dayMap[key].profit +
            toNum(i.lineTotal) -
            toNum(i.product?.costPrice) * i.quantity,
        );
    }
    const daily = Object.values(dayMap).sort((a, b) =>
      a.date.localeCompare(b.date),
    );

    res.json({
      period: { days, from, to },
      revenue,
      estimatedProfit: grossProfit,
      margin,
      cogs,
      deliveryFees,
      discounts,
      orderCount,
      avgOrderValue,
      revenueGrowth,
      previousRevenue: prevRevenue,
      peakHours: hourMap,
      daily,
    });
  } catch (e) {
    next(e);
  }
});

router.get("/products", async (req, res, next) => {
  try {
    const restaurantId = await ensureRestaurantId(req, res);
    if (!restaurantId) return;
    const { from, branchId } = range(req);
    const branchFilter = branchId ? { branchId } : {};

    const items = await prisma.orderItem.findMany({
      where: {
        order: {
          restaurantId,
          ...branchFilter,
          status: { in: REVENUE_STATUSES },
          createdAt: { gte: from },
        },
      },
      include: {
        product: {
          select: {
            id: true,
            costPrice: true,
            category: { select: { name: true } },
          },
        },
      },
    });

    const map = {};
    for (const i of items) {
      const key = i.productId;
      map[key] = map[key] || {
        productId: key,
        name: i.productName,
        category: i.product?.category?.name || "Uncategorized",
        qty: 0,
        revenue: 0,
        profit: 0,
        costPrice: toNum(i.product?.costPrice),
      };
      map[key].qty += i.quantity;
      map[key].revenue = round2(map[key].revenue + toNum(i.lineTotal));
      map[key].profit = round2(
        map[key].profit +
          toNum(i.lineTotal) -
          toNum(i.product?.costPrice) * i.quantity,
      );
    }
    const rows = Object.values(map).sort((a, b) => b.revenue - a.revenue);

    if (req.query.format === "csv") {
      res.setHeader("Content-Type", "text/csv");
      res.setHeader(
        "Content-Disposition",
        "attachment; filename=product-performance.csv",
      );
      return res.send(
        csv(
          rows.map((r) => ({
            product: r.name,
            category: r.category,
            qty: r.qty,
            revenue: r.revenue,
            profit: r.profit,
          })),
        ),
      );
    }
    res.json({ products: rows });
  } catch (e) {
    next(e);
  }
});

router.get("/customers", async (req, res, next) => {
  try {
    const restaurantId = await ensureRestaurantId(req, res);
    if (!restaurantId) return;
    const { from } = range(req);

    const orders = await prisma.order.findMany({
      where: {
        restaurantId,
        status: { in: REVENUE_STATUSES },
        createdAt: { gte: from },
      },
      select: { customerId: true, totalAmount: true, createdAt: true },
    });
    const byCustomer = {};
    for (const o of orders) {
      if (!o.customerId) continue;
      byCustomer[o.customerId] = byCustomer[o.customerId] || {
        customerId: o.customerId,
        orders: 0,
        spend: 0,
        first: o.createdAt,
        last: o.createdAt,
      };
      const c = byCustomer[o.customerId];
      c.orders += 1;
      c.spend = round2(c.spend + toNum(o.totalAmount));
      if (o.createdAt < c.first) c.first = o.createdAt;
      if (o.createdAt > c.last) c.last = o.createdAt;
    }
    const list = Object.values(byCustomer);
    const returning = list.filter((c) => c.orders > 1);
    const newCustomers = list.filter((c) => c.orders === 1);

    // Retention: of customers who ordered before the start of this period, how
    // many ordered again in the period?
    const priorCustomers = await prisma.order.findMany({
      where: {
        restaurantId,
        status: { in: REVENUE_STATUSES },
        createdAt: { lt: from },
      },
      select: { customerId: true },
      distinct: ["customerId"],
    });
    const priorIds = new Set(
      priorCustomers.map((o) => o.customerId).filter(Boolean),
    );
    const retained = list.filter((c) => priorIds.has(c.customerId)).length;
    const retentionRate =
      priorIds.size > 0 ? round2((retained / priorIds.size) * 100) : 0;

    res.json({
      totalCustomers: list.length,
      returningCustomers: returning.length,
      newCustomers: newCustomers.length,
      retentionRate,
      repeatRate: list.length
        ? round2((returning.length / list.length) * 100)
        : 0,
      topCustomers: list
        .sort((a, b) => b.spend - a.spend)
        .slice(0, 20)
        .map((c) => ({
          customerId: c.customerId,
          orders: c.orders,
          spend: c.spend,
        })),
    });
  } catch (e) {
    next(e);
  }
});

router.get("/branches", async (req, res, next) => {
  try {
    const restaurantId = await ensureRestaurantId(req, res);
    if (!restaurantId) return;
    const { from } = range(req);
    const branches = await prisma.branch.findMany({
      where: { restaurantId },
      include: {
        orders: {
          where: { status: { in: REVENUE_STATUSES }, createdAt: { gte: from } },
          select: { totalAmount: true, paymentStatus: true },
        },
      },
    });
    const rows = branches.map((b) => {
      const paid = b.orders.filter((o) => o.paymentStatus === "PAID");
      return {
        branchId: b.id,
        name: b.name,
        code: b.code,
        isMain: b.isMain,
        orders: b.orders.length,
        revenue: round2(paid.reduce((s, o) => s + toNum(o.totalAmount), 0)),
        avgOrderValue: paid.length
          ? round2(
              paid.reduce((s, o) => s + toNum(o.totalAmount), 0) / paid.length,
            )
          : 0,
      };
    });
    // Unassigned orders (no branch) can be bucketed as the main branch.
    const unassigned = await prisma.order.count({
      where: {
        restaurantId,
        branchId: null,
        status: { in: REVENUE_STATUSES },
        createdAt: { gte: from },
      },
    });
    res.json({ branches: rows, unassignedOrders: unassigned });
  } catch (e) {
    next(e);
  }
});

// Full revenue export (CSV) with profit per row.
router.get("/export", async (req, res, next) => {
  try {
    const restaurantId = await ensureRestaurantId(req, res);
    if (!restaurantId) return;
    const { from } = range(req);
    const orders = await prisma.order.findMany({
      where: {
        restaurantId,
        status: { in: REVENUE_STATUSES },
        createdAt: { gte: from },
      },
      include: {
        items: { include: { product: { select: { costPrice: true } } } },
        branch: { select: { name: true } },
        customer: {
          include: { user: { select: { name: true, email: true } } },
        },
      },
      orderBy: { createdAt: "desc" },
    });
    const rows = orders.map((o) => {
      const cogs = o.items.reduce(
        (s, i) => s + toNum(i.product?.costPrice) * i.quantity,
        0,
      );
      return {
        orderNumber: o.orderNumber,
        transactionRef: o.transactionRef,
        date: new Date(o.createdAt).toISOString(),
        type: o.orderType,
        branch: o.branch?.name || "",
        customer: o.customer?.user?.name || "Walk-in",
        status: o.status,
        paymentMethod: o.paymentMethod,
        paymentStatus: o.paymentStatus,
        subtotal: toNum(o.subtotal),
        deliveryFee: toNum(o.deliveryFee),
        discounts: toNum(o.discountAmount) + toNum(o.loyaltyDiscount),
        total: toNum(o.totalAmount),
        cost: round2(cogs),
        profit: round2(toNum(o.totalAmount) - cogs),
      };
    });
    res.setHeader("Content-Type", "text/csv");
    res.setHeader(
      "Content-Disposition",
      "attachment; filename=analytics-export.csv",
    );
    res.send(csv(rows));
  } catch (e) {
    next(e);
  }
});

export default router;
