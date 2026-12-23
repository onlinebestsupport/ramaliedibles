import { eq } from "drizzle-orm";
import { drizzle, type MySql2Database } from "drizzle-orm/mysql2";
import mysql from "mysql2/promise";
import { InsertUser, users, companySettings } from "../drizzle/schema";
import { ENV } from "./_core/env";
let connection: MySql2Database | null = null;
export async function getDb() {
  if (!connection && process.env.DATABASE_URL) {
    const pool = mysql.createPool({
      uri: process.env.DATABASE_URL,
      connectionLimit: 8,
      maxIdle: 3,
      idleTimeout: 240000,
      enableKeepAlive: true,
      connectTimeout: 15000,
    });
    connection = drizzle(pool);
  }
  return connection;
}
export async function upsertUser(user: InsertUser): Promise<void> {
  if (!user.openId) throw new Error("User openId is required");
  const db = await getDb();
  if (!db) throw new Error("Database is unavailable");
  await db.transaction(async tx => {
    await tx
      .insert(companySettings)
      .values({ id: 1, name: "Ramali Edibles", stateCode: "33" })
      .onDuplicateKeyUpdate({ set: { id: 1 } });
    await tx
      .select({ id: companySettings.id })
      .from(companySettings)
      .where(eq(companySettings.id, 1))
      .for("update");
    const [existing] = await tx
      .select()
      .from(users)
      .where(eq(users.openId, user.openId));
    const [admin] = await tx
      .select({ id: users.id })
      .from(users)
      .where(eq(users.role, "admin"))
      .limit(1);
    const values: InsertUser = {
      ...user,
      lastSignedIn: user.lastSignedIn ?? new Date(),
    };
    if (!existing)
      values.role =
        user.role ??
        (!admin || user.openId === ENV.ownerOpenId ? "admin" : "user");
    const update: Partial<InsertUser> = { lastSignedIn: values.lastSignedIn };
    for (const key of ["name", "email", "loginMethod"] as const)
      if (user[key] !== undefined) update[key] = user[key];
    if (user.role !== undefined) update.role = user.role;
    await tx.insert(users).values(values).onDuplicateKeyUpdate({ set: update });
  });
}
export async function getUserByOpenId(openId: string) {
  const db = await getDb();
  if (!db) return undefined;
  const read = () =>
    db.select().from(users).where(eq(users.openId, openId)).limit(1);
  try {
    return (await read())[0];
  } catch (e) {
    if (
      ["PROTOCOL_CONNECTION_LOST", "ECONNRESET"].includes(
        (e as { code?: string }).code ?? ""
      )
    )
      return (await read())[0];
    throw e;
  }
}
