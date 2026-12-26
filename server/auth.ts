import bcrypt from "bcryptjs";
import { SignJWT, jwtVerify } from "jose";
import { eq, sql } from "drizzle-orm";
import { getDb } from "./db";
import { users, type User } from "../drizzle/schema";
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

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/** The only user shape allowed to leave auth procedures. */
export type SafeUser = Omit<User, "passwordHash">;

export function toSafeUserDto(user: User): SafeUser {
  const { passwordHash: _passwordHash, ...safeUser } = user;
  return safeUser;
}

export function isInvalidClientSession(user: Pick<User, "isClient" | "approvalStatus">): boolean {
  return Boolean(user.isClient && user.approvalStatus !== "approved");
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
    .where(sql`lower(${users.email}) = ${normalizeEmail(email)}`)
    .limit(1);
  return user ?? null;
}

export async function findUserById(id: number) {
  const db = await requireDb();
  const [user] = await db.select().from(users).where(eq(users.id, id)).limit(1);
  return user ?? null;
}

/**
 * Legacy registration is intentionally closed: client accounts must be created
 * by distributors.submitApplication so an application always exists before login.
 */
export async function registerClient(
  _email: string,
  _password: string,
  _name: string
) {
  return {
    success: false,
    error: "Distributor applications must be submitted for manufacturer approval.",
  } as const;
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

  if (isInvalidClientSession(user)) {
    const error =
      user.approvalStatus === "pending"
        ? "Your distributor application is awaiting manufacturer approval."
        : "Your distributor application was rejected.";
    return { success: false, error } as const;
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

  return { success: true, user: toSafeUserDto(user) } as const;
}
