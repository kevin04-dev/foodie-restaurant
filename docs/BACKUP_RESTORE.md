# Backup & Recovery

Foodie Pro runs on **one** PostgreSQL database (`foodiepro`). Everything the
business depends on — orders, customers, products, payments, staff — lives there.
This document covers how to back it up safely and how to restore it.

> **Rule:** take and _verify_ a backup before any schema change, data import or
> deployment. A dump file existing is not proof it is usable — this procedure
> restores into a scratch database to prove it.

---

## 1. One-command verified backup

From the project root (PowerShell):

```powershell
$env:FOODIE_PGPASSWORD = "your-postgres-password"   # never hardcode in the script
powershell -NoProfile -ExecutionPolicy Bypass -File backend/scripts/backup-databases.ps1
```

What it does, in order:

1. Dumps `foodiepro` **and** `foodie_db` to `C:\backups\foodie\<yyyy-MM-dd-HHmm>\`
   — deliberately **outside** the project folder so a repo wipe cannot take the
   backups with it.
2. Verifies each archive by reading its table of contents (`pg_restore -l`).
   A truncated or empty dump fails loudly.
3. Records row counts for every table to `row-counts-before.txt` alongside the dump.
4. **Restore-tests** the `foodiepro` dump into a throwaway database
   (`foodie_restore_check`), asserts the product count matches, then drops it.
5. Prints `BACKUP OK` only if all of the above succeeded.

Keep at least:

- **7 daily** backups (rolling),
- **4 weekly** (off-machine / cloud storage),
- **1 quarterly** archived for a year.

Copy the folder off the machine — a backup on the same disk as the database does
not protect against disk failure.

---

## 2. Manifest to record with each backup

| Item                                                  | Value |
| ----------------------------------------------------- | ----- |
| Date / time                                           |       |
| `foodiepro` size                                      |       |
| Products / Categories / Orders / Payments / Customers |       |
| Application version (git commit)                      |       |
| Location (local + off-site copy)                      |       |

---

## 3. Restoring

### 3.1 Restore into the live database (disaster recovery)

> Stop the API first so no writes occur mid-restore.

```powershell
$pg = "C:\Program Files\PostgreSQL\18\bin"
$env:PGPASSWORD = "your-postgres-password"

# 1. Stop the API
Get-NetTCPConnection -LocalPort 5000 -State Listen | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force }

# 2. Move the current (broken) database aside rather than dropping it
& "$pg\psql.exe" -U postgres -h localhost -c "ALTER DATABASE foodiepro RENAME TO foodiepro_broken_$(Get-Date -Format yyyyMMddHHmm);"

# 3. Recreate empty and restore the verified archive
& "$pg\psql.exe" -U postgres -h localhost -c "CREATE DATABASE foodiepro;"
& "$pg\pg_restore.exe" -U postgres -h localhost -d foodiepro --no-owner --no-privileges "C:\backups\foodie\<stamp>\foodiepro.dump"

# 4. Verify row counts match row-counts-before.txt
cd backend
npx prisma migrate status      # must report "up to date"
```

Renaming (not dropping) the old database keeps it available for comparison until
you are satisfied, then remove it in your own time.

### 3.2 Restore into a scratch database (verification / drill)

```powershell
& "$pg\psql.exe" -U postgres -h localhost -c "DROP DATABASE IF EXISTS foodiepro_test;"
& "$pg\psql.exe" -U postgres -h localhost -c "CREATE DATABASE foodiepro_test;"
& "$pg\pg_restore.exe" -U postgres -h localhost -d foodiepro_test --no-owner --no-privileges "C:\backups\foodie\<stamp>\foodiepro.dump"
```

Point `DATABASE_URL` at `foodiepro_test` to run destructive tests safely.
**Never** run destructive tests against `foodiepro`.

---

## 4. Scheduled backups (recommended for production)

Windows Task Scheduler — create a daily task running:

```
powershell -NoProfile -ExecutionPolicy Bypass -File "C:\path\to\backend\scripts\backup-databases.ps1"
```

with `FOODIE_PGPASSWORD` supplied via a machine-level environment variable or a
secret store, not on the command line. Add a second task that copies
`C:\backups\foodie\*` to off-site storage.

---

## 5. What is NOT in the backup

- Files uploaded by owners under `backend/uploads/` (if cloud image hosting is
  used instead, they are external). Back up this folder separately.
- `.env` and credentials — store these in a password manager / secret store.
- External provider state: M-Pesa statements, SMTP, WhatsApp templates. Reconcile
  payments against Safaricom statements independently of this backup.

---

## 6. Recovery drills

Do this **quarterly**:

1. Run the backup script.
2. Restore into `foodiepro_test`.
3. Start the API against it on a spare port and confirm the storefront and admin
   dashboard load with expected counts.
4. Record the time taken — that is your real RTO.

**Targets:** RPO ≤ 1 day (daily backups), RTO ≤ 2 hours (single-machine restore).
