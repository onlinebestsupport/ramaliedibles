# Distributor storefront rollout

## Production changes

This feature extends the existing Railway application and its existing MySQL database. Do not create another database, change `/var/lib/mysql`, reset staff passwords or run a forced schema push.

`node scripts/migrate-distributor-portal.mjs` is read-only preflight. It requires the existing `products`, `users` and `sales_docs` tables; checks metadata, existing feature-table columns/indexes and normalized duplicate-email groups; and prints no account email values or credentials. An incomplete existing feature table stops preflight for a separately reviewed additive repair. The zero-default reservation-allocation tracking column can be added safely to an otherwise complete earlier feature table.

`node scripts/migrate-distributor-portal.mjs --apply` explicitly applies the reviewed additive changes. A missing `DATABASE_URL`, a duplicate-email conflict or an incompatible partial schema fails nonzero. No rows are deleted, merged, normalized, automatically approved or credential-reset by the migration. MySQL DDL is not generally transactional: take a recoverable backup first, and do not assume code rollback undoes schema changes.

The migration adds:

- Product released-stock, ordering enable/pause and hide-when-unavailable fields. Released quantity defaults to **zero** and ordering defaults to **disabled**. Existing publication and product prices remain unchanged.
- User approval status defaulting to **pending**, a nullable customer link and a unique email index. Staff accounts are not gated by the approval field. Existing clients must complete/review an application; an existing pending client with no application can do so using its existing email/password, without a password reset.
- A sales-document channel defaulting to **staff**.
- `distributor_applications`, `distributor_reservations` and `product_images`, with their unique/index constraints. Reservations record the released allocation actually consumed, so invoice cancellation cannot restore more than was deducted. Raster product images persist in MySQL MEDIUMTEXT, not the web filesystem.

An approved distributor order reserves quantity. Invoicing consumes the hold and released allocation; order cancellation releases a hold, and invoice cancellation restores only the allocation actually consumed. Other stock issues cannot consume active distributor holds. Manufacturer product publication and distribution controls require Admin, even through direct API calls.

## Isolated verification

Run from the repository using Node 22 and pnpm 10.18.0. The test fixture contains the 27 historical/current tables and no live business records. `--schema` loads it into a fresh isolated engine instead of copying a configured database; it must **not** be combined with `--empty-db`. Never override the injected `DATABASE_URL`.

```sh
pnpm install --frozen-lockfile
pnpm check
pnpm build

# Read-only defaults, duplicate blocking, additive preservation, idempotency,
# and safe refusal of incomplete existing feature schemas.
manus-webdev-test run --db ramali_migration_preservation \
  --schema scripts/test/pre-distributor-schema.sql --no-redis \
  --strip-env MANUS_API_URL,MANUS_API_KEY,BUILT_IN_FORGE_API_URL,BUILT_IN_FORGE_API_KEY \
  -- node scripts/test/migration-preservation.mjs

# All domain, identity/media and existing ERP regression tests.
manus-webdev-test run --db ramali_erp_regression \
  --schema scripts/test/pre-distributor-schema.sql --no-redis \
  --setup 'node scripts/migrate-distributor-portal.mjs --apply' \
  --strip-env MANUS_API_URL,MANUS_API_KEY,BUILT_IN_FORGE_API_URL,BUILT_IN_FORGE_API_KEY \
  -- pnpm test

# Real HTTP login/application/approval/order/invoice/media flow.
manus-webdev-test run --db ramali_portal_http \
  --schema scripts/test/pre-distributor-schema.sql --no-redis \
  --setup 'node scripts/migrate-distributor-portal.mjs --apply' \
  --server 'NODE_ENV=production node dist/index.js' \
  --env JWT_SECRET=isolated-portal-signing-key-2026 \
  --strip-env MANUS_API_URL,MANUS_API_KEY,BUILT_IN_FORGE_API_URL,BUILT_IN_FORGE_API_KEY \
  -- node scripts/test/portal-http.mjs
```

Test scripts refuse to run outside `MANUS_WEBDEV_TEST_ACTIVE=1`; the HTTP script permits only the runner's loopback server. They do not write to production or send external owner notifications. Their fixture accounts and images are test-only and are not deployed business records.

## Production rollout order

1. Keep the feature branch off main while checking it. Main automatically deploys to Railway.
2. Confirm a recoverable database backup and run the migration read-only in the existing web/MySQL environment.
3. Review the exact metadata output and obtain explicit production migration/deployment approval. Resolve any duplicate or partial-schema conflict separately; do not delete accounts automatically.
4. Apply the tested additive migration once using the existing private `DATABASE_URL`, then rerun preflight to verify no required change remains.
5. Merge/deploy the tested feature commit to main and verify Railway deployment, health, safe catalogue and staff login. Keep the existing volume and credentials.
6. The manufacturer uploads actual front/right/back/left and optional top/bottom photos, publishes products, sets released quantities and enables ordering. Review distributor applications before they can sign in and order.

Public routes are `/` and `/store`; distributor application/login is `/client-auth`; approved shopping is `/portal`; staff login is `/staff-login`; the ERP dashboard is `/dashboard`; approvals are `/distributors`. Four or six photos are discrete side views, not a continuous 3D model. Wholesale orders use the existing ERP fulfilment/invoice/dispatch workflow; no payment gateway has been added.
