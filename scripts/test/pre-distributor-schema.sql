CREATE TABLE IF NOT EXISTS `company_settings` (
  `id` int NOT NULL,
  `name` varchar(200) NOT NULL,
  `tagline` varchar(200) DEFAULT NULL,
  `gstin` varchar(20) DEFAULT NULL,
  `pan` varchar(12) DEFAULT NULL,
  `fssai` varchar(24) DEFAULT NULL,
  `address` text DEFAULT NULL,
  `city` varchar(80) DEFAULT NULL,
  `stateCode` varchar(2) NOT NULL,
  `pincode` varchar(10) DEFAULT NULL,
  `phone` varchar(40) DEFAULT NULL,
  `email` varchar(200) DEFAULT NULL,
  `bankName` varchar(120) DEFAULT NULL,
  `bankAccount` varchar(40) DEFAULT NULL,
  `bankIfsc` varchar(20) DEFAULT NULL,
  `upiId` varchar(80) DEFAULT NULL,
  `invoiceTerms` text DEFAULT NULL,
  `quotationTerms` text DEFAULT NULL,
  `largeInvoiceThreshold` decimal(14,2) NOT NULL DEFAULT '100000',
  `fyStartMonth` int NOT NULL DEFAULT '4',
  `demoLoaded` tinyint(1) NOT NULL DEFAULT '0',
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE IF NOT EXISTS `counters` (
  `key` varchar(60) NOT NULL,
  `value` int NOT NULL DEFAULT '0',
  PRIMARY KEY (`key`) /*T![clustered_index] CLUSTERED */
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE IF NOT EXISTS `customers` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(200) NOT NULL,
  `contactPerson` varchar(120) DEFAULT NULL,
  `gstin` varchar(20) DEFAULT NULL,
  `stateCode` varchar(2) NOT NULL,
  `address` text DEFAULT NULL,
  `city` varchar(80) DEFAULT NULL,
  `phone` varchar(40) DEFAULT NULL,
  `email` varchar(200) DEFAULT NULL,
  `openingBalance` decimal(14,2) NOT NULL DEFAULT '0',
  `active` tinyint(1) NOT NULL DEFAULT '1',
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `type` enum('distributor','wholesale','retail') NOT NULL DEFAULT 'distributor',
  `creditLimit` decimal(14,2) NOT NULL DEFAULT '0',
  `creditDays` int NOT NULL DEFAULT '30',
  `priceListId` int DEFAULT NULL,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE IF NOT EXISTS `dispatches` (
  `id` int NOT NULL AUTO_INCREMENT,
  `challanNo` varchar(40) NOT NULL,
  `dispatchDate` date NOT NULL,
  `invoiceId` int NOT NULL,
  `transporterId` int DEFAULT NULL,
  `vehicleId` int DEFAULT NULL,
  `driverId` int DEFAULT NULL,
  `vehicleNo` varchar(20) DEFAULT NULL,
  `lrNo` varchar(40) DEFAULT NULL,
  `ewayBillNo` varchar(20) DEFAULT NULL,
  `ewayValidUpto` date DEFAULT NULL,
  `fromPlace` varchar(100) DEFAULT NULL,
  `toPlace` varchar(100) DEFAULT NULL,
  `noOfPackages` int NOT NULL DEFAULT '0',
  `weightKg` decimal(12,2) NOT NULL DEFAULT '0',
  `freightAmount` decimal(14,2) NOT NULL DEFAULT '0',
  `freightPaidBy` enum('consignor','consignee') NOT NULL DEFAULT 'consignor',
  `status` enum('pending','in_transit','delivered','cancelled') NOT NULL DEFAULT 'pending',
  `deliveredOn` date DEFAULT NULL,
  `notes` varchar(400) DEFAULT NULL,
  `createdBy` int DEFAULT NULL,
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE IF NOT EXISTS `drivers` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(120) NOT NULL,
  `phone` varchar(40) DEFAULT NULL,
  `licenseNo` varchar(30) DEFAULT NULL,
  `active` tinyint(1) NOT NULL DEFAULT '1',
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE IF NOT EXISTS `expenses` (
  `id` int NOT NULL AUTO_INCREMENT,
  `expDate` date NOT NULL,
  `category` varchar(60) NOT NULL,
  `description` varchar(300) DEFAULT NULL,
  `amount` decimal(14,2) NOT NULL,
  `paidTo` varchar(120) DEFAULT NULL,
  `mode` enum('cash','bank','upi','cheque') NOT NULL DEFAULT 'cash',
  `createdBy` int DEFAULT NULL,
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE IF NOT EXISTS `godowns` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(120) NOT NULL,
  `code` varchar(20) DEFAULT NULL,
  `address` varchar(300) DEFAULT NULL,
  `isDefault` tinyint(1) NOT NULL DEFAULT '0',
  `active` tinyint(1) NOT NULL DEFAULT '1',
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE IF NOT EXISTS `notifications` (
  `id` int NOT NULL AUTO_INCREMENT,
  `type` varchar(24) NOT NULL,
  `title` varchar(200) NOT NULL,
  `body` varchar(500) DEFAULT NULL,
  `link` varchar(200) DEFAULT NULL,
  `dedupeKey` varchar(120) DEFAULT NULL,
  `isRead` tinyint(1) NOT NULL DEFAULT '0',
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  UNIQUE KEY `notif_dedupe_uq` (`dedupeKey`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE IF NOT EXISTS `payments` (
  `id` int NOT NULL AUTO_INCREMENT,
  `voucherNo` varchar(40) NOT NULL,
  `type` enum('receipt','payment') NOT NULL,
  `partyType` enum('customer','supplier') NOT NULL,
  `partyId` int NOT NULL,
  `payDate` date NOT NULL,
  `amount` decimal(14,2) NOT NULL,
  `mode` enum('cash','bank','upi','cheque') NOT NULL DEFAULT 'bank',
  `reference` varchar(80) DEFAULT NULL,
  `refType` varchar(12) DEFAULT NULL,
  `refId` int DEFAULT NULL,
  `notes` varchar(300) DEFAULT NULL,
  `createdBy` int DEFAULT NULL,
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `pay_party_idx` (`partyType`,`partyId`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE IF NOT EXISTS `price_list_items` (
  `id` int NOT NULL AUTO_INCREMENT,
  `priceListId` int NOT NULL,
  `productId` int NOT NULL,
  `rate` decimal(14,2) NOT NULL,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  UNIQUE KEY `pli_uq` (`priceListId`,`productId`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE IF NOT EXISTS `price_lists` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(120) NOT NULL,
  `description` varchar(300) DEFAULT NULL,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE IF NOT EXISTS `production_batches` (
  `id` int NOT NULL AUTO_INCREMENT,
  `batchNo` varchar(40) NOT NULL,
  `prodDate` date NOT NULL,
  `recipeId` int NOT NULL,
  `productId` int NOT NULL,
  `godownId` int NOT NULL,
  `plannedQty` decimal(16,3) NOT NULL,
  `goodQty` decimal(16,3) NOT NULL,
  `rejectedQty` decimal(16,3) NOT NULL DEFAULT '0',
  `conversionCost` decimal(14,2) NOT NULL DEFAULT '0',
  `totalCost` decimal(14,2) NOT NULL DEFAULT '0',
  `unitCost` decimal(14,2) NOT NULL DEFAULT '0',
  `yieldPct` decimal(5,2) NOT NULL DEFAULT '100',
  `mfgDate` date DEFAULT NULL,
  `expiryDate` date DEFAULT NULL,
  `status` enum('posted','cancelled') NOT NULL DEFAULT 'posted',
  `notes` varchar(400) DEFAULT NULL,
  `createdBy` int DEFAULT NULL,
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE IF NOT EXISTS `production_items` (
  `id` int NOT NULL AUTO_INCREMENT,
  `batchId` int NOT NULL,
  `productId` int NOT NULL,
  `stdQty` decimal(16,3) NOT NULL,
  `actualQty` decimal(16,3) NOT NULL,
  `costRate` decimal(14,2) NOT NULL DEFAULT '0',
  `cost` decimal(14,2) NOT NULL DEFAULT '0',
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE IF NOT EXISTS `products` (
  `id` int NOT NULL AUTO_INCREMENT,
  `sku` varchar(40) NOT NULL,
  `name` varchar(200) NOT NULL,
  `oilType` varchar(60) DEFAULT NULL,
  `kind` enum('raw','packing','finished') NOT NULL,
  `stockUnit` enum('ml','g','pcs') NOT NULL,
  `packSize` decimal(16,3) DEFAULT NULL,
  `packUnit` enum('ml','L','g','kg') DEFAULT NULL,
  `density` decimal(6,3) NOT NULL DEFAULT '0.916',
  `hsnCode` varchar(12) DEFAULT NULL,
  `gstRate` decimal(5,2) NOT NULL DEFAULT '5',
  `salePrice` decimal(14,2) NOT NULL DEFAULT '0',
  `mrp` decimal(14,2) DEFAULT NULL,
  `purchasePrice` decimal(14,2) NOT NULL DEFAULT '0',
  `avgCost` decimal(14,2) NOT NULL DEFAULT '0',
  `reorderLevel` decimal(16,3) NOT NULL DEFAULT '0',
  `active` tinyint(1) NOT NULL DEFAULT '1',
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  UNIQUE KEY `products_sku_uq` (`sku`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE IF NOT EXISTS `purchase_items` (
  `id` int NOT NULL AUTO_INCREMENT,
  `purchaseId` int NOT NULL,
  `productId` int NOT NULL,
  `enteredQty` decimal(16,3) NOT NULL,
  `enteredUnit` varchar(4) NOT NULL,
  `qtyBase` decimal(16,3) NOT NULL,
  `rate` decimal(14,2) NOT NULL,
  `discountPct` decimal(5,2) NOT NULL DEFAULT '0',
  `gstRate` decimal(5,2) NOT NULL DEFAULT '0',
  `taxable` decimal(14,2) NOT NULL DEFAULT '0',
  `cgst` decimal(14,2) NOT NULL DEFAULT '0',
  `sgst` decimal(14,2) NOT NULL DEFAULT '0',
  `igst` decimal(14,2) NOT NULL DEFAULT '0',
  `lineTotal` decimal(14,2) NOT NULL DEFAULT '0',
  `landedRate` decimal(14,2) NOT NULL DEFAULT '0',
  `batchNo` varchar(40) DEFAULT NULL,
  `mfgDate` date DEFAULT NULL,
  `expiryDate` date DEFAULT NULL,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE IF NOT EXISTS `purchase_order_items` (
  `id` int NOT NULL AUTO_INCREMENT,
  `poId` int NOT NULL,
  `productId` int NOT NULL,
  `enteredQty` decimal(16,3) NOT NULL,
  `enteredUnit` varchar(4) NOT NULL,
  `qtyBase` decimal(16,3) NOT NULL,
  `rate` decimal(14,2) NOT NULL,
  `discountPct` decimal(5,2) NOT NULL DEFAULT '0',
  `gstRate` decimal(5,2) NOT NULL DEFAULT '0',
  `taxable` decimal(14,2) NOT NULL DEFAULT '0',
  `taxAmount` decimal(14,2) NOT NULL DEFAULT '0',
  `lineTotal` decimal(14,2) NOT NULL DEFAULT '0',
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE IF NOT EXISTS `purchase_orders` (
  `id` int NOT NULL AUTO_INCREMENT,
  `poNo` varchar(40) NOT NULL,
  `poDate` date NOT NULL,
  `expectedDate` date DEFAULT NULL,
  `supplierId` int NOT NULL,
  `status` enum('ordered','received','cancelled') NOT NULL DEFAULT 'ordered',
  `isInterstate` tinyint(1) NOT NULL DEFAULT '0',
  `taxable` decimal(14,2) NOT NULL DEFAULT '0',
  `taxTotal` decimal(14,2) NOT NULL DEFAULT '0',
  `total` decimal(14,2) NOT NULL DEFAULT '0',
  `notes` text DEFAULT NULL,
  `createdBy` int DEFAULT NULL,
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE IF NOT EXISTS `purchases` (
  `id` int NOT NULL AUTO_INCREMENT,
  `purchaseNo` varchar(40) NOT NULL,
  `grnNo` varchar(40) DEFAULT NULL,
  `supplierBillNo` varchar(60) DEFAULT NULL,
  `billDate` date NOT NULL,
  `supplierId` int NOT NULL,
  `godownId` int NOT NULL,
  `poId` int DEFAULT NULL,
  `isInterstate` tinyint(1) NOT NULL DEFAULT '0',
  `taxable` decimal(14,2) NOT NULL DEFAULT '0',
  `cgst` decimal(14,2) NOT NULL DEFAULT '0',
  `sgst` decimal(14,2) NOT NULL DEFAULT '0',
  `igst` decimal(14,2) NOT NULL DEFAULT '0',
  `landedCharges` decimal(14,2) NOT NULL DEFAULT '0',
  `roundOff` decimal(14,2) NOT NULL DEFAULT '0',
  `total` decimal(14,2) NOT NULL DEFAULT '0',
  `paidAmount` decimal(14,2) NOT NULL DEFAULT '0',
  `status` enum('posted','cancelled') NOT NULL DEFAULT 'posted',
  `notes` text DEFAULT NULL,
  `createdBy` int DEFAULT NULL,
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE IF NOT EXISTS `recipe_items` (
  `id` int NOT NULL AUTO_INCREMENT,
  `recipeId` int NOT NULL,
  `productId` int NOT NULL,
  `qtyPerUnit` decimal(16,3) NOT NULL,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE IF NOT EXISTS `recipes` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(160) NOT NULL,
  `finishedProductId` int NOT NULL,
  `conversionCost` decimal(14,2) NOT NULL DEFAULT '0',
  `notes` varchar(400) DEFAULT NULL,
  `active` tinyint(1) NOT NULL DEFAULT '1',
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE IF NOT EXISTS `sales_doc_items` (
  `id` int NOT NULL AUTO_INCREMENT,
  `docId` int NOT NULL,
  `productId` int NOT NULL,
  `description` varchar(300) DEFAULT NULL,
  `hsnCode` varchar(12) DEFAULT NULL,
  `enteredQty` decimal(16,3) NOT NULL,
  `enteredUnit` varchar(4) NOT NULL,
  `qtyBase` decimal(16,3) NOT NULL,
  `rate` decimal(14,2) NOT NULL,
  `discountPct` decimal(5,2) NOT NULL DEFAULT '0',
  `gstRate` decimal(5,2) NOT NULL DEFAULT '0',
  `gross` decimal(14,2) NOT NULL DEFAULT '0',
  `taxable` decimal(14,2) NOT NULL DEFAULT '0',
  `cgst` decimal(14,2) NOT NULL DEFAULT '0',
  `sgst` decimal(14,2) NOT NULL DEFAULT '0',
  `igst` decimal(14,2) NOT NULL DEFAULT '0',
  `lineTotal` decimal(14,2) NOT NULL DEFAULT '0',
  `costRate` decimal(14,2) NOT NULL DEFAULT '0',
  `cogs` decimal(14,2) NOT NULL DEFAULT '0',
  `batchNo` varchar(200) DEFAULT NULL,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE IF NOT EXISTS `sales_docs` (
  `id` int NOT NULL AUTO_INCREMENT,
  `docType` enum('quotation','order','invoice') NOT NULL,
  `docNo` varchar(40) NOT NULL,
  `docDate` date NOT NULL,
  `dueDate` date DEFAULT NULL,
  `customerId` int NOT NULL,
  `godownId` int DEFAULT NULL,
  `placeOfSupplyCode` varchar(2) NOT NULL,
  `isInterstate` tinyint(1) NOT NULL DEFAULT '0',
  `status` varchar(20) NOT NULL,
  `gross` decimal(14,2) NOT NULL DEFAULT '0',
  `discount` decimal(14,2) NOT NULL DEFAULT '0',
  `taxable` decimal(14,2) NOT NULL DEFAULT '0',
  `cgst` decimal(14,2) NOT NULL DEFAULT '0',
  `sgst` decimal(14,2) NOT NULL DEFAULT '0',
  `igst` decimal(14,2) NOT NULL DEFAULT '0',
  `otherCharges` decimal(14,2) NOT NULL DEFAULT '0',
  `roundOff` decimal(14,2) NOT NULL DEFAULT '0',
  `total` decimal(14,2) NOT NULL DEFAULT '0',
  `paidAmount` decimal(14,2) NOT NULL DEFAULT '0',
  `cogs` decimal(14,2) NOT NULL DEFAULT '0',
  `sourceDocId` int DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `terms` text DEFAULT NULL,
  `createdBy` int DEFAULT NULL,
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `sd_type_idx` (`docType`,`docDate`),
  KEY `sd_cust_idx` (`customerId`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE IF NOT EXISTS `stock_ledger` (
  `id` int NOT NULL AUTO_INCREMENT,
  `productId` int NOT NULL,
  `godownId` int NOT NULL,
  `batchNo` varchar(40) NOT NULL DEFAULT '',
  `qty` decimal(16,3) NOT NULL,
  `costRate` decimal(14,2) NOT NULL DEFAULT '0',
  `refType` varchar(24) NOT NULL,
  `refId` int DEFAULT NULL,
  `refNo` varchar(40) DEFAULT NULL,
  `txDate` date NOT NULL,
  `mfgDate` date DEFAULT NULL,
  `expiryDate` date DEFAULT NULL,
  `note` varchar(300) DEFAULT NULL,
  `createdBy` int DEFAULT NULL,
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `sl_prod_idx` (`productId`,`godownId`,`batchNo`),
  KEY `sl_ref_idx` (`refType`,`refId`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE IF NOT EXISTS `suppliers` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(200) NOT NULL,
  `contactPerson` varchar(120) DEFAULT NULL,
  `gstin` varchar(20) DEFAULT NULL,
  `stateCode` varchar(2) NOT NULL,
  `address` text DEFAULT NULL,
  `city` varchar(80) DEFAULT NULL,
  `phone` varchar(40) DEFAULT NULL,
  `email` varchar(200) DEFAULT NULL,
  `openingBalance` decimal(14,2) NOT NULL DEFAULT '0',
  `active` tinyint(1) NOT NULL DEFAULT '1',
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `paymentTermsDays` int NOT NULL DEFAULT '0',
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE IF NOT EXISTS `transporters` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(160) NOT NULL,
  `gstin` varchar(20) DEFAULT NULL,
  `transporterId` varchar(30) DEFAULT NULL,
  `phone` varchar(40) DEFAULT NULL,
  `address` varchar(300) DEFAULT NULL,
  `active` tinyint(1) NOT NULL DEFAULT '1',
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE IF NOT EXISTS `users` (
  `id` int NOT NULL AUTO_INCREMENT,
  `openId` varchar(64) NOT NULL,
  `name` text DEFAULT NULL,
  `email` varchar(320) DEFAULT NULL,
  `loginMethod` varchar(64) DEFAULT NULL,
  `role` enum('user','admin','accounts','stores','sales') NOT NULL DEFAULT 'user',
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `lastSignedIn` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  UNIQUE KEY `users_openId_unique` (`openId`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE IF NOT EXISTS `vehicles` (
  `id` int NOT NULL AUTO_INCREMENT,
  `regNo` varchar(20) NOT NULL,
  `vehicleType` varchar(60) DEFAULT NULL,
  `capacityKg` int DEFAULT NULL,
  `ownership` enum('own','hired') NOT NULL DEFAULT 'own',
  `transporterId` int DEFAULT NULL,
  `active` tinyint(1) NOT NULL DEFAULT '1',
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- Fields present in authoritative main before the distributor feature.
ALTER TABLE `products` ADD COLUMN `imageUrl` varchar(500) NULL, ADD COLUMN `images360` text NULL, ADD COLUMN `visibleToClients` tinyint(1) NOT NULL DEFAULT 1, ADD COLUMN `description` text NULL;
ALTER TABLE `users` ADD COLUMN `passwordHash` varchar(255) NULL, ADD COLUMN `isClient` tinyint(1) NOT NULL DEFAULT 0;
