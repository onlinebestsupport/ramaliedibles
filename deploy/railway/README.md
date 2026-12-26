# Railway deployment — one MySQL database

## Supported architecture

The production project is `RAMALI_EDIBLES`, with two services: `ramali_edibles` (the web application) and `MySQL` (the only application database). The database service uses Railway's MySQL template and the official MySQL image. It is not built from this application's GitHub repository.

The existing database volume, `mysql-volume`, is mounted at `/var/lib/mysql` in **MySQL**. Preserve this mount and the existing records. The database's data directory is not a connection string and is not a web-service folder.

## 1. Keep the existing MySQL service

For the current project, do not add another database service, recreate MySQL, move its volume or change its image as part of routine application updates. The verified source image is `mysql:9`. Review and test any future version change separately before applying it to production.

If provisioning a separate new environment, add Railway's MySQL database template rather than an application GitHub service. Keep its template-generated connection variables and mount the database volume at `/var/lib/mysql`. Initialize a new environment using reviewed migrations or an intended logical backup; do not overwrite the current production database.

Keep database access private. Normal application operation does not require a public MySQL domain or TCP proxy.

## 2. Configure the web service

The web service is connected to `onlinebestsupport/ramaliedibles`, branch `main`, with the repository root as its source directory. GitHub updates to that branch can trigger automatic web deployments.

| Web variable | Configuration |
| --- | --- |
| `RAILWAY_DOCKERFILE_PATH` | `Dockerfile.railway` |
| `NODE_ENV` | `production` |
| `PORT` | `8080` |
| `DATABASE_URL` | `${{MySQL.MYSQL_URL}}`, or the existing working private connection reference |
| `JWT_SECRET` | A strong, unique random signing secret |
| `SESSION_SECRET` | A separate strong, unique random secret |
| `ADMIN_EMAIL`, `ADMIN_NAME`, `ADMIN_PASSWORD` | Preserve the existing server-side administrator configuration |

Use Railway's reference-variable editor to select the MySQL service's connection URL. If the service has a different name, use its actual name in the reference. Both services must be in the same project environment. Never put real credentials in GitHub or client-side code.

Keep the existing working connection variables during this cleanup. Do not reset the administrator password or rotate signing secrets unintentionally. Setting administrator variables is not proof that an account has been created; verify the intended account-management flow separately.

Leave custom build and start commands blank unless deliberately overriding the Dockerfile. The web Dockerfile installs dependencies, builds the application and runs `node scripts/railway-start.mjs`.

## 3. Startup does not modify the schema

The startup script checks MySQL connectivity and launches `dist/index.js`. It does not synchronize, create, alter or drop tables. Expected log messages are:

```text
[railway-start] Database is ready.
[railway-start] Starting production server...
[Oil Ledger] Server listening on port 8080
```

For a connectivity-only check, use:

```bash
node scripts/railway-start.mjs --check-db
```

The former `--schema-only` argument is retained as a compatibility alias for this read-only connectivity check. It no longer initializes the schema.

The current database already has an initialized application schema. Future schema changes require a reviewed migration, an isolated test and a recoverable backup. Do not apply old SQL snapshots or destructive schema synchronization automatically at startup.

## 4. Health and public domain

Use `/api/health` for an HTTP health check, with an appropriate startup timeout. The application listens on the configured `PORT` (currently `8080`). Keep the existing public domain:

https://ramaliedibles.up.railway.app

A successful health response includes `ok: true`. Health checks establish that the web server responds; verify a database-backed read separately. Neither check proves staff login, permissions or full ERP workflows are correct.

## 5. Authentication and acceptance checks

The current Railway code uses email/password authentication, bcrypt password hashes and JWT cookie sessions. Manus OAuth is disabled. Keep secrets server-side and verify login, logout, staff roles, client access and account administration on the Railway domain before business use.

Verify company/GST settings, opening balances, quantities and unit conversions, product pricing, FIFO costs, invoices, payments and financial reports using an appropriate test process. Do not create or cancel real business transactions merely to check deployment health.

## 6. Backups and persistence

Arrange regular recoverable backups using an available Railway backup feature or scheduled logical MySQL backups stored outside the database volume. The last verification showed automatic backups were off. A volume preserves files across container replacement but cannot recover records that were accidentally deleted or overwritten.

Test restoration into a separate database. Do not delete the production service or wipe its volume as a troubleshooting step. Database service restarts and redeployments can cause an interruption; schedule them deliberately. Monitor storage usage and resize before the volume fills.

The repository contains source and schema artifacts, not a copy of live business records. Any intended data import is a separate, backed-up migration and must not replace existing data by accident.

## Official references

[Railway MySQL](https://docs.railway.com/guides/mysql), [volumes](https://docs.railway.com/guides/volumes), [variable references](https://docs.railway.com/guides/variables), [Dockerfiles](https://docs.railway.com/guides/dockerfiles), [GitHub autodeploys](https://docs.railway.com/guides/github-autodeploys) and [health checks](https://docs.railway.com/deployments/healthchecks).
