import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { appRouter } from "../routers";
import { loginHandler, verifyPassword } from "../auth";
import type { TrpcContext } from "../_core/context";
import { db } from "./core";
import { users } from "../../drizzle/schema";

const isolated = process.env.MANUS_WEBDEV_TEST_ACTIVE === "1";
type StaffRole = "accounts" | "stores" | "sales";
type CallerRole = "admin" | "accounts" | "stores" | "sales" | "user";

type CookieResponse = {
  cookie: (
    name: string,
    value: string,
    options?: Record<string, unknown>
  ) => void;
};

function caller(
  role: CallerRole = "admin",
  options: { id?: number; isClient?: boolean } = {}
) {
  return appRouter.createCaller({
    user: {
      id: options.id ?? 1,
      openId: `isolated-${role}-${options.id ?? 1}`,
      name: "Isolated test user",
      email: null,
      passwordHash: null,
      loginMethod: "test",
      role,
      isClient: options.isClient ?? false,
      approvalStatus: "pending",
      customerId: null,
      createdAt: new Date(),
      updatedAt: new Date(),
      lastSignedIn: new Date(),
    },
    req: {} as TrpcContext["req"],
    res: {} as TrpcContext["res"],
  } as TrpcContext);
}

function staffInput(
  role: StaffRole,
  email = `staff-${randomUUID()}@example.invalid`
) {
  return {
    name: "Created staff member",
    email,
    password: "Correct Horse Battery 9!",
    role,
  };
}

describe.skipIf(!isolated)(
  "staff account procedures (isolated database only)",
  () => {
    it("creates a bcrypt staff account that works with the existing password login", async () => {
      const input = staffInput(
        "accounts",
        `staff-login-${randomUUID()}@example.invalid`
      );
      const result = await caller().users.createStaff(input);

      expect(result).toEqual({ created: true, id: expect.any(Number) });
      expect(Object.keys(result)).toEqual(["created", "id"]);

      const [stored] = await (await db())
        .select()
        .from(users)
        .where(eq(users.id, result.id));
      expect(stored).toBeDefined();
      expect(stored?.email).toBe(input.email);
      expect(stored?.name).toBe(input.name);
      expect(stored?.role).toBe(input.role);
      expect(stored?.isClient).toBe(false);
      expect(stored?.loginMethod).toBe("password");
      expect(stored?.passwordHash).toBeTruthy();
      expect(stored?.passwordHash).not.toBe(input.password);
      expect(await verifyPassword(input.password, stored!.passwordHash!)).toBe(
        true
      );

      let sessionCookie: string | undefined;
      const response: CookieResponse = {
        cookie: (_name, value) => {
          sessionCookie = value;
        },
      };
      const login = await loginHandler(
        { protocol: "https", headers: {} },
        response,
        input.email.toUpperCase(),
        input.password
      );
      expect(login.success).toBe(true);
      expect(sessionCookie).toEqual(expect.any(String));
      if (login.success) {
        expect(login.user.id).toBe(result.id);
        expect(login.user.email).toBe(input.email);
        expect("passwordHash" in login.user).toBe(false);
      }
    });

    it("allows only a non-client administrator to create staff accounts", async () => {
      const roles: CallerRole[] = ["accounts", "stores", "sales", "user"];
      for (const role of roles) {
        await expect(
          caller(role).users.createStaff(staffInput("sales"))
        ).rejects.toMatchObject({ code: "FORBIDDEN" });
      }

      await expect(
        caller("admin", { isClient: true }).users.createStaff(
          staffInput("sales")
        )
      ).rejects.toMatchObject({ code: "FORBIDDEN" });
    });

    it("rejects malformed, missing, overlong, and administrator role input", async () => {
      const admin = caller();
      await expect(
        admin.users.createStaff({
          name: "Bad",
          email: "not-an-email",
          password: "Correct Horse Battery 9!",
          role: "accounts",
        })
      ).rejects.toMatchObject({ code: "BAD_REQUEST" });
      await expect(
        admin.users.createStaff({
          name: "Bad",
          email: `short-${randomUUID()}@example.invalid`,
          password: "short",
          role: "accounts",
        })
      ).rejects.toMatchObject({ code: "BAD_REQUEST" });
      await expect(
        admin.users.createStaff({
          name: "Bad",
          email: `long-${randomUUID()}@example.invalid`,
          password: "x".repeat(73),
          role: "accounts",
        })
      ).rejects.toMatchObject({ code: "BAD_REQUEST" });
      await expect(
        (admin.users.createStaff as any)({
          name: "Missing role",
          email: `missing-${randomUUID()}@example.invalid`,
          password: "Correct Horse Battery 9!",
        })
      ).rejects.toMatchObject({ code: "BAD_REQUEST" });
      await expect(
        (admin.users.createStaff as any)({
          name: "Admin role",
          email: `admin-role-${randomUUID()}@example.invalid`,
          password: "Correct Horse Battery 9!",
          role: "admin",
        })
      ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    });

    it("uses a generic conflict for duplicate and concurrent normalized emails", async () => {
      const admin = caller();
      const email = `duplicate-${randomUUID()}@example.invalid`;
      await admin.users.createStaff(staffInput("stores", email));
      await expect(
        admin.users.createStaff(staffInput("sales", email.toUpperCase()))
      ).rejects.toMatchObject({
        code: "CONFLICT",
        message: "A user with that email already exists.",
      });

      const raceEmail = `race-${randomUUID()}@example.invalid`;
      const outcomes = await Promise.allSettled([
        admin.users.createStaff(staffInput("accounts", raceEmail)),
        admin.users.createStaff(
          staffInput("accounts", raceEmail.toUpperCase())
        ),
      ]);
      expect(
        outcomes.filter(outcome => outcome.status === "fulfilled")
      ).toHaveLength(1);
      const rejected = outcomes.find(outcome => outcome.status === "rejected");
      expect(rejected).toMatchObject({
        status: "rejected",
        reason: {
          code: "CONFLICT",
          message: "A user with that email already exists.",
        },
      });
      const rows = await (await db())
        .select({ id: users.id })
        .from(users)
        .where(eq(users.email, raceEmail));
      expect(rows).toHaveLength(1);
    });

    it("keeps distributor accounts out of staff listing and role assignment", async () => {
      const admin = caller();
      const clientEmail = `client-${randomUUID()}@example.invalid`;
      const [client] = await (
        await db()
      )
        .insert(users)
        .values({
          openId: `client-${randomUUID()}`,
          name: "Isolated distributor",
          email: clientEmail,
          role: "user",
          isClient: true,
          approvalStatus: "pending",
        })
        .$returningId();

      const listed = await admin.users.list();
      expect(listed.every(user => user.isClient === false)).toBe(true);
      expect(listed.some(user => user.email === clientEmail)).toBe(false);
      await expect(
        admin.users.setRole({ id: client.id, role: "sales" })
      ).rejects.toMatchObject({ code: "FORBIDDEN" });
      await expect(
        caller("admin", { isClient: true }).users.list()
      ).rejects.toMatchObject({ code: "FORBIDDEN" });
      await expect(
        caller("admin", { isClient: true }).users.setRole({
          id: client.id,
          role: "sales",
        })
      ).rejects.toMatchObject({ code: "FORBIDDEN" });
    });

    it("retains the existing role permission presets for created staff", async () => {
      const admin = caller();
      const accountsInput = staffInput(
        "accounts",
        `accounts-permission-${randomUUID()}@example.invalid`
      );
      const salesInput = staffInput(
        "sales",
        `sales-permission-${randomUUID()}@example.invalid`
      );
      const accounts = await admin.users.createStaff(accountsInput);
      const sales = await admin.users.createStaff(salesInput);

      const accountsApi = caller("accounts", { id: accounts.id });
      const salesApi = caller("sales", { id: sales.id });
      expect(await accountsApi.products.list()).toBeInstanceOf(Array);
      expect(await accountsApi.payments.list()).toBeInstanceOf(Array);
      await expect(accountsApi.users.list()).rejects.toMatchObject({
        code: "FORBIDDEN",
      });
      expect(await salesApi.products.list()).toBeInstanceOf(Array);
      await expect(salesApi.payments.list()).rejects.toMatchObject({
        code: "FORBIDDEN",
      });
      await expect(salesApi.users.list()).rejects.toMatchObject({
        code: "FORBIDDEN",
      });
    });
  }
);
