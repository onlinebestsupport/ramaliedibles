# Ramali Edibles — Oil Ledger architecture

## Deployment and source of truth

The authoritative application source is `onlinebestsupport/ramaliedibles`, deployed to Railway at `https://ramaliedibles.up.railway.app`. The web service uses `Dockerfile.railway`, Node 22 and pnpm 10.18.0. One official Railway MySQL service stores business data on `mysql-volume`, mounted at `/var/lib/mysql`. The original Manus project is a separate historical working copy and must not have its repository or deployment configuration replaced.

The web filesystem is ephemeral. Store financial records, distributor applications, reservations and uploaded product photos in MySQL. Keep production startup limited to connectivity checks and serving the application. Database migration is an explicit operation, not startup schema synchronisation. GitHub main auto-deploys; feature work remains on `feature/distributor-portal` until migration and deployment approval.

## Stack and repository structure

- `client/src`: React 19, Vite 7, TypeScript, Wouter, Tailwind 4, shadcn/Radix UI and Recharts.
- `server/_core`: Express HTTP bootstrap, tRPC context/middleware, cookies and optional legacy Manus helpers.
- `server/auth.ts`: bcrypt password verification and JWT cookie sessions for Railway email/password accounts.
- `server/erp`: business routers, transactions, inventory/FIFO helpers, sales, reports and distributor services.
- `shared`: unit conversion, price/GST calculations, role permissions, availability rules and product-media parsing.
- `drizzle/schema.ts`: MySQL table definitions. Historical SQL snapshots are not automatically applied to production.
- `scripts`: manual deployment/admin utilities and an explicit additive distributor migration.

Environment values are server-only. `DATABASE_URL`, `JWT_SECRET` and existing Railway variables remain unchanged. Optional legacy helper environment aliases do not enable Manus OAuth or replace Railway authentication.

## Design

Retain the approved Golden Press Ledger identity: warm cream surfaces, olive text and navigation, restrained gold accents, editorial product presentation and legible financial tables. The public catalogue is product-led rather than an ERP dashboard. Staff screens keep the existing compact shell, forms, tables and status treatments. Mobile layouts prioritise catalogue browsing, swipeable photos, large quantity controls and readable order/application status.

Use actual manufacturer-provided product photos. Multi-angle imagery is a set of discrete sides; do not imply six images create arbitrary 3D rotation. Keep missing sides explicitly unavailable and provide keyboard and visible controls alongside gesture interaction.

## Routes

| Route                     | Audience                              | Purpose                                                                                                                          |
| ------------------------- | ------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `/`, `/store`             | Public, clients and staff             | Published product catalogue                                                                                                      |
| `/client-auth`            | Public applicants                     | Distributor application and approved-account login                                                                               |
| `/staff-login`            | Manufacturer admin and assigned staff | Admin Login; existing ERP authentication URL retained                                                                            |
| `/portal`                 | Approved distributors                 | Cart, real orders and own-order history                                                                                          |
| `/dashboard`              | Authorised staff                      | ERP dashboard                                                                                                                    |
| `/products`               | Product-authorised staff              | Product masters, media and manufacturer distribution controls                                                                    |
| `/distributors`           | Admin manufacturer                    | Application review and approval                                                                                                  |
| `/customers`              | Authorised staff                      | Existing ERP customer/distributor master register                                                                                |
| Other existing ERP routes | Authorised staff                      | Inventory, suppliers, purchases, manufacturing, sales, transport, payments, expenses, reports, settings, users and notifications |

The catalogue is outside the authenticated staff shell so signed-in staff can still inspect the public front page. Distributor permissions are distinct from staff roles. Approval never grants Admin, Accounts, Stores or Sales access.

The public header exposes Admin Login at `/staff-login` on desktop and mobile. Administrator-only `/users` management creates non-client staff accounts with bcrypt-hashed passwords and the existing Accounts, Stores or Sales permissions. Staff creation does not overwrite existing accounts, return password hashes, send external notifications or require new schema. Distributor accounts remain in the separate approval workflow and cannot be assigned staff roles there. The login label does not change authentication or grant staff administrator privileges.

## Distributor identity and approval

Applications create `users` with `isClient=true`, an approval status and a separate application record. Passwords are hashed. A transaction reviews the request, creates/links the ERP customer and updates approval state consistently. Unique email handling prevents duplicate application accounts; a pre-existing duplicate blocks migration rather than triggering record deletion.

Authentication rejects pending or rejected clients and context invalidates such sessions. Staff access is governed by the existing role checks, not client approval status. `auth.me` and login return safe user projections without `passwordHash`. The approved-distributor tRPC procedure checks client status and linked active customer before commerce operations.

## Availability and reservations

Product controls add a released distributor-stock limit, ordering enable/pause flag and hide-when-unavailable flag. Existing publication remains `visibleToClients`. Admin owns manufacturer controls; other product-authorised staff cannot override them indirectly by omitting fields during ordinary edits.

For a product, available base quantity is:

`max(0, min(released allocation, physical stock) - active reservations)`

The equivalent implementation subtracts reservations from both limits before taking the minimum. Piece quantities are whole numbers. Stock and prices remain in existing ERP units; the frontend may show litres/kilograms while submitting base ml/g/pieces.

The storefront projects only safe sale fields and this limited quantity. It never exposes average cost, purchase price, godown IDs or raw ledger entries. Unpublished/inactive products are absent. Paused and unavailable products have disabled ordering; hide-when-unavailable may remove them from the catalogue.

## Ordering and financial integration

An approved distributor places a server-priced order. The backend validates publication, ordering status, quantity, customer and current physical/allocation limits in a transaction. Lock product rows in stable ID order for concurrent order placement and corresponding invoice stock changes. Store documents/items in the existing sales tables, tagged with the distributor channel, and create active quantity reservations.

An un-invoiced cancellation releases reservations. Staff order-to-invoice conversion verifies the source order once, respects active reservations, calculates existing GST/FIFO costs, issues stock and consumes released allocation. Other staff invoices must leave sufficient physical stock for active distributor reservations. Distributor reads and cancellations are scoped to the caller's linked customer; no cross-customer order access is allowed.

This is wholesale ordering awaiting manufacturer fulfilment, not online payment checkout. Existing dispatch, payments, invoice printing and reports remain the operational workflows.

## Product media

URL-based main/six-side photos remain supported. Compressed JPEG, PNG and WebP uploads are capped at 450 KB decoded per image, validated as raster data and persisted as base64 MEDIUMTEXT in `product_images`, keyed by product/view. A durable `/api/product-images/:id` route decodes and serves the correct MIME type. Published active products allow public image reads; staff may inspect hidden-product media with product-read permission. No SVG/HTML upload or anonymous image write is supported.

Canonical `images360` metadata maps `front`, `right`, `back`, `left`, `top`, and `bottom` to URLs; parsers retain legacy arrays and longer horizontal frame sequences. Saving a new product precedes uploading its images.

## Migration and testing

The distributor migration adds columns/tables/indexes only and is idempotent through metadata checks. Its default mode is read-only preflight; `--apply` explicitly writes schema. New product allocation is zero and distributor ordering disabled. Existing clients default to pending; existing staff are unaffected. No automated approval, deletion, credential reset or forced schema push is permitted.

Use `manus-webdev-test` with a fresh empty MySQL-compatible database and explicit historical-current schema fixture, then replay the feature migration. Run domain tests, real tRPC integration tests, migration idempotency/preservation checks, type checking and production build. Any production migration requires exact-change confirmation; verify live health, safe catalogue and Railway revision only after authorised deployment.
