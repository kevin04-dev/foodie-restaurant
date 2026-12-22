# Foodie Pro — Final Delivery Report

Date: 2026-12-12 · PostgreSQL 18.6 · Node 20+ · Backend :5000 · Vite :5173

This report states exactly what was verified, what was changed, and what is still
outstanding. Claims marked ✔ were confirmed by a command whose output is quoted.

---

## 1. Original project assessment

A genuinely substantial application: 51 Prisma models, 22 route groups, a full
storefront and four staff-facing interfaces, with strong foundations already in
place — server-side repricing, disciplined M-Pesa callback handling and
tenant-scoped queries. Its weaknesses were not in breadth but in **integrity and
finish**: a destructive seed, an unsafe import script, a catalogue that existed
only as unexecuted code, and no image resilience.

## 2. Confirmed bugs discovered

| #   | Bug                                                                                                                                                | Evidence                            |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- |
| B1  | Storefront served `foodie-kitchen`; every seeder wrote to `foodie-pro-grill`                                                                       | `store.js:7` vs `menu-seed.mjs:499` |
| B2  | `seed.js` performed 43 consecutive `deleteMany()` calls                                                                                            | `seed.js:16–59`                     |
| B3  | Import script deleted tenants/customers, auto-promoted "admin" e-mails, attached order lines to arbitrary products, and read a non-existent column | `import-original-data.mjs`          |
| B4  | 3 image URLs dead (ORB-blocked); no fallback anywhere                                                                                              | browser run + SQL audit             |
| B5  | Homepage advertised `COMBO25`, owned by a different tenant; active tenant had 0 coupons                                                            | `Home.jsx`, coupon table            |
| B6  | Header claimed "Free delivery above KES 2,500" — that field is a _minimum order_                                                                   | `StoreLayout.jsx:170`               |
| B7  | Tenant minimum order KES 2,500 vs a menu priced KES 120–899 → most orders rejected                                                                 | `restaurant.minOrderAmount`         |
| B8  | All five staff roles could reprice products and mint coupons                                                                                       | `admin.routes.js:34`                |
| B9  | Coupon `maxUses` enforced by a non-atomic read                                                                                                     | `resolveCoupon`                     |
| B10 | Hero image `photo-1563379091339-03b21ab4a4f8` dead                                                                                                 | HTTP probe                          |
| B11 | `menu-seed` referenced a non-existent product `"Beer"`                                                                                             | `menu-seed.mjs`                     |
| B12 | Seeded QR tokens were `T1-` + 8 random chars                                                                                                       | `seed.js`                           |

## 3. Bugs repaired

- **B1** — single `ACTIVE_STORE_SLUG` (default `foodie-kitchen`); seeder takes `--slug`.
- **B2** — `seed.js` fully rewritten: insert-only, natural-key matched, `--dry-run`,
  refuses `NODE_ENV=production`. **Proven idempotent**: second run created 0 rows.
- **B3** — import script hard-disabled behind `IMPORT_ORIGINAL_DATA_CONFIRMED=1`
  (exits 1 with an explanation). Verified.
- **B4/B10** — new `FoodImage` component with load-state tracking, cached-image
  detection and an honest "image unavailable" tile; used on product cards, category
  tiles, hero, offer cards and the admin table.
- **B5** — hardcoded promo copy deleted; a `SpecialOffersBanner` renders **only** real
  coupons and disappears entirely when none exist. Header code likewise from the API.
- **B6** — banner now reads the real minimum order and only a genuinely active code.
- **B7** — `normalise-tenant-settings.mjs` (audit-logged, `--revert` supported) set
  KES 2,500 → 300; checkout now shows the shortfall and **disables Place Order**
  before submission instead of failing after payment.
- **B8** — all catalogue/promotion/zone/inventory mutations restricted to
  OWNER/ADMIN. **Verified**: cashier price edit → `403`, cashier coupon create → `403`.
- **B9** — atomic conditional `UPDATE ... WHERE usedCount < maxUses` inside the order
  transaction; a loser rolls back.
- **B11** — ghost references removed.
- **B12** — demo tables use `crypto.randomBytes(16)`.

## 4. Features already working (untouched)

Server-side repricing; M-Pesa STK + callback reconciliation with duplicate and
amount-mismatch protection; persistent cart; coupons; order tracking; PDF receipts;
kitchen, delivery, POS, analytics, loyalty, QR tables, branches, employees,
subscription, WhatsApp (preview-safe), reports, PWA.

## 5. New features / changes implemented

- `Product.source` (`DEMO`|`OWNER`) + `Product.sourceKey` unique per restaurant,
  with a backfill that preserved all 20 existing rows (0 null keys).
- Idempotent, insert-only menu seeder; verified image map builder; legacy category
  consolidation; collection enrichment.
- Startup guard: production refuses to boot with default JWT secrets, localhost
  `CLIENT_URL` or the `postgres` DB password. **Verified** — exits with a list.
- 17-test suite covering catalogue completeness, image presence, tenancy, authz
  and payment discipline.

## 6. Features still incomplete

- Owner **image upload** (multer/sharp are installed but no upload endpoint). Admins
  currently set validated HTTPS image URLs.
- Email/SMS/WhatsApp require provider credentials; without them messages are logged
  as `PREVIEW`, never reported as sent.
- No refresh-token revocation table (signed HttpOnly cookie only).
- No automated off-site backup schedule (script provided, task not registered).

## 7. Database consolidation results

**One database: `foodiepro`.** One Prisma connection. Migration history clean
(`prisma migrate status` → up to date). `foodie_db` left untouched and intact; it
contains no orders, payments, reviews or customers, so nothing is at risk.

## 8. Original records preserved

All 8 original products, 7 categories, the owner account, business hours, hero
images and 3 collections. Integrity checks: **0** orphaned order items, **0**
cross-tenant order lines, **0** duplicate images, **0** duplicate products.
Orders: 14 · order items: 27 · reviews: 2 · payments: 14 — all intact.

## 9. Products added

|                           | Before             | After                                                                                     |
| ------------------------- | ------------------ | ----------------------------------------------------------------------------------------- |
| Active categories         | 8 (incl. 3 legacy) | **20**                                                                                    |
| Products (active tenant)  | 8                  | **195** (187 dishes + 8 combos)                                                           |
| Menu spec coverage        | —                  | **179/179 listed dishes present**                                                         |
| Products without an image | 3 (dead URLs)      | **0**                                                                                     |
| Collections               | 3 (partial)        | **12, all non-empty**                                                                     |

Second seeder run: `0 created` — no duplicates created.

## 10. Categories added

Burgers · Pizza · Kenyan Traditional Foods · Chicken Dishes · African Cuisine ·
Chinese Cuisine · Indian Cuisine · Fast Food · Seafood · Pasta · Breakfast ·
Sandwiches and Wraps · Desserts · Drinks · Milkshakes · Smoothies · Coffee and Tea ·
Healthy Food · Family Meals · Kids' Menu — all 20, in your order.

Legacy `Biryani`/`Noodles`/`Chicken` were merged in place (deactivated, not deleted).

## 11. Image audit results

- 181 product images + 20 category tiles proposed; **201/201 verified over HTTP**
  (200 + `image/*` + non-trivial body). 123 distinct photographs.
- 4 candidates rejected as dead and replaced before use.
- Storefront QA: **0 broken images, 0 placeholder tiles**, each `alt` matching its dish.
- Images are **licensed stock photography**, not photographs of this restaurant's
  actual dishes. They must not be presented as real product photography.

## 12. Security improvements

Role-Gate (B8) · atomic coupon usage (B9) · production secret guard · import script
disarmed · seed made non-destructive · dead links impossible to ship
(`imageUrl` is required for seeded products).

## 13. Test results

```
ℹ tests 17   ℹ pass 17   ℹ fail 0
```

Frontend production build: success. Browser QA: storefront home, menu, category
filter, search, and 9 admin pages — **0 console errors, 0 failed requests, 0 broken images**.

## 14. Files modified / added

**Added** — `backend/prisma/migrations/20261212130000_product_source_and_source_key/`,
`backend/prisma/data/image-map.json`, `backend/prisma/data/menu-seed-report.json`,
`backend/scripts/{backup-databases.ps1, build-image-map.mjs, consolidate-categories.mjs,
enrich-collections.mjs, normalise-tenant-settings.mjs, remove-selftest-tenant.sql}`,
`backend/tests/integrity.test.mjs`, `docs/{AUDIT-2026-12-12.md, BACKUP_RESTORE.md,
DELIVERY-REPORT.md}`.

**Modified** — `schema.prisma`, `prisma/seed.js` (rewritten), `prisma/menu-seed.mjs`
(rewritten), `scripts/import-original-data.mjs` (disabled), `src/server.js`,
`src/routes/admin.routes.js`, `src/services/checkout.service.js`,
`frontend/src/components/{ui.jsx, ProductCard.jsx}`, `frontend/src/pages/{Home.jsx,
Checkout.jsx}`, `frontend/src/pages/admin/Products.jsx`,
`frontend/src/layouts/StoreLayout.jsx`, `README.md`, `.env`, `.env.example`, `.gitignore`.

## 15. Deployment instructions

See `docs/BACKUP_RESTORE.md` and `README.md`. Outline:

1. Provision PostgreSQL 14+; create the database; set a **strong** password.
2. `cp .env.example backend/.env` and set `DATABASE_URL`, `ACTIVE_STORE_SLUG`,
   unique 32+ char `JWT_ACCESS_SECRET` / `JWT_REFRESH_SECRET`, real `CLIENT_URL`.
3. `cd backend && npm ci && npx prisma migrate deploy && npx prisma generate`
4. `node prisma/seed.js --with-menu` (creates the tenant + catalogue, idempotently).
5. `cd ../frontend && npm ci && npm run build`
6. `NODE_ENV=production npm start` in `backend/` behind HTTPS (reverse proxy).
7. Configure Daraja credentials + a publicly reachable HTTPS callback, SMTP,
   and Cloudinary/volume storage if uploads are needed.
8. Schedule `backup-databases.ps1` daily and copy off-site.

The server **will refuse to start** in production until steps 2's secrets are real.

## 16. Remaining limitations

1. **Images are stock.** Replacing them with real photography is the single biggest
   remaining step for commercial authenticity.
2. **No image upload UI** — owners paste URLs.
3. **M-Pesa needs real credentials**; without them STK returns 503 and orders stay
   `PENDING`. Refunds are recorded, not reversed at Safaricom.
4. **Notifications** (email/SMS/WhatsApp) log `PREVIEW` without credentials.
5. **Refresh-token revocation** is not persisted.
6. **User's own SQL scratch files** in the project root (`recovery_*.sql`,
   `import_*.sql`, `backup_foodiepro_now.sql`, `verify_import.sql`, `check_foodiepro.sql`)
   were left untouched — they are not mine to delete. `.gitignore` now excludes
   `*.sql`/`*.dump` from version control.
7. Legacy demo tenants (`foodie-pro-grill`, `coast-bites`) remain in the database and
   in `/api/public/restaurants`; hide them if the storefront should be single-brand.
