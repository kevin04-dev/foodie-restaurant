# Foodie Pro – Restaurant Ordering Platform

Multi-tenant restaurant storefront, ordering API and operations dashboard built with React/Vite, Express, PostgreSQL, Prisma and Socket.IO. **No Docker required.**

> This repository provides a working development foundation and demo. Before a paying-client production launch, configure provider credentials, validate legal/privacy copy, payment callbacks, backups, monitoring and the deployment/security checklist below. M-Pesa STK and callback integration is real; it intentionally does not mark initiated requests as paid.

## Included

- Responsive restaurant storefront, category navigation, menu search/filter/sort, product details/customization and database-driven promotions.
- Registration/login, bcrypt passwords, JWT access/refresh cookies, reset workflow, profile and addresses.
- Persistent authenticated cart, backend price calculation, coupon validation, KES delivery and checkout.
- M-Pesa Daraja STK push/callback reconciliation and Cash on Delivery.
- Orders, status history, customer tracking, PDF receipts and Socket.IO status notifications.
- Separate restaurant admin, kitchen display, delivery staff and platform super-admin interfaces.
- Tenant-scoped categories/products/coupons/customers/orders/inventory/reports/staff/settings.
- Recipe-linked ingredient deductions with stock movement audit records and low-stock alerts.
- CSV sales/product/payment reports; analytics computed from PostgreSQL.
- Prisma schema, migration history, development seed and unit/API test suites.

## Premium SaaS modules (new)

1. **WhatsApp Business integration** – automated order-confirmation and status messages via the Meta Cloud API, with a per-restaurant credential vault, editable templates and a full delivery log. Without credentials, messages are stored as `PREVIEW` and never falsely reported as sent.
2. **Loyalty & rewards** – points per KES spent, tier progression (Bronze→Platinum), a rewards catalogue (discount/free-item), point redemption at checkout, referral codes with first-order settlement, and full points history.
3. **QR table ordering** – per-table unguessable QR tokens, printable/downloadable QR sheets, a public table landing page, dine-in orders bound to the table and routed to the kitchen.
4. **Advanced analytics** – revenue, estimated profit (from real product cost), product performance, customer retention/repeat rate, peak hours, branch comparison, period-over-period growth, and CSV export.
5. **Restaurant POS** – walk-in/dine-in orders, cash and M-Pesa capture, cashier drawer sessions with cash-count reconciliation and variance, printable receipts, and daily reconciliation history.
6. **AI business assistant** – natural-language questions mapped to an allow-list of tenant-scoped aggregations. It reads only the caller's restaurant data and cannot run arbitrary SQL or modify records.
7. **Food customization** – variants, extras, portion sizes, dynamic pricing and ingredient removal, honoured server-side at pricing time.
8. **Advanced order tracking** – live status via a public capability socket room, delivery assignment/ETA display, and a customer tracking timeline.
9. **Multi-branch management** – branches with codes, main-branch flag, branch-scoped tables/POS/shifts, and branch analytics.
10. **Subscription management** – plans, trials, billing periods, invoices, M-Pesa invoice payment, cancellation/resume, platform suspension and subscription analytics (MRR/ARR).
11. **Employee management** – staff accounts, role permissions, clock-in/out attendance, shift scheduling, and per-staff activity logs from the audit trail.
12. **PWA** – installable manifest, offline app-shell service worker (never caches API/socket traffic), and Web Push notifications (VAPID).
13. **Professional receipts** – branded PDF tax invoices with transaction reference, itemised lines (variant/extras/removals), tax, loyalty and payment details.
14. **Premium UI/UX** – light/dark themes (CSS-variable surfaces, persisted), interactive Recharts dashboards, modern SaaS navigation, loading/empty states and toasts.
15. **Commercial readiness** – secure tenant scoping on every new route, subscription enforcement, audit logging on privileged mutations, Web Push, and configurable production settings.

## Requirements (Windows / VS Code terminal)

- Node.js 20 LTS or newer (Node 18.18+ may work; Vite 5).
- npm.
- PostgreSQL 14+ installed locally and running. No containers required.

## Install and run

Open PowerShell in the project root:

```powershell
Copy-Item .env.example backend/.env
```

Edit `backend/.env` and set `DATABASE_URL` to your local PostgreSQL credentials, e.g.:

```env
DATABASE_URL="postgresql://postgres:YOUR_PASSWORD@localhost:5432/foodiepro?schema=public"
```

Create the database once (use the password/auth settings from your local PostgreSQL installation):

```powershell
psql -U postgres -c "CREATE DATABASE foodiepro;"
```

Install and migrate:

```powershell
cd backend
npm install
npx prisma generate
npx prisma migrate deploy
node prisma/seed.js
```

In a second VS Code terminal:

```powershell
cd frontend
npm install
npm run dev
```

API is `http://localhost:5000`; Vite storefront is `http://localhost:5173`. The storefront calls the API directly on port 5000 (cross-origin, same-site `localhost`) with credentials; CORS allows `http://localhost:5173`. The health endpoint is `http://localhost:5000/api/health`.

### Database commands

From `backend/`:

```powershell
npx prisma migrate dev --name describe_change   # development only
npx prisma migrate deploy                       # apply migrations (safe, additive)
npx prisma generate
```

**Seeding is safe and idempotent.** Nothing below deletes, truncates or resets data.
Existing rows — including products/prices an owner has edited — are reported as
`skipped` and left untouched.

```powershell
node prisma/seed.js --dry-run          # show what would be created; writes nothing
node prisma/seed.js                    # demo tenant, staff, coupons, zones, loyalty
node prisma/seed.js --with-menu        # also run the menu seeder
node prisma/menu-seed.mjs --dry-run    # preview the 20-category catalogue
node prisma/menu-seed.mjs --slug foodie-kitchen
```

The menu seeder writes to the tenant named by `--slug` (default
`ACTIVE_STORE_SLUG`, else `foodie-kitchen` — the storefront's active tenant).
Products are identified by `sourceKey` (unique per restaurant) and classified
`source=DEMO`; owner-created products (`source=OWNER`) are never modified.

**Never run** `prisma migrate reset`, `prisma db push` with `--accept-data-loss`,
`DROP SCHEMA`, `TRUNCATE`, or `prisma/menu-seed.mjs` against production without
backing up first. See `docs/BACKUP_RESTORE.md`.

## Development demo accounts

Seed password for every account: **`Foodie@2026Secure`**

| Role | Email |
|---|---|
| Platform super admin | `admin@foodiepro.com` |
| Restaurant owner | `owner@foodiepro.com` |
| Restaurant admin | `manager@foodiepro.com` |
| Cashier | `cashier@foodiepro.com` |
| Kitchen staff | `kitchen@foodiepro.com` |
| Delivery staff | `delivery@foodiepro.com` |
| Customer | `customer@gmail.com` |
| Customer | `customer2@gmail.com` |

These are development demo identities, not real mailboxes. Staff accounts belong to the seeded restaurant; customers get a customer profile. The seed refuses to run when `NODE_ENV=production`.

**Development-only credentials.** Remove/disable seed users and change all secrets/passwords before production. Never use the demo seed in a live database.

## Configuration / integrations

`backend/.env` is ignored by Git. Root `.env.example` documents settings.

- `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`: use unique random secrets (at least 32 bytes) outside development.
- `CLIENT_URL`: comma-separated allowed origins; set to your actual HTTPS site in production.
- Daraja: configure sandbox/production `MPESA_ENV`, `MPESA_CONSUMER_KEY`, `MPESA_CONSUMER_SECRET`, `MPESA_SHORTCODE`, `MPESA_PASSKEY`, and a publicly reachable HTTPS `MPESA_CALLBACK_URL`. Register the callback with Safaricom. Local callbacks require an HTTPS tunnel during sandbox development. Callback route: `POST /api/payments/mpesa/callback`.
- With no Daraja credentials, the storefront and Cash on Delivery continue to work. M-Pesa requests explicitly return `503` and remain unpaid. An STK initiation alone never marks an order paid.
- SMTP (`SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM`) enables emails. Without SMTP, messages are logged/skipped and the HTTP API remains functional.
- Cloudinary settings are documented for future configured media delivery; current admin forms accept validated HTTPS image URLs. Upload endpoints are not enabled in this release.

## Tests and builds

```powershell
cd backend
npm test
```

The integration tests require PostgreSQL migrated and seeded first. They use a temporary local HTTP port and demo users.

```powershell
cd frontend
npm run build
```

Production API process:

```powershell
cd backend
$env:NODE_ENV="production"
npm start
```

Build the frontend first; Express serves `frontend/dist` for same-origin deployment. For separate hosting, serve the Vite build on a static host and set `CLIENT_URL`/proxy accordingly.

## Architecture and tenant safety

- **One PostgreSQL database, one Prisma connection.** `backend/.env` `DATABASE_URL`
  is the single source of truth. `foodie_db` is the retired original dataset; the
  import into `foodiepro` is complete and `scripts/import-original-data.mjs` is
  hard-disabled (see its header).
- **Active tenant.** The storefront serves the tenant in
  `frontend/src/services/store.js` (`DEFAULT_SLUG`). Set `ACTIVE_STORE_SLUG` in
  `backend/.env` so seeders target the same tenant.
- **Product model.** One `Product` table holds demo and owner-created dishes alike.
  `source` (`DEMO` | `OWNER`) classifies origin and `sourceKey` (unique per
  restaurant) provides idempotent seeding. Both kinds use the same API, cart,
  checkout, search and storefront — there is no second catalogue.
- Every restaurant-owned business model carries `restaurantId` or is reachable only through a restaurant-scoped parent.
- Restaurant staff tenant scope is derived from the authenticated JWT claim; arbitrary query/body restaurant IDs do not override staff scope.
- **Staff permissions.** All staff read the admin API, but only
  `RESTAURANT_OWNER` / `RESTAURANT_ADMIN` may mutate products, categories,
  collections, coupons, delivery zones or inventory. Cashiers, kitchen and delivery
  staff cannot reprice the menu or mint coupons.
- Public store APIs resolve tenant by slug. Customer cart and checkout validate restaurant ownership and price server-side.
- Coupon `maxUses` is enforced with an atomic conditional update inside the order
  transaction, so concurrent checkouts cannot exceed the limit.
- M-Pesa callback is deduplicated by unique `mpesaCheckoutRequestId`; payment status is updated only after callback processing.
- Roles are enforced in API middleware; frontend route guards are convenience only and are not a security boundary.
- The server refuses to start in production if JWT secrets, `CLIENT_URL` or the DB
  password are still set to development defaults.

## Important scope / production checklist

This is a substantial working application, but external services and high-risk production readiness depend on client infrastructure and credentials. Before public launch:

1. Put API behind HTTPS and configure strict CORS, secure cookies and unique secrets; use a persistent refresh-token/session store with revocation (the current refresh token is a signed HttpOnly cookie, not a persisted rotation/revocation table).
2. Configure Daraja credentials and validate callback source/authenticity against current Safaricom guidance, add callback allowlisting/signature controls where supported, and reconcile settlements with statement data. Do not expose callbacks without provider-safe verification.
3. Configure SMTP; Cloudinary image upload service is not wired—use HTTPS image URLs only until upload/signing is implemented.
4. Review admin permission matrix and restaurant/team membership procedures, add audit logging to every privileged mutation, and test isolation with separate tenant fixtures.
5. Add automated payment callback, checkout concurrency, inventory race, full order transition, and mobile/browser tests against a disposable test database.
6. Add backups/restore testing, observability, error reporting, TLS termination, database connection pooling, retention/consent policy, rate-limit tuning, and operational on-call procedures.
7. Ensure restaurant-specific copy, social links, business hours and hero content are managed through settings. Validate accessibility and restaurant/legal compliance.

## API overview

- `POST /api/auth/register|login|logout|refresh`, `GET/PATCH /api/auth/me`, `/addresses`
- `GET /api/public/store/:slug`, `/categories`, `/products`, `/offers`, `/tables/:token`, `/orders/:id/track`
- `GET/POST /api/cart`, `/items`, `/coupon`
- `POST /api/orders/checkout`, `GET /api/orders/mine|:id`, `POST /api/orders/:id/cancel`, `GET /api/orders/:id/receipt`
- `POST /api/payments/mpesa/stk/:orderId`, `POST /api/payments/mpesa/callback`, `GET /api/payments/status/:orderId`
- `/api/admin/*` – products, orders, customers, coupons, inventory, staff, settings, plus new **branches**, **tables** (QR), and **loyalty** settings/rewards
- `/api/loyalty` – customer account, quote, redeem, referral
- `/api/analytics/*` – overview, products, customers, branches, export
- `/api/pos/*` – catalog, session open/close, orders, reconciliation, receipts
- `/api/ai/query`, `/api/ai/suggestions`
- `/api/subscription/*` – current, subscribe, cancel/resume, invoices, plans, analytics
- `/api/employees/*` – staff, attendance, shifts, activity
- `/api/whatsapp/*`, `/api/push/*` – WhatsApp config/log and Web Push subscription
- `/api/kitchen/*`, `/api/delivery/*`, `/api/platform/*`, `/api/reports/*`, `/api/reviews/*`

## SaaS modules – behaviour notes

- **WhatsApp**: credentials are configured per restaurant in *Admin → WhatsApp*. Without a connected number nothing is sent; messages are logged with status `PREVIEW`. Only the Daraja callback (or a super-admin manual record) can mark payments/invoices paid — no provider success is ever simulated.
- **Subscriptions**: set `SUBSCRIPTION_ENFORCEMENT=true` to gate access on plan status (default for production). Trials are honoured; a `PAST_DUE`/`SUSPENDED`/`CANCELLED` subscription reports its reason via `GET /api/subscription/current`. Set `false` for open demos.
- **AI assistant**: answers are produced by allow-listed, tenant-scoped aggregations. The response includes a `scope.restaurantId`; the assistant cannot read other tenants or modify data.
- **POS**: orders require an open cashier session; cash orders are marked paid at the counter, M-Pesa orders stay pending until the real Daraja callback. Closing a session stores expected vs counted cash and the variance.
- **QR tables**: the `/t/:slug/:token` page is public; the token is the capability. Ordering requires sign-in and the cart is bound to the table so checkout creates a dine-in order (no delivery fee).
- **PWA**: the service worker is registered in production builds only and never caches `/api` or `/socket.io`. Web Push requires the `VAPID_*` keys in `backend/.env`.

## License

Private client project. Add the agreed commercial license and client-specific policies before delivery.
