import { Router } from "express";
import { z } from "zod";
import { prisma } from "../config/db.js";
import { authRequired } from "../middleware/auth.js";

const router = Router();
router.use(authRequired);

const CART_INCLUDE = {
  items: {
    include: {
      product: {
        include: {
          variants: true,
          extras: true,
          optionGroups: { include: { options: true } },
        },
      },
    },
  },
};

// Resolve a cart line's selected options/extras into human names + a unit price
// so the client can show customizations and compute the true subtotal.
function enrichCart(cart) {
  if (!cart) return cart;
  const items = cart.items.map((it) => {
    const variant = it.variantId
      ? it.product.variants?.find((v) => v.id === it.variantId)
      : null;
    const extras = (it.extraIds || [])
      .map((id) => it.product.extras?.find((e) => e.id === id))
      .filter(Boolean)
      .map((e) => ({ id: e.id, name: e.name, price: Number(e.extraPrice) }));
    const allOptions = (it.product.optionGroups || []).flatMap((g) =>
      (g.options || []).map((o) => ({ id: o.id, name: o.name, price: Number(o.extraPrice), group: g.name, groupType: g.type })),
    );
    const options = (it.optionIds || [])
      .map((id) => allOptions.find((o) => o.id === id))
      .filter(Boolean);
    const basePrice = Number(it.product.discountedPrice ?? it.product.price);
    const unitPrice =
      (variant ? Number(it.product.price) + Number(variant.extraPrice) : basePrice) +
      extras.reduce((s, e) => s + e.price, 0) +
      options.reduce((s, o) => s + o.price, 0);
    return {
      ...it,
      variantName: variant?.name || null,
      selectedExtras: extras,
      selectedOptions: options,
      unitPrice,
      lineTotal: Math.round(unitPrice * it.quantity * 100) / 100,
    };
  });
  return { ...cart, items };
}

async function getCart(userId) {
  let cart = await prisma.cart.findUnique({
    where: { userId },
    include: CART_INCLUDE,
  });
  if (!cart)
    cart = await prisma.cart.create({
      data: { userId },
      include: CART_INCLUDE,
    });
  return enrichCart(cart);
}

router.get("/", async (req, res, next) => {
  try {
    res.json({ cart: await getCart(req.user.id) });
  } catch (e) {
    next(e);
  }
});

router.post("/items", async (req, res, next) => {
  try {
    const data = z
      .object({
        productId: z.string().uuid(),
        quantity: z.coerce.number().int().min(1).max(50),
        variantId: z.string().uuid().optional().nullable(),
        extraIds: z.array(z.string().uuid()).optional(),
        optionIds: z.array(z.string().uuid()).max(30).optional(),
        notes: z.string().max(200).optional().nullable(),
        removedIngredients: z.array(z.string().max(60)).max(30).optional(),
        tableToken: z.string().min(6).max(64).optional().nullable(),
      })
      .parse(req.body);

    const product = await prisma.product.findFirst({
      where: { id: data.productId, isAvailable: true, restaurant: { isSuspended: false } },
    });
    if (!product) return res.status(404).json({ error: "Product unavailable" });
    // Closed restaurant: only allow browsing; adding to cart is blocked.
    const { isOpenNow } = await import("../services/hours.service.js");
    const restaurant = await prisma.restaurant.findUnique({ where: { id: product.restaurantId } });
    const state = isOpenNow(restaurant);
    if (!state.open)
      return res.status(409).json({ error: state.reason || "Online ordering is currently closed" });
    if (data.variantId) {
      const variant = await prisma.productVariant.findFirst({ where: { id: data.variantId, productId: product.id, isAvailable: true } });
      if (!variant) return res.status(400).json({ error: "Invalid product variant" });
    }
    if (data.extraIds?.length) {
      const extras = await prisma.productExtra.findMany({ where: { id: { in: data.extraIds }, productId: product.id, isAvailable: true } });
      if (extras.length !== new Set(data.extraIds).size) return res.status(400).json({ error: "Invalid product extras" });
    }
    if (product.trackStock && product.stockQuantity < data.quantity)
      return res.status(409).json({ error: "Insufficient stock" });

    const cart = await getCart(req.user.id);
    // Cart is tenant-bound; never silently discard the customer's items.
    if (cart.restaurantId && cart.restaurantId !== product.restaurantId && cart.items.length > 0) {
      return res.status(409).json({ error: "Your cart contains items from another restaurant. Clear it before ordering here." });
    }
    if (cart.restaurantId !== product.restaurantId) {
      await prisma.cart.update({ where: { id: cart.id }, data: { restaurantId: product.restaurantId } });
    }
    // Bind the cart to a dine-in table when the order originates from a QR scan.
    if (data.tableToken) {
      const table = await prisma.restaurantTable.findFirst({
        where: { qrToken: data.tableToken, restaurantId: product.restaurantId, status: { not: "INACTIVE" } },
      });
      if (!table) return res.status(400).json({ error: "Invalid table QR code" });
      await prisma.cart.update({ where: { id: cart.id }, data: { tableToken: table.qrToken } });
    }

    const existing = await prisma.cartItem.findFirst({
      where: {
        cartId: cart.id,
        productId: product.id,
        variantId: data.variantId || null,
        notes: data.notes || null,
        extraIds: { equals: data.extraIds || [] },
        removedIngredients: { equals: data.removedIngredients || [] },
        optionIds: { equals: data.optionIds || [] },
      },
    });
    if (existing) {
      await prisma.cartItem.update({
        where: { id: existing.id },
        data: {
          quantity: existing.quantity + data.quantity,
          extraIds: data.extraIds || existing.extraIds,
        },
      });
    } else {
      await prisma.cartItem.create({
        data: {
          cartId: cart.id,
          productId: product.id,
          quantity: data.quantity,
          variantId: data.variantId || null,
          extraIds: data.extraIds || [],
          notes: data.notes || null,
          removedIngredients: data.removedIngredients || [],
          optionIds: data.optionIds || [],
        },
      });
    }
    res.status(201).json({ cart: await getCart(req.user.id) });
  } catch (e) {
    next(e);
  }
});

router.patch("/items/:id", async (req, res, next) => {
  try {
    const { quantity } = z
      .object({ quantity: z.coerce.number().int().min(0).max(50) })
      .parse(req.body);
    const cart = await getCart(req.user.id);
    const item = await prisma.cartItem.findFirst({ where: { id: req.params.id, cartId: cart.id }, include: { product: true } });
    if (!item) return res.status(404).json({ error: "Cart item not found" });
    if (quantity > 0 && item.product.trackStock && item.product.stockQuantity < quantity) return res.status(409).json({ error: "Insufficient stock" });
    if (quantity === 0) {
      await prisma.cartItem.deleteMany({
        where: { id: req.params.id, cartId: cart.id },
      });
    } else {
      await prisma.cartItem.updateMany({
        where: { id: req.params.id, cartId: cart.id },
        data: { quantity },
      });
    }
    res.json({ cart: await getCart(req.user.id) });
  } catch (e) {
    next(e);
  }
});

router.delete("/items/:id", async (req, res, next) => {
  try {
    const cart = await getCart(req.user.id);
    await prisma.cartItem.deleteMany({
      where: { id: req.params.id, cartId: cart.id },
    });
    res.json({ cart: await getCart(req.user.id) });
  } catch (e) {
    next(e);
  }
});

router.delete("/", async (req, res, next) => {
  try {
    const cart = await getCart(req.user.id);
    await prisma.cartItem.deleteMany({ where: { cartId: cart.id } });
    await prisma.cart.update({
      where: { id: cart.id },
      data: { restaurantId: null, couponCode: null, tableToken: null },
    });
    res.json({ cart: await getCart(req.user.id) });
  } catch (e) {
    next(e);
  }
});

// Validate/preview coupon against cart contents (server computes totals)
router.post("/coupon", async (req, res, next) => {
  try {
    const { code } = z.object({ code: z.string().min(1) }).parse(req.body);
    const cart = await getCart(req.user.id);
    if (!cart.restaurantId || cart.items.length === 0)
      return res.status(400).json({ error: "Cart is empty" });
    const { resolveCoupon } = await import("../services/order.service.js");
    const subtotal = cart.items.reduce(
      (s, i) =>
        s + Number(i.product.discountedPrice ?? i.product.price) * i.quantity,
      0,
    );
    const result = await resolveCoupon(cart.restaurantId, code, subtotal);
    if (result.error) return res.status(400).json({ error: result.error });
    await prisma.cart.update({
      where: { id: cart.id },
      data: { couponCode: code },
    });
    res.json({ discount: result.discount, subtotal });
  } catch (e) {
    next(e);
  }
});

export default router;
