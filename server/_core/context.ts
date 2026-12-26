import type { CreateExpressContextOptions } from "@trpc/server/adapters/express";
import type { User } from "../../drizzle/schema";
import { COOKIE_NAME } from "@shared/const";
import {
  verifySession,
  findUserById,
  isInvalidClientSession,
} from "../auth";
import { getSessionCookieOptions } from "./cookies";

export type TrpcContext = {
  req: CreateExpressContextOptions["req"];
  res: CreateExpressContextOptions["res"];
  user: User | null;
};

export async function createContext(
  opts: CreateExpressContextOptions
): Promise<TrpcContext> {
  let user: User | null = null;

  try {
    const token = opts.req.cookies?.[COOKIE_NAME];
    if (token) {
      const userId = await verifySession(token);
      if (userId) {
        user = await findUserById(userId);
        if (user && isInvalidClientSession(user)) {
          opts.res.clearCookie(COOKIE_NAME, {
            ...getSessionCookieOptions(opts.req),
            maxAge: -1,
          });
          user = null;
        }
      }
    }
  } catch {
    user = null;
  }

  return {
    req: opts.req,
    res: opts.res,
    user,
  };
}
