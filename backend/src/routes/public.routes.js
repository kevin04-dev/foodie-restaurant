import { Router } from "express";
import { z } from "zod";
import { prisma } from "../config/db.js";
import { getStatus } from "../services/hours.service.js";

const router = Router();

// Tenant store bootstrap: everything the storefront needs for one restaurant
router.get("/restaurants", async (_req, res, next) => {
  try {
    const restaurants = await prisma.restaurant.findMany({
      where: { isSuspended: false },
      select: {
        id: true,
        name: true,
        slug: true,
        logoUrl: true,
        description: true,
        primaryColor: true,
      },
    });
    res.json({ restaurants });
  } catch (e) {
    next(e);
  }
});

router.get("/store/:slug", async (req, res, next) => {
  try {
    const restaurant = await prisma.restaurant.findUnique({
      where: { slug: req.params.slug },
      include: { settings: true },
    });
    if (!restaurant || restaurant.isSuspended)
      return res.status(404).json({ error: "Restaurant not found" });
    // Open/closed + ordering availability, evaluated in the restaurant's own
    // timezone from its configured business hours.
    const hoursStatus = await getStatus(restaurant.id);
    res.json({ restaurant, hours: hoursStatus });
  } catch (e) {
    next(e);
  }
});

// Delivery zones with fees, shown at checkout for zone-based delivery pricing.
router.get("/store/:slug/zones", async (req, res, next) => {
  try {
    const restaurant = await prisma.restaurant.findUnique({
      where: { slug: req.params.slug },
      select: { id: true },
    });
    if (!restaurant) return res.status(404).json({ error: "Restaurant not found" });
    const zones = await prisma.deliveryZone.findMany({
      where: { restaurantId: restaurant.id, isActive: true },
      orderBy: { fee: "asc" },
    });
    res.json({ zones });
  } catch (e) {
    next(e);
  }
});

// Live opening-hours status (open/closed + reason + next opening).
router.get("/store/:slug/hours", async (req, res, next) => {
  try {
    const restaurant = await prisma.restaurant.findUnique({
      where: { slug: req.params.slug },
    });
    if (!restaurant || restaurant.isSuspended)
      return res.status(404).json({ error: "Restaurant not found" });
    res.json({ hours: await getStatus(restaurant.id) });
  } catch (e) {
    next(e);
  }
});

router.get("/store/:slug/categories", async (req, res, next) => {
  try {
    const restaurant = await prisma.restaurant.findUnique({
      where: { slug: req.params.slug },
      select: { id: true },
    });
    if (!restaurant)
      return res.status(404).json({ error: "Restaurant not found" });
    const categories = await prisma.category.findMany({
      where: { restaurantId: restaurant.id, isActive: true },
      orderBy: [{ displayOrder: "asc" }, { name: "asc" }],
    });
    res.json({ categories });
  } catch (e) {
    next(e);
  }
});

// Products with search / filter / sort / pagination
router.get("/store/:slug/products", async (req, res, next) => {
  try {
    const restaurant = await prisma.restaurant.findUnique({
      where: { slug: req.params.slug },
      select: { id: true },
    });
    if (!restaurant)
      return res.status(404).json({ error: "Restaurant not found" });
    const {
      categoryId,
      search,
      minPrice,
      maxPrice,
      sort = "name",
      page = "1",
      pageSize = "12",
      featured,
      meal,
      discounted,
      bestSeller,
      combo,
      collection,
      spiceLevel,
      dietary,
      ingredients,
    } = req.query;
    const where = { restaurantId: restaurant.id, isAvailable: true };
    // Availability scheduling: hide products whose window has not started or has
    // ended. Null bounds mean always available.
    const now = new Date();
    where.OR = [
      { availableFrom: null, availableUntil: null },
      { availableFrom: { lte: now }, availableUntil: null },
      { availableFrom: null, availableUntil: { gte: now } },
      { availableFrom: { lte: now }, availableUntil: { gte: now } },
    ];
    if (categoryId) where.categoryId = categoryId;
    // Accept a category NAME too (storefront links use ?category=Burgers).
    if (req.query.category) where.category = { name: req.query.category };
    if (featured === "true") where.isFeatured = true;
    if (bestSeller === "true") where.isBestSeller = true;
    if (combo === "true") where.isCombo = true;
    if (spiceLevel) where.spiceLevel = spiceLevel;
    if (collection) {
      where.collections = { some: { collection: { slug: collection, restaurantId: restaurant.id } } };
    }
    // "Special Offers" -> only dishes that actually carry a discounted price.
    if (discounted === "true") where.discountedPrice = { not: null };
    // Breakfast / Lunch / Dinner are a time-of-day slice of the same catalogue.
    // Each maps to the categories that belong to that part of the day.
    const MEAL_CATEGORIES = {
      breakfast: ["Breakfast", "Coffee and Tea", "Drinks", "Desserts"],
      lunch: ["Burgers", "Pizza", "Kenyan Traditional Foods", "Fast Food", "Chinese Cuisine", "Indian Cuisine", "Drinks"],
      dinner: ["Pizza", "Indian Cuisine", "African Cuisine", "Chicken Dishes", "Seafood", "Pasta", "Desserts"],
    };
    if (meal && MEAL_CATEGORIES[meal]) {
      where.category = { name: { in: MEAL_CATEGORIES[meal] } };
    }
    if (search) {
      where.AND = [
        {
          OR: [
            { name: { contains: search, mode: "insensitive" } },
            { description: { contains: search, mode: "insensitive" } },
            { ingredientsList: { contains: search, mode: "insensitive" } },
          ],
        },
      ];
    }
    // Ingredient-level search ("chicken", "garlic"…) over the admin-curated
    // ingredients list and removable ingredients.
    if (ingredients) {
      where.OR = [
        { ingredientsList: { contains: ingredients, mode: "insensitive" } },
        { removableIngredients: { has: ingredients } },
        { name: { contains: ingredients, mode: "insensitive" } },
      ];
    }
    // Dietary preference filter (VEGETARIAN, VEGAN, HALAL, GLUTEN_FREE…).
    if (dietary) {
      const tags = String(dietary).split(",").map((t) => t.trim()).filter(Boolean);
      if (tags.length) where.dietaryTags = { hasSome: tags };
    }
    if (minPrice || maxPrice)
      where.price = {
        ...(minPrice ? { gte: Number(minPrice) } : {}),
        ...(maxPrice ? { lte: Number(maxPrice) } : {}),
      };

    const orderBy =
      sort === "price_asc"
        ? { price: "asc" }
        : sort === "price_desc"
          ? { price: "desc" }
          : sort === "newest"
            ? { createdAt: "desc" }
            : sort === "popular"
              ? [{ isBestSeller: "desc" }, { isFeatured: "desc" }]
              : { name: "asc" };
    const skip = (Number(page) - 1) * Number(pageSize);
    const findManyArgs = {
      where,
      orderBy,
      skip,
      take: Number(pageSize),
      include: {
        category: true,
        variants: true,
        extras: true,
        comboItems: true,
        optionGroups: { orderBy: { sortOrder: "asc" }, include: { options: { orderBy: { sortOrder: "asc" } } } },
        _count: { select: { reviews: true } },
      },
    };
    // Rating sort ranks by the real approved-review average across the whole
    // catalogue (SQL), then slices the requested page.
    if (sort === "rating") {
      const ranked = await prisma.$queryRaw`
        SELECT p.id FROM "Product" p
        LEFT JOIN "Review" r ON r."productId" = p.id AND r."isApproved" = true
        WHERE p."restaurantId" = ${restaurant.id} AND p."isAvailable" = true
        GROUP BY p.id
        ORDER BY COALESCE(AVG(r.rating), 0) DESC, p.name ASC
        LIMIT ${Number(pageSize)} OFFSET ${skip}`;
      const ids = ranked.map((r) => r.id);
      if (!ids.length)
        return res.json({ products: [], total: 0, page: Number(page), pages: 0 });
      const rows = await prisma.product.findMany({
        where: { id: { in: ids } },
        include: findManyArgs.include,
      });
      const byId = Object.fromEntries(rows.map((r) => [r.id, r]));
      const ordered = ids.map((id) => byId[id]).filter(Boolean);
      return res.json({
        products: serializeProducts(ordered, await ratingMap(ids)),
        total: await prisma.product.count({ where }),
        page: Number(page),
        pages: Math.ceil((await prisma.product.count({ where })) / Number(pageSize)),
      });
    }
    const [products, total] = await Promise.all([
      prisma.product.findMany(findManyArgs),
      prisma.product.count({ where }),
    ]);
    return res.json({
      products: serializeProducts(products, await ratingMap(products.map((p) => p.id))),
      total,
      page: Number(page),
      pages: Math.ceil(total / Number(pageSize)),
    });
  } catch (e) {
    next(e);
  }
});

async function ratingMap(ids) {
  if (!ids.length) return {};
  const avg = await prisma.review.groupBy({
    by: ["productId"],
    where: { productId: { in: ids }, isApproved: true },
    _avg: { rating: true },
  });
  return Object.fromEntries(avg.map((a) => [a.productId, a._avg.rating || 0]));
}

function serializeProducts(products, ratings) {
  return products.map((p) => ({
    ...p,
    rating: ratings[p.id] || 0,
    reviewsCount: p._count?.reviews ?? 0,
    _count: undefined,
  }));
}

// Instant search suggestions for the navbar / menu quick-search.
router.get("/store/:slug/search-suggestions", async (req, res, next) => {
  try {
    const q = String(req.query.q || "").trim();
    if (q.length < 2) return res.json({ suggestions: [] });
    const restaurant = await prisma.restaurant.findUnique({
      where: { slug: req.params.slug },
      select: { id: true },
    });
    if (!restaurant) return res.json({ suggestions: [] });
    const [products, categories] = await Promise.all([
      prisma.product.findMany({
        where: {
          restaurantId: restaurant.id,
          isAvailable: true,
          OR: [
            { name: { contains: q, mode: "insensitive" } },
            { ingredientsList: { contains: q, mode: "insensitive" } },
          ],
        },
        select: { id: true, name: true, imageUrl: true, price: true, discountedPrice: true },
        take: 6,
        orderBy: { isBestSeller: "desc" },
      }),
      prisma.category.findMany({
        where: {
          restaurantId: restaurant.id,
          isActive: true,
          name: { contains: q, mode: "insensitive" },
        },
        select: { id: true, name: true, imageUrl: true },
        take: 3,
      }),
    ]);
    res.json({
      suggestions: [
        ...categories.map((c) => ({ type: "category", id: c.id, name: c.name, imageUrl: c.imageUrl })),
        ...products.map((p) => ({
          type: "product",
          id: p.id,
          name: p.name,
          imageUrl: p.imageUrl,
          price: p.discountedPrice ?? p.price,
        })),
      ],
    });
  } catch (e) {
    next(e);
  }
});

router.get("/store/:slug/products/:id", async (req, res, next) => {
  try {
    const restaurant = await prisma.restaurant.findUnique({
      where: { slug: req.params.slug },
      select: { id: true },
    });
    const product = await prisma.product.findFirst({
      where: { id: req.params.id, restaurantId: restaurant?.id },
      include: {
        variants: true,
        extras: true,
        category: true,
        comboItems: true,
        optionGroups: { orderBy: { sortOrder: "asc" }, include: { options: { orderBy: { sortOrder: "asc" } } } },
        collections: { include: { collection: { select: { name: true, slug: true } } } },
        reviews: {
          where: { isApproved: true },
          include: { user: { select: { name: true } } },
          take: 20,
        },
      },
    });
    if (!product) return res.status(404).json({ error: "Product not found" });
    res.json({ product });
  } catch (e) {
    next(e);
  }
});

// Active offers / coupons publicly visible banner data
router.get("/store/:slug/offers", async (req, res, next) => {
  try {
    const restaurant = await prisma.restaurant.findUnique({
      where: { slug: req.params.slug },
      select: { id: true },
    });
    const offers = await prisma.coupon.findMany({
      where: {
        restaurantId: restaurant.id,
        isActive: true,
        OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
      },
      select: {
        code: true,
        discountType: true,
        discountValue: true,
        minOrderAmount: true,
        expiresAt: true,
      },
    });
    const discounted = await prisma.product.findMany({
      where: {
        restaurantId: restaurant.id,
        isAvailable: true,
        discountedPrice: { not: null },
      },
      take: 6,
      orderBy: { createdAt: "desc" },
    });

    // Classify the real promotions so the nav dropdown can deep-link to a
    // filtered view. Nothing is invented: buckets are derived from coupon data
    // (percentage/fixed, expiring within 7 days, minimum-order combos) and from
    // products that actually have a discounted price.
    const soon = Date.now() + 7 * 86400_000;
    const buckets = {
      all: offers.length,
      percentage: offers.filter((o) => o.discountType === "PERCENTAGE"),
      fixed: offers.filter((o) => o.discountType === "FIXED"),
      limitedTime: offers.filter(
        (o) => o.expiresAt && new Date(o.expiresAt).getTime() <= soon,
      ),
      combo: offers.filter((o) => Number(o.minOrderAmount || 0) > 0),
    };
    res.json({ offers, discounted, buckets });
  } catch (e) {
    next(e);
  }
});

// Public curated collections with their available products. Powers the Home
// page sections (Best Sellers, New Arrivals, Kenyan Favorites, etc.).
router.get("/store/:slug/collections", async (req, res, next) => {
  try {
    const restaurant = await prisma.restaurant.findUnique({
      where: { slug: req.params.slug },
      select: { id: true },
    });
    if (!restaurant) return res.status(404).json({ error: "Restaurant not found" });
    const now = new Date();
    const collections = await prisma.collection.findMany({
      where: { restaurantId: restaurant.id, isActive: true },
      orderBy: { displayOrder: "asc" },
      include: {
        products: {
          orderBy: { sortOrder: "asc" },
          include: {
            product: {
              include: {
                variants: true,
                extras: true,
                comboItems: true,
                optionGroups: { orderBy: { sortOrder: "asc" }, include: { options: { orderBy: { sortOrder: "asc" } } } },
                _count: { select: { reviews: true } },
              },
            },
          },
        },
      },
    });
    // Attach real average ratings for the products shown.
    const productIds = collections.flatMap((c) => c.products.map((p) => p.product.id));
    const avg = productIds.length
      ? await prisma.review.groupBy({
          by: ["productId"],
          where: { productId: { in: productIds }, isApproved: true },
          _avg: { rating: true },
        })
      : [];
    const ratings = Object.fromEntries(avg.map((a) => [a.productId, a._avg.rating || 0]));
    res.json({
      collections: collections.map((c) => ({
        id: c.id,
        slug: c.slug,
        name: c.name,
        description: c.description,
        imageUrl: c.imageUrl,
        accent: c.accent,
        products: c.products
          .map(({ product }) => product)
          .filter(
            (p) =>
              p.isAvailable &&
              (!p.availableFrom || new Date(p.availableFrom) <= now) &&
              (!p.availableUntil || new Date(p.availableUntil) >= now),
          )
          .map((p) => ({ ...p, rating: ratings[p.id] || 0, reviewsCount: p._count.reviews, _count: undefined })),
      })),
    });
  } catch (e) {
    next(e);
  }
});

// Customer support / contact form. Validated, persisted per restaurant, and
// deliberately does not leak whether the destination mailbox exists.
router.post("/contact", async (req, res, next) => {
  try {
    const data = z
      .object({
        name: z.string().trim().min(2).max(100),
        email: z.string().trim().toLowerCase().email(),
        subject: z.string().trim().max(160).optional().nullable(),
        message: z.string().trim().min(5).max(2000),
        slug: z.string().trim().min(1).optional(),
        source: z.enum(["contact", "support", "feedback"]).optional(),
      })
      .parse(req.body);
    const restaurant = await prisma.restaurant.findUnique({
      where: { slug: data.slug || process.env.ACTIVE_STORE_SLUG || "foodie-kitchen" },
      select: { id: true },
    });
    if (!restaurant)
      return res.status(404).json({ error: "Restaurant not found" });
    await prisma.contactMessage.create({
      data: {
        restaurantId: restaurant.id,
        name: data.name,
        email: data.email,
        subject: data.subject || null,
        message: data.message,
        source: data.source || "contact",
      },
    });
    res.status(201).json({ ok: true });
  } catch (e) {
    next(e);
  }
});

// Approved reviews for the storefront. Used by the Feedback & Reviews page.
router.get("/reviews", async (req, res, next) => {
  try {
    const restaurant = await prisma.restaurant.findUnique({
      where: { slug: req.query.slug || process.env.ACTIVE_STORE_SLUG || "foodie-kitchen" },
      select: { id: true },
    });
    if (!restaurant)
      return res.status(404).json({ error: "Restaurant not found" });
    const reviews = await prisma.review.findMany({
      where: { restaurantId: restaurant.id, isApproved: true },
      include: {
        user: { select: { name: true } },
        product: {
          select: { id: true, name: true, imageUrl: true, category: { select: { name: true } } },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    });
    const total = reviews.length;
    const average = total
      ? reviews.reduce((s, r) => s + r.rating, 0) / total
      : 0;
    // Real distribution so the page can show a genuine 5★→1★ breakdown.
    const distribution = [5, 4, 3, 2, 1].map((star) => ({
      star,
      count: reviews.filter((r) => r.rating === star).length,
    }));
    res.json({
      reviews: reviews.map((r) => ({
        id: r.id,
        rating: r.rating,
        comment: r.comment,
        createdAt: r.createdAt,
        customerName: r.user?.name || "Customer",
        productName: r.product?.name || null,
        productId: r.product?.id || null,
        productImage: r.product?.imageUrl || null,
        category: r.product?.category?.name || null,
      })),
      total,
      average: Number(average.toFixed(2)),
      distribution,
    });
  } catch (e) {
    next(e);
  }
});

// Dine-in QR landing: resolve a table token to its restaurant + branch + label.
// Public (no auth) — the token itself is the capability. Never leaks other tables.
router.get("/tables/:token", async (req, res, next) => {
  try {
    const table = await prisma.restaurantTable.findUnique({
      where: { qrToken: req.params.token },
      include: {
        restaurant: {
          select: {
            id: true,
            name: true,
            slug: true,
            logoUrl: true,
            primaryColor: true,
            currency: true,
            isSuspended: true,
          },
        },
        branch: { select: { id: true, name: true, address: true } },
      },
    });
    if (!table || table.status === "INACTIVE" || table.restaurant.isSuspended)
      return res.status(404).json({ error: "Table not found" });
    if (table.status === "RESERVED")
      return res.status(409).json({ error: "This table is reserved" });
    res.json({
      table: { label: table.label, seats: table.seats, id: table.id },
      branch: table.branch,
      restaurant: table.restaurant,
    });
  } catch (e) {
    next(e);
  }
});

// Public live order tracking. Requires the unguessable order id (a capability
// URL shared with the customer); returns only non-sensitive status data.
router.get("/orders/:id/track", async (req, res, next) => {
  try {
    const order = await prisma.order.findUnique({
      where: { id: req.params.id },
      select: {
        id: true,
        orderNumber: true,
        status: true,
        paymentStatus: true,
        paymentMethod: true,
        orderType: true,
        totalAmount: true,
        estimatedDeliveryMinutes: true,
        createdAt: true,
        updatedAt: true,
        restaurant: { select: { name: true, slug: true, phone: true, currency: true, logoUrl: true } },
        table: { select: { label: true } },
        items: { select: { productName: true, quantity: true, variantName: true } },
        statusHistory: {
          select: { status: true, note: true, createdAt: true },
          orderBy: { createdAt: "asc" },
        },
        deliveryAssignments: {
          select: {
            status: true,
            assignedAt: true,
            staff: { select: { user: { select: { name: true, phone: true } } } },
          },
          take: 1,
        },
      },
    });
    if (!order) return res.status(404).json({ error: "Order not found" });
    res.json({ order });
  } catch (e) {
    next(e);
  }
});

export default router;
