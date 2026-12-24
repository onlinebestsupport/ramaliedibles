import type { CreateExpressContextOptions } from "@trpc/server/adapters/express";
import type { User } from "../../drizzle/schema";
import { sdk } from "./_core/sdk";

export type TrpcContext = {
  req: CreateExpressContextOptions["req"];
  res: CreateExpressContextOptions["res"];
  user: User | null;
};

const now = new Date();
const railwayAdmin: User = {
  id: 1,
  openId: "railway-admin",
  name: "Railway Admin",
  email: "admin@ramaliedibles.local",
  loginMethod: "local",
  role: "admin",
  createdAt: now,
  updatedAt: now,
  lastSignedIn: now,
};

export async function createContext(
  opts: CreateExpressContextOptions
): Promise<TrpcContext> {
  let user: User | null = null;

  try {
    user = await sdk.authenticateRequest(opts.req);
  } catch {
    user = null;
  }

  // Railway fallback: always provide admin session when no Manus session exists
  if (!user) {
    user = railwayAdmin;
  }

  return {
    req: opts.req,
    res: opts.res,
    user,
  };
}
