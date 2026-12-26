import bcrypt from "bcryptjs";
import { SignJWT, jwtVerify } from "jose";
import { eq } from "drizzle-orm";
import { getDb } from "./db";
import { users } from "../drizzle/schema";
import { ENV } from "./_core/env";
import { COOKIE_NAME } from "@shared/const";
import { getSessionCookieOptions } from "./_core/cookies";

const secret = new TextEncoder().encode(
  ENV.JWT_SECRET || "railway-fallback-secret-change-me"
);

async function requireDb() {
  const db = await getDb();
  if (!db) throw new Error("Database is unavailable");
  return db;
}

export async function hashPassword(password: string) {
  return bcrypt.hash(password, 10);
}

export async function verifyPassword(password: string, hash: string) {
  return bcrypt.compare(password, hash);
}

export async function signSession(userId: number) {
  return new SignJWT({ userId })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(secret);
}

export async function verifySession(token: string): Promise<number | null> {
  try {
    const { payload } = await jwtVerify(token, secret);
    return typeof payload.userId === "number" ? payload.userId : null;
  } catch {
    return null;
  }
}

export async function findUserByEmail(email: string) {
  const db = await requireDb();
  const [user] = await db
    .select()
    .from(users)
    .where(eq(users.email, email))
    .limit(1);
  return user ?? null;
}

export async function findUserById(id: number) {
  const db = await requireDb();
  const [user] = await db.select().from(users).where(eq(users.id, id)).limit(1);
  return user ?? null;
}

export async function registerClient(email: string, password: string, name: string) {
  const db = await requireDb();
  const existing = await findUserByEmail(email);
  if (existing) {
    return { success: false, error: "Email already registered" } as const;
  }

  const hash = await hashPassword(password);
  await db.insert(users).values({
    openId: `client-${Date.now()}`,
    name,
    email,
    passwordHash: hash,
    loginMethod: "password",
    role: "user",
    isClient: true,
  } as any);

  return { success: true } as const;
}

export async function loginHandler(
  req: any,
  res: any,
  email: string,
  password: string
) {
  const user = await findUserByEmail(email);
  if (!user || !user.passwordHash) {
    return { success: false, error: "Invalid email or password" } as const;
  }

  const ok = await verifyPassword(password, user.passwordHash);
  if (!ok) {
    return { success: false, error: "Invalid email or password" } as const;
  }

  const token = await signSession(user.id);
  res.cookie(COOKIE_NAME, token, {
    ...getSessionCookieOptions(req),
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });

  const db = await requireDb();
  await db
    .update(users)
    .set({ lastSignedIn: new Date() })
    .where(eq(users.id, user.id));

  return { success: true, user } as const;
}
