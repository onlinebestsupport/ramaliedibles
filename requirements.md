# Oil Ledger requirements

Build an edible-oil ERP for Ramali Edibles, using the user-approved Golden Press Ledger blueprint.

## Business workflows

Support raw oils (gingelly, coconut, groundnut), packaging and finished packs (200 ml, 500 ml, 1 L, 5 L and 15 kg). Maintain stock in base ml, grams or pieces and accept litres, kg and bottle quantities, including density conversion, batch and godown balances. Suppliers and distributors have GST states, credit terms and balances. Purchases comprise orders, receipts/bills, freight and supplier payments. Manufacturing uses recipes and packing materials, with production batches, yield and wastage. Sales flow quotation → order → GST invoice, with state-based CGST/SGST/IGST, discounts, round-off, amount in words and browser printing/PDF. Invoices issue stock and recognize cost. Transport includes transporter, vehicle, driver, challan, e-way bill reference, freight and delivery tracking. Record receipts, supplier payments and operating expenses. Show P&L, sales/purchases, GST, aging and stock valuation with CSV export. Alert in-app and notify the owner on low stock, large invoices and overdue receivables.

## Access and operation

Use real Manus sign-in and server-enforced Admin, Accounts, Stores and Sales roles. The first staff account may bootstrap Admin if no Admin exists; later staff await assignment. Responsive iPhone-compatible navigation and forms. Validate quantities, available stock, credit limits and document status transitions. Cancel documents by reversing stock once; reject duplicate cancellation. Persist all business data in the managed database, which is shared by development and production. Preserve pre-existing data. Demo loading is explicit and never overwrites real transactions. Clearing data requires explicit confirmation. No external GST filing or e-way bill generation integration is assumed; references are recorded manually.

## Delivery

Provide meaningful URLs for modules, a working Preview, persistent calculation and integration tests, and a saved version. Publishing is a separate user-controlled step.
