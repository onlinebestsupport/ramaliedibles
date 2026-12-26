import { randomUUID } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import {
  customers,
  distributorApplications,
  users,
} from "../../drizzle/schema";
import { hashPassword, verifyPassword } from "../auth";
import { adminProcedure, protectedProcedure, publicProcedure } from "../_core/trpc";
import { pushNotification, db } from "./core";

const stateCode = z.string().trim().regex(/^\d{2}$/, "Choose a valid GST state code.");
const applicationInput = z.object({
  name: z.string().trim().min(1).max(200),
  email: z.string().trim().email().max(320),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters.")
    .regex(/[A-Za-z]/, "Password must contain a letter.")
    .regex(/[0-9]/, "Password must contain a number."),
  businessName: z.string().trim().min(1).max(200),
  phone: z.string().trim().min(1).max(40),
  gstin: z.string().trim().max(20).optional().nullable(),
  address: z.string().trim().min(1).max(4000),
  city: z.string().trim().min(1).max(80),
  stateCode,
  pincode: z.string().trim().min(1).max(10),
});

const reviewInput = z.object({
  id: z.number().int().positive(),
  decision: z.enum(["approved", "rejected"]),
  reason: z.string().trim().max(500).optional().nullable(),
});

function duplicateKey(error: unknown): boolean {
  const code = (error as { code?: string; errno?: number })?.code;
  const errno = (error as { errno?: number })?.errno;
  return code === "ER_DUP_ENTRY" || errno === 1062;
}

/** A procedure that can be composed by the commerce distributor order router. */
export const approvedDistributorProcedure = protectedProcedure.use(
  async ({ ctx, next }) => {
    if (
      !ctx.user.isClient ||
      ctx.user.approvalStatus !== "approved" ||
      !ctx.user.customerId
    ) {
      throw new TRPCError({
        code: "FORBIDDEN",
        message: "An approved distributor account is required.",
      });
    }

    const database = await db();
    const [customer] = await database
      .select({ id: customers.id })
      .from(customers)
      .where(
        and(eq(customers.id, ctx.user.customerId), eq(customers.active, true))
      )
      .limit(1);
    if (!customer) {
      throw new TRPCError({
        code: "FORBIDDEN",
        message: "The linked distributor customer account is inactive.",
      });
    }

    return next({ ctx });
  }
);

const apply = publicProcedure
  .input(applicationInput)
  .mutation(async ({ input }) => {
    const email = input.email.trim().toLowerCase();
    const database = await db();

    try {
      const applicationId = await database.transaction(async tx => {
        const [existingUser] = await tx
          .select()
          .from(users)
          .where(sql`lower(${users.email}) = ${email}`)
          .for("update");
        let userId: number;
        if (existingUser) {
          const [existingApplication] = await tx
            .select({ id: distributorApplications.id })
            .from(distributorApplications)
            .where(eq(distributorApplications.userId, existingUser.id))
            .for("update");
          if (
            existingApplication ||
            !existingUser.isClient ||
            existingUser.approvalStatus !== "pending" ||
            !existingUser.passwordHash ||
            !(await verifyPassword(input.password, existingUser.passwordHash))
          ) {
            throw new TRPCError({
              code: "CONFLICT",
              message: "Email already registered or an application is already pending.",
            });
          }
          // Legacy pending clients keep their stored email casing, password,
          // role, and approval fields; this only completes the missing form.
          userId = existingUser.id;
        } else {
          const userResult = await tx.insert(users).values({
            openId: `client-${randomUUID()}`,
            name: input.name,
            email,
            passwordHash: await hashPassword(input.password),
            loginMethod: "password",
            role: "user",
            isClient: true,
            approvalStatus: "pending",
          });
          userId = Number(userResult[0].insertId);
        }
        const applicationResult = await tx.insert(distributorApplications).values({
          userId,
          name: input.name,
          businessName: input.businessName,
          email,
          phone: input.phone,
          gstin: input.gstin ?? null,
          address: input.address,
          city: input.city,
          stateCode: input.stateCode,
          pincode: input.pincode,
          status: "pending",
        });
        return Number(applicationResult[0].insertId);
      });

      await pushNotification({
        type: "distributor_application",
        title: "New distributor application",
        body: `${input.businessName} submitted a distributor application for review.`,
        link: "/distributors",
        dedupeKey: `distributor-application-${applicationId}-pending`,
      });
      return { success: true, applicationId, status: "pending" as const };
    } catch (error) {
      if (duplicateKey(error)) {
        return {
          success: false,
          error: "Email already registered or an application is already pending.",
        } as const;
      }
      throw error;
    }
  });

const listApplications = adminProcedure.query(async () => {
  const database = await db();
  return database
    .select({
      id: distributorApplications.id,
      userId: distributorApplications.userId,
      name: distributorApplications.name,
      email: distributorApplications.email,
      businessName: distributorApplications.businessName,
      phone: distributorApplications.phone,
      gstin: distributorApplications.gstin,
      address: distributorApplications.address,
      city: distributorApplications.city,
      stateCode: distributorApplications.stateCode,
      pincode: distributorApplications.pincode,
      status: distributorApplications.status,
      rejectionReason: distributorApplications.rejectionReason,
      createdAt: distributorApplications.createdAt,
      reviewedAt: distributorApplications.reviewedAt,
    })
    .from(distributorApplications)
    .orderBy(distributorApplications.createdAt);
});

const review = adminProcedure
  .input(reviewInput)
  .mutation(async ({ ctx, input }) => {
    const database = await db();
    const result = await database.transaction(async tx => {
      const [application] = await tx
        .select()
        .from(distributorApplications)
        .where(eq(distributorApplications.id, input.id))
        .for("update");
      if (!application) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Application not found." });
      }

      if (application.status === input.decision) {
        return { success: true, status: input.decision as "approved" | "rejected" };
      }
      if (application.status !== "pending") {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Only pending applications can be reviewed.",
        });
      }

      const [user] = await tx
        .select()
        .from(users)
        .where(eq(users.id, application.userId))
        .for("update");
      if (!user) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Application user not found." });
      }

      const reviewedAt = new Date();
      if (input.decision === "approved") {
        let customerId = user.customerId;
        if (customerId) {
          const [linkedCustomer] = await tx
            .select({ id: customers.id })
            .from(customers)
            .where(eq(customers.id, customerId))
            .for("update");
          if (!linkedCustomer) customerId = null;
        }
        if (!customerId) {
          const [existingCustomer] = await tx
            .select({ id: customers.id })
            .from(customers)
            .where(
              and(
                eq(customers.email, application.email),
                eq(customers.type, "distributor")
              )
            )
            .for("update");
          if (existingCustomer) customerId = existingCustomer.id;
        }
        if (!customerId) {
          const customerResult = await tx.insert(customers).values({
            name: application.businessName,
            contactPerson: application.name,
            gstin: application.gstin,
            stateCode: application.stateCode,
            address: application.address,
            city: application.city,
            phone: application.phone,
            email: application.email,
            active: true,
            type: "distributor",
          });
          customerId = Number(customerResult[0].insertId);
        }

        await tx
          .update(users)
          .set({ approvalStatus: "approved", customerId })
          .where(eq(users.id, user.id));
      } else {
        await tx
          .update(users)
          .set({ approvalStatus: "rejected" })
          .where(eq(users.id, user.id));
      }

      await tx
        .update(distributorApplications)
        .set({
          status: input.decision,
          rejectionReason: input.decision === "rejected" ? input.reason ?? null : null,
          reviewedAt,
          reviewedBy: ctx.user.id,
        })
        .where(eq(distributorApplications.id, application.id));

      return { success: true, status: input.decision as "approved" | "rejected" };
    });

    await pushNotification({
      type: `distributor_application_${input.decision}`,
      title: `Distributor application ${input.decision}`,
      body:
        input.decision === "approved"
          ? "A distributor application was approved."
          : "A distributor application was rejected.",
      link: "/distributors",
      dedupeKey: `distributor-application-${input.id}-${input.decision}`,
    });
    return result;
  });

const me = approvedDistributorProcedure.query(async ({ ctx }) => {
  const database = await db();
  const [application] = await database
    .select()
    .from(distributorApplications)
    .where(eq(distributorApplications.userId, ctx.user.id))
    .limit(1);
  const [customer] = await database
    .select()
    .from(customers)
    .where(eq(customers.id, ctx.user.customerId!))
    .limit(1);
  if (!application || !customer) {
    throw new TRPCError({ code: "NOT_FOUND", message: "Distributor profile not found." });
  }
  return { application, customer };
});

export const distributorApplicationProcedures = {
  submitApplication: apply,
  listApplications,
  review,
  me,
};
