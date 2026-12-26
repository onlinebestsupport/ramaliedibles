import mysql from "mysql2/promise";

const APPLY = process.argv.includes("--apply");
const DATABASE_URL = process.env.DATABASE_URL;
const REQUIRED_BASE_TABLES = ["products", "users", "sales_docs"];

const columnChanges = [
  ["products", "distributorStockLimit", "DECIMAL(16,3) NOT NULL DEFAULT 0"],
  ["products", "distributorOrderingEnabled", "TINYINT(1) NOT NULL DEFAULT 0"],
  ["products", "hideWhenOutOfStock", "TINYINT(1) NOT NULL DEFAULT 0"],
  [
    "users",
    "approvalStatus",
    "ENUM('pending','approved','rejected') NOT NULL DEFAULT 'pending'",
  ],
  ["users", "customerId", "INT NULL"],
  [
    "sales_docs",
    "channel",
    "ENUM('staff','distributor') NOT NULL DEFAULT 'staff'",
  ],
];

const tableStatements = [
  [
    "distributor_applications",
    `CREATE TABLE IF NOT EXISTS distributor_applications (
      id INT AUTO_INCREMENT NOT NULL,
      userId INT NOT NULL,
      name VARCHAR(200) NOT NULL,
      businessName VARCHAR(200) NOT NULL,
      email VARCHAR(320) NOT NULL,
      phone VARCHAR(40) NOT NULL,
      gstin VARCHAR(20) NULL,
      address TEXT NOT NULL,
      city VARCHAR(80) NOT NULL,
      stateCode VARCHAR(2) NOT NULL,
      pincode VARCHAR(10) NOT NULL,
      status ENUM('pending','approved','rejected') NOT NULL DEFAULT 'pending',
      rejectionReason VARCHAR(500) NULL,
      createdAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      reviewedAt TIMESTAMP NULL,
      reviewedBy INT NULL,
      PRIMARY KEY (id),
      UNIQUE KEY distributor_app_user_unique (userId),
      KEY distributor_app_status_idx (status, createdAt)
    ) ENGINE=InnoDB`,
  ],
  [
    "distributor_reservations",
    `CREATE TABLE IF NOT EXISTS distributor_reservations (
      id INT AUTO_INCREMENT NOT NULL,
      docId INT NOT NULL,
      productId INT NOT NULL,
      qtyBase DECIMAL(16,3) NOT NULL,
      allocationConsumed DECIMAL(16,3) NOT NULL DEFAULT 0,
      status ENUM('active','consumed','released') NOT NULL DEFAULT 'active',
      createdAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (id),
      UNIQUE KEY distributor_res_doc_product_uq (docId, productId),
      KEY distributor_res_product_status_idx (productId, status)
    ) ENGINE=InnoDB`,
  ],
  [
    "product_images",
    `CREATE TABLE IF NOT EXISTS product_images (
      id INT AUTO_INCREMENT NOT NULL,
      productId INT NOT NULL,
      \`view\` ENUM('front','right','back','left','top','bottom') NOT NULL,
      mimeType ENUM('image/jpeg','image/png','image/webp') NOT NULL,
      imageData MEDIUMTEXT NOT NULL,
      updatedAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      PRIMARY KEY (id),
      UNIQUE KEY product_images_product_view_uq (productId, \`view\`),
      KEY product_images_product_idx (productId)
    ) ENGINE=InnoDB`,
  ],
];

async function scalar(connection, sql, params = []) {
  const [rows] = await connection.query(sql, params);
  return Number(rows[0]?.count ?? 0);
}

async function tableExists(connection, schema, table) {
  return (
    (await scalar(
      connection,
      `SELECT COUNT(*) AS count FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ?`,
      [schema, table]
    )) > 0
  );
}

async function columnExists(connection, schema, table, column) {
  return (
    (await scalar(
      connection,
      `SELECT COUNT(*) AS count FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
      [schema, table, column]
    )) > 0
  );
}

async function indexExists(connection, schema, table, index) {
  return (
    (await scalar(
      connection,
      `SELECT COUNT(*) AS count FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND INDEX_NAME = ?`,
      [schema, table, index]
    )) > 0
  );
}

async function indexMatches(connection, schema, table, name, columns, unique) {
  const [rows] = await connection.query(
    `SELECT COLUMN_NAME AS columnName, NON_UNIQUE AS nonUnique FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND INDEX_NAME = ? ORDER BY SEQ_IN_INDEX`,
    [schema, table, name]
  );
  return (
    rows.length === columns.length &&
    rows.every(
      (row, position) =>
        row.columnName === columns[position] &&
        (!unique || Number(row.nonUnique) === 0)
    )
  );
}

async function verifyExistingFeatureTables(connection, schema) {
  const issues = [];
  for (const [table, statement] of tableStatements) {
    if (!(await tableExists(connection, schema, table))) continue;
    const columns = [
      ...statement.matchAll(
        /^\s+`?(\w+)`?\s+(?:INT|VARCHAR|TEXT|MEDIUMTEXT|DECIMAL|ENUM|TIMESTAMP)\b/gm
      ),
    ].map(match => match[1]);
    for (const column of columns) {
      // This additive tracking field has an explicit zero-default upgrade below.
      if (
        table === "distributor_reservations" &&
        column === "allocationConsumed"
      )
        continue;
      if (!(await columnExists(connection, schema, table, column)))
        issues.push(`${table}.${column} missing`);
    }
    const indexes = [{ name: "PRIMARY", columns: ["id"], unique: true }];
    for (const match of statement.matchAll(
      /(UNIQUE\s+)?KEY\s+(\w+)\s*\(([^)]+)\)/g
    ))
      indexes.push({
        name: match[2],
        columns: match[3]
          .split(",")
          .map(column => column.trim().replaceAll("`", "")),
        unique: Boolean(match[1]),
      });
    for (const index of indexes)
      if (
        !(await indexMatches(
          connection,
          schema,
          table,
          index.name,
          index.columns,
          index.unique
        ))
      )
        issues.push(`${table}.${index.name} missing or incompatible`);
  }
  if (issues.length)
    throw new Error(
      `Incomplete existing distributor schema: ${issues.join("; ")}. No schema changes were attempted; review an additive repair before deployment.`
    );
}

async function duplicateEmailGroups(connection, schema) {
  if (!(await tableExists(connection, schema, "users"))) return 0;
  return scalar(
    connection,
    `SELECT COUNT(*) AS count FROM (
       SELECT LOWER(TRIM(email)) AS normalized_email FROM users
       WHERE email IS NOT NULL
       GROUP BY LOWER(TRIM(email))
       HAVING COUNT(*) > 1
     ) AS duplicate_groups`
  );
}

function printPlan(
  missingColumns,
  missingTables,
  needsEmailIndex,
  duplicateGroups
) {
  console.log(
    "Distributor portal migration preflight (read-only; no schema changes made)."
  );
  for (const [table, column] of missingColumns)
    console.log(`- add ${table}.${column}`);
  for (const table of missingTables) console.log(`- create table ${table}`);
  if (needsEmailIndex)
    console.log("- add unique index users_email_unique on users.email");
  if (duplicateGroups > 0)
    console.log(
      `- BLOCKED: ${duplicateGroups} duplicate non-null email group(s); no email values were printed`
    );
  if (!missingColumns.length && !missingTables.length && !needsEmailIndex)
    console.log("- no additive changes are missing");
}

if (!DATABASE_URL) {
  if (APPLY) {
    console.error(
      "Cannot apply distributor portal migration: DATABASE_URL is required."
    );
    process.exit(1);
  }
  console.log(
    "Distributor portal migration plan only: DATABASE_URL is not set; no connection or schema changes attempted."
  );
  process.exit(0);
}

const connection = await mysql.createConnection({ uri: DATABASE_URL });
try {
  const [[databaseRow]] = await connection.query(
    "SELECT DATABASE() AS schemaName"
  );
  const schema = databaseRow.schemaName;
  if (!schema) throw new Error("DATABASE_URL does not select a database");

  const missingBaseTables = [];
  for (const table of REQUIRED_BASE_TABLES) {
    if (!(await tableExists(connection, schema, table)))
      missingBaseTables.push(table);
  }
  if (missingBaseTables.length) {
    throw new Error(
      `Cannot preflight distributor portal migration: required base table(s) are missing: ${missingBaseTables.join(", ")}. No schema changes were attempted.`
    );
  }
  await verifyExistingFeatureTables(connection, schema);
  if (
    (await indexExists(connection, schema, "users", "users_email_unique")) &&
    !(await indexMatches(
      connection,
      schema,
      "users",
      "users_email_unique",
      ["email"],
      true
    ))
  )
    throw new Error(
      "Existing users_email_unique has an incompatible definition. No schema changes were attempted."
    );

  const missingColumns = [];
  for (const [table, column, definition] of columnChanges) {
    if (!(await columnExists(connection, schema, table, column)))
      missingColumns.push([table, column, definition]);
  }
  if (
    (await tableExists(connection, schema, "distributor_reservations")) &&
    !(await columnExists(
      connection,
      schema,
      "distributor_reservations",
      "allocationConsumed"
    ))
  )
    missingColumns.push([
      "distributor_reservations",
      "allocationConsumed",
      "DECIMAL(16,3) NOT NULL DEFAULT 0",
    ]);
  const missingTables = [];
  for (const [table] of tableStatements)
    if (!(await tableExists(connection, schema, table)))
      missingTables.push(table);
  const duplicateGroups = await duplicateEmailGroups(connection, schema);
  const needsEmailIndex =
    (await tableExists(connection, schema, "users")) &&
    !(await indexExists(connection, schema, "users", "users_email_unique"));

  printPlan(missingColumns, missingTables, needsEmailIndex, duplicateGroups);
  if (!APPLY) process.exit(0);
  if (duplicateGroups > 0) {
    throw new Error(
      `Cannot apply users_email_unique: ${duplicateGroups} duplicate non-null email group(s) exist. Resolve duplicates with an approved operational plan, then rerun --apply.`
    );
  }

  for (const [table, column, definition] of missingColumns) {
    await connection.query(
      `ALTER TABLE \`${table}\` ADD COLUMN \`${column}\` ${definition}`
    );
  }
  for (const [, statement] of tableStatements)
    await connection.query(statement);
  if (needsEmailIndex) {
    await connection.query(
      "ALTER TABLE `users` ADD UNIQUE KEY `users_email_unique` (`email`)"
    );
  }
  console.log(
    "Distributor portal additive migration applied. No rows were normalized, approved, deleted, or truncated."
  );
} finally {
  await connection.end();
}
