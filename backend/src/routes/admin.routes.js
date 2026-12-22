import { Router } from "express";
import { prisma } from "../config/db.js";
import {
  authRequired,
  roleRequired,
  tenantRequired,
} from "../middleware/auth.js";
import {
  productSchema,
  categorySchema,
  couponSchema,
  statusSchema,
  optionGroupSchema,
  collectionSchema,
} from "../validators/schemas.js";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { toNum, round2 } from "../utils/money.js";
import {
  emitOrderUpdate,
  addStatusHistory,
} from "../services/order.service.js";
import { io } from "../sockets/io.js";
import { auditFromReq } from "../services/audit.service.js";

const router = Router();
const STAFF_ROLES = [
  "RESTAURANT_OWNER",
  "RESTAURANT_ADMIN",
  "CASHIER",
  "KITCHEN_STAFF",
  "DELIVERY_STAFF",
];
router.use(authRequired, roleRequired(...STAFF_ROLES), tenantRequired);

// Only owners and admins may change the commercial catalogue, promotions,
// inventory definitions or delivery pricing. Cashiers, kitchen and delivery staff
// can read everything and operate orders, but cannot reprice the menu, mint
// coupons or rewrite stock. Previously every staff role could do all of it.
const manageGuard = roleRequired("RESTAURANT_OWNER", "RESTAURANT_ADMIN");
router.use(
  [
    "/products",
    "/categories",
    "/collections",
    "/coupons",
    "/zones",
  ],
  (req, res, next) => {
    // GET/HEAD reads stay open to all staff; only mutations are gated.
    if (req.method === "GET" || req.method === "HEAD") return next();
    return manageGuard(req, res, next);
  },
);
router.use("/inventory", (req, res, next) => {
  if (req.method === "GET" || req.method === "HEAD") return next();
  return manageGuard(req, res, next);
});

// ---------- Dashboard ----------
router.get("/dashboard", async (req, res, next) => {
  try {
    const rid = req.tenantId;
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const [
      revenueAgg,
      todayAgg,
      totalOrders,
      pending,
      completed,
      cancelled,
      customers,
      products,
      lowStockCount,
      recent,
    ] = await Promise.all([
      prisma.order.aggregate({
        where: { restaurantId: rid, status: "DELIVERED" },
        _sum: { totalAmount: true },
      }),
      prisma.order.aggregate({
        where: {
          restaurantId: rid,
          status: "DELIVERED",
          createdAt: { gte: todayStart },
        },
        _sum: { totalAmount: true },
      }),
      prisma.order.count({ where: { restaurantId: rid } }),
      prisma.order.count({ where: { restaurantId: rid, status: "PENDING" } }),
      prisma.order.count({ where: { restaurantId: rid, status: "DELIVERED" } }),
      prisma.order.count({ where: { restaurantId: rid, status: "CANCELLED" } }),
      prisma.order.findMany({
        where: { restaurantId: rid },
        distinct: ["customerId"],
        select: { customerId: true },
      }),
      prisma.product.count({ where: { restaurantId: rid } }),
      prisma.product.count({
        where: {
          restaurantId: rid,
          trackStock: true,
          stockQuantity: { lte: 5 },
        },
      }),
      prisma.order.findMany({
        where: { restaurantId: rid },
        orderBy: { createdAt: "desc" },
        take: 8,
        include: { items: true },
      }),
    ]);
    const bestSellers = await prisma.orderItem.groupBy({
      by: ["productName"],
      where: { order: { restaurantId: rid } },
      _sum: { quantity: true, lineTotal: true },
      orderBy: { _sum: { quantity: "desc" } },
      take: 5,
    });
    // revenue per day (last 14 days) for chart
    const from = new Date(Date.now() - 14 * 86400_000);
    const daily = await prisma.$queryRaw`
      SELECT DATE("createdAt") as day, COALESCE(SUM("totalAmount"),0) as revenue, COUNT(*) as orders
      FROM "Order" WHERE "restaurantId" = ${rid} AND "createdAt" >= ${from} AND status = 'DELIVERED'
      GROUP BY DATE("createdAt") ORDER BY day`;
    res.json({
      stats: {
        revenue: toNum(revenueAgg._sum.totalAmount),
        todayRevenue: toNum(todayAgg._sum.totalAmount),
        totalOrders,
        pending,
        completed,
        cancelled,
        customers: customers.length,
        products,
        lowStockCount,
      },
      bestSellers: bestSellers.map((b) => ({
        name: b.productName,
        qty: b._sum.quantity,
        revenue: toNum(b._sum.lineTotal),
      })),
      dailySales: daily.map((d) => ({
        day: d.day,
        revenue: toNum(d.revenue),
        orders: Number(d.orders),
      })),
      recent,
    });
  } catch (e) {
    next(e);
  }
});

// ---------- Products ----------
router.get("/products", async (req, res, next) => {
  try {
    const {
      search,
      categoryId,
      page = "1",
      pageSize = "20",
      available,
    } = req.query;
    const where = { restaurantId: req.tenantId };
    if (search) where.name = { contains: search, mode: "insensitive" };
    if (categoryId) where.categoryId = categoryId;
    if (available) where.isAvailable = available === "true";
    const skip = (Number(page) - 1) * Number(pageSize);
    const [products, total] = await Promise.all([
      prisma.product.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip,
        take: Number(pageSize),
        include: { category: true },
      }),
      prisma.product.count({ where }),
    ]);
    res.json({ products, total, pages: Math.ceil(total / Number(pageSize)) });
  } catch (e) {
    next(e);
  }
});

router.post("/products", async (req, res, next) => {
  try {
    const { comboItems, ...data } = productSchema.parse(req.body);
    const product = await prisma.product.create({
      data: {
        ...data,
        availableFrom: data.availableFrom ? new Date(data.availableFrom) : null,
        availableUntil: data.availableUntil ? new Date(data.availableUntil) : null,
        restaurantId: req.tenantId,
        ...(comboItems?.length
          ? { comboItems: { create: comboItems.map((c) => ({ itemName: c.itemName, productId: c.productId || null, quantity: c.quantity })) } }
          : {}),
      },
      include: { comboItems: true },
    });
    auditFromReq(req, "PRODUCT_CREATE", "Product", product.id, { name: product.name });
    res.status(201).json({ product });
  } catch (e) {
    next(e);
  }
});

router.patch("/products/:id", async (req, res, next) => {
  try {
    const existing = await prisma.product.findFirst({
      where: { id: req.params.id, restaurantId: req.tenantId },
    });
    if (!existing) return res.status(404).json({ error: "Product not found" });
    const { comboItems, ...data } = productSchema.partial().parse(req.body);
    if (data.availableFrom !== undefined)
      data.availableFrom = data.availableFrom ? new Date(data.availableFrom) : null;
    if (data.availableUntil !== undefined)
      data.availableUntil = data.availableUntil ? new Date(data.availableUntil) : null;
    // Replacing combo contents: delete then recreate within a transaction.
    const product = await prisma.$transaction(async (tx) => {
      if (comboItems) {
        await tx.comboItem.deleteMany({ where: { comboId: existing.id } });
        if (comboItems.length)
          await tx.comboItem.createMany({
            data: comboItems.map((c) => ({ comboId: existing.id, itemName: c.itemName, productId: c.productId || null, quantity: c.quantity })),
          });
      }
      return tx.product.update({
        where: { id: existing.id },
        data,
        include: { comboItems: true },
      });
    });
    auditFromReq(req, "PRODUCT_UPDATE", "Product", product.id, Object.keys(data));
    res.json({ product });
  } catch (e) {
    next(e);
  }
});

router.delete(
  "/products/:id",
  roleRequired("RESTAURANT_OWNER", "RESTAURANT_ADMIN"),
  async (req, res, next) => {
    try {
      const deleted = await prisma.product.deleteMany({
        where: { id: req.params.id, restaurantId: req.tenantId },
      });
      if (!deleted.count)
        return res.status(404).json({ error: "Product not found" });
      res.json({ ok: true });
    } catch (e) {
      next(e);
    }
  },
);

// Variants / extras
router.post("/products/:id/variants", async (req, res, next) => {
  try {
    const data = z
      .object({
        name: z.string().min(1),
        extraPrice: z.coerce.number().nonnegative(),
      })
      .parse(req.body);
    const p = await prisma.product.findFirst({
      where: { id: req.params.id, restaurantId: req.tenantId },
    });
    if (!p) return res.status(404).json({ error: "Product not found" });
    res
      .status(201)
      .json({
        variant: await prisma.productVariant.create({
          data: { ...data, productId: p.id },
        }),
      });
  } catch (e) {
    next(e);
  }
});

router.post("/products/:id/extras", async (req, res, next) => {
  try {
    const data = z
      .object({
        name: z.string().min(1),
        extraPrice: z.coerce.number().nonnegative(),
      })
      .parse(req.body);
    const p = await prisma.product.findFirst({
      where: { id: req.params.id, restaurantId: req.tenantId },
    });
    if (!p) return res.status(404).json({ error: "Product not found" });
    res
      .status(201)
      .json({
        extra: await prisma.productExtra.create({
          data: { ...data, productId: p.id },
        }),
      });
  } catch (e) {
    next(e);
  }
});

// ---------- Option groups (customization: crust, sauce, size, ice, sugar…) ----------
router.get("/products/:id/options", async (req, res, next) => {
  try {
    const p = await prisma.product.findFirst({
      where: { id: req.params.id, restaurantId: req.tenantId },
    });
    if (!p) return res.status(404).json({ error: "Product not found" });
    const groups = await prisma.productOptionGroup.findMany({
      where: { productId: p.id },
      orderBy: { sortOrder: "asc" },
      include: { options: { orderBy: { sortOrder: "asc" } } },
    });
    res.json({ groups });
  } catch (e) {
    next(e);
  }
});

router.put("/products/:id/options", async (req, res, next) => {
  try {
    const p = await prisma.product.findFirst({
      where: { id: req.params.id, restaurantId: req.tenantId },
    });
    if (!p) return res.status(404).json({ error: "Product not found" });
    const groups = z.array(optionGroupSchema).parse(req.body.groups || []);
    await prisma.$transaction(async (tx) => {
      await tx.productOptionGroup.deleteMany({ where: { productId: p.id } });
      for (let i = 0; i < groups.length; i++) {
        const g = groups[i];
        await tx.productOptionGroup.create({
          data: {
            productId: p.id,
            name: g.name,
            type: g.type,
            required: Boolean(g.required),
            maxSelect: g.maxSelect ?? null,
            sortOrder: g.sortOrder ?? i,
            options: {
              create: g.options.map((o, j) => ({
                name: o.name,
                extraPrice: o.extraPrice ?? 0,
                isDefault: Boolean(o.isDefault),
                isAvailable: o.isAvailable ?? true,
                sortOrder: o.sortOrder ?? j,
              })),
            },
          },
        });
      }
    });
    const saved = await prisma.productOptionGroup.findMany({
      where: { productId: p.id },
      orderBy: { sortOrder: "asc" },
      include: { options: { orderBy: { sortOrder: "asc" } } },
    });
    auditFromReq(req, "PRODUCT_OPTIONS_UPDATE", "Product", p.id, { groups: groups.length });
    res.json({ groups: saved });
  } catch (e) {
    next(e);
  }
});

// Full product detail for the admin editor (incl. options, combo items, collections).
router.get("/products/:id", async (req, res, next) => {
  try {
    const p = await prisma.product.findFirst({
      where: { id: req.params.id, restaurantId: req.tenantId },
      include: {
        category: true,
        variants: true,
        extras: true,
        comboItems: true,
        optionGroups: { orderBy: { sortOrder: "asc" }, include: { options: { orderBy: { sortOrder: "asc" } } } },
        collections: { select: { collectionId: true, collection: { select: { id: true, name: true } } } },
      },
    });
    if (!p) return res.status(404).json({ error: "Product not found" });
    res.json({ product: p });
  } catch (e) {
    next(e);
  }
});

// ---------- Collections ----------
router.get("/collections", async (req, res, next) => {
  try {
    const collections = await prisma.collection.findMany({
      where: { restaurantId: req.tenantId },
      orderBy: { displayOrder: "asc" },
      include: { _count: { select: { products: true } } },
    });
    res.json({ collections });
  } catch (e) {
    next(e);
  }
});

router.post("/collections", async (req, res, next) => {
  try {
    const data = collectionSchema.parse(req.body);
    const dup = await prisma.collection.findFirst({ where: { restaurantId: req.tenantId, slug: data.slug } });
    if (dup) return res.status(409).json({ error: "Collection slug already used" });
    const collection = await prisma.collection.create({ data: { ...data, restaurantId: req.tenantId } });
    auditFromReq(req, "COLLECTION_CREATE", "Collection", collection.id, { name: collection.name });
    res.status(201).json({ collection });
  } catch (e) {
    next(e);
  }
});

router.patch("/collections/:id", async (req, res, next) => {
  try {
    const existing = await prisma.collection.findFirst({ where: { id: req.params.id, restaurantId: req.tenantId } });
    if (!existing) return res.status(404).json({ error: "Collection not found" });
    const data = collectionSchema.partial().parse(req.body);
    const collection = await prisma.collection.update({ where: { id: existing.id }, data });
    res.json({ collection });
  } catch (e) {
    next(e);
  }
});

router.delete("/collections/:id", roleRequired("RESTAURANT_OWNER", "RESTAURANT_ADMIN"), async (req, res, next) => {
  try {
    const deleted = await prisma.collection.deleteMany({ where: { id: req.params.id, restaurantId: req.tenantId } });
    if (!deleted.count) return res.status(404).json({ error: "Collection not found" });
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});

router.get("/collections/:id", async (req, res, next) => {
  try {
    const collection = await prisma.collection.findFirst({
      where: { id: req.params.id, restaurantId: req.tenantId },
      include: { products: { orderBy: { sortOrder: "asc" }, include: { product: { select: { id: true, name: true, imageUrl: true, price: true, isAvailable: true } } } } },
    });
    if (!collection) return res.status(404).json({ error: "Collection not found" });
    res.json({ collection });
  } catch (e) {
    next(e);
  }
});

// Assign or remove products from a collection.
router.post("/collections/:id/products", async (req, res, next) => {
  try {
    const collection = await prisma.collection.findFirst({ where: { id: req.params.id, restaurantId: req.tenantId } });
    if (!collection) return res.status(404).json({ error: "Collection not found" });
    const { productIds } = z.object({ productIds: z.array(z.string().uuid()).min(1).max(500) }).parse(req.body);
    const owned = await prisma.product.findMany({
      where: { id: { in: productIds }, restaurantId: req.tenantId },
      select: { id: true },
    });
    await prisma.productCollection.createMany({
      data: owned.map((p) => ({ collectionId: collection.id, productId: p.id })),
      skipDuplicates: true,
    });
    res.json({ ok: true, added: owned.length });
  } catch (e) {
    next(e);
  }
});

router.delete("/collections/:id/products/:productId", async (req, res, next) => {
  try {
    const collection = await prisma.collection.findFirst({ where: { id: req.params.id, restaurantId: req.tenantId } });
    if (!collection) return res.status(404).json({ error: "Collection not found" });
    await prisma.productCollection.deleteMany({
      where: { collectionId: collection.id, productId: req.params.productId },
    });
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});
router.get("/categories", async (req, res, next) => {
  try {
    res.json({
      categories: await prisma.category.findMany({
        where: { restaurantId: req.tenantId },
        orderBy: [{ displayOrder: "asc" }, { name: "asc" }],
        include: { _count: { select: { products: true } } },
      }),
    });
  } catch (e) {
    next(e);
  }
});

router.post("/categories", async (req, res, next) => {
  try {
    const data = categorySchema.parse(req.body);
    res
      .status(201)
      .json({
        category: await prisma.category.create({
          data: { ...data, restaurantId: req.tenantId },
        }),
      });
  } catch (e) {
    next(e);
  }
});

router.patch("/categories/:id", async (req, res, next) => {
  try {
    const existing = await prisma.category.findFirst({
      where: { id: req.params.id, restaurantId: req.tenantId },
    });
    if (!existing) return res.status(404).json({ error: "Category not found" });
    res.json({
      category: await prisma.category.update({
        where: { id: existing.id },
        data: categorySchema.partial().parse(req.body),
      }),
    });
  } catch (e) {
    next(e);
  }
});

router.delete(
  "/categories/:id",
  roleRequired("RESTAURANT_OWNER", "RESTAURANT_ADMIN"),
  async (req, res, next) => {
    try {
      const deleted = await prisma.category.deleteMany({
        where: { id: req.params.id, restaurantId: req.tenantId },
      });
      if (!deleted.count)
        return res.status(404).json({ error: "Category not found" });
      res.json({ ok: true });
    } catch (e) {
      next(e);
    }
  },
);

// ---------- Orders ----------
router.get("/orders", async (req, res, next) => {
  try {
    const { status, search, page = "1", pageSize = "20" } = req.query;
    const where = { restaurantId: req.tenantId };
    if (status) where.status = status;
    if (search)
      where.OR = [
        { orderNumber: { contains: search, mode: "insensitive" } },
        { deliveryAddress: { contains: search, mode: "insensitive" } },
      ];
    const skip = (Number(page) - 1) * Number(pageSize);
    const [orders, total] = await Promise.all([
      prisma.order.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip,
        take: Number(pageSize),
        include: {
          items: true,
          customer: {
            include: {
              user: { select: { name: true, phone: true, email: true } },
            },
          },
          payments: { orderBy: { createdAt: "desc" }, take: 1 },
        },
      }),
      prisma.order.count({ where }),
    ]);
    res.json({ orders, total, pages: Math.ceil(total / Number(pageSize)) });
  } catch (e) {
    next(e);
  }
});

router.get("/orders/:id", async (req, res, next) => {
  try {
    const order = await prisma.order.findFirst({
      where: { id: req.params.id, restaurantId: req.tenantId },
      include: {
        items: true,
        customer: {
          include: { user: { select: { name: true, phone: true } } },
        },
        payments: true,
        statusHistory: true,
        deliveryAssignments: {
          include: { staff: { include: { user: { select: { name: true } } } } },
        },
      },
    });
    if (!order) return res.status(404).json({ error: "Order not found" });
    res.json({ order });
  } catch (e) {
    next(e);
  }
});

router.patch("/orders/:id/status", async (req, res, next) => {
  try {
    const { status } = statusSchema.parse(req.body);
    const order = await prisma.order.findFirst({
      where: { id: req.params.id, restaurantId: req.tenantId },
    });
    if (!order) return res.status(404).json({ error: "Order not found" });
    const updated = await prisma.$transaction(async (tx) => {
      const u = await tx.order.update({
        where: { id: order.id },
        data: { status },
        include: { restaurant: true, items: true },
      });
      await tx.orderStatusHistory.create({
        data: { orderId: order.id, status, changedBy: req.user.id },
      });
      // Cash on delivery: mark paid on delivery
      if (
        status === "DELIVERED" &&
        order.paymentMethod === "CASH_ON_DELIVERY" &&
        order.paymentStatus !== "PAID"
      ) {
        await tx.order.update({
          where: { id: order.id },
          data: { paymentStatus: "PAID" },
        });
        await tx.payment.updateMany({
          where: { orderId: order.id },
          data: { status: "PAID", paidAt: new Date() },
        });
      }
      return u;
    });
    if (status === "CONFIRMED" && order.status !== "CONFIRMED") {
      await addStatusHistory(
        order.id,
        status,
        req.user.id,
        "Confirmed by staff",
      );
      deductSafe(updated).catch((e) =>
        console.error("Inventory deduction failed:", e.message),
      );
    }
    emitOrderUpdate(updated);
    io.to(`kitchen:${req.tenantId}`).emit("kitchen:update", updated);
    auditFromReq(req, "ORDER_STATUS", "Order", order.id, { from: order.status, to: status });
    res.json({ order: updated });
  } catch (e) {
    next(e);
  }
});

async function deductSafe(order) {
  const { deductInventory } = await import("../services/order.service.js");
  await deductInventory(order.id, order.restaurantId);
}

// Refund (COD paid or admin-recorded)
router.post(
  "/orders/:id/refund",
  roleRequired("RESTAURANT_OWNER", "RESTAURANT_ADMIN", "CASHIER"),
  async (req, res, next) => {
    try {
      const order = await prisma.order.findFirst({
        where: { id: req.params.id, restaurantId: req.tenantId },
        include: { payments: true },
      });
      if (!order) return res.status(404).json({ error: "Order not found" });
      const payment = order.payments.find((p) => p.status === "PAID");
      if (!payment)
        return res.status(409).json({ error: "No paid payment to refund" });
      const amount = toNum(req.body?.amount || order.totalAmount);
      await prisma.$transaction([
        prisma.refund.create({
          data: {
            paymentId: payment.id,
            amount,
            reason: req.body?.reason || "Admin refund",
            processedBy: req.user.id,
          },
        }),
        prisma.payment.update({
          where: { id: payment.id },
          data: { status: "REFUNDED" },
        }),
        prisma.order.update({
          where: { id: order.id },
          data: { paymentStatus: "REFUNDED" },
        }),
      ]);
      res.json({ ok: true });
    } catch (e) {
      next(e);
    }
  },
);

// ---------- Customers ----------
router.get("/customers", async (req, res, next) => {
  try {
    const { search } = req.query;
    const where = search
      ? {
          user: {
            OR: [
              { name: { contains: search, mode: "insensitive" } },
              { email: { contains: search, mode: "insensitive" } },
            ],
          },
        }
      : {};
    const customers = await prisma.customer.findMany({
      where,
      include: {
        user: {
          select: { name: true, email: true, phone: true, createdAt: true },
        },
        orders: { where: { restaurantId: req.tenantId } },
      },
    });
    res.json({
      customers: customers.map((c) => ({
        id: c.id,
        user: c.user,
        orderCount: c.orders.length,
        totalSpent: round2(
          c.orders.reduce((s, o) => s + toNum(o.totalAmount), 0),
        ),
      })),
    });
  } catch (e) {
    next(e);
  }
});

// ---------- Coupons ----------
router.get("/coupons", async (req, res, next) => {
  try {
    res.json({
      coupons: await prisma.coupon.findMany({
        where: { restaurantId: req.tenantId },
        orderBy: { createdAt: "desc" },
      }),
    });
  } catch (e) {
    next(e);
  }
});
router.post("/coupons", async (req, res, next) => {
  try {
    const data = couponSchema.parse(req.body);
    res
      .status(201)
      .json({
        coupon: await prisma.coupon.create({
          data: { ...data, restaurantId: req.tenantId },
        }),
      });
  } catch (e) {
    next(e);
  }
});
router.patch("/coupons/:id", async (req, res, next) => {
  try {
    const existing = await prisma.coupon.findFirst({
      where: { id: req.params.id, restaurantId: req.tenantId },
    });
    if (!existing) return res.status(404).json({ error: "Coupon not found" });
    res.json({
      coupon: await prisma.coupon.update({
        where: { id: existing.id },
        data: couponSchema.partial().parse(req.body),
      }),
    });
  } catch (e) {
    next(e);
  }
});
router.delete("/coupons/:id", async (req, res, next) => {
  try {
    const deleted = await prisma.coupon.deleteMany({
      where: { id: req.params.id, restaurantId: req.tenantId },
    });
    if (!deleted.count)
      return res.status(404).json({ error: "Coupon not found" });
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});

// ---------- Inventory ----------
router.get("/inventory", async (req, res, next) => {
  try {
    const ingredients = await prisma.ingredient.findMany({
      where: { restaurantId: req.tenantId },
      orderBy: { name: "asc" },
    });
    res.json({
      ingredients,
      lowStock: ingredients.filter(
        (i) => toNum(i.stockQuantity) <= toNum(i.lowStockThreshold),
      ),
    });
  } catch (e) {
    next(e);
  }
});

router.post("/inventory", async (req, res, next) => {
  try {
    const data = z
      .object({
        name: z.string().min(1),
        unit: z.string().default("kg"),
        stockQuantity: z.coerce.number().nonnegative(),
        lowStockThreshold: z.coerce.number().nonnegative().optional(),
      })
      .parse(req.body);
    res
      .status(201)
      .json({
        ingredient: await prisma.ingredient.create({
          data: { ...data, restaurantId: req.tenantId },
        }),
      });
  } catch (e) {
    next(e);
  }
});

router.post("/inventory/:id/adjust", async (req, res, next) => {
  try {
    const { type, quantity, reason } = z
      .object({
        type: z.enum(["RESTOCK", "ADJUST", "WASTE"]),
        quantity: z.coerce.number().positive(),
        reason: z.string().min(1),
      })
      .parse(req.body);
    const ing = await prisma.ingredient.findFirst({
      where: { id: req.params.id, restaurantId: req.tenantId },
    });
    if (!ing) return res.status(404).json({ error: "Ingredient not found" });
    const delta = type === "RESTOCK" ? quantity : -quantity;
    const result = await prisma.$transaction(async (tx) => {
      const updatedCount = await tx.ingredient.updateMany({
        where: { id: ing.id, restaurantId: req.tenantId, ...(delta < 0 ? { stockQuantity: { gte: quantity } } : {}) },
        data: { stockQuantity: { increment: delta } },
        
      });
      if (!updatedCount.count) throw Object.assign(new Error("Adjustment would make stock negative"), { status: 409 });
      await tx.inventoryMovement.create({ data: { ingredientId: ing.id, type, quantity, reason, performedBy: req.user.id } });
      return tx.ingredient.findUnique({ where: { id: ing.id } });
    });
    res.json({ ingredient: result });
  } catch (e) {
    next(e);
  }
});

router.get("/inventory/movements", async (req, res, next) => {
  try {
    const ingIds = (
      await prisma.ingredient.findMany({
        where: { restaurantId: req.tenantId },
        select: { id: true },
      })
    ).map((i) => i.id);
    const movements = await prisma.inventoryMovement.findMany({
      where: { ingredientId: { in: ingIds } },
      orderBy: { createdAt: "desc" },
      take: 100,
      include: { ingredient: { select: { name: true, unit: true } } },
    });
    res.json({ movements });
  } catch (e) {
    next(e);
  }
});

// Recipe link product ↔ ingredient
router.post("/products/:id/ingredients", async (req, res, next) => {
  try {
    const data = z
      .object({
        ingredientId: z.string().uuid(),
        quantityPerUnit: z.coerce.number().positive(),
      })
      .parse(req.body);
    const p = await prisma.product.findFirst({
      where: { id: req.params.id, restaurantId: req.tenantId },
    });
    if (!p) return res.status(404).json({ error: "Product not found" });
    const ing = await prisma.ingredient.findFirst({
      where: { id: data.ingredientId, restaurantId: req.tenantId },
    });
    if (!ing) return res.status(404).json({ error: "Ingredient not found" });
    const link = await prisma.productIngredient.upsert({
      where: {
        productId_ingredientId: { productId: p.id, ingredientId: ing.id },
      },
      create: {
        productId: p.id,
        ingredientId: ing.id,
        quantityPerUnit: data.quantityPerUnit,
      },
      update: { quantityPerUnit: data.quantityPerUnit },
    });
    res.json({ link });
  } catch (e) {
    // unique constraint name may differ; fallback create
    next(e);
  }
});

// ---------- Staff ----------
router.get("/staff", async (req, res, next) => {
  try {
    res.json({
      staff: await prisma.staff.findMany({
        where: { restaurantId: req.tenantId },
        include: {
          user: { select: { name: true, email: true, isActive: true } },
        },
      }),
    });
  } catch (e) {
    next(e);
  }
});

router.post(
  "/staff",
  roleRequired("RESTAURANT_OWNER", "RESTAURANT_ADMIN"),
  async (req, res, next) => {
    try {
      const data = z
        .object({
          name: z.string().min(2),
          email: z.string().email(),
          phone: z.string().optional(),
          role: z.enum([
            "RESTAURANT_ADMIN",
            "CASHIER",
            "KITCHEN_STAFF",
            "DELIVERY_STAFF",
          ]),
          password: z.string().min(8),
        })
        .parse(req.body);
      const exists = await prisma.user.findUnique({
        where: { email: data.email },
      });
      if (exists)
        return res.status(409).json({ error: "Email already in use" });
      const user = await prisma.user.create({
        data: {
          name: data.name,
          email: data.email,
          phone: data.phone,
          role: data.role,
          restaurantId: req.tenantId,
          passwordHash: await bcrypt.hash(data.password, 12),
        },
      });
      const staff = await prisma.staff.create({
        data: {
          restaurantId: req.tenantId,
          staffUserId: user.id,
          role: data.role,
          phone: data.phone,
        },
      });
      res
        .status(201)
        .json({
          staff: { ...staff, user: { name: user.name, email: user.email } },
        });
    } catch (e) {
      next(e);
    }
  },
);

// ---------- Delivery ----------
router.get("/delivery/staff", async (req, res, next) => {
  try {
    res.json({
      staff: await prisma.staff.findMany({
        where: {
          restaurantId: req.tenantId,
          role: "DELIVERY_STAFF",
          isActive: true,
        },
        include: { user: { select: { name: true, phone: true } } },
      }),
    });
  } catch (e) {
    next(e);
  }
});

router.post("/orders/:id/assign", async (req, res, next) => {
  try {
    const { staffId } = z
      .object({ staffId: z.string().uuid() })
      .parse(req.body);
    const staff = await prisma.staff.findFirst({
      where: { id: staffId, restaurantId: req.tenantId },
    });
    if (!staff)
      return res.status(404).json({ error: "Delivery staff not found" });
    const order = await prisma.order.findFirst({
      where: { id: req.params.id, restaurantId: req.tenantId },
    });
    if (!order) return res.status(404).json({ error: "Order not found" });
    const [assignment] = await prisma.$transaction([
      prisma.deliveryAssignment.upsert({
        where: { orderId: order.id },
        create: { orderId: order.id, staffId: staff.id },
        update: { staffId: staff.id, status: "ASSIGNED" },
      }),
      prisma.order.update({
        where: { id: order.id },
        data: { assignedDeliveryStaffId: staff.id, status: "OUT_FOR_DELIVERY" },
      }),
      prisma.orderStatusHistory.create({
        data: {
          orderId: order.id,
          status: "OUT_FOR_DELIVERY",
          changedBy: req.user.id,
          note: "Assigned to delivery",
        },
      }),
    ]);
    const updated = await prisma.order.findUnique({
      where: { id: order.id },
      include: { items: true },
    });
    emitOrderUpdate(updated);
    io.to(`delivery:${req.tenantId}`).emit("delivery:new", {
      orderId: order.id,
      assignmentId: assignment.id,
    });
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});

// ---------- Restaurant settings ----------
router.get("/settings", async (req, res, next) => {
  try {
    const settings = await prisma.restaurant.findUnique({
      where: { id: req.tenantId },
      include: { settings: true },
    });
    res.json({ restaurant: settings });
  } catch (e) {
    next(e);
  }
});

router.patch(
  "/settings",
  roleRequired("RESTAURANT_OWNER", "RESTAURANT_ADMIN"),
  async (req, res, next) => {
    try {
      const data = z
        .object({
          name: z.string().min(2).optional(),
          logoUrl: z.string().url().optional().nullable(),
          description: z.string().optional().nullable(),
          primaryColor: z.string().optional(),
          secondaryColor: z.string().optional(),
          deliveryFee: z.coerce.number().nonnegative().optional(),
          minOrderAmount: z.coerce.number().nonnegative().optional(),
          pickupAvailable: z.boolean().optional(),
          deliveryAvailable: z.boolean().optional(),
          phone: z.string().optional(),
          email: z.string().email().optional(),
          address: z.string().optional(),
          socialLinks: z.record(z.string()).optional(),
          businessHours: z.record(z.any()).optional(),
          isOrderingOpen: z.boolean().optional(),
          timezone: z.string().max(64).optional(),
          heroImages: z.array(z.string()).optional(),
          receiptNumberPrefix: z.string().max(10).optional(),
          taxNumber: z.string().max(40).optional().nullable(),
          defaultTheme: z.enum(["dark", "light"]).optional(),
        })
        .parse(req.body);
      const { settings: settingsBody, ...rest } = {
        settings: req.body.settings,
        ...data,
      };
      const restaurant = await prisma.restaurant.update({
        where: { id: req.tenantId },
        data: rest,
      });
      if (req.body.settings) {
        const s = z
          .object({
            receiptFooter: z.string().optional(),
            taxRate: z.coerce.number().optional(),
            prepTimeMinutes: z.coerce.number().int().optional(),
            serviceChargeRate: z.coerce.number().optional(),
          })
          .parse(req.body.settings);
        await prisma.restaurantSettings.upsert({
          where: { restaurantId: req.tenantId },
          create: { restaurantId: req.tenantId, ...s },
          update: s,
        });
      }
      res.json({ restaurant });
    } catch (e) {
      next(e);
    }
  },
);

// Delivery zones
router.get("/zones", async (req, res, next) => {
  try {
    res.json({
      zones: await prisma.deliveryZone.findMany({
        where: { restaurantId: req.tenantId },
      }),
    });
  } catch (e) {
    next(e);
  }
});
router.post("/zones", async (req, res, next) => {
  try {
    const data = z
      .object({
        name: z.string().min(1),
        fee: z.coerce.number().nonnegative(),
        minOrderAmount: z.coerce.number().nonnegative().optional(),
        estimatedMinutes: z.coerce.number().int().optional(),
      })
      .parse(req.body);
    res
      .status(201)
      .json({
        zone: await prisma.deliveryZone.create({
          data: { ...data, restaurantId: req.tenantId },
        }),
      });
  } catch (e) {
    next(e);
  }
});

// Reviews moderation
router.get("/reviews", async (req, res, next) => {
  try {
    res.json({
      reviews: await prisma.review.findMany({
        where: { restaurantId: req.tenantId },
        include: {
          user: { select: { name: true } },
          product: { select: { name: true } },
        },
        orderBy: { createdAt: "desc" },
      }),
    });
  } catch (e) {
    next(e);
  }
});
router.patch(
  "/reviews/:id/moderate",
  roleRequired("RESTAURANT_OWNER", "RESTAURANT_ADMIN"),
  async (req, res, next) => {
    try {
      const { isApproved } = z
        .object({ isApproved: z.boolean() })
        .parse(req.body);
      const updated = await prisma.review.updateMany({
        where: { id: req.params.id, restaurantId: req.tenantId },
        data: { isApproved },
      });
      if (!updated.count)
        return res.status(404).json({ error: "Review not found" });
      res.json({ ok: true });
    } catch (e) {
      next(e);
    }
  },
);

export default router;
