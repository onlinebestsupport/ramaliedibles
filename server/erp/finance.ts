import { TRPCError } from "@trpc/server";
import { and, asc, desc, eq, gte, gt, isNull, lte, or, sql } from "drizzle-orm";
import { z } from "zod";
import {
  customers,
  expenses,
  notifications,
  payments,
  purchases,
  salesDocs,
  suppliers,
} from "../../drizzle/schema";
import {
  guard,
  db,
  nextNo,
  pushNotification,
  checkLowStock,
  type DbOrTx,
} from "./core";

const dateSchema = z.iso.date();
const partyTypeSchema = z.enum(["customer", "supplier"]);
const paymentTypeSchema = z.enum(["receipt", "payment"]);
const modeSchema = z.enum(["cash", "bank", "upi", "cheque"]);
const refTypeSchema = z.enum(["invoice", "purchase"]);

function money(value: unknown): number {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
}

function ensurePositive(value: number, label: string) {
  if (!Number.isFinite(value) || value <= 0)
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: `${label} must be greater than zero`,
    });
}

function ensureDateRange(from?: string, to?: string) {
  if (from && to && from > to)
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "From date must be on or before to date",
    });
}

function expectedRef(
  type: "receipt" | "payment",
  partyType: "customer" | "supplier",
  refType?: string
) {
  if (!refType) return;
  const correct =
    type === "receipt" && partyType === "customer" && refType === "invoice";
  const correctPayment =
    type === "payment" && partyType === "supplier" && refType === "purchase";
  if (!correct && !correctPayment) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message:
        "The document type does not match this payment party and direction",
    });
  }
}

async function partyName(partyType: "customer" | "supplier", partyId: number) {
  const database = await db();
  if (partyType === "customer") {
    const [row] = await database
      .select({ name: customers.name })
      .from(customers)
      .where(eq(customers.id, partyId))
      .limit(1);
    return row?.name ?? `Customer #${partyId}`;
  }
  const [row] = await database
    .select({ name: suppliers.name })
    .from(suppliers)
    .where(eq(suppliers.id, partyId))
    .limit(1);
  return row?.name ?? `Supplier #${partyId}`;
}

async function assertParty(
  tx: DbOrTx,
  partyType: "customer" | "supplier",
  partyId: number
) {
  const table = partyType === "customer" ? customers : suppliers;
  const [row] = await tx
    .select({ id: table.id })
    .from(table)
    .where(eq(table.id, partyId))
    .limit(1);
  if (!row)
    throw new TRPCError({
      code: "NOT_FOUND",
      message: `${partyType === "customer" ? "Customer" : "Supplier"} not found`,
    });
}

export const paymentsRouter = {
  list: guard("payments", "read")
    .input(
      z
        .object({
          from: dateSchema.optional(),
          to: dateSchema.optional(),
          partyType: partyTypeSchema.optional(),
          partyId: z.number().int().positive().optional(),
        })
        .optional()
    )
    .query(async ({ input }) => {
      ensureDateRange(input?.from, input?.to);
      const where = [
        input?.from ? gte(payments.payDate, input.from) : undefined,
        input?.to ? lte(payments.payDate, input.to) : undefined,
        input?.partyType ? eq(payments.partyType, input.partyType) : undefined,
        input?.partyId ? eq(payments.partyId, input.partyId) : undefined,
      ].filter(Boolean) as never[];
      const rows = await (
        await db()
      )
        .select()
        .from(payments)
        .where(where.length ? and(...where) : undefined)
        .orderBy(desc(payments.payDate), desc(payments.id));
      const [customerRows, supplierRows, invoiceRows, purchaseRows] =
        await Promise.all([
          (await db())
            .select({ id: customers.id, name: customers.name })
            .from(customers),
          (await db())
            .select({ id: suppliers.id, name: suppliers.name })
            .from(suppliers),
          (await db())
            .select({ id: salesDocs.id, docNo: salesDocs.docNo })
            .from(salesDocs),
          (await db())
            .select({ id: purchases.id, docNo: purchases.purchaseNo })
            .from(purchases),
        ]);
      const customerMap = new Map(customerRows.map(row => [row.id, row.name]));
      const supplierMap = new Map(supplierRows.map(row => [row.id, row.name]));
      const invoiceMap = new Map(invoiceRows.map(row => [row.id, row.docNo]));
      const purchaseMap = new Map(purchaseRows.map(row => [row.id, row.docNo]));
      return rows.map(row => ({
        ...row,
        partyName:
          row.partyType === "customer"
            ? customerMap.get(row.partyId)
            : supplierMap.get(row.partyId),
        docNo:
          row.refType === "invoice"
            ? invoiceMap.get(row.refId ?? -1)
            : row.refType === "purchase"
              ? purchaseMap.get(row.refId ?? -1)
              : undefined,
      }));
    }),
  openItems: guard("payments", "read")
    .input(
      z.object({
        partyType: partyTypeSchema,
        partyId: z.number().int().positive(),
      })
    )
    .query(async ({ input }) => {
      const table = input.partyType === "customer" ? salesDocs : purchases;
      const rows =
        input.partyType === "customer"
          ? await (
              await db()
            )
              .select({
                id: salesDocs.id,
                docNo: salesDocs.docNo,
                docDate: salesDocs.docDate,
                dueDate: salesDocs.dueDate,
                total: salesDocs.total,
                paidAmount: salesDocs.paidAmount,
                status: salesDocs.status,
              })
              .from(salesDocs)
              .where(
                and(
                  eq(salesDocs.customerId, input.partyId),
                  eq(salesDocs.docType, "invoice"),
                  eq(salesDocs.status, "issued")
                )
              )
              .orderBy(asc(salesDocs.docDate), asc(salesDocs.id))
          : await (
              await db()
            )
              .select({
                id: purchases.id,
                docNo: purchases.purchaseNo,
                docDate: purchases.billDate,
                dueDate: purchases.billDate,
                total: purchases.total,
                paidAmount: purchases.paidAmount,
                status: purchases.status,
              })
              .from(purchases)
              .where(
                and(
                  eq(purchases.supplierId, input.partyId),
                  eq(purchases.status, "posted")
                )
              )
              .orderBy(asc(purchases.billDate), asc(purchases.id));
      void table;
      return rows
        .map(row => ({
          ...row,
          balance: Math.max(0, money(row.total) - money(row.paidAmount)),
          refType:
            input.partyType === "customer"
              ? ("invoice" as const)
              : ("purchase" as const),
        }))
        .filter(row => row.balance > 0.005);
    }),
  create: guard("payments", "write")
    .input(
      z.object({
        type: paymentTypeSchema,
        partyType: partyTypeSchema,
        partyId: z.number().int().positive(),
        payDate: dateSchema,
        amount: z.number().positive(),
        mode: modeSchema,
        reference: z.string().max(80).optional(),
        refType: refTypeSchema.optional(),
        refId: z.number().int().positive().optional(),
        notes: z.string().max(300).optional(),
      })
    )
    .mutation(async ({ input, ctx }) => {
      ensurePositive(input.amount, "Amount");
      expectedRef(input.type, input.partyType, input.refType);
      if ((input.refType && !input.refId) || (!input.refType && input.refId))
        throw new TRPCError({
          code: "BAD_REQUEST",
          message:
            "Both refType and refId are required for an allocated payment",
        });
      const result = await (
        await db()
      ).transaction(async tx => {
        await assertParty(tx, input.partyType, input.partyId);
        if (input.type === "receipt" && input.partyType !== "customer")
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Receipts can only be recorded for customers",
          });
        if (input.type === "payment" && input.partyType !== "supplier")
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Payments can only be recorded for suppliers",
          });
        let documentNo: string | undefined;
        if (input.refType && input.refId) {
          if (input.refType === "invoice") {
            const [doc] = await tx
              .select()
              .from(salesDocs)
              .where(eq(salesDocs.id, input.refId))
              .for("update");
            if (
              !doc ||
              doc.docType !== "invoice" ||
              doc.status === "cancelled" ||
              doc.customerId !== input.partyId
            )
              throw new TRPCError({
                code: "BAD_REQUEST",
                message:
                  "Invoice is missing, cancelled, or belongs to another customer",
              });
            const balance = money(doc.total) - money(doc.paidAmount);
            if (input.amount > balance + 0.005)
              throw new TRPCError({
                code: "BAD_REQUEST",
                message: `Amount exceeds invoice balance of ${balance.toFixed(2)}`,
              });
            documentNo = doc.docNo;
            await tx
              .update(salesDocs)
              .set({ paidAmount: money(doc.paidAmount) + input.amount })
              .where(eq(salesDocs.id, doc.id));
          } else {
            const [doc] = await tx
              .select()
              .from(purchases)
              .where(eq(purchases.id, input.refId))
              .for("update");
            if (
              !doc ||
              doc.status === "cancelled" ||
              doc.supplierId !== input.partyId
            )
              throw new TRPCError({
                code: "BAD_REQUEST",
                message:
                  "Purchase is missing, cancelled, or belongs to another supplier",
              });
            const balance = money(doc.total) - money(doc.paidAmount);
            if (input.amount > balance + 0.005)
              throw new TRPCError({
                code: "BAD_REQUEST",
                message: `Amount exceeds purchase balance of ${balance.toFixed(2)}`,
              });
            documentNo = doc.purchaseNo;
            await tx
              .update(purchases)
              .set({ paidAmount: money(doc.paidAmount) + input.amount })
              .where(eq(purchases.id, doc.id));
          }
        }
        const voucherNo = await nextNo(
          tx,
          input.type === "receipt" ? "REC" : "PAY",
          input.payDate
        );
        const inserted = await tx
          .insert(payments)
          .values({
            voucherNo,
            type: input.type,
            partyType: input.partyType,
            partyId: input.partyId,
            payDate: input.payDate,
            amount: input.amount,
            mode: input.mode,
            reference: input.reference,
            refType: input.refType,
            refId: input.refId,
            notes: input.notes,
            createdBy: ctx.user.id,
          })
          .$returningId();
        return { id: inserted[0]?.id, voucherNo, documentNo };
      });
      return result;
    }),
  remove: guard("payments", "write")
    .input(z.object({ id: z.number().int().positive() }))
    .mutation(async ({ input }) =>
      (await db()).transaction(async tx => {
        const [payment] = await tx
          .select()
          .from(payments)
          .where(eq(payments.id, input.id))
          .for("update");
        if (!payment)
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Payment not found",
          });
        if (payment.refType && payment.refId) {
          if (payment.refType === "invoice") {
            const [doc] = await tx
              .select()
              .from(salesDocs)
              .where(eq(salesDocs.id, payment.refId))
              .for("update");
            if (!doc)
              throw new TRPCError({
                code: "BAD_REQUEST",
                message: "Allocated invoice no longer exists; reversal stopped",
              });
            const nextPaid = money(doc.paidAmount) - money(payment.amount);
            if (nextPaid < -0.005)
              throw new TRPCError({
                code: "CONFLICT",
                message:
                  "Invoice paid amount is inconsistent; reversal stopped",
              });
            await tx
              .update(salesDocs)
              .set({ paidAmount: Math.max(0, nextPaid) })
              .where(eq(salesDocs.id, doc.id));
          } else if (payment.refType === "purchase") {
            const [doc] = await tx
              .select()
              .from(purchases)
              .where(eq(purchases.id, payment.refId))
              .for("update");
            if (!doc)
              throw new TRPCError({
                code: "BAD_REQUEST",
                message:
                  "Allocated purchase no longer exists; reversal stopped",
              });
            const nextPaid = money(doc.paidAmount) - money(payment.amount);
            if (nextPaid < -0.005)
              throw new TRPCError({
                code: "CONFLICT",
                message:
                  "Purchase paid amount is inconsistent; reversal stopped",
              });
            await tx
              .update(purchases)
              .set({ paidAmount: Math.max(0, nextPaid) })
              .where(eq(purchases.id, doc.id));
          } else {
            throw new TRPCError({
              code: "BAD_REQUEST",
              message: "Unknown allocation type; reversal stopped",
            });
          }
        }
        await tx.delete(payments).where(eq(payments.id, input.id));
        return { success: true };
      })
    ),
  outstanding: guard("payments", "read")
    .input(z.object({ partyType: partyTypeSchema }))
    .query(async ({ input }) => {
      const isCustomer = input.partyType === "customer";
      const parties = isCustomer
        ? await (
            await db()
          )
            .select({
              id: customers.id,
              name: customers.name,
              phone: customers.phone,
              openingBalance: customers.openingBalance,
            })
            .from(customers)
            .where(eq(customers.active, true))
        : await (
            await db()
          )
            .select({
              id: suppliers.id,
              name: suppliers.name,
              phone: suppliers.phone,
              openingBalance: suppliers.openingBalance,
            })
            .from(suppliers)
            .where(eq(suppliers.active, true));
      const docs = isCustomer
        ? await (
            await db()
          )
            .select({
              partyId: salesDocs.customerId,
              docDate: salesDocs.docDate,
              dueDate: salesDocs.dueDate,
              total: salesDocs.total,
              paidAmount: salesDocs.paidAmount,
              status: salesDocs.status,
              docType: salesDocs.docType,
            })
            .from(salesDocs)
            .where(
              and(
                eq(salesDocs.docType, "invoice"),
                eq(salesDocs.status, "issued")
              )
            )
        : await (
            await db()
          )
            .select({
              partyId: purchases.supplierId,
              docDate: purchases.billDate,
              dueDate: purchases.billDate,
              total: purchases.total,
              paidAmount: purchases.paidAmount,
              status: purchases.status,
            })
            .from(purchases)
            .where(eq(purchases.status, "posted"));
      const advances = await (
        await db()
      )
        .select({ partyId: payments.partyId, amount: payments.amount })
        .from(payments)
        .where(
          and(
            eq(payments.partyType, input.partyType),
            isNull(payments.refId),
            isNull(payments.refType)
          )
        );
      const today = new Date();
      const result = parties.map(party => {
        const opening = money(party.openingBalance);
        const partyDocs = docs.filter(doc => doc.partyId === party.id);
        const advance = advances
          .filter(row => row.partyId === party.id)
          .reduce((sum, row) => sum + money(row.amount), 0);
        const buckets = {
          current: 0,
          days1to30: 0,
          days31to60: 0,
          days61to90: 0,
          days90plus: opening,
        };
        for (const doc of partyDocs) {
          const balance = Math.max(0, money(doc.total) - money(doc.paidAmount));
          if (!balance) continue;
          const due = new Date(`${doc.dueDate ?? doc.docDate}T00:00:00`);
          const days = Math.floor(
            (today.getTime() - due.getTime()) / 86_400_000
          );
          if (days <= 0) buckets.current += balance;
          else if (days <= 30) buckets.days1to30 += balance;
          else if (days <= 60) buckets.days31to60 += balance;
          else if (days <= 90) buckets.days61to90 += balance;
          else buckets.days90plus += balance;
        }
        let remainingCredit = advance;
        for (const key of [
          "days90plus",
          "days61to90",
          "days31to60",
          "days1to30",
          "current",
        ] as const) {
          const applied = Math.min(Math.max(0, buckets[key]), remainingCredit);
          buckets[key] -= applied;
          remainingCredit -= applied;
        }
        if (remainingCredit > 0) buckets.current -= remainingCredit;
        const outstanding = Object.values(buckets).reduce(
          (sum, value) => sum + value,
          0
        );
        return {
          id: party.id,
          name: party.name,
          phone: party.phone,
          outstanding,
          creditBalance: Math.max(0, -outstanding),
          ...buckets,
        };
      });
      return result.filter(
        row =>
          Math.abs(row.outstanding) > 0.005 ||
          row.current > 0.005 ||
          row.days1to30 > 0.005 ||
          row.days31to60 > 0.005 ||
          row.days61to90 > 0.005 ||
          row.days90plus > 0.005
      );
    }),
} as const;

export const expensesRouter = {
  list: guard("expenses", "read")
    .input(
      z
        .object({ from: dateSchema.optional(), to: dateSchema.optional() })
        .optional()
    )
    .query(async ({ input }) => {
      ensureDateRange(input?.from, input?.to);
      const where = [
        input?.from ? gte(expenses.expDate, input.from) : undefined,
        input?.to ? lte(expenses.expDate, input.to) : undefined,
      ].filter(Boolean) as never[];
      return (await db())
        .select()
        .from(expenses)
        .where(where.length ? and(...where) : undefined)
        .orderBy(desc(expenses.expDate), desc(expenses.id));
    }),
  create: guard("expenses", "write")
    .input(
      z.object({
        expDate: dateSchema,
        category: z.string().trim().min(1).max(60),
        description: z.string().max(300).optional(),
        amount: z.number().positive(),
        paidTo: z.string().max(120).optional(),
        mode: modeSchema,
      })
    )
    .mutation(async ({ input, ctx }) => {
      ensurePositive(input.amount, "Expense amount");
      const inserted = await (
        await db()
      )
        .insert(expenses)
        .values({ ...input, createdBy: ctx.user.id })
        .$returningId();
      return { id: inserted[0]?.id };
    }),
  remove: guard("expenses", "write")
    .input(z.object({ id: z.number().int().positive() }))
    .mutation(async ({ input }) => {
      const result = await (await db())
        .delete(expenses)
        .where(eq(expenses.id, input.id));
      if (!result[0]?.affectedRows)
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Expense not found",
        });
      return { success: true };
    }),
} as const;

export const notificationsRouter = {
  list: guard("dashboard", "read")
    .input(z.void())
    .query(async () =>
      (await db())
        .select()
        .from(notifications)
        .orderBy(desc(notifications.createdAt), desc(notifications.id))
    ),
  unreadCount: guard("dashboard", "read")
    .input(z.void())
    .query(async () => {
      const rows = await (await db())
        .select({ id: notifications.id })
        .from(notifications)
        .where(eq(notifications.isRead, false));
      return rows.length;
    }),
  markRead: guard("dashboard", "read")
    .input(z.object({ id: z.number().int().positive().optional() }))
    .mutation(async ({ input }) => {
      await (
        await db()
      )
        .update(notifications)
        .set({ isRead: true })
        .where(
          input.id
            ? eq(notifications.id, input.id)
            : eq(notifications.isRead, false)
        );
      return { success: true };
    }),
  scan: guard("dashboard", "write")
    .input(z.void())
    .mutation(async () => {
      try {
        await checkLowStock();
      } catch {
        /* low-stock scanning is best effort */
      }
      const today = new Date().toISOString().slice(0, 10);
      const overdue = await (
        await db()
      )
        .select({
          id: salesDocs.id,
          docNo: salesDocs.docNo,
          customerId: salesDocs.customerId,
          dueDate: salesDocs.dueDate,
          total: salesDocs.total,
          paidAmount: salesDocs.paidAmount,
        })
        .from(salesDocs)
        .where(
          and(
            eq(salesDocs.docType, "invoice"),
            eq(salesDocs.status, "issued"),
            sql`COALESCE(${salesDocs.dueDate},${salesDocs.docDate}) < ${today}`
          )
        );
      const customerRows = await (await db())
        .select({ id: customers.id, name: customers.name })
        .from(customers);
      const customerMap = new Map(customerRows.map(row => [row.id, row.name]));
      let created = 0;
      for (const doc of overdue) {
        if (money(doc.total) - money(doc.paidAmount) <= 0.005) continue;
        try {
          await pushNotification({
            type: "overdue",
            title: `Overdue invoice ${doc.docNo}`,
            body: `${customerMap.get(doc.customerId) ?? "Customer"} has ₹${(money(doc.total) - money(doc.paidAmount)).toFixed(2)} outstanding.`,
            link: `/sales/invoices/${doc.id}`,
            dedupeKey: `overdue:${doc.id}:${today}`,
          });
          created += 1;
        } catch {
          /* notification owner delivery is best effort */
        }
      }
      return { success: true, created };
    }),
} as const;
