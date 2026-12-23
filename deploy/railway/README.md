# Railway deployment — MySQL volume at /app/data

## What this package does

Run two services in one Railway project. The web service uses `Dockerfile.railway`. The database service uses `Dockerfile.mysql` and a persistent volume mounted at `/app/data`; MySQL writes its data files to `/app/data/mysql` inside that volume.

The source still uses Manus authentication. This package prepares the database and container configuration, but sign-in must be replaced before the app is usable on a Railway domain. Authentication was not silently changed because the replacement provider has not been selected.

## 1. Update GitHub

Extract the ZIP and upload the contents of `oil-ledger/` to your repository root. Include hidden configuration files, `patches/`, `scripts/` and `drizzle/`. Keep the repository private unless you intend to publish the source. Do not upload `node_modules`, `dist`, real `.env` files or database data.

## 2. Create the Railway project and database service

Create a Railway project and add a service from the GitHub repository. Name it exactly `MySQL`. Keep the source root at the repository root.

In that service's Variables tab, add:

| Variable | Value |
| --- | --- |
| `RAILWAY_DOCKERFILE_PATH` | `Dockerfile.mysql` |
| `MYSQL_DATABASE` | `oil_ledger` |
| `MYSQL_USER` | `oil_ledger` |
| `MYSQL_PASSWORD` | A strong, unique random hex password |
| `MYSQL_ROOT_PASSWORD` | A different strong, unique random hex password |

Use actual passwords only in Railway's Variables tab. A password generated with `openssl rand -hex 32` avoids URL-encoding problems in the connection URL. Do not use the placeholder passwords from `.env.railway.example`.

Leave the custom build/start commands blank. The Dockerfile inherits the official MySQL entrypoint, which initializes the database and user. A custom start command could bypass that setup. Do not expose MySQL with a public HTTP domain or TCP proxy for normal app operation.

This is a custom MySQL service, not Railway's unchanged managed MySQL template. You are responsible for its configuration, backups and upgrades.

## 3. Attach the database volume before its first deployment

Create a volume from Railway's project canvas or command palette. Connect it to the **MySQL** service and set its mount path to:

```text
/app/data
```

Then apply the staged changes and deploy MySQL. Check the logs for successful initialization and readiness for connections.

Do not attach the database volume only to the web service. Do not set `DATABASE_URL=/app/data`; the app connects over MySQL's network protocol. Do not change the mount path of a populated volume without a backup and migration plan.

The Dockerfile uses a child directory, `/app/data/mysql`, for database files. The persistent volume's mount point is still exactly `/app/data`.

## 4. Add the Oil Ledger web service

Add a second service from the same GitHub repository and name it `Oil Ledger`. Keep its source root at the repository root.

Add these variables to the web service:

| Variable | Value |
| --- | --- |
| `RAILWAY_DOCKERFILE_PATH` | `Dockerfile.railway` |
| `NODE_ENV` | `production` |
| `PORT` | `3000` |
| `DATABASE_URL` | The reference expression below |

```text
mysql://${{MySQL.MYSQL_USER}}:${{MySQL.MYSQL_PASSWORD}}@${{MySQL.RAILWAY_PRIVATE_DOMAIN}}:3306/${{MySQL.MYSQL_DATABASE}}
```

Use Railway's reference-variable editor/autocomplete. If you name the database service differently, update every `MySQL.` reference to match its exact name. Both services must be in the same project environment.

Leave custom build and start commands blank. The web Dockerfile installs the pinned dependencies, runs the production build, and starts `node scripts/railway-start.mjs`. Do not set a build command that connects to the database.

## 5. Initialize the empty database

Deploy the web service after MySQL is ready. The startup script waits for MySQL and runs `drizzle/recovered-schema.sql` using `CREATE TABLE IF NOT EXISTS`. It does not clear or import business data. Look for:

```text
[Railway] Schema ready. Existing tables and business records were preserved.
Server listening on port 3000
```

This bootstrap only creates missing tables; it is not a general schema-upgrade migration system. Future schema changes require explicit migrations and backups.

No separate pre-deploy command is required. If you need schema initialization without starting the web process, the included command is `node scripts/railway-start.mjs --schema-only`. Run it only in the intended environment.

## 6. Configure health and domain

In web service settings, add an HTTP health check with path `/api/health` and allow a 300-second startup timeout. Set the restart policy to restart on failure. Generate a public domain under Settings → Networking → Public Networking, targeting port 3000.

Visiting `https://YOUR-DOMAIN/api/health` should return:

```json
{"status":"ok"}
```

This confirms that the web server responds. It does not verify sign-in or business transactions.

## 7. Replace Manus sign-in before real use

The current frontend starts Manus OAuth in `client/src/const.ts`, and the backend handles its callback/session in `server/_core/`. Manus callbacks are tied to the Manus project's domain. Copying Manus environment variables cannot make them work on a Railway domain.

Choose and implement email/password login without public registration, or another real authentication provider. Preserve the user model and server role checks. Keep secrets server-side and configure secure HTTPS cookies. Do not add a fake Admin login or remove the permission checks to get past the login page.

No authentication credentials or replacement implementation are included in this ZIP. Do not assume the app is ready for staff use until login, logout, role access and account administration have been tested on the Railway domain.

## 8. Decide whether to move the existing data

The ZIP contains source code and an empty-table schema only. The preserved Manus sample/business data has not been exported. Either start with a fresh Railway database or export/import the intended data separately after taking a backup. Never upload a live MySQL data directory as though it were a SQLite file.

Keep the Manus copy intact during the transition. Compare product, party, stock, document and payment counts after any import. Verify stock values, receivables and reports before cutover.

## 9. Configure backups and test persistence

Enable Railway volume backups for MySQL and take an initial backup after setup/import. Also keep logical MySQL backups outside the database volume. A persistent volume is not itself a backup.

After authentication migration, add a test record, redeploy the web service and restart MySQL in a planned maintenance window. Confirm the record remains. Configure company/GST settings and opening balances before real invoicing.

Volume-attached services cannot use replicas, and redeploying them causes a brief interruption. Monitor volume usage and resize before it fills. Do not delete the database service or volume as a troubleshooting step.

## Configuration format

This package uses Dockerfiles plus Railway dashboard settings. It intentionally does not rely on `railway.json` or `railway.toml`: Railway's current documentation says new services cannot opt into the deprecated Config as Code mechanism. Use the current dashboard or Railway Infrastructure as Code if you later automate provisioning.

## Official documentation

- [Railway Dockerfiles](https://docs.railway.com/guides/dockerfiles)
- [Railway volumes](https://docs.railway.com/guides/volumes)
- [Railway variable references](https://docs.railway.com/guides/variables)
- [Railway MySQL](https://docs.railway.com/guides/mysql)
- [Railway health checks](https://docs.railway.com/deployments/healthchecks)
- [Railway public networking](https://docs.railway.com/guides/public-networking)
- [Railway Config as Code notice](https://docs.railway.com/guides/config-as-code)
