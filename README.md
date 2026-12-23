# Oil Ledger — Ramali Edibles ERP

Full React/Express/tRPC/Drizzle source for multi-unit edible-oil inventory, purchases, manufacturing/packing, distributors, GST quotations/orders/invoices, transport, payments, expenses, notifications and financial reports.

## Railway export status

This package includes the complete saved application source, lockfile, assets, schema, tests and Railway-specific Dockerfiles. The database configuration keeps MySQL and stores its data inside a Railway volume mounted at `/app/data` on the **MySQL service**.

**Authentication has not been migrated.** The application still uses Manus sign-in, which cannot complete on a Railway domain. Replace it with email/password login or an external authentication provider before using this deployment for business records. No fake login or authentication bypass is included.

No passwords, API keys, live environment files, Git history, dependencies or live database records are included. Existing sample/business records remain in the Manus database. The SQL file creates empty tables; it is not a data backup.

## Repository upload

Extract the ZIP. Upload the **contents** of the `oil-ledger` folder to the root of your GitHub repository. `package.json`, `pnpm-lock.yaml`, `client/`, `server/`, `shared/`, `drizzle/`, `Dockerfile.railway` and `Dockerfile.mysql` must be at the repository root. Include hidden configuration files and the `patches/` folder. Prefer a private repository. Do not upload the ZIP itself as your application source.

For an existing repository, preserve its Git history and your unrelated files. Never commit `.env` files or replace existing data with this empty schema without a backup.

## Railway setup

Read [deploy/railway/README.md](deploy/railway/README.md) for the service configuration, variables, volume mounting, initial schema setup, health check, domain and backups.

There are two services: Oil Ledger (web) and MySQL (database). Use `Dockerfile.railway` for web and `Dockerfile.mysql` for MySQL. Railway's Dockerfile path variable selects the correct file for each service. The original `Dockerfile` is retained for the existing Manus version.

## Development commands

Use Node.js 22 and pnpm 10.18.0.

```bash
corepack enable
corepack prepare pnpm@10.18.0 --activate
pnpm install --frozen-lockfile
pnpm check
pnpm test
pnpm build
```

`pnpm dev` starts development mode. `pnpm start` serves an existing production build. `node scripts/railway-start.mjs` waits for MySQL, creates missing tables non-destructively, then starts production mode. `node scripts/railway-start.mjs --schema-only` only initializes the schema.

The existing app expects a MySQL connection URL in `DATABASE_URL`, not `/app/data` or a SQLite filename. Date, GST, unit conversion, FIFO stock and financial rules are in `shared/erp.ts` and `server/erp/`.

## Testing safety

The integration suite skips itself unless `MANUS_WEBDEV_TEST_ACTIVE=1`. Do not set that flag against a real database. Use an isolated MySQL-compatible test environment. The earlier saved source passed 11 domain/auth tests and 21 isolated integration tests; the production build passed.

The added Railway deployment files are provided for configuration and have not been deployed to Railway. A healthy `/api/health` response proves the web process is responding, not that external sign-in works.

## Before real use

Complete the authentication migration, assign staff roles, verify company/GST details, product units/densities/HSN rates and opening balances, and configure database backups. GST reports are management summaries, not government filing. E-way references are entered manually. In-app notifications are stored in MySQL; external owner notifications still require a supported provider and server-side credentials.
