// Demo-data seeder — IDEMPOTENT and INSERT-ONLY.
//
// This replaces the original seed.js, which ran 43 consecutive deleteMany() calls
// and could wipe every business table in one command. Nothing here deletes,
// truncates or resets anything. Re-running it is always safe.
//
// What it creates (only when missing):
//   * the demo restaurant tenant (slug from ACTIVE_STORE_SLUG / foodie-pro-grill)
//     with a main branch, QR tables, delivery zones and a settings row;
//   * demo staff/customer accounts (development credentials — never production);
//   * demo coupons, ingredients, subscription plans, loyalty programme, rewards;
//   * sample orders, payments, status history and reviews, so reports/charts are
//     populated on a fresh install.
//
// Every entity is matched on a stable natural key before creation. Existing rows
// are reported as `skipped` and left untouched — an owner's edits are never
// overwritten, and demo products are never re-created over real ones.
//
// Usage (from backend/):
//   node prisma/seed.js --dry-run
//   node prisma/seed.js
//   node prisma/seed.js --with-menu          # also run the menu seeder afterwards
//   node prisma/seed.js --with-orders        # include sample orders/reviews
//
// Refuses to run when NODE_ENV=production.
import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const prisma = new PrismaClient();
const __dirname = path.dirname(fileURLToPath(import.meta.url));

const argv = process.argv.slice(2);
const DRY = argv.includes("--dry-run");
const WITH_MENU = argv.includes("--with-menu");
const WITH_ORDERS = argv.includes("--with-orders");
// Default to the active storefront tenant so the seeder can never target a
// different restaurant by accident. Override with --slug or ACTIVE_STORE_SLUG.
const SLUG_ARG = argv.find((a) => a.startsWith("--slug="))?.split("=")[1];
const SLUG = SLUG_ARG || process.env.ACTIVE_STORE_SLUG || "foodie-kitchen";
const DEMO_PASSWORD = process.env.DEMO_SEED_PASSWORD || "Foodie@2026Secure";

const hash = (p) => bcrypt.hashSync(p, 10);
const newTableToken = () => crypto.randomBytes(16).toString("hex");
const IMG = (id) =>
  `https://images.unsplash.com/${id}?w=800&h=600&fit=crop&q=80&auto=format`;

const stats = { created: {}, skipped: {}, notes: [] };
const bump = (bucket, key, n = 1) => {
  bucket[key] = (bucket[key] || 0) + n;
};

async function ensureRestaurant() {
  const existing = await prisma.restaurant.findUnique({
    where: { slug: SLUG },
  });
  if (existing) {
    bump(stats.skipped, "restaurant");
    // Fill only genuinely missing contact/settings fields. Never overwrite.
    const patch = {};
    if (!existing.phone) patch.phone = "+254700000001";
    if (!existing.email) patch.email = "hello@foodiepro.example";
    if (!existing.address) patch.address = "Waiyaki Way, Westlands, Nairobi";
    if (!DRY && Object.keys(patch).length)
      await prisma.restaurant.update({
        where: { id: existing.id },
        data: patch,
      });
    return existing;
  }
  if (DRY) {
    bump(stats.created, "restaurant");
    return { id: "dry-restaurant", slug: SLUG, name: "Foodie Pro Grill" };
  }
  const created = await prisma.restaurant.create({
    data: {
      name: "Foodie Pro Grill",
      slug: SLUG,
      description:
        "Nairobi's premium grill house — burgers, pizza, biryani and more.",
      primaryColor: "#f97316",
      phone: "+254700000001",
      email: "hello@foodiepro.example",
      address: "Waiyaki Way, Westlands, Nairobi",
      deliveryFee: 150,
      minOrderAmount: 300,
      heroImages: [IMG("photo-1568901346375-23c9450c58cd")],
      isOrderingOpen: true,
      timezone: "Africa/Nairobi",
      businessHours: Object.fromEntries(
        ["mon", "tue", "wed", "thu"]
          .map((d) => [d, { open: "10:00", close: "22:00", closed: false }])
          .concat([
            ["fri", { open: "10:00", close: "23:00", closed: false }],
            ["sat", { open: "10:00", close: "23:00", closed: false }],
            ["sun", { open: "12:00", close: "21:00", closed: false }],
          ]),
      ),
      settings: {
        create: {
          receiptFooter: "Thank you for choosing Foodie Pro Grill!",
          prepTimeMinutes: 25,
        },
      },
    },
  });
  bump(stats.created, "restaurant");
  return created;
}

async function ensureBranch(restaurantId, name, code, extra = {}) {
  const existing = await prisma.branch.findUnique({
    where: { restaurantId_code: { restaurantId, code } },
  });
  if (existing) {
    bump(stats.skipped, "branch");
    return existing;
  }
  if (DRY) {
    bump(stats.created, "branch");
    return { id: `dry-branch-${code}` };
  }
  const created = await prisma.branch.create({
    data: { restaurantId, name, code, ...extra },
  });
  bump(stats.created, "branch");
  return created;
}

async function ensureTables(restaurantId, branchId, specs) {
  for (const [label, seats] of specs) {
    const existing = await prisma.restaurantTable.findFirst({
      where: { restaurantId, branchId, label },
    });
    if (existing) {
      bump(stats.skipped, "table");
      continue;
    }
    if (DRY) {
      bump(stats.created, "table");
      continue;
    }
    await prisma.restaurantTable.create({
      data: {
        restaurantId,
        branchId,
        label,
        seats,
        // Strong capability token: 16 random bytes, not a guessable label.
        qrToken: newTableToken(),
      },
    });
    bump(stats.created, "table");
  }
}

async function ensureUser({ name, email, phone, role, restaurantId = null }) {
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    bump(stats.skipped, "user");
    return existing;
  }
  if (DRY) {
    bump(stats.created, "user");
    return { id: `dry-user-${email}`, email, role };
  }
  const created = await prisma.user.create({
    data: {
      name,
      email,
      phone,
      role,
      restaurantId,
      passwordHash: hash(DEMO_PASSWORD),
    },
  });
  bump(stats.created, "user");
  return created;
}

async function ensureCustomer(userId) {
  const existing = await prisma.customer.findUnique({ where: { userId } });
  if (existing) {
    bump(stats.skipped, "customer");
    return existing;
  }
  if (DRY) {
    bump(stats.created, "customer");
    return { id: `dry-customer-${userId}` };
  }
  const created = await prisma.customer.create({ data: { userId } });
  bump(stats.created, "customer");
  return created;
}

async function ensureStaff(restaurantId, userId, role, phone) {
  const existing = await prisma.staff.findUnique({
    where: { staffUserId: userId },
  });
  if (existing) {
    bump(stats.skipped, "staff");
    return existing;
  }
  if (DRY) {
    bump(stats.created, "staff");
    return { id: `dry-staff-${userId}` };
  }
  const created = await prisma.staff.create({
    data: { restaurantId, staffUserId: userId, role, phone },
  });
  bump(stats.created, "staff");
  return created;
}

async function ensureCoupon(restaurantId, data) {
  const existing = await prisma.coupon.findUnique({
    where: { restaurantId_code: { restaurantId, code: data.code } },
  });
  if (existing) {
    bump(stats.skipped, "coupon");
    return existing;
  }
  if (DRY) {
    bump(stats.created, "coupon");
    return { id: `dry-coupon-${data.code}` };
  }
  const created = await prisma.coupon.create({
    data: { restaurantId, ...data },
  });
  bump(stats.created, "coupon");
  return created;
}

async function ensureZone(restaurantId, data) {
  const existing = await prisma.deliveryZone.findFirst({
    where: { restaurantId, name: data.name },
  });
  if (existing) {
    bump(stats.skipped, "zone");
    return existing;
  }
  if (DRY) {
    bump(stats.created, "zone");
    return { id: `dry-zone-${data.name}` };
  }
  const created = await prisma.deliveryZone.create({
    data: { restaurantId, ...data },
  });
  bump(stats.created, "zone");
  return created;
}

async function ensureIngredient(restaurantId, data) {
  const existing = await prisma.ingredient.findFirst({
    where: { restaurantId, name: data.name },
  });
  if (existing) {
    bump(stats.skipped, "ingredient");
    return existing;
  }
  if (DRY) {
    bump(stats.created, "ingredient");
    return { id: `dry-ing-${data.name}` };
  }
  const created = await prisma.ingredient.create({
    data: { restaurantId, ...data },
  });
  bump(stats.created, "ingredient");
  return created;
}

async function ensurePlans() {
  const plans = [
    {
      name: "Starter",
      description: "For single-location restaurants getting started.",
      price: 2500,
      interval: "MONTHLY",
      trialDays: 14,
      maxProducts: 50,
      maxBranches: 1,
      maxStaff: 5,
      features: ["Online ordering", "POS", "QR table ordering"],
    },
    {
      name: "Growth",
      description: "Multi-branch operations, loyalty and analytics.",
      price: 6900,
      interval: "MONTHLY",
      trialDays: 14,
      maxProducts: 500,
      maxBranches: 5,
      maxStaff: 30,
      features: [
        "Everything in Starter",
        "Loyalty",
        "Advanced analytics",
        "WhatsApp",
        "AI assistant",
      ],
    },
    {
      name: "Enterprise",
      description: "Unlimited branches with priority support.",
      price: 14900,
      interval: "MONTHLY",
      trialDays: 0,
      features: [
        "Everything in Growth",
        "Unlimited branches",
        "Dedicated support",
      ],
    },
  ];
  const out = {};
  for (const p of plans) {
    const existing = await prisma.subscriptionPlan.findUnique({
      where: { name: p.name },
    });
    if (existing) {
      bump(stats.skipped, "plan");
      out[p.name] = existing;
      continue;
    }
    if (DRY) {
      bump(stats.created, "plan");
      out[p.name] = { id: `dry-plan-${p.name}`, ...p };
      continue;
    }
    out[p.name] = await prisma.subscriptionPlan.create({ data: p });
    bump(stats.created, "plan");
  }
  return out;
}

async function ensureLoyalty(restaurantId) {
  const program = await prisma.loyaltyProgram.findUnique({
    where: { restaurantId },
  });
  if (program) {
    bump(stats.skipped, "loyaltyProgram");
  } else if (!DRY) {
    await prisma.loyaltyProgram.create({
      data: {
        restaurantId,
        pointsPerCurrency: 100,
        pointValue: 1,
        minRedeemPoints: 100,
        referralBonus: 200,
      },
    });
    bump(stats.created, "loyaltyProgram");
  } else {
    bump(stats.created, "loyaltyProgram");
  }

  const rewards = [
    {
      name: "Free Soda",
      description: "Redeem a free 500ml soda",
      type: "FREE_ITEM",
      pointsCost: 100,
    },
    {
      name: "KES 200 off",
      description: "Discount on your next order",
      type: "DISCOUNT",
      pointsCost: 300,
      discountValue: 200,
      discountType: "FIXED",
    },
    {
      name: "10% off",
      description: "10% off your next order",
      type: "DISCOUNT",
      pointsCost: 500,
      discountValue: 10,
      discountType: "PERCENTAGE",
    },
  ];
  for (const r of rewards) {
    const existing = await prisma.reward.findFirst({
      where: { restaurantId, name: r.name },
    });
    if (existing) {
      bump(stats.skipped, "reward");
      continue;
    }
    if (DRY) {
      bump(stats.created, "reward");
      continue;
    }
    await prisma.reward.create({ data: { restaurantId, ...r } });
    bump(stats.created, "reward");
  }
}

async function ensureSampleOrders(restaurant, branch, customers, staffOwner) {
  const products = await prisma.product.findMany({
    where: { restaurantId: restaurant.id, isAvailable: true },
    take: 6,
    orderBy: { name: "asc" },
  });
  if (products.length < 2) {
    stats.notes.push(
      "sample orders skipped: not enough products in this tenant",
    );
    return;
  }
  const tag = restaurant.slug.replace(/[^a-z0-9]/gi, "").slice(0, 6).toUpperCase();
  const prefix = `FP-${tag}`;
  const existing = await prisma.order.count({
    where: {
      restaurantId: restaurant.id,
      orderNumber: { startsWith: prefix },
    },
  });
  if (existing > 0) {
    bump(stats.skipped, "order", existing);
    return;
  }
  const statuses = [
    "DELIVERED",
    "DELIVERED",
    "CONFIRMED",
    "PENDING",
    "CANCELLED",
  ];
  for (let i = 0; i < 10; i++) {
    const orderNumber = `${prefix}${1000 + i}`;
    if (DRY) {
      bump(stats.created, "order");
      continue;
    }
    const customer = customers[i % customers.length];
    const status = statuses[i % statuses.length];
    const picked = [
      products[i % products.length],
      products[(i * 3 + 1) % products.length],
    ];
    const items = picked.map((p, k) => {
      const qty = k === 0 ? 1 + (i % 2) : 1;
      const unit = Number(p.discountedPrice ?? p.price);
      return {
        productId: p.id,
        productName: p.name,
        unitPrice: unit,
        quantity: qty,
        lineTotal: unit * qty,
      };
    });
    const subtotal = items.reduce((s, it) => s + it.lineTotal, 0);
    const deliveryFee = 150;
    const total = subtotal + deliveryFee;
    const createdAt = new Date(
      Date.now() - (i % 10) * 86400_000 - i * 3600_000,
    );
    const paid = status === "DELIVERED";
    await prisma.order.create({
      data: {
        orderNumber,
        transactionRef: `TXN-${tag}${1000 + i}`,
        restaurantId: restaurant.id,
        branchId: branch?.id || null,
        customerId: customer?.id || null,
        status,
        paymentMethod: i % 2 ? "MPESA" : "CASH_ON_DELIVERY",
        paymentStatus: paid
          ? "PAID"
          : status === "CANCELLED"
            ? "FAILED"
            : "PENDING",
        subtotal,
        deliveryFee,
        totalAmount: total,
        deliveryAddress: "Ring Road, Westlands, Nairobi",
        estimatedDeliveryMinutes: 40,
        createdAt,
        items: { create: items },
        payments: {
          create: {
            method: i % 2 ? "MPESA" : "CASH_ON_DELIVERY",
            status: paid
              ? "PAID"
              : status === "CANCELLED"
                ? "FAILED"
                : "PENDING",
            amount: total,
            mpesaReceiptNumber: paid && i % 2 ? `QK${100 + i}` : null,
            paidAt: paid ? createdAt : null,
          },
        },
        statusHistory: {
          create: {
            status,
            changedBy: staffOwner?.id || null,
            note: "Seeded demo order",
            createdAt,
          },
        },
      },
    });
    bump(stats.created, "order");
  }
}

async function ensureReviews(restaurant, customerUsers) {
  // Review only dishes the customer actually received, and make the comment
  // match the dish so no review describes the wrong kind of food.
  const delivered = await prisma.orderItem.findMany({
    where: { order: { restaurantId: restaurant.id, status: "DELIVERED" } },
    select: { productId: true },
    orderBy: { order: { createdAt: "desc" } },
  });
  const products = await prisma.product.findMany({
    where: {
      restaurantId: restaurant.id,
      isAvailable: true,
      id: { in: [...new Set(delivered.map((d) => d.productId))] },
    },
    select: { id: true, name: true },
  });
  if (!products.length || !customerUsers.length) return;

  const commentFor = (name) => {
    const n = name.toLowerCase();
    if (/coffee|cappuccino|latte|espresso|americano|mocha|tea/.test(n))
      return "Rich, freshly brewed and served hot — exactly what I needed.";
    if (/salad|bowl/.test(n))
      return "Fresh ingredients and a generous portion. Will order again.";
    if (/juice|smoothie|milkshake|water|cola|fanta|sprite|pepsi/.test(n))
      return "Perfectly chilled and refreshing.";
    if (/cake|brownie|ice cream|tiramisu|cheesecake/.test(n))
      return "Sweet, moist and beautifully presented.";
    if (/burger/.test(n)) return "Juicy, well seasoned and the bun was fresh.";
    if (/pizza/.test(n)) return "Great crust and generous toppings.";
    if (/biryani|pilau|rice|jollof/.test(n))
      return "Fragrant rice, generous chicken and a proper portion.";
    if (/chicken/.test(n)) return "Crispy outside, tender inside. Delicious.";
    if (/fish|prawn|salmon|tilapia/.test(n))
      return "Fresh fish, cooked well and not oily.";
    return "Tasty, well prepared and delivered hot.";
  };

  for (let i = 0; i < Math.min(products.length, customerUsers.length); i++) {
    const product = products[i];
    const userId = customerUsers[i].id;
    const existing = await prisma.review.findUnique({
      where: { productId_userId: { productId: product.id, userId } },
    });
    if (existing) {
      bump(stats.skipped, "review");
      continue;
    }
    if (DRY) {
      bump(stats.created, "review");
      continue;
    }
    await prisma.review.create({
      data: {
        restaurantId: restaurant.id,
        productId: product.id,
        userId,
        rating: i % 3 === 2 ? 4 : 5,
        comment: commentFor(product.name),
        isApproved: true,
      },
    });
    bump(stats.created, "review");
  }
}

async function main() {
  if (process.env.NODE_ENV === "production") {
    console.error(
      "✖ Refusing to seed: NODE_ENV=production. Demo identities must never exist in production.",
    );
    process.exit(1);
  }

  console.log(
    `${DRY ? "[DRY RUN] " : ""}Idempotent demo seed → tenant "${SLUG}"`,
  );
  console.log("Nothing is deleted. Existing rows are left untouched.\n");

  const restaurant = await ensureRestaurant();
  const rid = restaurant.id;

  const mainBranch = await ensureBranch(rid, "Westlands", "WLD", {
    address: "Waiyaki Way, Westlands, Nairobi",
    phone: "+254700000001",
    isMain: true,
  });
  await ensureBranch(rid, "Kilimani", "KLM", {
    address: "Argwings Kodhek Rd, Kilimani, Nairobi",
    phone: "+254700000007",
  });
  await ensureTables(rid, mainBranch.id, [
    ["T1", 4],
    ["T2", 4],
    ["T3", 2],
    ["T4", 6],
  ]);

  const superAdmin = await ensureUser({
    name: "Platform Admin",
    email: "admin@foodiepro.com",
    phone: "+254700000000",
    role: "PLATFORM_SUPER_ADMIN",
  });
  const owner = await ensureUser({
    name: "Jane Owner",
    email: "owner@foodiepro.com",
    phone: "+254700000002",
    role: "RESTAURANT_OWNER",
    restaurantId: rid,
  });
  const admin = await ensureUser({
    name: "Ally Manager",
    email: "manager@foodiepro.com",
    phone: "+254700000003",
    role: "RESTAURANT_ADMIN",
    restaurantId: rid,
  });
  const cashier = await ensureUser({
    name: "Cara Cashier",
    email: "cashier@foodiepro.com",
    phone: "+254700000004",
    role: "CASHIER",
    restaurantId: rid,
  });
  const kitchen = await ensureUser({
    name: "Kato Kitchen",
    email: "kitchen@foodiepro.com",
    phone: "+254700000005",
    role: "KITCHEN_STAFF",
    restaurantId: rid,
  });
  const rider = await ensureUser({
    name: "Rafa Rider",
    email: "delivery@foodiepro.com",
    phone: "+254700000006",
    role: "DELIVERY_STAFF",
    restaurantId: rid,
  });
  const custUser = await ensureUser({
    name: "John Customer",
    email: "customer@gmail.com",
    phone: "+254711111111",
    role: "CUSTOMER",
  });
  const cust2User = await ensureUser({
    name: "Mary Customer",
    email: "customer2@gmail.com",
    phone: "+254711111112",
    role: "CUSTOMER",
  });

  for (const [u, role, phone] of [
    [owner, "RESTAURANT_OWNER", "+254700000002"],
    [admin, "RESTAURANT_ADMIN", "+254700000003"],
    [cashier, "CASHIER", "+254700000004"],
    [kitchen, "KITCHEN_STAFF", "+254700000005"],
    [rider, "DELIVERY_STAFF", "+254700000006"],
  ]) {
    if (u?.id && !String(u.id).startsWith("dry-"))
      await ensureStaff(rid, u.id, role, phone);
  }

  const cust = await ensureCustomer(custUser.id);
  const cust2 = await ensureCustomer(cust2User.id);

  await ensureCoupon(rid, {
    code: "WELCOME10",
    discountType: "PERCENTAGE",
    discountValue: 10,
    minOrderAmount: 500,
  });
  await ensureCoupon(rid, {
    code: "SAVE200",
    discountType: "FIXED",
    discountValue: 200,
    minOrderAmount: 1500,
  });
  await ensureCoupon(rid, {
    code: "COMBO25",
    discountType: "PERCENTAGE",
    discountValue: 25,
    minOrderAmount: 2000,
    expiresAt: new Date(Date.now() + 30 * 86400_000),
  });

  await ensureZone(rid, {
    name: "Westlands",
    fee: 150,
    minOrderAmount: 300,
    estimatedMinutes: 35,
  });
  await ensureZone(rid, {
    name: "Kilimani",
    fee: 250,
    minOrderAmount: 500,
    estimatedMinutes: 50,
  });
  await ensureZone(rid, { name: "CBD", fee: 200, estimatedMinutes: 40 });

  for (const [name, unit] of [
    ["Beef patty", "pcs"],
    ["Burger bun", "pcs"],
    ["Pizza dough", "pcs"],
    ["Mozzarella", "kg"],
    ["Chicken", "kg"],
    ["Basmati rice", "kg"],
    ["Cooking oil", "L"],
    ["Cheese slices", "pcs"],
  ]) {
    await ensureIngredient(rid, {
      name,
      unit,
      stockQuantity: 50,
      lowStockThreshold: 10,
    });
  }

  await ensurePlans();
  await ensureLoyalty(rid);

  if (WITH_ORDERS) {
    await ensureSampleOrders(restaurant, mainBranch, [cust, cust2], owner);
    await ensureReviews(restaurant, [custUser, cust2User]);
  } else {
    stats.notes.push(
      "sample orders/reviews not requested (pass --with-orders)",
    );
  }

  if (!DRY && superAdmin?.id && !String(superAdmin.id).startsWith("dry-")) {
    await prisma.auditLog.create({
      data: {
        userId: superAdmin.id,
        action: "SEED_IDEMPOTENT",
        entity: "system",
        details: { slug: SLUG },
      },
    });
  }

  console.log("created:", JSON.stringify(stats.created));
  console.log("skipped:", JSON.stringify(stats.skipped));
  for (const n of stats.notes) console.log("note:", n);

  if (WITH_MENU && !DRY) {
    console.log("\nRunning menu seeder…");
    execFileSync(
      process.execPath,
      [path.resolve(__dirname, "menu-seed.mjs"), "--slug", SLUG],
      {
        stdio: "inherit",
      },
    );
  }

  console.log("\n✔ Seed complete (no deletions were performed).");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
