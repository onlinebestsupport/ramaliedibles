# Oil Ledger completion record

## Existing ERP

- [x] Golden Press Ledger styling, responsive navigation and Railway email/password sessions.
- [x] Server-enforced Admin, Accounts, Stores and Sales roles.
- [x] Raw oils, packing and finished products; ml/L/g/kg and whole-piece entry, density conversion and pack sizes.
- [x] Batch/godown stock, FIFO valuation, adjustments and cost-preserving transfers.
- [x] Suppliers, purchase orders, GST bills, landed charges and protected cancellation.
- [x] Manufacturing/packing recipes, component consumption, yield, wastage and conversion costs.
- [x] Customer/distributor masters, credit limits, payment terms and balances.
- [x] Quotations, sales orders and GST invoices, source conversion, CGST/SGST/IGST and printing.
- [x] Transport, challans, e-way references, freight and delivery tracking.
- [x] Payments, advances, aging, expenses, dashboard, P&L, GST and stock reports.
- [x] In-app alerts, company settings, staff role management and explicit business-data clearing.
- [x] One Railway MySQL database with the existing `/var/lib/mysql` volume and connectivity-only startup.

## Distributor storefront feature

- [x] Public `/` and `/store` catalogue with safe sale data, search, oil filters and released quantities.
- [x] Actual product URL/file media controls and durable MySQL-backed raster uploads.
- [x] Four/six discrete side views, horizontal rotation/swipe, available top/bottom controls and legacy frame parsing.
- [x] Complete distributor application, pending review and approval-gated login using signup credentials.
- [x] Admin application review linked to the existing ERP customer/distributor account.
- [x] Legacy pending clients can complete a missing form by proving their existing password; no reset or automatic approval.
- [x] Manufacturer-only publication, released-stock quantity, order pause and hide/disable unavailable-product controls.
- [x] Approved-distributor cart, real server-priced GST orders, own-order history and eligible cancellation.
- [x] Atomic reservations, concurrent quantity limits and protection from unrelated stock issues/invoices.
- [x] Invoice fulfilment consumes released allocation; cancellation restores only the amount actually deducted.
- [x] Stable staff login/dashboard and separate distributor approval routes; synchronised route manifest.
- [x] Explicit additive migration with read-only default, preservation/idempotency tests and duplicate/partial-schema blocking.
- [ ] Production backup, exact migration approval, application of schema changes and main/Railway deployment.
- [ ] Manufacturer uploads actual product-side photos, releases quantities and reviews applications in production.

## Validation and limitations

Type checking and production build pass in the feature working copy. The isolated test suite passes 49 tests, including the existing 21 ERP transaction regressions. Migration tests cover read-only default, case-insensitive duplicate blocking, credential/product/customer/order preservation, repeat application and safe refusal of incomplete existing columns/unique indexes. Real HTTP tests cover login/application/approval, server GST totals, duplicate submit, concurrent release limits, ownership/cancellation/invoice allocation and durable published/hidden media. Additional manufacturer/stock/legacy-session regressions are retained in the same HTTP script.

All write-based tests run in a fresh isolated MySQL-compatible database and refuse production execution. The live health endpoint remains healthy; no feature migration, application, order, credential reset or deployment has been performed against production at this stage. Changes are being saved on a feature branch rather than auto-deploying main.

Four/six still photos are discrete views, not an arbitrary continuously rotatable 3D model. Gesture behavior and the visual interface have not been inspected in a real iPhone browser in this build; the manufacturer should review them with actual product photos after the authorised rollout. Wholesale orders use the existing ERP fulfilment workflow; no online payment gateway was added.

Before real transactions, verify company/GST details, HSN/rates, densities/units, opening balances, product publication and released quantities. Staff credentials and the database volume remain unchanged. Automatic database backups were off at the last Railway inspection; a persistent volume is not a recoverable backup. Government GST filing/e-way generation is not integrated.
