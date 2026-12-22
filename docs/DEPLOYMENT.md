# Deployment Runbook
## Recommended topology
- Managed PostgreSQL with TLS, scheduled backups and point-in-time recovery.
- Node.js API on a managed app host / Windows-compatible Node host, behind HTTPS reverse proxy.
- Static Vite build from `frontend/dist` (or Express static serving for a single-origin deployment).
- Safaricom Daraja production application and publicly reachable callback URL.
- SMTP provider; Cloudinary signed upload service should be added before enabling direct admin uploads.

## Release checklist
1. Provision PostgreSQL database/user with least privilege. Restrict network access to the API host.
2. Set `DATABASE_URL`, unique `JWT_ACCESS_SECRET`/`JWT_REFRESH_SECRET`, exact `CLIENT_URL`, SMTP and Daraja secrets through host secret storage. Never commit `.env`.
3. `cd backend; npm ci; npx prisma generate; npx prisma migrate deploy`.
4. `cd frontend; npm ci; npm run build`.
5. Deploy API and frontend. Set `NODE_ENV=production`; configure HTTPS, reverse proxy `X-Forwarded-*`, web socket upgrade support, and body/time limits.
6. Create initial platform admin through a controlled one-time provisioning procedure; never seed demo accounts in production.
7. Verify health endpoint, login, a test tenant, product listing, order creation with COD, verified sandbox/production STK callback, receipt download, tenant boundaries and restore procedure.
8. Configure uptime/error monitoring and database backup alerts. Run a restore drill before go-live.

## Daraja callback operations
`POST /api/payments/mpesa/callback` requires JSON callback body with the expected `Body.stkCallback` format and a known checkout request ID. Callback body is persisted on the payment. Initiation remains pending until callback; duplicates are ignored after paid. Review current Safaricom callback security/reconciliation guidance, protect public ingress at the edge, alert on unknown IDs and compare with settlement statements. Never manually mark transactions paid based only on an STK request response.

## Rollback
- Prefer a forward-only Prisma migration fix. Take/verify a DB backup before a schema release.
- Roll application code back to the previous build if needed; keep schema changes backward-compatible across one release.
- Do not restore a whole production database without following an approved incident plan.
