import { randomUUID } from "node:crypto";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import {
  companySettings,
  customers,
  distributorApplications,
  distributorReservations,
  dispatches,
  godowns,
  expenses,
  notifications,
  vehicles,
  drivers,
  transporters,
  payments,
  priceListItems,
  priceLists,
  productImages,
  products,
  productionBatches,
  productionItems,
  purchaseItems,
  purchaseOrderItems,
  purchaseOrders,
  purchases,
  recipeItems,
  recipes,
  salesDocItems,
  salesDocs,
  stockLedger,
  suppliers,
  users,
} from "../../drizzle/schema";
import { guard, db, company } from "./core";
import { adminProcedure, router } from "../_core/trpc";
import type { EntryUnit, Role, StockUnit } from "../../shared/erp";
import { uploadProductImage } from "./media";
import { hashPassword, normalizeEmail } from "../auth";

const id = z.number().int().positive();
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD.");
const money = z.number().finite().min(0);
const stateCode = z
  .string()
  .trim()
  .regex(/^\d{2}$/, "Choose a valid GST state code.");
const optionalText = z.string().trim().max(400).optional().nullable();

const companyInput = z.object({
  name: z.string().trim().min(1).max(200),
  tagline: z.string().trim().max(200).optional().nullable(),
  gstin: z.string().trim().max(20).optional().nullable(),
  pan: z.string().trim().max(12).optional().nullable(),
  fssai: z.string().trim().max(24).optional().nullable(),
  address: z.string().trim().max(4000).optional().nullable(),
  city: z.string().trim().max(80).optional().nullable(),
  stateCode,
  pincode: z.string().trim().max(10).optional().nullable(),
  phone: z.string().trim().max(40).optional().nullable(),
  email: z.string().trim().email().max(200).optional().nullable(),
  bankName: z.string().trim().max(120).optional().nullable(),
  bankAccount: z.string().trim().max(40).optional().nullable(),
  bankIfsc: z.string().trim().max(20).optional().nullable(),
  upiId: z.string().trim().max(80).optional().nullable(),
  invoiceTerms: z.string().trim().max(4000).optional().nullable(),
  quotationTerms: z.string().trim().max(4000).optional().nullable(),
  largeInvoiceThreshold: money,
  fyStartMonth: z.number().int().min(1).max(12),
});

const partyBase = {
  name: z.string().trim().min(1).max(200),
  contactPerson: z.string().trim().max(120).optional().nullable(),
  gstin: z.string().trim().max(20).optional().nullable(),
  stateCode,
  address: z.string().trim().max(4000).optional().nullable(),
  city: z.string().trim().max(80).optional().nullable(),
  phone: z.string().trim().max(40).optional().nullable(),
  email: z.string().trim().email().max(200).optional().nullable(),
  openingBalance: money,
  active: z.boolean(),
};

const productInput = z.object({
  id: id.optional(),
  sku: z.string().trim().min(1).max(40),
  name: z.string().trim().min(1).max(200),
  oilType: z.string().trim().max(60).optional().nullable(),
  kind: z.enum(["raw", "packing", "finished"]),
  stockUnit: z.enum(["ml", "g", "pcs"]),
  packSize: z.number().finite().positive().optional().nullable(),
  packUnit: z.enum(["ml", "L", "g", "kg"]).optional().nullable(),
  density: z.number().finite().positive().max(10),
  hsnCode: z.string().trim().max(12).optional().nullable(),
  gstRate: z.number().finite().min(0).max(100),
  salePrice: money,
  mrp: money.optional().nullable(),
  purchasePrice: money,
  reorderLevel: z.number().finite().min(0),
  active: z.boolean(),
  imageUrl: z.string().trim().max(500).optional().nullable(),
  images360: z.string().optional().nullable(),
  visibleToClients: z.boolean().optional(),
  distributorStockLimit: z.number().finite().min(0).optional(),
  distributorOrderingEnabled: z.boolean().optional(),
  hideWhenOutOfStock: z.boolean().optional(),
  description: z.string().trim().max(4000).optional().nullable(),
});

async function partyBalances(kind: "supplier" | "customer") {
  const d = await db();
  if (kind === "supplier") {
    const [rows, docs, paid] = await Promise.all([
      d
        .select()
        .from(suppliers)
        .orderBy(desc(suppliers.active), suppliers.name),
      d
        .select({ partyId: purchases.supplierId, total: purchases.total })
        .from(purchases)
        .where(eq(purchases.status, "posted")),
      d
        .select({ partyId: payments.partyId, amount: payments.amount })
        .from(payments)
        .where(eq(payments.partyType, "supplier")),
    ]);
    const documentTotals = new Map<number, number>();
    const paymentTotals = new Map<number, number>();
    docs.forEach(row =>
      documentTotals.set(
        row.partyId,
        (documentTotals.get(row.partyId) ?? 0) + Number(row.total ?? 0)
      )
    );
    paid.forEach(row =>
      paymentTotals.set(
        row.partyId,
        (paymentTotals.get(row.partyId) ?? 0) + Number(row.amount ?? 0)
      )
    );
    return rows.map(row => ({
      ...row,
      outstanding:
        Number(row.openingBalance ?? 0) +
        (documentTotals.get(row.id) ?? 0) -
        (paymentTotals.get(row.id) ?? 0),
    }));
  }
  const [rows, docs, paid] = await Promise.all([
    d.select().from(customers).orderBy(desc(customers.active), customers.name),
    d
      .select({ partyId: salesDocs.customerId, total: salesDocs.total })
      .from(salesDocs)
      .where(
        and(
          eq(salesDocs.docType, "invoice"),
          sql`${salesDocs.status} <> 'cancelled'`
        )
      ),
    d
      .select({ partyId: payments.partyId, amount: payments.amount })
      .from(payments)
      .where(eq(payments.partyType, "customer")),
  ]);
  const documentTotals = new Map<number, number>();
  const paymentTotals = new Map<number, number>();
  docs.forEach(row =>
    documentTotals.set(
      row.partyId,
      (documentTotals.get(row.partyId) ?? 0) + Number(row.total ?? 0)
    )
  );
  paid.forEach(row =>
    paymentTotals.set(
      row.partyId,
      (paymentTotals.get(row.partyId) ?? 0) + Number(row.amount ?? 0)
    )
  );
  return rows.map(row => ({
    ...row,
    outstanding:
      Number(row.openingBalance ?? 0) +
      (documentTotals.get(row.id) ?? 0) -
      (paymentTotals.get(row.id) ?? 0),
  }));
}

export const settingsRouter = router({
  get: guard("settings", "read").query(() => company()),
  update: guard("settings", "write")
    .input(companyInput)
    .mutation(async ({ input }) => {
      const d = await db();
      await d.transaction(async tx => {
        await company(tx);
        await tx
          .update(companySettings)
          .set(input)
          .where(eq(companySettings.id, 1));
      });
      return company();
    }),
  seedStatus: guard("settings", "read").query(async () => {
    const d = await db();
    const [settings] = await d
      .select({ demoLoaded: companySettings.demoLoaded })
      .from(companySettings)
      .where(eq(companySettings.id, 1));
    const [productCount] = await d
      .select({ count: sql<number>`count(*)` })
      .from(products);
    const [ledgerCount] = await d
      .select({ count: sql<number>`count(*)` })
      .from(stockLedger);
    const [purchaseCount] = await d
      .select({ count: sql<number>`count(*)` })
      .from(purchases);
    const [salesCount] = await d
      .select({ count: sql<number>`count(*)` })
      .from(salesDocs);
    return {
      demoLoaded: Boolean(settings?.demoLoaded),
      hasProducts: Number(productCount?.count ?? 0) > 0,
      hasTransactions: [ledgerCount, purchaseCount, salesCount].some(
        row => Number(row?.count ?? 0) > 0
      ),
    };
  }),
  seedDemo: guard("settings", "write").mutation(async () => {
    const d = await db();
    return d.transaction(async tx => {
      const [existing] = await tx
        .select({ count: sql<number>`count(*)` })
        .from(products);
      const [ledger] = await tx
        .select({ count: sql<number>`count(*)` })
        .from(stockLedger);
      const [purchasesCount] = await tx
        .select({ count: sql<number>`count(*)` })
        .from(purchases);
      const [salesCount] = await tx
        .select({ count: sql<number>`count(*)` })
        .from(salesDocs);
      if (
        [existing, ledger, purchasesCount, salesCount].some(
          row => Number(row?.count ?? 0) > 0
        )
      )
        return {
          seeded: false,
          reason: "Business data already exists; demo data was not loaded.",
        };
      await company(tx);
      await tx.insert(godowns).values({
        name: "Main Godown",
        code: "MAIN",
        isDefault: true,
        active: true,
      });
      await tx.insert(products).values([
        {
          sku: "RAW-GNG-01",
          name: "Gingelly Oil - Bulk",
          oilType: "Gingelly",
          kind: "raw",
          stockUnit: "ml",
          density: 0.92,
          gstRate: 5,
          salePrice: 0,
          purchasePrice: 0,
          reorderLevel: 0,
          active: true,
        },
        {
          sku: "PACK-BTL-1L",
          name: "1 L Bottle",
          kind: "packing",
          stockUnit: "pcs",
          packSize: 1,
          packUnit: "L",
          density: 1,
          gstRate: 18,
          salePrice: 0,
          purchasePrice: 0,
          reorderLevel: 0,
          active: true,
        },
        {
          sku: "FIN-GNG-1L",
          name: "Gingelly Oil 1 L",
          oilType: "Gingelly",
          kind: "finished",
          stockUnit: "pcs",
          packSize: 1,
          packUnit: "L",
          density: 0.92,
          gstRate: 5,
          salePrice: 0,
          purchasePrice: 0,
          reorderLevel: 0,
          active: true,
        },
      ]);
      await tx
        .update(companySettings)
        .set({ demoLoaded: true })
        .where(eq(companySettings.id, 1));
      return {
        seeded: true,
        reason:
          "Safe starter masters created. No stock or transactions were posted.",
      };
    });
  }),
  clearData: guard("settings", "write")
    .input(z.object({ confirm: z.literal("DELETE") }))
    .mutation(async () => {
      const d = await db();
      await d.transaction(async tx => {
        await tx.delete(distributorReservations);
        await tx.delete(productImages);
        await tx.delete(distributorApplications);
        await tx
          .select()
          .from(companySettings)
          .where(eq(companySettings.id, 1))
          .for("update");
        await tx.delete(stockLedger);
        await tx.delete(salesDocItems);
        await tx.delete(salesDocs);
        await tx.delete(purchaseItems);
        await tx.delete(purchaseOrderItems);
        await tx.delete(purchases);
        await tx.delete(purchaseOrders);
        await tx.delete(productionItems);
        await tx.delete(productionBatches);
        await tx.delete(recipeItems);
        await tx.delete(recipes);
        await tx.delete(dispatches);
        await tx.delete(payments);
        await tx.delete(priceListItems);
        await tx.delete(priceLists);
        await tx
          .update(users)
          .set({ customerId: null, approvalStatus: "pending" })
          .where(eq(users.isClient, true));
        await tx.delete(customers);
        await tx.delete(suppliers);
        await tx.delete(godowns);
        await tx.delete(products);
        await tx.delete(expenses);
        await tx.delete(notifications);
        await tx.delete(vehicles);
        await tx.delete(drivers);
        await tx.delete(transporters);
        await tx
          .update(companySettings)
          .set({ demoLoaded: false })
          .where(eq(companySettings.id, 1));
      });
      return { cleared: true };
    }),
});

const staffAdminProcedure = adminProcedure.use(async ({ ctx, next }) => {
  if (ctx.user.isClient)
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "A manufacturer staff account is required.",
    });
  return next({ ctx });
});

const staffCreateInput = z.object({
  name: z.string().trim().min(1).max(200),
  email: z.string().trim().email().max(320),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters.")
    .refine(
      password => Buffer.byteLength(password, "utf8") <= 72,
      "Password must be no more than 72 bytes."
    ),
  role: z.enum(["accounts", "stores", "sales"]),
});

function duplicateKey(error: unknown): boolean {
  let current = error;
  // Drizzle wraps the driver's error in cause; do not inspect or expose SQL.
  for (let depth = 0; depth < 5 && current; depth++) {
    const detail = current as {
      code?: string;
      errno?: number;
      cause?: unknown;
    };
    if (detail.code === "ER_DUP_ENTRY" || detail.errno === 1062) return true;
    current = detail.cause;
  }
  return false;
}

const staffConflict = () =>
  new TRPCError({
    code: "CONFLICT",
    message: "A user with that email already exists.",
  });

export const usersRouter = router({
  list: staffAdminProcedure.query(async () =>
    (await db())
      .select({
        id: users.id,
        name: users.name,
        email: users.email,
        role: users.role,
        isClient: users.isClient,
        createdAt: users.createdAt,
        lastSignedIn: users.lastSignedIn,
      })
      .from(users)
      .where(eq(users.isClient, false))
      .orderBy(desc(users.createdAt))
  ),
  createStaff: staffAdminProcedure
    .input(staffCreateInput)
    .mutation(async ({ input }) => {
      const email = normalizeEmail(input.email);
      const passwordHash = await hashPassword(input.password);
      try {
        const createdId = await (
          await db()
        ).transaction(async tx => {
          const [existing] = await tx
            .select({ id: users.id })
            .from(users)
            .where(sql`lower(${users.email}) = ${email}`)
            .for("update");
          if (existing) throw staffConflict();

          const result = await tx.insert(users).values({
            openId: `staff-${randomUUID()}`,
            name: input.name,
            email,
            passwordHash,
            loginMethod: "password",
            role: input.role,
            isClient: false,
          });
          return Number(result[0].insertId);
        });
        return { created: true as const, id: createdId };
      } catch (error) {
        if (error instanceof TRPCError && error.code === "CONFLICT")
          throw error;
        if (duplicateKey(error)) throw staffConflict();
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Unable to create staff account. Please try again.",
        });
      }
    }),
  setRole: staffAdminProcedure
    .input(
      z.object({
        id,
        role: z.enum(["user", "admin", "accounts", "stores", "sales"]),
      })
    )
    .mutation(async ({ input, ctx }) => {
      const d = await db();
      await d.transaction(async tx => {
        await company(tx);
        const [target] = await tx
          .select()
          .from(users)
          .where(eq(users.id, input.id))
          .for("update");
        if (!target)
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "User not found.",
          });
        if (target.isClient)
          throw new TRPCError({
            code: "FORBIDDEN",
            message: "Distributor accounts cannot receive staff roles.",
          });
        if (target.id === ctx.user.id && input.role !== "admin")
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "You cannot remove your own administrator role.",
          });
        if (target.role === "admin" && input.role !== "admin") {
          const admins = await tx
            .select({ id: users.id })
            .from(users)
            .where(eq(users.role, "admin"))
            .for("update");
          if (admins.length <= 1)
            throw new TRPCError({
              code: "BAD_REQUEST",
              message: "The last administrator cannot be demoted.",
            });
        }
        await tx
          .update(users)
          .set({ role: input.role as Role })
          .where(eq(users.id, input.id));
      });
      return { updated: true };
    }),
});

const godownInput = z.object({
  id: id.optional(),
  name: z.string().trim().min(1).max(120),
  code: z.string().trim().max(20).optional().nullable(),
  address: z.string().trim().max(300).optional().nullable(),
  isDefault: z.boolean(),
  active: z.boolean(),
});

export const godownsRouter = router({
  list: guard("inventory", "read").query(async () =>
    (await db())
      .select()
      .from(godowns)
      .orderBy(desc(godowns.active), desc(godowns.isDefault), godowns.name)
  ),
  upsert: guard("inventory", "write")
    .input(godownInput)
    .mutation(async ({ input }) => {
      const d = await db();
      return d.transaction(async tx => {
        if (input.isDefault) await tx.update(godowns).set({ isDefault: false });
        if (input.id) {
          await tx
            .update(godowns)
            .set({
              name: input.name,
              code: input.code,
              address: input.address,
              isDefault: input.isDefault,
              active: input.active,
            })
            .where(eq(godowns.id, input.id));
          return { id: input.id };
        }
        const result = await tx.insert(godowns).values(input);
        return { id: Number(result[0].insertId) };
      });
    }),
});

export const productsRouter = router({
  list: guard("products", "read")
    .input(
      z
        .object({
          search: z.string().trim().optional(),
          kind: z.enum(["raw", "packing", "finished"]).optional(),
          active: z.boolean().optional(),
        })
        .optional()
    )
    .query(async ({ input }) => {
      const filters = [
        input?.search
          ? sql`(${products.name} like ${`%${input.search}%`} or ${products.sku} like ${`%${input.search}%`})`
          : undefined,
        input?.kind ? eq(products.kind, input.kind) : undefined,
        input?.active === undefined
          ? undefined
          : eq(products.active, input.active),
      ].filter(Boolean) as ReturnType<typeof eq>[];
      return (await db())
        .select()
        .from(products)
        .where(filters.length ? and(...filters) : undefined)
        .orderBy(desc(products.active), products.name);
    }),

  upsert: guard("products", "write")
    .input(productInput)
    .mutation(async ({ input, ctx }) => {
      const d = await db();
      return d.transaction(async tx => {
        const hasDistributorControls =
          input.distributorStockLimit !== undefined ||
          input.distributorOrderingEnabled !== undefined ||
          input.hideWhenOutOfStock !== undefined ||
          input.visibleToClients !== undefined;
        if (hasDistributorControls && ctx.user.role !== "admin")
          throw new TRPCError({
            code: "FORBIDDEN",
            message:
              "Only the manufacturer administrator can change distributor controls.",
          });
        if (input.id) {
          const [current] = await tx
            .select()
            .from(products)
            .where(eq(products.id, input.id))
            .for("update");
          if (!current)
            throw new TRPCError({
              code: "NOT_FOUND",
              message: "Product not found.",
            });
          if (current.stockUnit !== input.stockUnit) {
            const [ledger] = await tx
              .select({ id: stockLedger.id })
              .from(stockLedger)
              .where(eq(stockLedger.productId, input.id))
              .limit(1);
            if (ledger)
              throw new TRPCError({
                code: "BAD_REQUEST",
                message:
                  "Stock unit cannot change after a ledger entry exists.",
              });
          }
          const values: Record<string, unknown> = {
            sku: input.sku,
            name: input.name,
            oilType: input.oilType,
            kind: input.kind,
            stockUnit: input.stockUnit,
            packSize: input.packSize,
            packUnit: input.packUnit,
            density: input.density,
            hsnCode: input.hsnCode,
            gstRate: input.gstRate,
            salePrice: input.salePrice,
            mrp: input.mrp,
            purchasePrice: input.purchasePrice,
            reorderLevel: input.reorderLevel,
            active: input.active,
            imageUrl: input.imageUrl,
            images360: input.images360,
            description: input.description,
          };
          if (input.visibleToClients !== undefined)
            values.visibleToClients = input.visibleToClients;
          if (input.distributorStockLimit !== undefined)
            values.distributorStockLimit = input.distributorStockLimit;
          if (input.distributorOrderingEnabled !== undefined)
            values.distributorOrderingEnabled =
              input.distributorOrderingEnabled;
          if (input.hideWhenOutOfStock !== undefined)
            values.hideWhenOutOfStock = input.hideWhenOutOfStock;
          await tx
            .update(products)
            .set(values as any)
            .where(eq(products.id, input.id));
          return { id: input.id };
        }
        const result = await tx.insert(products).values({
          sku: input.sku,
          name: input.name,
          oilType: input.oilType,
          kind: input.kind,
          stockUnit: input.stockUnit,
          packSize: input.packSize,
          packUnit: input.packUnit,
          density: input.density,
          hsnCode: input.hsnCode,
          gstRate: input.gstRate,
          salePrice: input.salePrice,
          mrp: input.mrp,
          purchasePrice: input.purchasePrice,
          reorderLevel: input.reorderLevel,
          active: input.active,
          imageUrl: input.imageUrl,
          images360: input.images360,
          visibleToClients: input.visibleToClients ?? false,
          distributorStockLimit: input.distributorStockLimit ?? 0,
          distributorOrderingEnabled: input.distributorOrderingEnabled ?? false,
          hideWhenOutOfStock: input.hideWhenOutOfStock ?? false,
          description: input.description,
        });
        return { id: Number(result[0].insertId) };
      });
    }),

  toggleVisibility: guard("products", "write")
    .input(z.object({ id, visible: z.boolean() }))
    .mutation(async ({ input, ctx }) => {
      if (ctx.user.role !== "admin")
        throw new TRPCError({
          code: "FORBIDDEN",
          message:
            "Only the manufacturer administrator can publish or hide products.",
        });
      const d = await db();
      await d
        .update(products)
        .set({ visibleToClients: input.visible })
        .where(eq(products.id, input.id));
      return { success: true };
    }),

  updateImages: guard("products", "write")
    .input(
      z.object({
        id,
        imageUrl: z.string().trim().max(500).optional().nullable(),
        images360: z.array(z.string().trim().max(500)).optional(),
        description: z.string().trim().max(4000).optional().nullable(),
      })
    )
    .mutation(async ({ input }) => {
      const d = await db();
      await d
        .update(products)
        .set({
          imageUrl: input.imageUrl,
          images360: input.images360
            ? JSON.stringify(input.images360)
            : undefined,
          description: input.description,
        })
        .where(eq(products.id, input.id));
      return { success: true };
    }),

  uploadImage: guard("products", "write")
    .input(
      z.object({
        productId: id,
        view: z.enum(["front", "right", "back", "left", "top", "bottom"]),
        mimeType: z.enum(["image/jpeg", "image/png", "image/webp"]),
        base64: z.string().min(1),
      })
    )
    .mutation(async ({ input, ctx }) => {
      return uploadProductImage({
        productId: input.productId,
        view: input.view,
        mimeType: input.mimeType,
        base64: input.base64,
      });
    }),
});

const supplierInput = z.object({
  id: id.optional(),
  ...partyBase,
  paymentTermsDays: z.number().int().min(0).max(365),
});
const customerInput = z.object({
  id: id.optional(),
  ...partyBase,
  type: z.enum(["distributor", "wholesale", "retail"]),
  creditLimit: money,
  creditDays: z.number().int().min(0).max(365),
  priceListId: id.optional().nullable(),
});

export const suppliersRouter = router({
  list: guard("suppliers", "read").query(() => partyBalances("supplier")),
  options: guard("suppliers", "read").query(async () =>
    (await db())
      .select({
        id: suppliers.id,
        name: suppliers.name,
        stateCode: suppliers.stateCode,
      })
      .from(suppliers)
      .where(eq(suppliers.active, true))
      .orderBy(suppliers.name)
  ),
  upsert: guard("suppliers", "write")
    .input(supplierInput)
    .mutation(async ({ input }) => {
      const d = await db();
      if (input.id) {
        await d
          .update(suppliers)
          .set({ ...input, id: undefined })
          .where(eq(suppliers.id, input.id));
        return { id: input.id };
      }
      const result = await d
        .insert(suppliers)
        .values({ ...input, id: undefined });
      return { id: Number(result[0].insertId) };
    }),
});

export const customersRouter = router({
  list: guard("customers", "read").query(() => partyBalances("customer")),
  options: guard("customers", "read").query(async () =>
    (await db())
      .select({
        id: customers.id,
        name: customers.name,
        stateCode: customers.stateCode,
        priceListId: customers.priceListId,
      })
      .from(customers)
      .where(eq(customers.active, true))
      .orderBy(customers.name)
  ),
  upsert: guard("customers", "write")
    .input(customerInput)
    .mutation(async ({ input }) => {
      const d = await db();
      if (input.id) {
        await d
          .update(customers)
          .set({ ...input, id: undefined })
          .where(eq(customers.id, input.id));
        return { id: input.id };
      }
      const result = await d
        .insert(customers)
        .values({ ...input, id: undefined });
      return { id: Number(result[0].insertId) };
    }),
});

const priceListInput = z.object({
  id: id.optional(),
  name: z.string().trim().min(1).max(120),
  description: z.string().trim().max(300).optional().nullable(),
  items: z.array(z.object({ productId: id, rate: money })).max(1000),
});

export const priceListsRouter = router({
  list: guard("customers", "read").query(async () => {
    const d = await db();
    const [lists, items] = await Promise.all([
      d.select().from(priceLists).orderBy(priceLists.name),
      d.select().from(priceListItems),
    ]);
    return lists.map(row => ({
      ...row,
      items: items
        .filter(item => item.priceListId === row.id)
        .map(item => ({ productId: item.productId, rate: Number(item.rate) })),
    }));
  }),
  upsert: guard("customers", "write")
    .input(priceListInput)
    .mutation(async ({ input }) => {
      const d = await db();
      return d.transaction(async tx => {
        let listId = input.id;
        if (listId) {
          const [existing] = await tx
            .select({ id: priceLists.id })
            .from(priceLists)
            .where(eq(priceLists.id, listId))
            .for("update");
          if (!existing)
            throw new TRPCError({
              code: "NOT_FOUND",
              message: "Price list not found.",
            });
          await tx
            .update(priceLists)
            .set({ name: input.name, description: input.description })
            .where(eq(priceLists.id, listId));
          await tx
            .delete(priceListItems)
            .where(eq(priceListItems.priceListId, listId));
        } else {
          const result = await tx
            .insert(priceLists)
            .values({ name: input.name, description: input.description });
          listId = Number(result[0].insertId);
        }
        if (input.items.length)
          await tx.insert(priceListItems).values(
            input.items.map(item => ({
              priceListId: listId!,
              productId: item.productId,
              rate: item.rate,
            }))
          );
        return { id: listId };
      });
    }),
});

export type MastersRouters = {
  settings: typeof settingsRouter;
  users: typeof usersRouter;
  godowns: typeof godownsRouter;
  products: typeof productsRouter;
  suppliers: typeof suppliersRouter;
  customers: typeof customersRouter;
  priceLists: typeof priceListsRouter;
};
