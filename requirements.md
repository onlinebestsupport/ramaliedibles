# Ramali Edibles — Oil Ledger requirements

## Product and business workflows

Maintain the existing edible-oil ERP and the user-approved Golden Press Ledger design. Support gingelly, coconut and groundnut oils, raw stock, packing materials and finished packs. Maintain base stock in millilitres, grams or whole pieces, with litre/kilogram entry, density conversions, bottle sizes, batches and godowns. Retain purchases and landed costs, manufacturing recipes and packing, yield and wastage, quotations, sales orders, GST invoices, FIFO cost of goods, payments, expenses, profit and loss, transport and management reports.

Preserve supplier and customer/distributor masters, GST states, credit terms and balances. Calculate CGST/SGST or IGST from company and place-of-supply states. Invoices issue stock and recognise costs; orders do not issue inventory until invoiced. Protect one-time source conversion and cancellation. Government GST filing and e-way bill generation are not integrated; references are recorded manually.

## Public catalogue

The front page at `/` and its `/store` alias are a public catalogue, including for signed-in staff. Show active products that the manufacturer has published, product descriptions, sale prices, pack information and actual product photos. Provide search and oil-type filters and a responsive iPhone-friendly layout.

Provide an interactive multi-angle product viewer using uploaded front, right, back and left photos, optionally top and bottom. Horizontal swipe/drag and direction controls change sides; vertical controls select available top/bottom photos. Support existing longer image sequences for horizontal rotation. Missing views remain unavailable rather than being fabricated. Four or six still photos are discrete views, not a continuously rotatable 3D model.

Manufacturer photo controls accept image URLs and compressed JPEG, PNG or WebP files. Persist uploaded product photos in the existing database, not the ephemeral web filesystem. Decorative images must not be presented as photographs of Ramali products.

Public APIs expose only sale information and the manufacturer's released distributor quantity. They must not expose purchase prices, average costs, godown balances, raw stock movements or credentials.

## Distributor applications and access

Prospective distributors apply through `/client-auth` with contact name, email, password, business name, phone, business address, city, state, pincode and optional GSTIN. Submission creates a pending request, not permission to log in or buy. The manufacturer reviews requests in a separate admin-only distributor-approval screen. Approval links the applicant to an ERP distributor/customer account; rejection records a reason. Approval does not grant staff permissions.

Approved distributors sign in with the email/password entered at application. Pending and rejected applicants cannot log in, keep an approved session or order. Existing client accounts are not silently approved; the migration defaults them to pending while staff access remains unaffected. API responses never contain password hashes.

Show a visible **Admin Login** button on the public front page, including narrow mobile screens, linking to `/staff-login`. The manufacturer-facing login page and submit button use **Admin Login**, not Staff Login. Preserve this existing URL, email/password authentication, the ERP dashboard at `/dashboard` and all existing ERP module routes. Authorized staff use the same sign-in endpoint but receive only their assigned role permissions; the button label never grants administrator access. Existing credentials are not reset.

Only the admin manages staff accounts and assigns their controls. Provide staff account creation with a name, unique email, password and a limited Accounts, Stores or Sales role, plus the existing administrator-only role management. Use the existing server-enforced role presets rather than introducing custom per-user permission settings. Keep distributors out of staff-role management and prevent self-escalation or removal of the last administrator. This follow-up does not require a database schema change or automatic creation of production accounts.

## Manufacturer-controlled availability

For each product, the manufacturer controls publication, whether distributor ordering is enabled, the quantity released to distributors, and whether an out-of-stock product stays visible with a disabled button or is hidden.

Released quantities are base stock units: ml, g or pieces. The interface also explains litre/kilogram equivalents. Available distributor quantity is the non-negative minimum of physical stock and manufacturer allocation, less active distributor reservations. A public quantity is never permission to purchase without approval.

New allocation values default to zero and ordering defaults to disabled. The manufacturer must intentionally release a quantity and enable ordering. Do not automatically expose all physical inventory to distributors. Revalidate quantities and settings transactionally at order placement and protect concurrent orders from overselling.

## Real ordering and ERP integration

An approved distributor can build a cart and place a real wholesale sales order from the catalogue. The server controls product prices, GST, customer identity and totals; the client supplies product IDs, quantities and optional notes, not arbitrary rates or discounts. Store orders in the existing sales-document tables with a distributor channel and reserve their quantities while awaiting fulfilment.

Distributors can view only their own orders and cancel their own eligible, un-invoiced orders. Cancellation releases reservations. Manufacturer staff use the existing ERP order-to-invoice workflow, respecting the reserved quantities, FIFO inventory and GST calculations. Invoicing consumes the relevant reservations and released allocation; ordinary staff invoices cannot consume other distributors' active holds. No payment gateway or automatic shipping integration is added.

## Data, hosting and delivery safeguards

Continue using the existing Railway web service and one official Railway MySQL service with `mysql-volume` mounted at `/var/lib/mysql`. Preserve existing business data, staff accounts and the database volume. The volume is not a backup.

Develop on a separate feature branch because GitHub main automatically deploys to live Railway. Use an explicit, tested, additive and idempotent migration with read-only preflight by default. Do not run forced schema synchronisation on web startup, delete records, deduplicate accounts automatically or reset staff passwords. Duplicate email conflicts must be reported before adding a unique email index.

Tests that write data or apply migrations must use a fresh isolated MySQL-compatible database, never production. Validate calculations, approvals, permissions, media access, reservations, concurrent quantity limits, cancellation and invoice conversion. Run type checking and production build before deployment. Obtain confirmation of the exact production schema changes and their defaults before applying them and deploying the feature branch.
