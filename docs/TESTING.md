# Test strategy
## Current automated suites
- `backend/tests/smoke.test.mjs`: health endpoint and unknown-store 404.
- `backend/tests/personalization.test.mjs`: favorites, recently-viewed, hours, search suggestions and the dietary filter.
- `backend/tests/integrity.test.mjs`: **27 assertions** covering the commercial guarantees — the 20-category catalogue, per-dish image presence, no duplicate dishes per category, search/category filters, non-empty collections, real offers, cross-tenant isolation, staff role enforcement (cashier cannot reprice or mint coupons), M-Pesa never-paid-without-callback, the full review lifecycle (reviewable dishes → submit → moderate → publish), and the POS catalogue (every sellable product, both sources, every active category, resilient images).

## Run
Use a dedicated local development/test PostgreSQL database, migrate, seed, then:

```powershell
cd backend
npm test
```

Seeding is **insert-only and idempotent** (`node prisma/seed.js`), so running the suite against a seeded development database is safe. Do not point `DATABASE_URL` at production when running destructive drills.

## Extend before production
Add isolated fixtures and tests for register/password reset/refresh rotation; CRUD for each role; cross-tenant IDORs on every object route; cart variant/extra/stock validation; checkout totals and concurrent coupon usage; M-Pesa successful/failure/mismatched/duplicate/unknown callbacks; COD paid-on-delivery; cancellation/refunds; recipe inventory atomicity and duplicate status changes; CSV escaping; PDF receipt ownership; socket room authorization; and responsive browser journeys at mobile/tablet/desktop sizes.

External payment tests must use Safaricom sandbox and must never fake provider success. Mock HTTP at the transport boundary only for unit-level Daraja payload validation, not as acceptance proof of a live transaction.
