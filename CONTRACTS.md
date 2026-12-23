# Implementation contracts

All code in /home/ubuntu/oilerp. Existing managed schema recovered in drizzle/schema.ts; do not alter DB or schema. Use tRPC from client @/lib/trpc and server ../_core/trpc. Shared calculations/roles in shared/erp.ts being created. Theme kit at components/erp/kit.tsx. Foundation shared exports and kit details below. Admin permissions are enforced in core guard. No dev-server start, git commits, DB seed/wipe or live testing writes by agents.

## Core (parent owns server/erp/core.ts)

`db()` returns nonnull Drizzle instance; `guard(module:Module, mode:'read'|'write'='read')` returns protected procedure. Use `guard(...).input(z...).query/mutation`.
`company(tx?)` returns company_settings row, default-created if missing.
`nextNo(tx, prefix, date)` atomic counter increments returns e.g. INV/2026-27/0001; prefix PO/PUR/GRN/PRO/QUO/SO/INV/DC/REC/PAY.
`receiveStock(tx,{productId,godownId,qtyBase,costRate,batchNo?,txDate,mfgDate?,expiryDate?,refType,refId,refNo,note?,createdBy?})` receives positive stock, recalculates avgCost.
`issueStock(tx,{productId,godownId,qtyBase,txDate,refType,refId,refNo,createdBy?})` FIFO per batch, throws insufficient stock; returns {cost:number,costRate:number,batchNo:string} with costs per product price unit.
`reverseLedger(tx,refType,refId,date,createdBy?)` posts inverse movements once; negative reversals validate available source stock. Called after locking document and checking status.
`balances(tx?)` returns [{productId,godownId,qty:number,value:number,productName,sku,stockUnit,godownName}] aggregated ledger. `pushNotification({type,title,body?,link?,dedupeKey?})` persistent dedupe and best-effort notifyOwner. `checkLowStock()`.
All transaction operations must use `db().transaction(async tx=>...)`; pass tx to core functions. `.for('update')` lock existing documents for cancellation and payments. No owner notification inside transaction; after commit best effort.

## Foundation

shared/erp.ts: StockUnit ml|g|pcs; EntryUnit ml|L|g|kg|pcs; `toBase(qty,unit,stockUnit,density)`, `fromBase`, `allowedUnits`, `defaultEntryUnit`, `priceFactor`, `priceUnitLabel`, `formatQty`, `inr`, `fmtNum`, `today`, `GST_RATES`, `INDIAN_STATES [{code,name}]`, `isInterstate(companyState,place)`, `calcLine({qtyBase,stockUnit,rate,discountPct,gstRate,interstate}) => {gross,discount,taxable,cgst,sgst,igst,total}`, `calcDoc(lines,otherCharges=0) => sums plus otherCharges,roundOff,total`, `amountInWords`, `can(role,module,mode)`, `ROLES [{value,label}]`.
kit: LogoMark({size,className}), Wordmark({light,className}), PageHeader({title,description?,eyebrow?,actions?,back?:string}), Section({title?,description?,actions?,children,className?}), TableCard({children,className?}), EmptyState({title,description?,action?,icon?}), LoadingBlock, Money({value}), StatusBadge({status}), PaymentBadge({paid,total}), StatCard({label,value,sub?,icon?,className?}), Field({label,hint?,required?,children,className?}), ConfirmButton({onConfirm,children,title?,description?,disabled?,variant?}).
format.ts: shared reexports plus fmtDate,fmtDateTime,downloadCSV(filename,object[]),errMsg,monthStartStr,fyStartStr,qtyText.
pickers: SearchSelect({options:[{value:number|string,label,sub?}],value,onChange(number|string|null),placeholder?,disabled?,allowClear?}), StateSelect({value,onChange}).
Parent creates LineItemsEditor: `EditorLine {key,productId:number|null,enteredQty:string,enteredUnit:EntryUnit,rate:string,discountPct:string,gstRate:string,batchNo?,mfgDate?,expiryDate?,description?}`, `newLine`, `computeAll(lines,products,interstate,charges=0) => {computed,totals}`, `linesToPayload(lines)` numeric fields, `LineItemsEditor({lines,onChange,products,interstate,defaultRate(p),showBatch?,stockByProduct?:Map,productFilter?})`, `TotalsPanel({totals,interstate,className?})`.

## Masters API (agent A)

Export settingsRouter/usersRouter/godownsRouter/productsRouter/suppliersRouter/customersRouter/priceListsRouter from server/erp/masters.ts.
settings.get no input; update company fields; seedStatus query; seedDemo mutation (safe only empty business, optional add default masters); clearData mutation `{confirm:'DELETE'}` admin only (UI exact dialog, never call yourself).
users.list/setRole `{id,role}` preventing last admin demotion; auth first login bootstrap parent.
godowns.list/upsert. products.list optional filters `{search?,kind?,active?}` or no input, returns all rows; upsert full master input optional id; protect stockUnit changes once ledger exists.
suppliers/customers.list no input returns all rows with `outstanding`; options no input returns plain all active rows; upsert full fields.
priceLists.list returns each { ...row,items:[{productId,rate}]}; upsert `{id?,name,description?,items:[{productId,rate}]}`.
UI files Products.tsx default; Inventory.tsx default; Parties.tsx named Suppliers,Customers. Inventory router agent A exports inventoryRouter in server/erp/inventory.ts: balances optional `{godownId?,productId?}` returns core balances, batches optional filters returns batch aggregation qty/costRate/mfgDate/expiryDate plus names; ledger optional filters returns all ledger plus productName/stockUnit/godownName; adjust `{productId,godownId,qty,unit,costRate,txDate,batchNo?,note}` signed qty with nonzero; transfer `{productId,fromGodownId,toGodownId,qty,unit,txDate,note?}`; lowStock no input returns product rows with qty.

## Buy/make API (agent B)

server/erp/operations.ts exports purchasesRouter,productionRouter. UI Purchases.tsx named Purchases,PurchaseForm,PurchaseView (props `{kind:'order'|'bill',id?:number}` for form/view); Production.tsx named Production,ProductionForm,ProductionView({id:number}).
purchases.orders.list no input returns rows + supplierName; get `{id}` returns {...row,items with productName,stockUnit,supplier}; create `{supplierId,poDate,expectedDate?,notes?,items:[{productId,enteredQty,enteredUnit,rate,discountPct?,gstRate?}]}`; setStatus `{id,status:'cancelled'}`.
purchases.bills.list returns rows+supplierName/godownName; get `{id}` returns {...row,items productName/stockUnit, supplier,godown}; create `{supplierId,godownId,billDate,supplierBillNo?,poId?,landedCharges?,notes?,items:[same as orders + batchNo?,mfgDate?,expiryDate?]}`; cancel `{id}` no payments or consumed stock.
production.recipes.list returns {...row,productName,items:[{productId,qtyPerUnit,productName,stockUnit}]}; upsert `{id?,name,finishedProductId,conversionCost,notes?,items:[{productId,qtyPerUnit}]}` qtyPerUnit is base units per 1 output price unit.
production.batches.list returns names; get `{id}` with items; create `{recipeId,godownId,prodDate,plannedQty,goodQty,rejectedQty?,conversionCost?,mfgDate?,expiryDate?,notes?,items?:[{productId,actualQty}]}` all production quantities are output stock base units; consume recipe proportional plannedQty/priceFactor(output), actualQty override optional; costs FIFO + conversion cost; receive goodQty. cancel `{id}` reverse and validate.

## Sell/deliver API (agent C)

server/erp/sales.ts salesRouter; server/erp/transport.ts transportRouter. UI Sales.tsx named SalesList({type:'quotation'|'order'|'invoice'}),SalesForm({type}),SalesView({id:number,type}); Transport.tsx named Transport,Challan({id}).
sales.list `{docType}` optional customerId/from/to returns row+customerName; get `{id}` returns {...row,items productName/stockUnit,customer,godown,company}; create `{docType,docDate,dueDate?,customerId,godownId?,placeOfSupplyCode,otherCharges?,notes?,terms?,sourceDocId?,overrideCredit?,items:[{productId,description?,enteredQty,enteredUnit,rate,discountPct?,gstRate?}]}` returns {id}. invoices FIFO and cogs; price fields auto default UI only; credit override server only admin/accounts, error prefix CREDIT_LIMIT:. conversion validates source non-converted, matching customer and allowed quotation→order/invoice or order→invoice, marks source converted/invoiced once atomically. setStatus `{id,status}` constrained quotation draft/sent/accepted/rejected and order cancellation; cancelInvoice `{id}` disallow payments and active dispatches, reverse once.
transport.transporters/vehicles/drivers.list/upsert corresponding schema. dispatches.list returns row invoiceNo/customerName; pendingInvoices returns un-dispatched issued invoice rows+customerName; get `{id}` returns {...row,invoice:{...items},customer,company,transporter,driver}; create fields from schema optional IDs; update `{id,status,deliveredOn?,ewayBillNo?,lrNo?,notes?}`. Enforce one active dispatch per invoice, cannot dispatch cancelled/noninvoice.

## Money/insights API (agent D)

server/erp/finance.ts exports paymentsRouter,expensesRouter,notificationsRouter; reports.ts exports reportsRouter,dashboardRouter. UI Dashboard.tsx default, Payments.tsx default, Expenses.tsx default, Reports.tsx default, Notifications.tsx default.
payments.list optional `{from?,to?,partyType?,partyId?}` returns rows+partyName/docNo; openItems `{partyType,partyId}` => outstanding docs [{id,docNo,docDate,dueDate,total,paidAmount,balance,refType:'invoice'|'purchase'}]; create `{type,partyType,partyId,payDate,amount,mode,reference?,refType?,refId?,notes?}` only correct receipt/customer or payment/supplier; allocated payment cannot exceed balance; standalone advance permitted and included aging; remove `{id}` reversal paid amounts; outstanding `{partyType}` returns parties `{id,name,phone,outstanding,current,days1to30,days31to60,days61to90,days90plus}` include opening and unallocated advance once.
expenses.list optional date filters; create `{expDate,category,description?,amount,paidTo?,mode}`; remove `{id}`.
notifications.list no input all; unreadCount number; markRead `{id?}`; scan calls lowStock and overdue dedupe (one per doc day), alerts owner best effort.
reports.pnl `{from,to}` returns `{sales,cogs,grossProfit,expenses,freight,netProfit,byProduct:[{productId,name,sales,cogs,profit}],byCustomer:[{customerId,name,sales,cogs,profit}],byMonth:[{month,sales,cogs,expenses,profit}]}` netRevenue excludes GST, cogs recorded, freight consignor paid counted expense (not purchase landed twice), cancelled excluded.
reports.gst `{from,to}` => `{output:{taxable,cgst,sgst,igst,total},input:{taxable,cgst,sgst,igst,total},net:{cgst,sgst,igst,total},sales:[...],purchases:[...]}`.
reports.stockValuation => balance rows.
dashboard.summary no input => `{salesMonth,purchasesMonth,stockValue,pendingDispatches,receivables,payables,profitMonth,salesTrend:[{month,sales,purchases}],stockByOil:[{name,value}],lowStock:[products+qty],recentInvoices:[...customerName],overdue:[...customerName]}`.

## Routes (parent App)

/ dashboard; /products; /inventory; /suppliers; /customers; /purchases; /purchases/new-order; /purchases/new-bill?po=; /purchases/orders/:id; /purchases/bills/:id; /production; /production/new; /production/:id; /sales/quotations|orders|invoices; /sales/:plural/new?from=; /sales/:plural/:id; /transport; /transport/challan/:id; /payments; /expenses; /reports; /settings; /users; /notifications.

UI use clear error toasts/loading states; no silent successful empty states on failures. Link documents to own URLs. Forms controlled, validate numerical fields. Responsive mobile. Every CRUD must be actually connected. Browser Print/Save PDF is acceptable invoice PDF. Read schema before implementation. All names above fixed unless parent informed of change.
