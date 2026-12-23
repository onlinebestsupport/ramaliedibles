import { and, desc, eq, gte, inArray, lte } from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import {
  customers,
  dispatches,
  drivers,
  products,
  salesDocItems,
  salesDocs,
  transporters,
  vehicles,
} from "../../drizzle/schema";
import { company, db, guard, nextNo } from "./core";

function fail(
  message: string,
  code: "BAD_REQUEST" | "NOT_FOUND" | "CONFLICT" = "BAD_REQUEST"
): never {
  throw new TRPCError({ code, message });
}

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const masterId = z.number().int().positive();
const transporterInput = z.object({
  id: masterId.optional(),
  name: z.string().trim().min(1).max(160),
  gstin: z.string().trim().max(20).optional(),
  transporterId: z.string().trim().max(30).optional(),
  phone: z.string().trim().max(40).optional(),
  address: z.string().trim().max(300).optional(),
  active: z.boolean().optional().default(true),
});
const vehicleInput = z.object({
  id: masterId.optional(),
  regNo: z.string().trim().min(1).max(20),
  vehicleType: z.string().trim().max(60).optional(),
  capacityKg: z.number().int().positive().optional(),
  ownership: z.enum(["own", "hired"]).optional().default("own"),
  transporterId: masterId.nullable().optional(),
  active: z.boolean().optional().default(true),
});
const driverInput = z.object({
  id: masterId.optional(),
  name: z.string().trim().min(1).max(120),
  phone: z.string().trim().max(40).optional(),
  licenseNo: z.string().trim().max(30).optional(),
  active: z.boolean().optional().default(true),
});
const createDispatchInput = z.object({
  dispatchDate: date,
  invoiceId: masterId,
  transporterId: masterId.optional(),
  vehicleId: masterId.optional(),
  driverId: masterId.optional(),
  vehicleNo: z.string().trim().max(20).optional(),
  lrNo: z.string().trim().max(40).optional(),
  ewayBillNo: z.string().trim().max(20).optional(),
  ewayValidUpto: date.optional(),
  fromPlace: z.string().trim().max(100).optional(),
  toPlace: z.string().trim().max(100).optional(),
  noOfPackages: z.number().int().nonnegative().optional().default(0),
  weightKg: z.number().finite().nonnegative().optional().default(0),
  freightAmount: z.number().finite().nonnegative().optional().default(0),
  freightPaidBy: z
    .enum(["consignor", "consignee"])
    .optional()
    .default("consignor"),
  notes: z.string().trim().max(400).optional(),
});

async function getDispatch(tx: any, id: number) {
  const [row] = await tx.select().from(dispatches).where(eq(dispatches.id, id));
  if (!row) fail("Dispatch not found", "NOT_FOUND");
  const [invoice] = await tx
    .select()
    .from(salesDocs)
    .where(eq(salesDocs.id, row.invoiceId));
  if (!invoice) fail("Linked invoice not found", "NOT_FOUND");
  const [customer] = await tx
    .select()
    .from(customers)
    .where(eq(customers.id, invoice.customerId));
  const [transporter] = row.transporterId
    ? await tx
        .select()
        .from(transporters)
        .where(eq(transporters.id, row.transporterId))
    : [];
  const [vehicle] = row.vehicleId
    ? await tx.select().from(vehicles).where(eq(vehicles.id, row.vehicleId))
    : [];
  const [driver] = row.driverId
    ? await tx.select().from(drivers).where(eq(drivers.id, row.driverId))
    : [];
  const items = await tx
    .select({
      item: salesDocItems,
      productName: products.name,
      hsnCode: products.hsnCode,
      stockUnit: products.stockUnit,
    })
    .from(salesDocItems)
    .leftJoin(products, eq(products.id, salesDocItems.productId))
    .where(eq(salesDocItems.docId, invoice.id));
  return {
    ...row,
    invoice: {
      ...invoice,
      items: items.map((entry: any) => ({
        ...entry.item,
        productName: entry.productName,
        hsnCode: entry.item.hsnCode ?? entry.hsnCode,
        stockUnit: entry.stockUnit,
      })),
    },
    customer,
    company: await company(),
    transporter,
    vehicle,
    driver,
  };
}

const read = guard("transport", "read");
const write = guard("transport", "write");

export const transportRouter = {
  transporters: {
    list: read.query(async () =>
      (await db()).select().from(transporters).orderBy(transporters.name)
    ),
    upsert: write.input(transporterInput).mutation(async ({ input }) => {
      const database = await db();
      if (input.id) {
        await database
          .update(transporters)
          .set({
            name: input.name,
            gstin: input.gstin,
            transporterId: input.transporterId,
            phone: input.phone,
            address: input.address,
            active: input.active,
          })
          .where(eq(transporters.id, input.id));
        return { id: input.id };
      }
      const [row] = await database
        .insert(transporters)
        .values(input)
        .$returningId();
      return { id: Number(row.id) };
    }),
  },
  vehicles: {
    list: read.query(async () =>
      (await db()).select().from(vehicles).orderBy(vehicles.regNo)
    ),
    upsert: write.input(vehicleInput).mutation(async ({ input }) => {
      const database = await db();
      if (input.id) {
        await database
          .update(vehicles)
          .set({
            regNo: input.regNo,
            vehicleType: input.vehicleType,
            capacityKg: input.capacityKg,
            ownership: input.ownership,
            transporterId: input.transporterId,
            active: input.active,
          })
          .where(eq(vehicles.id, input.id));
        return { id: input.id };
      }
      const [row] = await database
        .insert(vehicles)
        .values(input)
        .$returningId();
      return { id: Number(row.id) };
    }),
  },
  drivers: {
    list: read.query(async () =>
      (await db()).select().from(drivers).orderBy(drivers.name)
    ),
    upsert: write.input(driverInput).mutation(async ({ input }) => {
      const database = await db();
      if (input.id) {
        await database
          .update(drivers)
          .set({
            name: input.name,
            phone: input.phone,
            licenseNo: input.licenseNo,
            active: input.active,
          })
          .where(eq(drivers.id, input.id));
        return { id: input.id };
      }
      const [row] = await database.insert(drivers).values(input).$returningId();
      return { id: Number(row.id) };
    }),
  },

  dispatches: {
    list: read
      .input(
        z
          .object({
            from: date.optional(),
            to: date.optional(),
            status: z
              .enum(["pending", "in_transit", "delivered", "cancelled"])
              .optional(),
          })
          .optional()
      )
      .query(async ({ input }) => {
        const database = await db();
        const filters = [] as any[];
        if (input?.from) filters.push(gte(dispatches.dispatchDate, input.from));
        if (input?.to) filters.push(lte(dispatches.dispatchDate, input.to));
        if (input?.status) filters.push(eq(dispatches.status, input.status));
        const rows = await database
          .select({
            dispatch: dispatches,
            invoiceNo: salesDocs.docNo,
            customerName: customers.name,
          })
          .from(dispatches)
          .leftJoin(salesDocs, eq(salesDocs.id, dispatches.invoiceId))
          .leftJoin(customers, eq(customers.id, salesDocs.customerId))
          .where(filters.length ? and(...filters) : undefined)
          .orderBy(desc(dispatches.dispatchDate), desc(dispatches.id));
        return rows.map((row: any) => ({
          ...row.dispatch,
          invoiceNo: row.invoiceNo,
          customerName: row.customerName,
        }));
      }),
    pendingInvoices: read.query(async () => {
      const database = await db();
      const rows = await database
        .select({ invoice: salesDocs, customerName: customers.name })
        .from(salesDocs)
        .leftJoin(customers, eq(customers.id, salesDocs.customerId))
        .where(eq(salesDocs.docType, "invoice"))
        .orderBy(desc(salesDocs.docDate), desc(salesDocs.id));
      const ids = rows.map((row: any) => row.invoice.id);
      if (!ids.length) return [];
      const active = await database
        .select({ invoiceId: dispatches.invoiceId })
        .from(dispatches)
        .where(
          and(
            inArray(dispatches.invoiceId, ids),
            inArray(dispatches.status, ["pending", "in_transit", "delivered"])
          )
        );
      const dispatched = new Set(active.map((row: any) => row.invoiceId));
      return rows
        .filter(
          (row: any) =>
            row.invoice.status === "issued" && !dispatched.has(row.invoice.id)
        )
        .map((row: any) => ({
          ...row.invoice,
          customerName: row.customerName,
        }));
    }),
    get: read
      .input(z.object({ id: masterId }))
      .query(async ({ input }) => getDispatch(await db(), input.id)),
    create: write
      .input(createDispatchInput)
      .mutation(async ({ input, ctx }) => {
        const database = await db();
        return database.transaction(async (tx: any) => {
          const [invoice] = await tx
            .select()
            .from(salesDocs)
            .where(eq(salesDocs.id, input.invoiceId))
            .for("update");
          if (!invoice || invoice.docType !== "invoice")
            fail("Only invoices can be dispatched", "BAD_REQUEST");
          if (invoice.status !== "issued")
            fail(
              "Cancelled or unissued invoice cannot be dispatched",
              "CONFLICT"
            );
          const active = await tx
            .select({ id: dispatches.id })
            .from(dispatches)
            .where(
              and(
                eq(dispatches.invoiceId, input.invoiceId),
                inArray(dispatches.status, [
                  "pending",
                  "in_transit",
                  "delivered",
                ])
              )
            )
            .limit(1);
          if (active.length)
            fail("Invoice already has an active dispatch", "CONFLICT");
          if (input.transporterId) {
            const [row] = await tx
              .select()
              .from(transporters)
              .where(eq(transporters.id, input.transporterId));
            if (!row || !row.active)
              fail("Transporter is inactive or missing", "NOT_FOUND");
          }
          let vehicleNo = input.vehicleNo;
          if (input.vehicleId) {
            const [vehicle] = await tx
              .select()
              .from(vehicles)
              .where(eq(vehicles.id, input.vehicleId));
            if (!vehicle || !vehicle.active)
              fail("Vehicle is inactive or missing", "NOT_FOUND");
            vehicleNo = vehicleNo || vehicle.regNo;
          }
          if (input.driverId) {
            const [driver] = await tx
              .select()
              .from(drivers)
              .where(eq(drivers.id, input.driverId));
            if (!driver || !driver.active)
              fail("Driver is inactive or missing", "NOT_FOUND");
          }
          const challanNo = await nextNo(tx, "DC", input.dispatchDate);
          const [row] = await tx
            .insert(dispatches)
            .values({ ...input, challanNo, vehicleNo, createdBy: ctx.user.id })
            .$returningId();
          return { id: Number(row.id), challanNo };
        });
      }),
    update: write
      .input(
        z.object({
          id: masterId,
          status: z.enum(["pending", "in_transit", "delivered", "cancelled"]),
          deliveredOn: date.optional(),
          ewayBillNo: z.string().trim().max(20).optional(),
          lrNo: z.string().trim().max(40).optional(),
          notes: z.string().trim().max(400).optional(),
        })
      )
      .mutation(async ({ input }) => {
        const database = await db();
        return database.transaction(async (tx: any) => {
          const [row] = await tx
            .select()
            .from(dispatches)
            .where(eq(dispatches.id, input.id))
            .for("update");
          if (!row) fail("Dispatch not found", "NOT_FOUND");
          const transitions: Record<string, string[]> = {
            pending: ["pending", "in_transit", "delivered", "cancelled"],
            in_transit: ["in_transit", "delivered", "cancelled"],
            delivered: ["delivered"],
            cancelled: ["cancelled"],
          };
          if (!transitions[row.status]?.includes(input.status))
            fail(
              `Cannot move dispatch from ${row.status} to ${input.status}`,
              "CONFLICT"
            );
          if (
            input.status === "delivered" &&
            !input.deliveredOn &&
            !row.deliveredOn
          )
            fail("Delivery date is required");
          await tx
            .update(dispatches)
            .set({
              status: input.status,
              deliveredOn:
                input.deliveredOn ??
                (input.status === "delivered"
                  ? new Date().toISOString().slice(0, 10)
                  : row.deliveredOn),
              ewayBillNo: input.ewayBillNo ?? row.ewayBillNo,
              lrNo: input.lrNo ?? row.lrNo,
              notes: input.notes ?? row.notes,
            })
            .where(eq(dispatches.id, input.id));
          return { id: input.id, status: input.status };
        });
      }),
  },
};
