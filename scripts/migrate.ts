import mysql from "mysql2/promise";
import { readFile } from "node:fs/promises";
if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required");
const connection = await mysql.createConnection({
  uri: process.env.DATABASE_URL,
  multipleStatements: true,
});
try {
  const schema = await readFile(
    new URL("../drizzle/recovered-schema.sql", import.meta.url),
    "utf8"
  );
  await connection.query(schema);
  console.log(
    "Oil Ledger schema is ready. Existing tables and business data were preserved."
  );
} finally {
  await connection.end();
}
