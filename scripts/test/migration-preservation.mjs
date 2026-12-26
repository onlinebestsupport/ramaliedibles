import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import mysql from "mysql2/promise";

if (process.env.MANUS_WEBDEV_TEST_ACTIVE !== "1")
  throw new Error(
    "Run only inside manus-webdev-test; refusing shared database writes."
  );
const connection = await mysql.createConnection({
  uri: process.env.DATABASE_URL,
});
const run = (apply = false) =>
  spawnSync(
    process.execPath,
    ["scripts/migrate-distributor-portal.mjs", ...(apply ? ["--apply"] : [])],
    { env: process.env, encoding: "utf8" }
  );
const count = async table =>
  Number(
    (await connection.query(`SELECT COUNT(*) AS count FROM \`${table}\``))[0][0]
      .count
  );
try {
  await connection.query(
    "INSERT INTO users (openId,name,email,passwordHash,role,isClient) VALUES (?, ?, ?, ?, 'admin', 0)",
    [
      "migration-staff",
      "Preserved staff",
      "OriginalStaff@example.invalid",
      "isolated-existing-hash",
    ]
  );
  await connection.query(
    "INSERT INTO users (openId,name,email,passwordHash,role,isClient) VALUES (?, ?, ?, ?, 'user', 1)",
    [
      "migration-client",
      "Legacy applicant",
      "legacy@example.invalid",
      "isolated-client-hash",
    ]
  );
  await connection.query(
    "INSERT INTO products (sku,name,kind,stockUnit,salePrice,purchasePrice,imageUrl,visibleToClients) VALUES ('PRESERVE','Preserved product','finished','pcs',500,123,'https://example.invalid/original.png',1)"
  );
  await connection.query(
    "INSERT INTO customers (name,stateCode) VALUES ('Preserved customer','33')"
  );
  const customerId = (
    await connection.query("SELECT id FROM customers LIMIT 1")
  )[0][0].id;
  await connection.query(
    "INSERT INTO sales_docs (docType,docNo,docDate,customerId,placeOfSupplyCode,status) VALUES ('order','PRESERVED/1','2026-12-27',?,'33','confirmed')",
    [customerId]
  );
  const before = await count("users");
  const readOnly = run();
  assert.equal(readOnly.status, 0, readOnly.stderr);
  assert.match(readOnly.stdout, /read-only/);
  assert.equal(
    (
      await connection.query(
        "SELECT COUNT(*) AS count FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='distributor_applications'"
      )
    )[0][0].count,
    0
  );
  assert.equal(await count("users"), before);
  console.log(
    "PASS: default preflight leaves schema and existing rows unchanged"
  );

  await connection.query(
    "INSERT INTO users (openId,email) VALUES ('duplicate-one','DUPLICATE@example.invalid'),('duplicate-two','duplicate@example.invalid')"
  );
  const blocked = run(true);
  assert.notEqual(
    blocked.status,
    0,
    "Normalized duplicate emails must block migration"
  );
  assert.doesNotMatch(blocked.stdout, /DUPLICATE@example\.invalid/i);
  assert.equal(
    (
      await connection.query(
        "SELECT COUNT(*) AS count FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='products' AND COLUMN_NAME='distributorStockLimit'"
      )
    )[0][0].count,
    0
  );
  await connection.query(
    "DELETE FROM users WHERE openId IN ('duplicate-one','duplicate-two')"
  );
  console.log(
    "PASS: case-insensitive duplicate preflight blocks all schema writes without printing email values"
  );

  const first = run(true);
  assert.equal(first.status, 0, first.stderr);
  const second = run(true);
  assert.equal(second.status, 0, second.stderr);
  const [staff] = (
    await connection.query("SELECT * FROM users WHERE openId='migration-staff'")
  )[0];
  const [client] = (
    await connection.query(
      "SELECT * FROM users WHERE openId='migration-client'"
    )
  )[0];
  const [product] = (
    await connection.query("SELECT * FROM products WHERE sku='PRESERVE'")
  )[0];
  const [order] = (
    await connection.query("SELECT * FROM sales_docs WHERE docNo='PRESERVED/1'")
  )[0];
  assert.equal(staff.passwordHash, "isolated-existing-hash");
  assert.equal(staff.role, "admin");
  assert.equal(Number(staff.isClient), 0);
  assert.equal(client.passwordHash, "isolated-client-hash");
  assert.equal(client.approvalStatus, "pending");
  assert.equal(client.customerId, null);
  assert.equal(Number(product.salePrice), 500);
  assert.equal(Number(product.purchasePrice), 123);
  assert.equal(product.imageUrl, "https://example.invalid/original.png");
  assert.equal(Number(product.distributorStockLimit), 0);
  assert.equal(Number(product.distributorOrderingEnabled), 0);
  assert.equal(Number(product.visibleToClients), 1);
  assert.equal(order.channel, "staff");
  assert.equal(await count("users"), before);
  for (const table of [
    "distributor_applications",
    "distributor_reservations",
    "product_images",
  ])
    assert.equal(await count(table), 0);
  console.log(
    "PASS: additive migration is idempotent and preserves credentials, products, customers and orders"
  );
  await connection.query(
    "ALTER TABLE product_images DROP INDEX product_images_product_view_uq"
  );
  const missingIndex = run(true);
  assert.notEqual(missingIndex.status, 0);
  assert.match(missingIndex.stderr, /Incomplete existing distributor schema/);
  await connection.query(
    "ALTER TABLE product_images ADD UNIQUE KEY product_images_product_view_uq (productId,view)"
  );
  await connection.query("ALTER TABLE product_images DROP COLUMN imageData");
  const missingColumn = run();
  assert.notEqual(missingColumn.status, 0);
  assert.match(missingColumn.stderr, /product_images.imageData missing/);
  assert.equal(await count("users"), before);
  console.log(
    "PASS: incomplete existing feature columns/unique indexes fail preflight without mutating business rows"
  );
} finally {
  await connection.end();
}
