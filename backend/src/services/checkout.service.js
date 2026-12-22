// Shared server-side order pricing + creation. Both the customer storefront
// checkout and the POS (walk-in) use this so totals are always computed from
// the database — never trusted from the client.
import { prisma } from "../config/db.js";
import { toNum, round2 } from "../utils/money.js";
import { resolveCoupon } from "./order.service.js";
import {
  getProgram,
  redemptionQuote,
  redeemPoints,
  settleReferralForFirstOrder,
} from "./loyalty.service.js";
import { isOpenNow } from "./hours.service.js";

export function unitPriceFor(product, variant) {
  const base = variant
    ? toNum(product.price) + toNum(variant.extraPrice)
    : toNum(product.discountedPrice ?? product.price);
  return round2(base);
}

export function orderNumber(prefix = "FP") {
  return `${prefix}-${Date.now().toString(36).toUpperCase()}${Math.floor(Math.random() * 90 + 10)}`;
}

export function transactionRef(prefix = "TXN") {
  return `${prefix}-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
}

// Price a set of requested line items against the DB. Throws { status } on any
// validation failure (unavailable product, bad variant, insufficient stock).
export async function priceLineItems(restaurantId, requested) {
  const lineItems = [];
  let subtotal = 0;
  for (const item of requested) {
    const product = await prisma.product.findFirst({
      where: { id: item.productId, restaurantId, isAvailable: true },
    });
    if (!product)
      throw Object.assign(new Error("Product unavailable"), { status: 409 });

    const variant = item.variantId
      ? await prisma.productVariant.findFirst({
          where: {
            id: item.variantId,
            productId: product.id,
            isAvailable: true,
          },
        })
      : null;
    if (item.variantId && !variant)
      throw Object.assign(new Error(`Invalid variant for ${product.name}`), {
        status: 400,
      });

    const extras = item.extraIds?.length
      ? await prisma.productExtra.findMany({
          where: {
            id: { in: item.extraIds },
            productId: product.id,
            isAvailable: true,
          },
        })
      : [];
    if (item.extraIds?.length && extras.length !== new Set(item.extraIds).size)
      throw Object.assign(new Error(`Invalid extras for ${product.name}`), {
        status: 400,
      });

    // Grouped customization options (crust, sauce, ice, sugar...). Every chosen
    // option must belong to this product and be available; SELECT groups must
    // have exactly one choice.
    const optionIds = [...new Set(item.optionIds || [])];
    const chosenOptions = optionIds.length
      ? await prisma.productOption.findMany({
          where: {
            id: { in: optionIds },
            isAvailable: true,
            group: { productId: product.id },
          },
          include: { group: { select: { id: true, name: true, required: true, maxSelect: true, type: true } } },
        })
      : [];
    if (chosenOptions.length !== optionIds.length)
      throw Object.assign(new Error(`Invalid customization option for ${product.name}`), { status: 400 });

    const groups = await prisma.productOptionGroup.findMany({
      where: { productId: product.id },
      include: { options: { where: { isAvailable: true } } },
    });

    // Quick-add path: the cart may hold a line with no explicit options. Fill
    // required SELECT groups with their default (or first) option so a simple
    // "Add" still produces a valid, priced order. Explicit selections are still
    // validated strictly below.
    let effectiveOptionIds = optionIds;
    if (effectiveOptionIds.length === 0 && groups.some((g) => g.required && g.type === "SELECT")) {
      const defaults = groups
        .filter((g) => g.required && g.type === "SELECT")
        .map((g) => g.options.find((o) => o.isDefault) || g.options[0])
        .filter(Boolean);
      effectiveOptionIds = defaults.map((o) => o.id);
    }
    const effectiveOptions =
      effectiveOptionIds === optionIds
        ? chosenOptions
        : await prisma.productOption.findMany({
            where: { id: { in: effectiveOptionIds }, isAvailable: true, group: { productId: product.id } },
            include: { group: { select: { id: true, name: true } } },
          });

    for (const g of groups) {
      const picked = effectiveOptions.filter((o) => o.groupId === g.id);
      if (g.required && g.type === "SELECT" && picked.length !== 1)
        throw Object.assign(new Error(`Please choose ${g.name} for ${product.name}`), { status: 400 });
      if (g.maxSelect && picked.length > g.maxSelect)
        throw Object.assign(new Error(`Too many ${g.name} selections for ${product.name}`), { status: 400 });
    }

    // Removed ingredients are limited to the product's declared removable set.
    const removable = product.removableIngredients || [];
    const removed = (item.removedIngredients || []).filter((r) =>
      removable.includes(r),
    );

    if (product.trackStock && product.stockQuantity < item.quantity)
      throw Object.assign(new Error(`Insufficient stock for ${product.name}`), {
        status: 409,
      });

    const optionPrice = effectiveOptions.reduce((s, o) => s + toNum(o.extraPrice), 0);
    const unitPrice = round2(
      unitPriceFor(product, variant) +
        extras.reduce((s, e) => s + toNum(e.extraPrice), 0) +
        optionPrice,
    );
    const quantity = Number(item.quantity);
    const lineTotal = round2(unitPrice * quantity);
    subtotal += lineTotal;
    // Combo snapshot: what the bundle contains, captured at order time.
    let comboItemsSnapshot = null;
    if (product.isCombo) {
      const ci = await prisma.comboItem.findMany({ where: { comboId: product.id } });
      comboItemsSnapshot = ci.map((c) => ({ name: c.itemName, quantity: c.quantity }));
    }
    lineItems.push({
      productId: product.id,
      productName: product.name,
      variantName: variant?.name || null,
      extrasNames: [...extras.map((e) => e.name), ...effectiveOptions.map((o) => o.name)],
      extrasDetail: extras.map((e) => ({
        name: e.name,
        price: toNum(e.extraPrice),
      })),
      selectedOptions: effectiveOptions.map((o) => ({
        group: o.group?.name,
        option: o.name,
        price: toNum(o.extraPrice),
      })),
      comboDetail: comboItemsSnapshot,
      removedIngredients: removed,
      notes: item.notes || null,
      unitPrice,
      quantity,
      lineTotal,
    });
  }
  return { lineItems, subtotal: round2(subtotal) };
}

// Full create-order flow used by checkout. `opts` selects order type/table/etc.
export async function createOrder({
  restaurantId,
  items,
  deliveryZoneId,
  paymentMethod,
  couponCode,
  deliveryAddress,
  deliveryInstructions,
  notes,
  phone,
  customerId = null,
  userId = null,
  orderType = "DELIVERY",
  tableId = null,
  branchId = null,
  redeemLoyaltyPoints = 0,
  posSessionId = null,
  cashierUserId = null,
  source = "STOREFRONT",
}) {
  if (!items?.length)
    throw Object.assign(new Error("No items in order"), { status: 400 });

  const restaurant = await prisma.restaurant.findUnique({
    where: { id: restaurantId },
    include: { settings: true },
  });
  if (!restaurant || restaurant.isSuspended)
    throw Object.assign(new Error("Restaurant unavailable"), { status: 404 });

  // Opening hours / temporary closure: block takeaway + delivery orders placed
  // online while the restaurant is closed (dine-in table orders still allowed).
  if (orderType !== "DINE_IN") {
    const state = isOpenNow(restaurant);
    if (!state.open)
      throw Object.assign(
        new Error(state.reason || "The restaurant is currently closed"),
        { status: 409 },
      );
  }

  const { lineItems, subtotal } = await priceLineItems(restaurantId, items);

  const coupon = await resolveCoupon(
    restaurantId,
    couponCode || null,
    subtotal,
  );
  if (coupon.error)
    throw Object.assign(new Error(coupon.error), { status: 400 });

  // Delivery fee only applies to delivery orders.
  let deliveryFee = 0;
  let zone = null;
  if (orderType === "DELIVERY") {
    zone = deliveryZoneId
      ? await prisma.deliveryZone.findFirst({
          where: { id: deliveryZoneId, restaurantId, isActive: true },
        })
      : null;
    if (deliveryZoneId && !zone)
      throw Object.assign(new Error("Invalid delivery zone"), { status: 400 });
    if (restaurant.deliveryAvailable !== false)
      deliveryFee = zone ? toNum(zone.fee) : toNum(restaurant.deliveryFee);
    if (subtotal < toNum(restaurant.minOrderAmount))
      throw Object.assign(
        new Error(`Minimum order amount is ${restaurant.minOrderAmount}`),
        { status: 400 },
      );
  }

  // Loyalty redemption (customer checkout only). Discount cannot exceed subtotal.
  let loyaltyDiscount = 0;
  let loyaltyPointsRedeemed = 0;
  const program = await getProgram(restaurantId);
  if (customerId && redeemLoyaltyPoints > 0 && program.isActive) {
    const maxValue = round2(subtotal + deliveryFee - coupon.discount);
    const quote = await redemptionQuote(
      restaurantId,
      Number(redeemLoyaltyPoints),
    );
    loyaltyDiscount = round2(Math.min(quote.value, maxValue));
    loyaltyPointsRedeemed = Number(redeemLoyaltyPoints);
  }

  const totalAmount = round2(
    subtotal + deliveryFee - coupon.discount - loyaltyDiscount,
  );
  const orderTypePrefix =
    orderType === "DINE_IN" ? "DI" : source === "POS" ? "POS" : "FP";

  const created = await prisma.$transaction(async (tx) => {
    const order = await tx.order.create({
      data: {
        orderNumber: orderNumber(orderTypePrefix),
        transactionRef: transactionRef(),
        restaurantId,
        customerId,
        branchId,
        orderType,
        tableId,
        posSessionId,
        cashierUserId,
        paymentMethod,
        subtotal,
        deliveryFee,
        estimatedDeliveryMinutes:
          zone?.estimatedMinutes || restaurant.settings?.prepTimeMinutes || 40,
        discountAmount: coupon.discount,
        loyaltyDiscount,
        loyaltyPointsRedeemed,
        totalAmount,
        couponCode: coupon.coupon?.code || null,
        deliveryAddress: deliveryAddress || "Dine-in",
        deliveryInstructions: deliveryInstructions || null,
        notes: notes || null,
        items: { create: lineItems.map((li) => ({ ...li })) },
      },
    });
    if (coupon.coupon) {
      // Atomic usage enforcement. The pre-check in resolveCoupon is only advisory:
      // two concurrent checkouts could both pass it and exceed maxUses. This
      // conditional UPDATE succeeds only if the coupon is still under its limit
      // and still active, so a racing request rolls back instead of overspending
      // the coupon.
      const claimed = await tx.$executeRaw`
        UPDATE "Coupon"
        SET "usedCount" = "usedCount" + 1
        WHERE id = ${coupon.coupon.id}
          AND "isActive" = true
          AND ("maxUses" IS NULL OR "usedCount" < "maxUses")`;
      if (!claimed) {
        throw Object.assign(
          new Error("Coupon usage limit reached — please remove the code and try again"),
          { status: 409 },
        );
      }
    }

    // Walk-in / dine-in are confirmed immediately; delivery waits for payment
    // (MPESA) or COD auto-confirmation.
    const autoConfirm =
      orderType !== "DELIVERY" ||
      paymentMethod === "CASH_ON_DELIVERY" ||
      paymentMethod === "CASH";
    await tx.orderStatusHistory.create({
      data: {
        orderId: order.id,
        status: "PENDING",
        changedBy: userId,
        note: "Order placed",
      },
    });
    if (autoConfirm) {
      await tx.order.update({
        where: { id: order.id },
        data: { status: "CONFIRMED" },
      });
      await tx.orderStatusHistory.create({
        data: {
          orderId: order.id,
          status: "CONFIRMED",
          changedBy: userId,
          note:
            autoConfirm && paymentMethod !== "MPESA"
              ? "Auto confirmed"
              : "Dine-in confirmed",
        },
      });
    }

    await tx.payment.create({
      data: {
        orderId: order.id,
        method: paymentMethod,
        // POS cash/cash-on-delivery are collected at the counter immediately.
        status: paymentMethod === "CASH" ? "PAID" : "PENDING",
        amount: totalAmount,
        paidAt: paymentMethod === "CASH" ? new Date() : null,
      },
    });

    if (customerId && loyaltyPointsRedeemed > 0) {
      await redeemPoints(tx, {
        restaurantId,
        customerId,
        points: loyaltyPointsRedeemed,
        orderId: order.id,
      });
      await tx.order.update({
        where: { id: order.id },
        data: { loyaltyDiscount },
      });
    }

    if (tableId) {
      await tx.restaurantTable.update({
        where: { id: tableId },
        data: { status: "OCCUPIED" },
      });
    }

    return order;
  });

  // Dine-in/table orders join the kitchen queue immediately, so deduction begins
  // when the kitchen starts (mirrors delivery flow).
  if (customerId) settleReferralForFirstOrder(created).catch(() => {});

  return {
    orderId: created.id,
    orderNumber: created.orderNumber,
    totalAmount,
    subtotal,
    deliveryFee,
    discountAmount: coupon.discount,
    loyaltyDiscount,
    loyaltyPointsRedeemed,
    paymentMethod,
    orderType,
  };
}
