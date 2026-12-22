import { Router } from "express";
import { prisma } from "../config/db.js";
import { authRequired } from "../middleware/auth.js";
import { reviewSchema } from "../validators/schemas.js";

const router = Router();
router.use(authRequired);

// Products the signed-in customer has actually received and may therefore review.
// This is what powers the "write a review" picker: it returns only dishes from
// that customer's own DELIVERED orders, with any existing review attached so the
// UI can show "Reviewed" instead of offering a duplicate.
router.get("/reviewable", async (req, res, next) => {
  try {
    const customer = await prisma.customer.findUnique({
      where: { userId: req.user.id },
    });
    if (!customer) return res.json({ products: [] });

    const items = await prisma.orderItem.findMany({
      where: {
        order: { customerId: customer.id, status: "DELIVERED" },
      },
      select: {
        productId: true,
        productName: true,
        orderId: true,
        order: { select: { orderNumber: true, createdAt: true } },
        product: {
          select: {
            id: true,
            name: true,
            imageUrl: true,
            restaurantId: true,
            category: { select: { name: true } },
          },
        },
      },
      orderBy: { order: { createdAt: "desc" } },
    });

    // Collapse repeat purchases of the same dish into one reviewable entry.
    const mine = await prisma.review.findMany({
      where: { userId: req.user.id },
      select: {
        id: true,
        productId: true,
        rating: true,
        comment: true,
        isApproved: true,
      },
    });
    const reviewed = new Map(mine.map((r) => [r.productId, r]));

    const byProduct = new Map();
    for (const it of items) {
      if (!it.product) continue;
      if (byProduct.has(it.productId)) continue;
      byProduct.set(it.productId, {
        productId: it.productId,
        name: it.product?.name || it.productName,
        imageUrl: it.product?.imageUrl || null,
        category: it.product?.category?.name || null,
        restaurantId: it.product?.restaurantId || null,
        orderId: it.orderId,
        orderNumber: it.order?.orderNumber || null,
        deliveredAt: it.order?.createdAt || null,
        review: reviewed.get(it.productId) || null,
      });
    }
    res.json({ products: [...byProduct.values()] });
  } catch (e) {
    next(e);
  }
});

// Everything the customer has written, newest first.
router.get("/mine", async (req, res, next) => {
  try {
    res.json({
      reviews: await prisma.review.findMany({
        where: { userId: req.user.id },
        include: {
          product: { select: { id: true, name: true, imageUrl: true } },
        },
        orderBy: { createdAt: "desc" },
      }),
    });
  } catch (e) {
    next(e);
  }
});

router.post("/", async (req, res, next) => {
  try {
    const data = reviewSchema.parse(req.body);
    const product = await prisma.product.findFirst({
      where: { id: data.productId, restaurantId: data.restaurantId },
    });
    if (!product) return res.status(404).json({ error: "Product not found" });
    // Must have a delivered order containing the product (genuine review)
    const customer = await prisma.customer.findUnique({
      where: { userId: req.user.id },
    });
    const ordered =
      customer &&
      (await prisma.orderItem.findFirst({
        where: {
          productId: data.productId,
          order: { customerId: customer.id, status: "DELIVERED" },
        },
      }));
    if (!ordered)
      return res
        .status(403)
        .json({ error: "You can only review products you have received" });
    const dup = await prisma.review.findUnique({
      where: {
        productId_userId: { productId: data.productId, userId: req.user.id },
      },
    });
    if (dup)
      return res
        .status(409)
        .json({ error: "You already reviewed this product" });
    const review = await prisma.review.create({
      data: { ...data, userId: req.user.id },
    });
    res.status(201).json({ review });
  } catch (e) {
    next(e);
  }
});

router.patch("/:id", async (req, res, next) => {
  try {
    const rating = req.body?.rating ? Number(req.body.rating) : undefined;
    const comment = req.body?.comment;
    if (rating !== undefined && (rating < 1 || rating > 5))
      return res.status(400).json({ error: "Rating must be between 1 and 5" });
    const updated = await prisma.review.updateMany({
      where: { id: req.params.id, userId: req.user.id },
      data: {
        ...(rating ? { rating } : {}),
        ...(comment !== undefined ? { comment } : {}),
      },
    });
    if (!updated.count)
      return res.status(404).json({ error: "Review not found" });
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});

router.delete("/:id", async (req, res, next) => {
  try {
    const deleted = await prisma.review.deleteMany({
      where: { id: req.params.id, userId: req.user.id },
    });
    if (!deleted.count)
      return res.status(404).json({ error: "Review not found" });
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});

export default router;
