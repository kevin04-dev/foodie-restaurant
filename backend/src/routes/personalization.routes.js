// Customer personalization: favourites (wishlist), recently viewed products and
// simple personalized recommendations (favourite categories + past orders).
// Everything is scoped to the authenticated user — customers can only ever read
// and mutate their own lists.
import { Router } from "express";
import { z } from "zod";
import { prisma } from "../config/db.js";
import { authRequired } from "../middleware/auth.js";

const router = Router();
router.use(authRequired);

const PRODUCT_INCLUDE = {
  category: true,
  variants: true,
  extras: true,
  optionGroups: {
    orderBy: { sortOrder: "asc" },
    include: { options: { orderBy: { sortOrder: "asc" } } },
  },
};



async function withRatings(products) {
  if (!products.length) return [];
  const avg = await prisma.review.groupBy({
    by: ["productId"],
    where: { productId: { in: products.map((p) => p.id) }, isApproved: true },
    _avg: { rating: true },
  });
  const ratings = Object.fromEntries(
    avg.map((a) => [a.productId, a._avg.rating || 0]),
  );
  return products.map((p) => ({ ...p, rating: ratings[p.id] || 0 }));
}

// ---------- Favourites ----------
router.get("/favorites", async (req, res, next) => {
  try {
    const favs = await prisma.favorite.findMany({
      where: { userId: req.user.id },
      orderBy: { createdAt: "desc" },
      include: {
        product: { include: PRODUCT_INCLUDE },
      },
    });
    const products = await withRatings(
      favs.map((f) => f.product).filter(Boolean),
    );
    res.json({ favorites: products, productIds: favs.map((f) => f.productId) });
  } catch (e) {
    next(e);
  }
});

router.post("/favorites/:productId", async (req, res, next) => {
  try {
    const product = await prisma.product.findUnique({
      where: { id: req.params.productId },
    });
    if (!product) return res.status(404).json({ error: "Product not found" });
    const existing = await prisma.favorite.findUnique({
      where: {
        userId_productId: { userId: req.user.id, productId: product.id },
      },
    });
    if (existing) {
      await prisma.favorite.delete({ where: { id: existing.id } });
      return res.json({ favorited: false });
    }
    await prisma.favorite.create({
      data: {
        userId: req.user.id,
        productId: product.id,
        restaurantId: product.restaurantId,
      },
    });
    res.status(201).json({ favorited: true });
  } catch (e) {
    next(e);
  }
});

// ---------- Recently viewed ----------
router.get("/recently-viewed", async (req, res, next) => {
  try {
    const rows = await prisma.recentlyViewed.findMany({
      where: { userId: req.user.id },
      orderBy: { viewedAt: "desc" },
      take: 12,
      include: { product: { include: PRODUCT_INCLUDE } },
    });
    const products = await withRatings(
      rows.map((r) => r.product).filter((p) => p && p.isAvailable),
    );
    res.json({ products });
  } catch (e) {
    next(e);
  }
});

router.post("/recently-viewed/:productId", async (req, res, next) => {
  try {
    const product = await prisma.product.findUnique({
      where: { id: req.params.productId },
    });
    if (!product) return res.status(404).json({ error: "Product not found" });
    await prisma.recentlyViewed.upsert({
      where: {
        userId_productId: { userId: req.user.id, productId: product.id },
      },
      create: {
        userId: req.user.id,
        productId: product.id,
        restaurantId: product.restaurantId,
      },
      update: { viewedAt: new Date() },
    });
    // Keep at most 20 rows per user.
    const rows = await prisma.recentlyViewed.findMany({
      where: { userId: req.user.id },
      orderBy: { viewedAt: "desc" },
      skip: 20,
      select: { id: true },
    });
    if (rows.length)
      await prisma.recentlyViewed.deleteMany({
        where: { id: { in: rows.map((r) => r.id) } },
      });
    res.status(201).json({ ok: true });
  } catch (e) {
    next(e);
  }
});

// ---------- Personalized recommendations ----------
// Derived purely from the customer's own data: favourite product categories,
// products ordered before (not already favourited), and current best sellers.
router.get("/recommendations", async (req, res, next) => {
  try {
    const customer = await prisma.customer.findUnique({
      where: { userId: req.user.id },
    });
    if (!customer) return res.json({ products: [] });

    const [favs, pastItems] = await Promise.all([
      prisma.favorite.findMany({
        where: { userId: req.user.id },
        include: { product: { select: { categoryId: true } } },
        take: 20,
      }),
      prisma.orderItem.findMany({
        where: { order: { customerId: customer.id } },
        select: { productId: true },
        orderBy: { id: "desc" },
        take: 100,
      }),
    ]);

    const catIds = [
      ...new Set(favs.map((f) => f.product?.categoryId).filter(Boolean)),
    ];
    const seen = new Set(pastItems.map((i) => i.productId));
    const favIds = new Set(favs.map((f) => f.productId));

    // Same categories as favourites/past orders, excluding already-seen items.
    let products = [];
    if (catIds.length) {
      products = await prisma.product.findMany({
        where: {
          categoryId: { in: catIds },
          isAvailable: true,
          id: { notIn: [...seen, ...favIds] },
        },
        include: PRODUCT_INCLUDE,
        orderBy: { isBestSeller: "desc" },
        take: 8,
      });
    }
    // Top-up with recent best sellers if not enough.
    if (products.length < 4) {
      const extra = await prisma.product.findMany({
        where: {
          isAvailable: true,
          isBestSeller: true,
          id: { notIn: products.map((p) => p.id) },
        },
        include: PRODUCT_INCLUDE,
        take: 8 - products.length,
      });
      products = [...products, ...extra];
    }
    res.json({ products: await withRatings(products) });
  } catch (e) {
    next(e);
  }
});

// ---------- Reorder ----------
// POST /api/personalization/reorder  { orderId } → adds that order's items back
// into the cart (customizations preserved where products are still available).
router.post("/reorder", async (req, res, next) => {
  try {
    const { orderId } = z
      .object({ orderId: z.string().min(1) })
      .parse(req.body);
    const customer = await prisma.customer.findUnique({
      where: { userId: req.user.id },
    });
    const order = await prisma.order.findFirst({
      where: { id: orderId, customerId: customer?.id },
      include: { items: true },
    });
    if (!order) return res.status(404).json({ error: "Order not found" });

    const cart = await prisma.cart.upsert({
      where: { userId: req.user.id },
      update: {},
      create: { userId: req.user.id },
    });
    const targetRestaurant = order.restaurantId;
    if (
      cart?.restaurantId &&
      cart.restaurantId !== targetRestaurant
    ) {
      const count = await prisma.cartItem.count({ where: { cartId: cart.id } });
      if (count > 0)
        return res
          .status(409)
          .json({
            error:
              "Your cart contains items from another restaurant. Clear it first.",
          });
    }

    const added = [];
    const skipped = [];
    for (const item of order.items) {
      const product = await prisma.product.findFirst({
        where: { id: item.productId, isAvailable: true },
      });
      if (!product) {
        skipped.push(item.productName);
        continue;
      }
      await prisma.cartItem.create({
        data: {
          cartId: cart.id,
          productId: product.id,
          quantity: item.quantity,
          variantId: null,
          extraIds: (item.extrasDetail || []).map((e) => e.id).filter(Boolean),
          notes: item.notes || null,
          removedIngredients: item.removedIngredients || [],
          optionIds: [],
        },
      });
      added.push(item.productName);
    }
    if (cart.restaurantId !== targetRestaurant)
      await prisma.cart.update({
        where: { id: cart.id },
        data: { restaurantId: targetRestaurant },
      });
    res.json({ added, skipped });
  } catch (e) {
    next(e);
  }
});

export default router;
