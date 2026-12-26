import { int, mysqlEnum, mysqlTable, text, mediumtext, timestamp, varchar, decimal, date, boolean, index, uniqueIndex } from "drizzle-orm/mysql-core";

export const companySettings = mysqlTable("company_settings", {
  id: int("id").primaryKey().notNull(),
  name: varchar("name", { length: 200 }).notNull(),
  tagline: varchar("tagline", { length: 200 }),
  gstin: varchar("gstin", { length: 20 }),
  pan: varchar("pan", { length: 12 }),
  fssai: varchar("fssai", { length: 24 }),
  address: text("address"),
  city: varchar("city", { length: 80 }),
  stateCode: varchar("stateCode", { length: 2 }).notNull(),
  pincode: varchar("pincode", { length: 10 }),
  phone: varchar("phone", { length: 40 }),
  email: varchar("email", { length: 200 }),
  bankName: varchar("bankName", { length: 120 }),
  bankAccount: varchar("bankAccount", { length: 40 }),
  bankIfsc: varchar("bankIfsc", { length: 20 }),
  upiId: varchar("upiId", { length: 80 }),
  invoiceTerms: text("invoiceTerms"),
  quotationTerms: text("quotationTerms"),
  largeInvoiceThreshold: decimal("largeInvoiceThreshold", {precision: 14, scale: 2, mode: "number"}).notNull().default(100000),
  fyStartMonth: int("fyStartMonth").notNull().default(4),
  demoLoaded: boolean("demoLoaded").notNull().default(false),
});

export const counters = mysqlTable("counters", {
  key: varchar("key", { length: 60 }).primaryKey().notNull(),
  value: int("value").notNull().default(0),
});

export const customers = mysqlTable("customers", {
  id: int("id").autoincrement().primaryKey().notNull(),
  name: varchar("name", { length: 200 }).notNull(),
  contactPerson: varchar("contactPerson", { length: 120 }),
  gstin: varchar("gstin", { length: 20 }),
  stateCode: varchar("stateCode", { length: 2 }).notNull(),
  address: text("address"),
  city: varchar("city", { length: 80 }),
  phone: varchar("phone", { length: 40 }),
  email: varchar("email", { length: 200 }),
  openingBalance: decimal("openingBalance", {precision: 14, scale: 2, mode: "number"}).notNull().default(0),
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("createdAt").notNull().defaultNow(),
  type: mysqlEnum("type", ['distributor','wholesale','retail']).notNull().default("distributor"),
  creditLimit: decimal("creditLimit", {precision: 14, scale: 2, mode: "number"}).notNull().default(0),
  creditDays: int("creditDays").notNull().default(30),
  priceListId: int("priceListId"),
});

export const dispatches = mysqlTable("dispatches", {
  id: int("id").autoincrement().primaryKey().notNull(),
  challanNo: varchar("challanNo", { length: 40 }).notNull(),
  dispatchDate: date("dispatchDate", { mode: "string" }).notNull(),
  invoiceId: int("invoiceId").notNull(),
  transporterId: int("transporterId"),
  vehicleId: int("vehicleId"),
  driverId: int("driverId"),
  vehicleNo: varchar("vehicleNo", { length: 20 }),
  lrNo: varchar("lrNo", { length: 40 }),
  ewayBillNo: varchar("ewayBillNo", { length: 20 }),
  ewayValidUpto: date("ewayValidUpto", { mode: "string" }),
  fromPlace: varchar("fromPlace", { length: 100 }),
  toPlace: varchar("toPlace", { length: 100 }),
  noOfPackages: int("noOfPackages").notNull().default(0),
  weightKg: decimal("weightKg", {precision: 12, scale: 2, mode: "number"}).notNull().default(0),
  freightAmount: decimal("freightAmount", {precision: 14, scale: 2, mode: "number"}).notNull().default(0),
  freightPaidBy: mysqlEnum("freightPaidBy", ['consignor','consignee']).notNull().default("consignor"),
  status: mysqlEnum("status", ['pending','in_transit','delivered','cancelled']).notNull().default("pending"),
  deliveredOn: date("deliveredOn", { mode: "string" }),
  notes: varchar("notes", { length: 400 }),
  createdBy: int("createdBy"),
  createdAt: timestamp("createdAt").notNull().defaultNow(),
});

export const drivers = mysqlTable("drivers", {
  id: int("id").autoincrement().primaryKey().notNull(),
  name: varchar("name", { length: 120 }).notNull(),
  phone: varchar("phone", { length: 40 }),
  licenseNo: varchar("licenseNo", { length: 30 }),
  active: boolean("active").notNull().default(true),
});

export const expenses = mysqlTable("expenses", {
  id: int("id").autoincrement().primaryKey().notNull(),
  expDate: date("expDate", { mode: "string" }).notNull(),
  category: varchar("category", { length: 60 }).notNull(),
  description: varchar("description", { length: 300 }),
  amount: decimal("amount", {precision: 14, scale: 2, mode: "number"}).notNull(),
  paidTo: varchar("paidTo", { length: 120 }),
  mode: mysqlEnum("mode", ['cash','bank','upi','cheque']).notNull().default("cash"),
  createdBy: int("createdBy"),
  createdAt: timestamp("createdAt").notNull().defaultNow(),
});

export const godowns = mysqlTable("godowns", {
  id: int("id").autoincrement().primaryKey().notNull(),
  name: varchar("name", { length: 120 }).notNull(),
  code: varchar("code", { length: 20 }),
  address: varchar("address", { length: 300 }),
  isDefault: boolean("isDefault").notNull().default(false),
  active: boolean("active").notNull().default(true),
});

export const notifications = mysqlTable("notifications", {
  id: int("id").autoincrement().primaryKey().notNull(),
  type: varchar("type", { length: 24 }).notNull(),
  title: varchar("title", { length: 200 }).notNull(),
  body: varchar("body", { length: 500 }),
  link: varchar("link", { length: 200 }),
  dedupeKey: varchar("dedupeKey", { length: 120 }),
  isRead: boolean("isRead").notNull().default(false),
  createdAt: timestamp("createdAt").notNull().defaultNow(),
}, (table) => [
  uniqueIndex("notif_dedupe_uq").on(table.dedupeKey)
]);

export const payments = mysqlTable("payments", {
  id: int("id").autoincrement().primaryKey().notNull(),
  voucherNo: varchar("voucherNo", { length: 40 }).notNull(),
  type: mysqlEnum("type", ['receipt','payment']).notNull(),
  partyType: mysqlEnum("partyType", ['customer','supplier']).notNull(),
  partyId: int("partyId").notNull(),
  payDate: date("payDate", { mode: "string" }).notNull(),
  amount: decimal("amount", {precision: 14, scale: 2, mode: "number"}).notNull(),
  mode: mysqlEnum("mode", ['cash','bank','upi','cheque']).notNull().default("bank"),
  reference: varchar("reference", { length: 80 }),
  refType: varchar("refType", { length: 12 }),
  refId: int("refId"),
  notes: varchar("notes", { length: 300 }),
  createdBy: int("createdBy"),
  createdAt: timestamp("createdAt").notNull().defaultNow(),
}, (table) => [
  index("pay_party_idx").on(table.partyType, table.partyId)
]);

export const priceListItems = mysqlTable("price_list_items", {
  id: int("id").autoincrement().primaryKey().notNull(),
  priceListId: int("priceListId").notNull(),
  productId: int("productId").notNull(),
  rate: decimal("rate", {precision: 14, scale: 2, mode: "number"}).notNull(),
}, (table) => [
  uniqueIndex("pli_uq").on(table.priceListId, table.productId)
]);

export const priceLists = mysqlTable("price_lists", {
  id: int("id").autoincrement().primaryKey().notNull(),
  name: varchar("name", { length: 120 }).notNull(),
  description: varchar("description", { length: 300 }),
});

export const productionBatches = mysqlTable("production_batches", {
  id: int("id").autoincrement().primaryKey().notNull(),
  batchNo: varchar("batchNo", { length: 40 }).notNull(),
  prodDate: date("prodDate", { mode: "string" }).notNull(),
  recipeId: int("recipeId").notNull(),
  productId: int("productId").notNull(),
  godownId: int("godownId").notNull(),
  plannedQty: decimal("plannedQty", {precision: 16, scale: 3, mode: "number"}).notNull(),
  goodQty: decimal("goodQty", {precision: 16, scale: 3, mode: "number"}).notNull(),
  rejectedQty: decimal("rejectedQty", {precision: 16, scale: 3, mode: "number"}).notNull().default(0),
  conversionCost: decimal("conversionCost", {precision: 14, scale: 2, mode: "number"}).notNull().default(0),
  totalCost: decimal("totalCost", {precision: 14, scale: 2, mode: "number"}).notNull().default(0),
  unitCost: decimal("unitCost", {precision: 14, scale: 2, mode: "number"}).notNull().default(0),
  yieldPct: decimal("yieldPct", {precision: 5, scale: 2, mode: "number"}).notNull().default(100),
  mfgDate: date("mfgDate", { mode: "string" }),
  expiryDate: date("expiryDate", { mode: "string" }),
  status: mysqlEnum("status", ['posted','cancelled']).notNull().default("posted"),
  notes: varchar("notes", { length: 400 }),
  createdBy: int("createdBy"),
  createdAt: timestamp("createdAt").notNull().defaultNow(),
});

export const productionItems = mysqlTable("production_items", {
  id: int("id").autoincrement().primaryKey().notNull(),
  batchId: int("batchId").notNull(),
  productId: int("productId").notNull(),
  stdQty: decimal("stdQty", {precision: 16, scale: 3, mode: "number"}).notNull(),
  actualQty: decimal("actualQty", {precision: 16, scale: 3, mode: "number"}).notNull(),
  costRate: decimal("costRate", {precision: 14, scale: 2, mode: "number"}).notNull().default(0),
  cost: decimal("cost", {precision: 14, scale: 2, mode: "number"}).notNull().default(0),
});

export const products = mysqlTable("products", {
  id: int("id").autoincrement().primaryKey().notNull(),
  sku: varchar("sku", { length: 40 }).notNull(),
  name: varchar("name", { length: 200 }).notNull(),
  oilType: varchar("oilType", { length: 60 }),
  kind: mysqlEnum("kind", ['raw','packing','finished']).notNull(),
  stockUnit: mysqlEnum("stockUnit", ['ml','g','pcs']).notNull(),
  packSize: decimal("packSize", {precision: 16, scale: 3, mode: "number"}),
  packUnit: mysqlEnum("packUnit", ['ml','L','g','kg']),
  density: decimal("density", {precision: 6, scale: 3, mode: "number"}).notNull().default(0.916),
  hsnCode: varchar("hsnCode", { length: 12 }),
  gstRate: decimal("gstRate", {precision: 5, scale: 2, mode: "number"}).notNull().default(5),
  salePrice: decimal("salePrice", {precision: 14, scale: 2, mode: "number"}).notNull().default(0),
  mrp: decimal("mrp", {precision: 14, scale: 2, mode: "number"}),
  purchasePrice: decimal("purchasePrice", {precision: 14, scale: 2, mode: "number"}).notNull().default(0),
  avgCost: decimal("avgCost", {precision: 14, scale: 2, mode: "number"}).notNull().default(0),
  reorderLevel: decimal("reorderLevel", {precision: 16, scale: 3, mode: "number"}).notNull().default(0),
  active: boolean("active").notNull().default(true),
  imageUrl: varchar("imageUrl", { length: 500 }),
  images360: text("images360"),
  visibleToClients: boolean("visibleToClients").notNull().default(true),
  distributorStockLimit: decimal("distributorStockLimit", {precision: 16, scale: 3, mode: "number"}).notNull().default(0),
  distributorOrderingEnabled: boolean("distributorOrderingEnabled").notNull().default(false),
  hideWhenOutOfStock: boolean("hideWhenOutOfStock").notNull().default(false),
  description: text("description"),
  createdAt: timestamp("createdAt").notNull().defaultNow(),
}, (table) => [
  uniqueIndex("products_sku_uq").on(table.sku)
]);

export const purchaseItems = mysqlTable("purchase_items", {
  id: int("id").autoincrement().primaryKey().notNull(),
  purchaseId: int("purchaseId").notNull(),
  productId: int("productId").notNull(),
  enteredQty: decimal("enteredQty", {precision: 16, scale: 3, mode: "number"}).notNull(),
  enteredUnit: varchar("enteredUnit", { length: 4 }).notNull(),
  qtyBase: decimal("qtyBase", {precision: 16, scale: 3, mode: "number"}).notNull(),
  rate: decimal("rate", {precision: 14, scale: 2, mode: "number"}).notNull(),
  discountPct: decimal("discountPct", {precision: 5, scale: 2, mode: "number"}).notNull().default(0),
  gstRate: decimal("gstRate", {precision: 5, scale: 2, mode: "number"}).notNull().default(0),
  taxable: decimal("taxable", {precision: 14, scale: 2, mode: "number"}).notNull().default(0),
  cgst: decimal("cgst", {precision: 14, scale: 2, mode: "number"}).notNull().default(0),
  sgst: decimal("sgst", {precision: 14, scale: 2, mode: "number"}).notNull().default(0),
  igst: decimal("igst", {precision: 14, scale: 2, mode: "number"}).notNull().default(0),
  lineTotal: decimal("lineTotal", {precision: 14, scale: 2, mode: "number"}).notNull().default(0),
  landedRate: decimal("landedRate", {precision: 14, scale: 2, mode: "number"}).notNull().default(0),
  batchNo: varchar("batchNo", { length: 40 }),
  mfgDate: date("mfgDate", { mode: "string" }),
  expiryDate: date("expiryDate", { mode: "string" }),
});

export const purchaseOrderItems = mysqlTable("purchase_order_items", {
  id: int("id").autoincrement().primaryKey().notNull(),
  poId: int("poId").notNull(),
  productId: int("productId").notNull(),
  enteredQty: decimal("enteredQty", {precision: 16, scale: 3, mode: "number"}).notNull(),
  enteredUnit: varchar("enteredUnit", { length: 4 }).notNull(),
  qtyBase: decimal("qtyBase", {precision: 16, scale: 3, mode: "number"}).notNull(),
  rate: decimal("rate", {precision: 14, scale: 2, mode: "number"}).notNull(),
  discountPct: decimal("discountPct", {precision: 5, scale: 2, mode: "number"}).notNull().default(0),
  gstRate: decimal("gstRate", {precision: 5, scale: 2, mode: "number"}).notNull().default(0),
  taxable: decimal("taxable", {precision: 14, scale: 2, mode: "number"}).notNull().default(0),
  taxAmount: decimal("taxAmount", {precision: 14, scale: 2, mode: "number"}).notNull().default(0),
  lineTotal: decimal("lineTotal", {precision: 14, scale: 2, mode: "number"}).notNull().default(0),
});

export const purchaseOrders = mysqlTable("purchase_orders", {
  id: int("id").autoincrement().primaryKey().notNull(),
  poNo: varchar("poNo", { length: 40 }).notNull(),
  poDate: date("poDate", { mode: "string" }).notNull(),
  expectedDate: date("expectedDate", { mode: "string" }),
  supplierId: int("supplierId").notNull(),
  status: mysqlEnum("status", ['ordered','received','cancelled']).notNull().default("ordered"),
  isInterstate: boolean("isInterstate").notNull().default(false),
  taxable: decimal("taxable", {precision: 14, scale: 2, mode: "number"}).notNull().default(0),
  taxTotal: decimal("taxTotal", {precision: 14, scale: 2, mode: "number"}).notNull().default(0),
  total: decimal("total", {precision: 14, scale: 2, mode: "number"}).notNull().default(0),
  notes: text("notes"),
  createdBy: int("createdBy"),
  createdAt: timestamp("createdAt").notNull().defaultNow(),
});

export const purchases = mysqlTable("purchases", {
  id: int("id").autoincrement().primaryKey().notNull(),
  purchaseNo: varchar("purchaseNo", { length: 40 }).notNull(),
  grnNo: varchar("grnNo", { length: 40 }),
  supplierBillNo: varchar("supplierBillNo", { length: 60 }),
  billDate: date("billDate", { mode: "string" }).notNull(),
  supplierId: int("supplierId").notNull(),
  godownId: int("godownId").notNull(),
  poId: int("poId"),
  isInterstate: boolean("isInterstate").notNull().default(false),
  taxable: decimal("taxable", {precision: 14, scale: 2, mode: "number"}).notNull().default(0),
  cgst: decimal("cgst", {precision: 14, scale: 2, mode: "number"}).notNull().default(0),
  sgst: decimal("sgst", {precision: 14, scale: 2, mode: "number"}).notNull().default(0),
  igst: decimal("igst", {precision: 14, scale: 2, mode: "number"}).notNull().default(0),
  landedCharges: decimal("landedCharges", {precision: 14, scale: 2, mode: "number"}).notNull().default(0),
  roundOff: decimal("roundOff", {precision: 14, scale: 2, mode: "number"}).notNull().default(0),
  total: decimal("total", {precision: 14, scale: 2, mode: "number"}).notNull().default(0),
  paidAmount: decimal("paidAmount", {precision: 14, scale: 2, mode: "number"}).notNull().default(0),
  status: mysqlEnum("status", ['posted','cancelled']).notNull().default("posted"),
  notes: text("notes"),
  createdBy: int("createdBy"),
  createdAt: timestamp("createdAt").notNull().defaultNow(),
});

export const recipeItems = mysqlTable("recipe_items", {
  id: int("id").autoincrement().primaryKey().notNull(),
  recipeId: int("recipeId").notNull(),
  productId: int("productId").notNull(),
  qtyPerUnit: decimal("qtyPerUnit", {precision: 16, scale: 3, mode: "number"}).notNull(),
});

export const recipes = mysqlTable("recipes", {
  id: int("id").autoincrement().primaryKey().notNull(),
  name: varchar("name", { length: 160 }).notNull(),
  finishedProductId: int("finishedProductId").notNull(),
  conversionCost: decimal("conversionCost", {precision: 14, scale: 2, mode: "number"}).notNull().default(0),
  notes: varchar("notes", { length: 400 }),
  active: boolean("active").notNull().default(true),
});

export const salesDocItems = mysqlTable("sales_doc_items", {
  id: int("id").autoincrement().primaryKey().notNull(),
  docId: int("docId").notNull(),
  productId: int("productId").notNull(),
  description: varchar("description", { length: 300 }),
  hsnCode: varchar("hsnCode", { length: 12 }),
  enteredQty: decimal("enteredQty", {precision: 16, scale: 3, mode: "number"}).notNull(),
  enteredUnit: varchar("enteredUnit", { length: 4 }).notNull(),
  qtyBase: decimal("qtyBase", {precision: 16, scale: 3, mode: "number"}).notNull(),
  rate: decimal("rate", {precision: 14, scale: 2, mode: "number"}).notNull(),
  discountPct: decimal("discountPct", {precision: 5, scale: 2, mode: "number"}).notNull().default(0),
  gstRate: decimal("gstRate", {precision: 5, scale: 2, mode: "number"}).notNull().default(0),
  gross: decimal("gross", {precision: 14, scale: 2, mode: "number"}).notNull().default(0),
  taxable: decimal("taxable", {precision: 14, scale: 2, mode: "number"}).notNull().default(0),
  cgst: decimal("cgst", {precision: 14, scale: 2, mode: "number"}).notNull().default(0),
  sgst: decimal("sgst", {precision: 14, scale: 2, mode: "number"}).notNull().default(0),
  igst: decimal("igst", {precision: 14, scale: 2, mode: "number"}).notNull().default(0),
  lineTotal: decimal("lineTotal", {precision: 14, scale: 2, mode: "number"}).notNull().default(0),
  costRate: decimal("costRate", {precision: 14, scale: 2, mode: "number"}).notNull().default(0),
  cogs: decimal("cogs", {precision: 14, scale: 2, mode: "number"}).notNull().default(0),
  batchNo: varchar("batchNo", { length: 200 }),
});

export const salesDocs = mysqlTable("sales_docs", {
  id: int("id").autoincrement().primaryKey().notNull(),
  docType: mysqlEnum("docType", ['quotation','order','invoice']).notNull(),
  docNo: varchar("docNo", { length: 40 }).notNull(),
  docDate: date("docDate", { mode: "string" }).notNull(),
  dueDate: date("dueDate", { mode: "string" }),
  customerId: int("customerId").notNull(),
  godownId: int("godownId"),
  placeOfSupplyCode: varchar("placeOfSupplyCode", { length: 2 }).notNull(),
  isInterstate: boolean("isInterstate").notNull().default(false),
  status: varchar("status", { length: 20 }).notNull(),
  gross: decimal("gross", {precision: 14, scale: 2, mode: "number"}).notNull().default(0),
  discount: decimal("discount", {precision: 14, scale: 2, mode: "number"}).notNull().default(0),
  taxable: decimal("taxable", {precision: 14, scale: 2, mode: "number"}).notNull().default(0),
  cgst: decimal("cgst", {precision: 14, scale: 2, mode: "number"}).notNull().default(0),
  sgst: decimal("sgst", {precision: 14, scale: 2, mode: "number"}).notNull().default(0),
  igst: decimal("igst", {precision: 14, scale: 2, mode: "number"}).notNull().default(0),
  otherCharges: decimal("otherCharges", {precision: 14, scale: 2, mode: "number"}).notNull().default(0),
  roundOff: decimal("roundOff", {precision: 14, scale: 2, mode: "number"}).notNull().default(0),
  total: decimal("total", {precision: 14, scale: 2, mode: "number"}).notNull().default(0),
  paidAmount: decimal("paidAmount", {precision: 14, scale: 2, mode: "number"}).notNull().default(0),
  cogs: decimal("cogs", {precision: 14, scale: 2, mode: "number"}).notNull().default(0),
  sourceDocId: int("sourceDocId"),
  channel: mysqlEnum("channel", ['staff','distributor']).notNull().default("staff"),
  notes: text("notes"),
  terms: text("terms"),
  createdBy: int("createdBy"),
  createdAt: timestamp("createdAt").notNull().defaultNow(),
}, (table) => [
  index("sd_type_idx").on(table.docType, table.docDate),
  index("sd_cust_idx").on(table.customerId)
]);

export const stockLedger = mysqlTable("stock_ledger", {
  id: int("id").autoincrement().primaryKey().notNull(),
  productId: int("productId").notNull(),
  godownId: int("godownId").notNull(),
  batchNo: varchar("batchNo", { length: 40 }).notNull().default(""),
  qty: decimal("qty", {precision: 16, scale: 3, mode: "number"}).notNull(),
  costRate: decimal("costRate", {precision: 14, scale: 2, mode: "number"}).notNull().default(0),
  refType: varchar("refType", { length: 24 }).notNull(),
  refId: int("refId"),
  refNo: varchar("refNo", { length: 40 }),
  txDate: date("txDate", { mode: "string" }).notNull(),
  mfgDate: date("mfgDate", { mode: "string" }),
  expiryDate: date("expiryDate", { mode: "string" }),
  note: varchar("note", { length: 300 }),
  createdBy: int("createdBy"),
  createdAt: timestamp("createdAt").notNull().defaultNow(),
}, (table) => [
  index("sl_prod_idx").on(table.productId, table.godownId, table.batchNo),
  index("sl_ref_idx").on(table.refType, table.refId)
]);

export const suppliers = mysqlTable("suppliers", {
  id: int("id").autoincrement().primaryKey().notNull(),
  name: varchar("name", { length: 200 }).notNull(),
  contactPerson: varchar("contactPerson", { length: 120 }),
  gstin: varchar("gstin", { length: 20 }),
  stateCode: varchar("stateCode", { length: 2 }).notNull(),
  address: text("address"),
  city: varchar("city", { length: 80 }),
  phone: varchar("phone", { length: 40 }),
  email: varchar("email", { length: 200 }),
  openingBalance: decimal("openingBalance", {precision: 14, scale: 2, mode: "number"}).notNull().default(0),
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("createdAt").notNull().defaultNow(),
  paymentTermsDays: int("paymentTermsDays").notNull().default(0),
});

export const transporters = mysqlTable("transporters", {
  id: int("id").autoincrement().primaryKey().notNull(),
  name: varchar("name", { length: 160 }).notNull(),
  gstin: varchar("gstin", { length: 20 }),
  transporterId: varchar("transporterId", { length: 30 }),
  phone: varchar("phone", { length: 40 }),
  address: varchar("address", { length: 300 }),
  active: boolean("active").notNull().default(true),
});

export const users = mysqlTable("users", {
  id: int("id").autoincrement().primaryKey().notNull(),
  openId: varchar("openId", { length: 64 }).notNull(),
  name: text("name"),
  email: varchar("email", { length: 320 }),
  passwordHash: varchar("passwordHash", { length: 255 }),
  loginMethod: varchar("loginMethod", { length: 64 }),
  role: mysqlEnum("role", ['user','admin','accounts','stores','sales']).notNull().default("user"),
  isClient: boolean("isClient").notNull().default(false),
  approvalStatus: mysqlEnum("approvalStatus", ['pending','approved','rejected']).notNull().default("pending"),
  customerId: int("customerId"),
  createdAt: timestamp("createdAt").notNull().defaultNow(),
  updatedAt: timestamp("updatedAt").notNull().defaultNow().onUpdateNow(),
  lastSignedIn: timestamp("lastSignedIn").notNull().defaultNow(),
}, (table) => [
  uniqueIndex("users_openId_unique").on(table.openId),
  uniqueIndex("users_email_unique").on(table.email)
]);

export const distributorApplications = mysqlTable("distributor_applications", {
  id: int("id").autoincrement().primaryKey().notNull(),
  userId: int("userId").notNull(),
  name: varchar("name", { length: 200 }).notNull(),
  businessName: varchar("businessName", { length: 200 }).notNull(),
  email: varchar("email", { length: 320 }).notNull(),
  phone: varchar("phone", { length: 40 }).notNull(),
  gstin: varchar("gstin", { length: 20 }),
  address: text("address").notNull(),
  city: varchar("city", { length: 80 }).notNull(),
  stateCode: varchar("stateCode", { length: 2 }).notNull(),
  pincode: varchar("pincode", { length: 10 }).notNull(),
  status: mysqlEnum("status", ['pending','approved','rejected']).notNull().default("pending"),
  rejectionReason: varchar("rejectionReason", { length: 500 }),
  createdAt: timestamp("createdAt").notNull().defaultNow(),
  reviewedAt: timestamp("reviewedAt"),
  reviewedBy: int("reviewedBy"),
}, (table) => [
  uniqueIndex("distributor_app_user_unique").on(table.userId),
  index("distributor_app_status_idx").on(table.status, table.createdAt)
]);

export const distributorReservations = mysqlTable("distributor_reservations", {
  id: int("id").autoincrement().primaryKey().notNull(),
  docId: int("docId").notNull(),
  productId: int("productId").notNull(),
  qtyBase: decimal("qtyBase", {precision: 16, scale: 3, mode: "number"}).notNull(),
  allocationConsumed: decimal("allocationConsumed", {precision: 16, scale: 3, mode: "number"}).notNull().default(0),
  status: mysqlEnum("status", ['active','consumed','released']).notNull().default("active"),
  createdAt: timestamp("createdAt").notNull().defaultNow(),
}, (table) => [
  uniqueIndex("distributor_res_doc_product_uq").on(table.docId, table.productId),
  index("distributor_res_product_status_idx").on(table.productId, table.status)
]);

export const productImages = mysqlTable("product_images", {
  id: int("id").autoincrement().primaryKey().notNull(),
  productId: int("productId").notNull(),
  view: mysqlEnum("view", ['front','right','back','left','top','bottom']).notNull(),
  mimeType: mysqlEnum("mimeType", ['image/jpeg','image/png','image/webp']).notNull(),
  imageData: mediumtext("imageData").notNull(),
  updatedAt: timestamp("updatedAt").notNull().defaultNow().onUpdateNow(),
}, (table) => [
  uniqueIndex("product_images_product_view_uq").on(table.productId, table.view),
  index("product_images_product_idx").on(table.productId)
]);

export const vehicles = mysqlTable("vehicles", {
  id: int("id").autoincrement().primaryKey().notNull(),
  regNo: varchar("regNo", { length: 20 }).notNull(),
  vehicleType: varchar("vehicleType", { length: 60 }),
  capacityKg: int("capacityKg"),
  ownership: mysqlEnum("ownership", ['own','hired']).notNull().default("own"),
  transporterId: int("transporterId"),
  active: boolean("active").notNull().default(true),
});

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;
