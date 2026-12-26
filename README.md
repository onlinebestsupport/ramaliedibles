# Oil Ledger — Ramali Edibles ERP

React/Express/tRPC/Drizzle application for multi-unit edible-oil inventory, purchases, manufacturing and packing, distributors, GST quotations/orders/invoices, transport, payments, expenses, notifications and financial reports. The repository also includes a public storefront and client portal.

## Distributor storefront

The public catalogue is `/` (also `/store`), distributor application/login is `/client-auth`, approved distributors order at `/portal`, and staff sign in at `/staff-login` with the ERP dashboard at `/dashboard`. Manufacturer Admin reviews applications at `/distributors` and controls product publication, released quantity, order pause and out-of-stock visibility in Products.

Product photos support four/six discrete side views, horizontal swipe/rotation and available top/bottom views. Actual JPEG/PNG/WebP uploads persist in the existing database. Approved distributor purchases create real sales orders with server-derived GST and reserved stock; the existing invoice/dispatch workflow fulfils them. No payment gateway is added.

This feature needs the explicit additive database migration before deployment. New released quantities default to zero and ordering disabled; existing clients require approval while staff credentials remain unchanged. Read [the distributor rollout and isolated-test guide](docs/distributor-portal-migration.md). Do not merge a feature branch to auto-deploying main before migration/deployment approval.

## Supported production setup

Use one Railway MySQL database for the application. The web service and database service are separate services, not two databases.

| Component | Configuration |
| --- | --- |
| Web service | `ramali_edibles`, built with `Dockerfile.railway` |
| Database service | Railway's `MySQL` template, using the official MySQL image |
| Database storage | `mysql-volume` attached to **MySQL**, mounted at `/var/lib/mysql` |
| Connection | Web service `DATABASE_URL` references the MySQL service's private connection URL |
| Authentication | Email/password with bcrypt and JWT cookie sessions; Manus OAuth is disabled in the Railway server |
| Public application | https://ramaliedibles.up.railway.app |

Keep the existing database service, volume and connection variables. Do not recreate the database, rename a populated volume mount or replace business records with an empty schema. Database access uses the MySQL network connection; the web service does not open the database's data directory directly.

Read [the Railway deployment guide](deploy/railway/README.md) for the supported configuration, startup behavior and backup requirements. The root `Dockerfile` belongs to the original Manus build; Railway explicitly uses `Dockerfile.railway` for the web service.

## Safe startup and database changes

`node scripts/railway-start.mjs` waits for MySQL connectivity and starts the production server. It does **not** create, alter, drop or synchronize database tables. `node scripts/railway-start.mjs --check-db` checks connectivity without starting the web server.

The existing production schema is already initialized. Prepare future schema changes as reviewed migrations, test them on an isolated database, and take a recoverable backup before applying them. Never run destructive schema synchronization automatically during web startup.

## Development

Use Node.js 22 and pnpm 10.18.0. Railway's web Dockerfile supplies its build and startup commands.

```bash
corepack enable
corepack prepare pnpm@10.18.0 --activate
pnpm install --no-frozen-lockfile
pnpm check
pnpm test
pnpm build
```

`pnpm dev` starts development mode. `pnpm start` serves an existing production build. Unit conversion, GST, FIFO stock and financial rules are implemented in `shared/erp.ts` and `server/erp/`.

Never commit actual `.env` files, passwords, connection strings, dependency directories, build outputs or live database records. `.env.railway.example` contains placeholders only. The SQL snapshots in the repository are schema artifacts, not backups of business data.

## Before business use

Verify staff login/logout and role permissions, company/GST details, product units and densities, HSN/GST rates, opening balances, stock values and financial reports. The live health endpoint and a public database-backed query have been verified; that is not a full ERP transaction test.

Arrange regular recoverable backups. The last Railway verification showed automatic database backups were off. A persistent volume is not a backup. GST reports are management summaries, not government filing; e-way references are entered manually.

Run integration tests only against an isolated test database. Do not enable write-based test fixtures against the production database.
