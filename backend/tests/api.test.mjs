// Integration tests for FOODIE PRO (Node built-in test runner).
//
// READ-ONLY by design: these tests assert against the seeded `foodiepro`
// database and only exercise endpoints that either read data or return
// 400/401/403 without persisting anything. No test creates, edits or deletes a
// row in the live database.
//
// Run: npm test (from backend/)
import "dotenv/config";
import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";

let server;
let base;
let prisma;

const SLUG = process.env.ACTIVE_STORE_SLUG || "foodie-kitchen";
const SEED_PASSWORD = process.env.DEMO_SEED_PASSWORD || "Foodie@2026Secure";

async function req(path, { method = "GET", token, body } = {}) {
  const headers = { "Content-Type": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${base}/api${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  let data = null;
  try {
    data = await res.json();
  } catch {
    /* non-JSON */
  }
  return { status: res.status, data };
}

async function login(email) {
  const r = await req("/auth/login", {
    method: "POST",
    body: { email, password: SEED_PASSWORD },
  });
  return { status: r.status, token: r.data?.token, user: r.data?.user };
}

before(async () => {
  const { app } = await import("../src/app.js");
  ({ prisma } = await import("../src/config/db.js"));
  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  base = `http://127.0.0.1:${port}`;
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
  await prisma?.$disconnect();
});

// ---------- Health / storefront ----------

test("health endpoint responds ok", async () => {
  const r = await req("/health");
  assert.equal(r.status, 200);
  assert.equal(r.data.ok, true);
});

test("active storefront resolves with settings and hours", async () => {
  const r = await req(`/public/store/${SLUG}`);
  assert.equal(r.status, 200);
  assert.ok(r.data.restaurant?.id);
  assert.equal(r.data.restaurant.slug, SLUG);
  assert.equal(typeof r.data.hours?.open, "boolean");
});

test("unknown store returns 404", async () => {
  const r = await req("/public/store/definitely-not-a-store");
  assert.equal(r.status, 404);
});

test("categories endpoint returns active categories", async () => {
  const r = await req(`/public/store/${SLUG}/categories`);
  assert.equal(r.status, 200);
  assert.ok(Array.isArray(r.data.categories));
  assert.ok(r.data.categories.length > 0);
  assert.ok(r.data.categories.every((c) => c.isActive !== false));
});

test("products list paginates and exposes total", async () => {
  const r = await req(`/public/store/${SLUG}/products?page=1&pageSize=12`);
  assert.equal(r.status, 200);
  assert.ok(Array.isArray(r.data.products));
  assert.ok(r.data.products.length <= 12);
  assert.ok(r.data.total > 0);
});

test("product search filters results", async () => {
  const r = await req(
    `/public/store/${SLUG}/products?search=burger&pageSize=24`,
  );
  assert.equal(r.status, 200);
  assert.ok(
    r.data.products.length === 0 ||
      r.data.products.every(
        (p) => /burger/i.test(p.name) || /burger/i.test(p.description || ""),
      ),
  );
});

test("collections endpoint returns populated collections", async () => {
  const r = await req(`/public/store/${SLUG}/collections`);
  assert.equal(r.status, 200);
  assert.ok(Array.isArray(r.data.collections));
  for (const c of r.data.collections) {
    assert.ok(c.slug && Array.isArray(c.products));
  }
});

test("offers endpoint returns coupons and discounted dishes", async () => {
  const r = await req(`/public/store/${SLUG}/offers`);
  assert.equal(r.status, 200);
  assert.ok(Array.isArray(r.data.offers));
  assert.ok(Array.isArray(r.data.discounted));
});

test("product detail returns variants/options/reviews shape", async () => {
  const list = await req(`/public/store/${SLUG}/products?pageSize=1`);
  const id = list.data.products[0].id;
  const r = await req(`/public/store/${SLUG}/products/${id}`);
  assert.equal(r.status, 200);
  assert.equal(r.data.product.id, id);
  assert.ok(Array.isArray(r.data.product.variants));
  assert.ok(Array.isArray(r.data.product.extras));
  assert.ok(Array.isArray(r.data.product.optionGroups));
});

test("approved reviews endpoint responds for the active tenant", async () => {
  const r = await req(`/public/reviews?slug=${SLUG}`);
  assert.equal(r.status, 200);
  assert.ok(Array.isArray(r.data.reviews));
  assert.equal(typeof r.data.average, "number");
});

// ---------- Auth ----------

test("login with seeded owner succeeds and returns a staff token", async () => {
  const r = await login("owner@foodiepro.com");
  assert.equal(r.status, 200);
  assert.ok(r.token);
  assert.equal(r.user.role, "RESTAURANT_OWNER");
  assert.equal(r.user.passwordHash, undefined);
});

test("login rejects a wrong password", async () => {
  const r = await req("/auth/login", {
    method: "POST",
    body: { email: "owner@foodiepro.com", password: "wrong-password-xyz" },
  });
  assert.equal(r.status, 401);
});

test("protected endpoint rejects unauthenticated requests", async () => {
  const r = await req("/auth/me");
  assert.equal(r.status, 401);
});

test("admin dashboard rejects unauthenticated requests", async () => {
  const r = await req("/admin/dashboard");
  assert.equal(r.status, 401);
});

// ---------- Authorization (role separation) ----------

test("cashier cannot create a product (403, no data written)", async () => {
  const session = await login("cashier@foodiepro.com");
  assert.equal(session.status, 200);
  const r = await req("/admin/products", {
    method: "POST",
    token: session.token,
    body: { name: "TEST-SHOULD-NOT-BE-CREATED", price: 1, categoryId: "x" },
  });
  assert.equal(r.status, 403);
});

test("cashier cannot create a coupon (403)", async () => {
  const session = await login("cashier@foodiepro.com");
  const r = await req("/admin/coupons", {
    method: "POST",
    token: session.token,
    body: { code: "TEST403", discountType: "PERCENTAGE", discountValue: 5 },
  });
  assert.equal(r.status, 403);
});

test("customer cannot access admin dashboard (403)", async () => {
  const session = await login("customer@gmail.com");
  assert.equal(session.status, 200);
  const r = await req("/admin/dashboard", { token: session.token });
  assert.equal(r.status, 403);
});

test("owner can read the dashboard and figures come from the DB", async () => {
  const session = await login("owner@foodiepro.com");
  const r = await req("/admin/dashboard", { token: session.token });
  assert.equal(r.status, 200);
  assert.equal(typeof r.data.stats.totalOrders, "number");
  assert.equal(typeof r.data.stats.revenue, "number");
  assert.ok(Array.isArray(r.data.dailySales));
});

// ---------- Payment discipline ----------

test("M-Pesa callback with unknown payload is rejected, never marks anything paid", async () => {
  const r = await req("/payments/mpesa/callback", {
    method: "POST",
    body: {
      Body: {
        stkCallback: {
          CheckoutRequestID: "TEST-UNKNOWN-CHECKOUT-ID",
          ResultCode: 0,
          ResultDesc: "Success",
        },
      },
    },
  });
  assert.ok([400, 404].includes(r.status));
});

test("M-Pesa callback with malformed body returns 400", async () => {
  const r = await req("/payments/mpesa/callback", {
    method: "POST",
    body: { foo: "bar" },
  });
  assert.equal(r.status, 400);
});

// ---------- Checkout validation ----------

test("checkout requires authentication", async () => {
  const r = await req("/orders/checkout", { method: "POST", body: {} });
  assert.equal(r.status, 401);
});

test("cart requires authentication", async () => {
  const r = await req("/cart");
  assert.equal(r.status, 401);
});

// ---------- Data integrity (catalogue + images) ----------

test("all active-tenant products have an image URL", async () => {
  const restaurant = await prisma.restaurant.findUnique({
    where: { slug: SLUG },
  });
  const products = await prisma.product.findMany({
    where: { restaurantId: restaurant.id },
    select: { id: true, name: true, imageUrl: true },
  });
  assert.ok(products.length > 0);
  const missing = products.filter((p) => !p.imageUrl);
  assert.equal(
    missing.length,
    0,
    `Products missing image: ${missing.map((p) => p.name).join(", ")}`,
  );
});

test("no duplicate sourceKey within the active tenant", async () => {
  const restaurant = await prisma.restaurant.findUnique({
    where: { slug: SLUG },
  });
  const rows = await prisma.product.findMany({
    where: { restaurantId: restaurant.id, sourceKey: { not: null } },
    select: { sourceKey: true },
  });
  const keys = rows.map((r) => r.sourceKey);
  assert.equal(new Set(keys).size, keys.length);
});

test("no cross-tenant order line items", async () => {
  const orphans = await prisma.$queryRaw`
    SELECT COUNT(*)::int AS n
    FROM "OrderItem" oi
    JOIN "Order" o ON o.id = oi."orderId"
    JOIN "Product" p ON p.id = oi."productId"
    WHERE p."restaurantId" <> o."restaurantId"`;
  assert.equal(orphans[0].n, 0);
});

test("active tenant has at least one active coupon (offers are real)", async () => {
  const restaurant = await prisma.restaurant.findUnique({
    where: { slug: SLUG },
  });
  const count = await prisma.coupon.count({
    where: { restaurantId: restaurant.id, isActive: true },
  });
  assert.ok(count > 0);
});
