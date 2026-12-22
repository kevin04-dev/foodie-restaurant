import { Router } from "express";
import { prisma } from "../config/db.js";
import {
  authRequired,
  roleRequired,
  tenantRequired,
} from "../middleware/auth.js";
import { toNum } from "../utils/money.js";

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

function csv(rows) {
  if (!rows.length) return "";
  const headers = Object.keys(rows[0]);
  return [
    headers.join(","),
    ...rows.map((r) =>
      headers.map((h) => JSON.stringify(r[h] ?? "")).join(","),
    ),
  ].join("\n");
}

router.get("/sales", async (req, res, next) => {
  try {
    const { from, to, format } = req.query;
    const startDate = from ? new Date(from) : new Date(Date.now() - 90 * 86400_000);
    const endDate = to ? new Date(`${to}T23:59:59.999Z`) : new Date();
    const daily = await prisma.$queryRaw`
      SELECT DATE("createdAt") as period, COUNT(*)::int as orders, COALESCE(SUM("totalAmount"),0) as revenue
      FROM "Order" WHERE "restaurantId" = ${req.tenantId} AND status='DELIVERED'
      AND "createdAt" >= ${startDate} AND "createdAt" <= ${endDate}
      GROUP BY DATE("createdAt") ORDER BY period DESC LIMIT 90`;
    let data = daily.map((d) => ({
      period: d.period,
      orders: Number(d.orders),
      revenue: toNum(d.revenue),
    }));
    if (format === "csv") {
      res.setHeader("Content-Type", "text/csv");
      res.setHeader(
        "Content-Disposition",
        "attachment; filename=sales-report.csv",
      );
      return res.send(csv(data));
    }
    res.json({ report: data });
  } catch (e) {
    next(e);
  }
});

router.get("/products", async (req, res, next) => {
  try {
    const items = await prisma.orderItem.groupBy({
      by: ["productName"],
      where: { order: { restaurantId: req.tenantId } },
      _sum: { quantity: true, lineTotal: true },
      orderBy: { _sum: { lineTotal: "desc" } },
    });
    const data = items.map((i) => ({
      product: i.productName,
      quantity: i._sum.quantity,
      revenue: toNum(i._sum.lineTotal),
    }));
    if (req.query.format === "csv") {
      res.setHeader("Content-Type", "text/csv");
      res.setHeader(
        "Content-Disposition",
        "attachment; filename=product-report.csv",
      );
      return res.send(csv(data));
    }
    res.json({ report: data });
  } catch (e) {
    next(e);
  }
});

router.get("/categories", async (req, res, next) => {
  try {
    const items = await prisma.orderItem.findMany({
      where: { order: { restaurantId: req.tenantId } },
      include: { product: { include: { category: true } } },
    });
    const map = {};
    for (const i of items) {
      const cat = i.product?.category?.name || "Uncategorized";
      map[cat] = map[cat] || { category: cat, orders: 0, revenue: 0 };
      map[cat].orders += i.quantity;
      map[cat].revenue += toNum(i.lineTotal);
    }
    res.json({ report: Object.values(map) });
  } catch (e) {
    next(e);
  }
});

router.get("/payments", async (req, res, next) => {
  try {
    const payments = await prisma.payment.findMany({
      where: { order: { restaurantId: req.tenantId } },
      orderBy: { createdAt: "desc" },
      take: 200,
      include: { order: { select: { orderNumber: true } } },
    });
    const data = payments.map((p) => ({
      order: p.order.orderNumber,
      method: p.method,
      status: p.status,
      amount: toNum(p.amount),
      receipt: p.mpesaReceiptNumber,
      date: p.createdAt,
    }));
    if (req.query.format === "csv") {
      res.setHeader("Content-Type", "text/csv");
      res.setHeader(
        "Content-Disposition",
        "attachment; filename=payment-report.csv",
      );
      return res.send(csv(data));
    }
    res.json({ report: data });
  } catch (e) {
    next(e);
  }
});

export default router;
