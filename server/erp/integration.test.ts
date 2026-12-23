import { beforeAll, describe, expect, it } from "vitest";
import { appRouter } from "../routers";
import type { TrpcContext } from "../_core/context";
import {
  db,
  nextNo,
  receiveStock,
  issueStock,
  setSuppressOwnerNotifications,
} from "./core";
import {
  companySettings,
  customers,
  godowns,
  products,
  suppliers,
} from "../../drizzle/schema";
import { eq } from "drizzle-orm";
const isolated = process.env.MANUS_WEBDEV_TEST_ACTIVE === "1";
function caller(
  role: "admin" | "accounts" | "stores" | "sales" | "user" = "admin"
) {
  return appRouter.createCaller({
    user: {
      id: 1,
      openId: "isolated-test",
      name: "Test staff",
      email: null,
      loginMethod: "test",
      role,
      createdAt: new Date(),
      updatedAt: new Date(),
      lastSignedIn: new Date(),
    },
    req: {},
    res: {},
  } as TrpcContext);
}
describe.skipIf(!isolated)("ERP integration (isolated database only)", () => {
  const api = caller();
  let raw: number,
    packing: number,
    finished: number,
    g1: number,
    g2: number,
    supplier: number,
    customer: number,
    interCustomer: number;
  let bill1: number,
    bill2: number,
    invoice: number,
    receipt: number,
    recipe: number,
    production: number,
    quote: number,
    converted: number,
    dispatch: number;
  const date = "2026-12-20";
  beforeAll(async () => {
    if (!isolated)
      throw new Error("Refusing to write the shared managed database");
    setSuppressOwnerNotifications(true);
    const d = await db();
    const gs = await d
      .insert(godowns)
      .values([{ name: "Main", isDefault: true }, { name: "Distribution" }])
      .$returningId();
    g1 = gs[0].id;
    g2 = gs[1].id;
    const ps = await d
      .insert(products)
      .values([
        {
          sku: "RAW",
          name: "Groundnut bulk",
          kind: "raw",
          stockUnit: "ml",
          density: 0.92,
          gstRate: 5,
          hsnCode: "1508",
          salePrice: 300,
          purchasePrice: 100,
        },
        {
          sku: "BOTTLE",
          name: "Empty bottle",
          kind: "packing",
          stockUnit: "pcs",
          gstRate: 18,
          purchasePrice: 10,
        },
        {
          sku: "1L",
          name: "Groundnut 1 L",
          kind: "finished",
          stockUnit: "pcs",
          gstRate: 5,
          salePrice: 300,
          packSize: 1,
          packUnit: "L",
        },
      ])
      .$returningId();
    raw = ps[0].id;
    packing = ps[1].id;
    finished = ps[2].id;
    supplier = (
      await d
        .insert(suppliers)
        .values({ name: "Test mill", stateCode: "33" })
        .$returningId()
    )[0].id;
    const cs = await d
      .insert(customers)
      .values([
        {
          name: "Local distributor",
          stateCode: "33",
          creditLimit: 100000,
          openingBalance: 200,
        },
        {
          name: "Interstate distributor",
          stateCode: "29",
          creditLimit: 100000,
        },
      ])
      .$returningId();
    customer = cs[0].id;
    interCustomer = cs[1].id;
    await api.settings.get();
  });
  it("enforces authentication and server-side role permissions", async () => {
    await expect(caller("user").products.list()).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    await expect(caller("sales").payments.list()).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    expect(await caller("sales").products.list()).toHaveLength(3);
    expect(await caller("stores").inventory.balances()).toEqual([]);
  });
  it("receives bulk stock with GST and freight in landed cost", async () => {
    bill1 = (
      await api.purchases.bills.create({
        supplierId: supplier,
        godownId: g1,
        billDate: date,
        supplierBillNo: "A",
        landedCharges: 100,
        items: [
          {
            productId: raw,
            enteredQty: 10,
            enteredUnit: "L",
            rate: 100,
            gstRate: 5,
          },
        ],
      })
    ).id;
    const b = await api.purchases.bills.get({ id: bill1 });
    expect(b.total).toBe(1150);
    expect(b.cgst).toBe(25);
    expect(b.items[0].landedRate).toBe(110);
    bill2 = (
      await api.purchases.bills.create({
        supplierId: supplier,
        godownId: g1,
        billDate: date,
        supplierBillNo: "B",
        items: [
          {
            productId: raw,
            enteredQty: 10,
            enteredUnit: "L",
            rate: 200,
            gstRate: 5,
          },
        ],
      })
    ).id;
    const [balance] = await api.inventory.balances({ productId: raw });
    expect(balance.qty).toBe(20000);
    expect(balance.value).toBe(3100);
    const batches = await api.inventory.batches({ productId: raw });
    expect(batches.map(b => b.costRate).sort((a, b) => a - b)).toEqual([
      110, 200,
    ]);
  });
  it("defaults purchase GST to the product rate when omitted", async () => {
    const b = await api.purchases.bills.create({
      supplierId: supplier,
      godownId: g1,
      billDate: date,
      supplierBillNo: "PACK",
      items: [
        { productId: packing, enteredQty: 100, enteredUnit: "pcs", rate: 10 },
      ],
    });
    const doc = await api.purchases.bills.get({ id: b.id });
    expect(doc.cgst + doc.sgst).toBe(180);
  });
  it("issues invoice stock FIFO and stores correct COGS", async () => {
    invoice = (
      await api.sales.create({
        docType: "invoice",
        docDate: date,
        dueDate: "2026-12-21",
        customerId: customer,
        godownId: g1,
        placeOfSupplyCode: "33",
        items: [
          {
            productId: raw,
            enteredQty: 15,
            enteredUnit: "L",
            rate: 300,
            gstRate: 5,
          },
        ],
      })
    ).id;
    const inv = await api.sales.get({ id: invoice });
    expect(inv.total).toBe(4725);
    expect(inv.cgst).toBe(112.5);
    expect(inv.cogs).toBe(2100);
    const [balance] = await api.inventory.balances({ productId: raw });
    expect(balance.qty).toBe(5000);
    expect(balance.value).toBe(1000);
  });
  it("rolls back an invoice if stock is insufficient", async () => {
    await expect(
      api.sales.create({
        docType: "invoice",
        docDate: date,
        customerId: customer,
        godownId: g1,
        placeOfSupplyCode: "33",
        items: [{ productId: raw, enteredQty: 6, enteredUnit: "L", rate: 300 }],
      })
    ).rejects.toThrow("Insufficient stock");
    expect((await api.sales.list({ docType: "invoice" })).length).toBe(1);
    expect((await api.inventory.balances({ productId: raw }))[0].qty).toBe(
      5000
    );
  });
  it("allocates receipt once and includes opening balance once", async () => {
    receipt = (
      await api.payments.create({
        type: "receipt",
        partyType: "customer",
        partyId: customer,
        payDate: date,
        amount: 1000,
        mode: "bank",
        refType: "invoice",
        refId: invoice,
      })
    ).id!;
    expect((await api.sales.get({ id: invoice })).paidAmount).toBe(1000);
    expect(
      (await api.payments.outstanding({ partyType: "customer" })).find(
        p => p.id === customer
      )?.outstanding
    ).toBe(3925);
    expect(
      (await api.customers.list()).find(c => c.id === customer)?.outstanding
    ).toBe(3925);
    await expect(
      api.payments.create({
        type: "receipt",
        partyType: "customer",
        partyId: customer,
        payDate: date,
        amount: 4000,
        mode: "bank",
        refType: "invoice",
        refId: invoice,
      })
    ).rejects.toThrow("exceeds");
    await expect(api.sales.cancelInvoice({ id: invoice })).rejects.toThrow();
  });
  it("reverses payment and invoice stock exactly once", async () => {
    await api.payments.remove({ id: receipt });
    expect((await api.sales.get({ id: invoice })).paidAmount).toBe(0);
    await api.sales.cancelInvoice({ id: invoice });
    await expect(api.sales.cancelInvoice({ id: invoice })).rejects.toThrow();
    const [balance] = await api.inventory.balances({ productId: raw });
    expect(balance.qty).toBe(20000);
    expect(balance.value).toBe(3100);
    expect(
      (await api.customers.list()).find(c => c.id === customer)?.outstanding
    ).toBe(200);
  });
  it("packs with recipe consumption, wastage and conversion costing", async () => {
    const d = await db();
    await d
      .update(products)
      .set({ reorderLevel: 15000 })
      .where(eq(products.id, raw));
    recipe = (
      await api.production.recipes.upsert({
        name: "Pack 1 L",
        finishedProductId: finished,
        conversionCost: 90,
        items: [
          { productId: raw, qtyPerUnit: 1000 },
          { productId: packing, qtyPerUnit: 1 },
        ],
      })
    ).id!;
    production = (
      await api.production.batches.create({
        recipeId: recipe,
        godownId: g1,
        prodDate: date,
        plannedQty: 10,
        goodQty: 9,
        rejectedQty: 1,
        conversionCost: 90,
      })
    ).id;
    const b = await api.production.batches.get({ id: production });
    expect(b.yieldPct).toBe(90);
    expect(b.totalCost).toBe(1290);
    expect(b.unitCost).toBeCloseTo(143.33, 2);
    expect((await api.inventory.balances({ productId: finished }))[0].qty).toBe(
      9
    );
    expect(
      (await api.notifications.list()).some(
        notification =>
          notification.type === "low_stock" &&
          notification.title.includes("Groundnut bulk")
      )
    ).toBe(true);
    await d
      .update(products)
      .set({ reorderLevel: 0 })
      .where(eq(products.id, raw));
    await expect(api.purchases.bills.cancel({ id: bill1 })).rejects.toThrow(
      "used"
    );
  });
  it("transfers stock without losing batch identity or value", async () => {
    await api.inventory.transfer({
      productId: finished,
      fromGodownId: g1,
      toGodownId: g2,
      qty: 4,
      unit: "pcs",
      txDate: date,
    });
    const rows = await api.inventory.balances({ productId: finished });
    expect(rows.find(r => r.godownId === g1)?.qty).toBe(5);
    expect(rows.find(r => r.godownId === g2)?.qty).toBe(4);
    const batches = await api.inventory.batches({ productId: finished });
    expect(new Set(batches.map(b => b.batchNo)).size).toBe(1);
    await expect(
      api.production.batches.cancel({ id: production })
    ).rejects.toThrow("transferred");
  });
  it("converts quotation to interstate invoice once", async () => {
    quote = (
      await api.sales.create({
        docType: "quotation",
        docDate: date,
        customerId: interCustomer,
        placeOfSupplyCode: "29",
        items: [
          { productId: finished, enteredQty: 2, enteredUnit: "pcs", rate: 300 },
        ],
      })
    ).id;
    converted = (
      await api.sales.create({
        docType: "invoice",
        docDate: date,
        customerId: interCustomer,
        godownId: g2,
        placeOfSupplyCode: "29",
        sourceDocId: quote,
        items: [
          { productId: finished, enteredQty: 2, enteredUnit: "pcs", rate: 300 },
        ],
      })
    ).id;
    const doc = await api.sales.get({ id: converted });
    expect(doc.igst).toBe(30);
    expect(doc.cgst).toBe(0);
    expect(doc.cogs).toBeCloseTo(286.66, 2);
    expect(doc.dueDate).toBe("2027-01-19");
    expect((await api.sales.get({ id: quote })).status).toBe("converted");
    await expect(
      api.sales.create({
        docType: "invoice",
        docDate: date,
        customerId: interCustomer,
        godownId: g2,
        placeOfSupplyCode: "29",
        sourceDocId: quote,
        items: [
          { productId: finished, enteredQty: 1, enteredUnit: "pcs", rate: 300 },
        ],
      })
    ).rejects.toThrow("converted");
  });
  it("dispatches only once and blocks invoice cancellation", async () => {
    dispatch = (
      await api.transport.dispatches.create({
        dispatchDate: date,
        invoiceId: converted,
        vehicleNo: "TN01TEST",
        noOfPackages: 1,
        freightAmount: 50,
        freightPaidBy: "consignor",
      })
    ).id;
    await expect(
      api.transport.dispatches.create({
        dispatchDate: date,
        invoiceId: converted,
      })
    ).rejects.toThrow();
    await expect(api.sales.cancelInvoice({ id: converted })).rejects.toThrow();
    await api.transport.dispatches.update({
      id: dispatch,
      status: "delivered",
      deliveredOn: "2026-12-22",
    });
    // Delivery must not make the invoice eligible for a second dispatch.
    expect(
      (await api.transport.dispatches.pendingInvoices()).some(
        d => d.id === converted
      )
    ).toBe(false);
    await expect(api.sales.cancelInvoice({ id: converted })).rejects.toThrow(
      "delivered"
    );
  });
  it("reports GST-exclusive P&L and net tax for valid documents", async () => {
    await api.expenses.create({
      expDate: date,
      category: "Utilities",
      amount: 100,
      mode: "bank",
    });
    const pnl = await api.reports.pnl({ from: "2026-12-01", to: "2026-12-31" });
    expect(pnl.sales).toBe(600);
    expect(pnl.cogs).toBeCloseTo(286.66, 2);
    expect(pnl.expenses).toBe(100);
    expect(pnl.freight).toBe(50);
    expect(pnl.netProfit).toBeCloseTo(163.34, 2);
    const gst = await api.reports.gst({ from: "2026-12-01", to: "2026-12-31" });
    expect(gst.output.igst).toBe(30);
    expect(gst.output.cgst).toBe(0);
    expect((await api.dashboard.summary()).stockValue).toBeGreaterThan(0);
  });

  it("rejects impossible dates, unknown units and invalid GST states", async () => {
    const valid = {
      docType: "quotation" as const,
      docDate: date,
      customerId: customer,
      placeOfSupplyCode: "33",
      items: [
        { productId: raw, enteredQty: 1, enteredUnit: "L" as const, rate: 300 },
      ],
    };
    await expect(
      api.sales.create({ ...valid, docDate: "2026-02-30" })
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(
      api.sales.create({ ...valid, placeOfSupplyCode: "99" })
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(
      api.sales.create({
        ...valid,
        items: [{ ...valid.items[0], enteredUnit: "bbl" as any }],
      })
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(
      api.sales.create({ ...valid, dueDate: "2026-12-19" })
    ).rejects.toThrow("Due date");
  });

  it("blocks inactive products and raw recipe outputs at the server", async () => {
    const d = await db();
    await d.update(products).set({ active: false }).where(eq(products.id, raw));
    try {
      await expect(
        api.sales.create({
          docType: "quotation",
          docDate: date,
          customerId: customer,
          placeOfSupplyCode: "33",
          items: [
            { productId: raw, enteredQty: 1, enteredUnit: "L", rate: 300 },
          ],
        })
      ).rejects.toThrow("active products");
    } finally {
      await d
        .update(products)
        .set({ active: true })
        .where(eq(products.id, raw));
    }
    await expect(
      api.production.recipes.upsert({
        name: "Invalid output",
        finishedProductId: raw,
        items: [{ productId: packing, qtyPerUnit: 1 }],
      })
    ).rejects.toThrow("finished product");
    await expect(
      api.production.batches.create({
        recipeId: recipe,
        godownId: g1,
        prodDate: date,
        plannedQty: 1.5,
        goodQty: 1,
        rejectedQty: 0,
      })
    ).rejects.toThrow("whole numbers");
  });

  it("rejects fractional piece postings in core stock helpers", async () => {
    const d = await db();
    const posting = {
      productId: packing,
      godownId: g1,
      qtyBase: 0.5,
      txDate: date,
      refType: "adjustment",
      refId: 9000,
      refNo: "TEST",
    };
    await expect(
      d.transaction(tx => receiveStock(tx, { ...posting, costRate: 10 }))
    ).rejects.toThrow("whole numbers");
    await expect(d.transaction(tx => issueStock(tx, posting))).rejects.toThrow(
      "whole numbers"
    );
  });

  it("enforces quotation transitions without reopening accepted documents", async () => {
    const q = await api.sales.create({
      docType: "quotation",
      docDate: date,
      customerId: customer,
      placeOfSupplyCode: "33",
      items: [
        { productId: finished, enteredQty: 1, enteredUnit: "pcs", rate: 300 },
      ],
    });
    await expect(
      api.sales.setStatus({ id: q.id, status: "accepted" })
    ).rejects.toThrow("Cannot move");
    await api.sales.setStatus({ id: q.id, status: "sent" });
    await expect(
      api.sales.setStatus({ id: q.id, status: "draft" })
    ).rejects.toThrow("Cannot move");
    await api.sales.setStatus({ id: q.id, status: "accepted" });
    await expect(
      api.sales.setStatus({ id: q.id, status: "rejected" })
    ).rejects.toThrow("Cannot move");
    await expect(
      api.sales.setStatus({ id: quote, status: "sent" })
    ).rejects.toThrow("Cannot move");
  });

  it("converts repeated-product PO lines once and cancels unused stock once", async () => {
    const items = [
      {
        productId: packing,
        enteredQty: 2,
        enteredUnit: "pcs" as const,
        rate: 11,
      },
      {
        productId: packing,
        enteredQty: 3,
        enteredUnit: "pcs" as const,
        rate: 12,
      },
    ];
    const po = await api.purchases.orders.create({
      supplierId: supplier,
      poDate: date,
      items,
    });
    const bill = await api.purchases.bills.create({
      supplierId: supplier,
      godownId: g1,
      billDate: date,
      poId: po.id,
      supplierBillNo: "DUP",
      items: [items[1], items[0]],
    });
    expect((await api.purchases.bills.get({ id: bill.id })).items).toHaveLength(
      2
    );
    await expect(
      api.purchases.bills.create({
        supplierId: supplier,
        godownId: g1,
        billDate: date,
        poId: po.id,
        supplierBillNo: "DUP2",
        items,
      })
    ).rejects.toThrow("open purchase order");
    const before = (await api.inventory.balances({ productId: packing }))[0]
      .qty;
    await api.purchases.bills.cancel({ id: bill.id });
    expect((await api.inventory.balances({ productId: packing }))[0].qty).toBe(
      before - 5
    );
    await expect(api.purchases.bills.cancel({ id: bill.id })).rejects.toThrow();
  });

  it("preserves both FIFO batch costs in a multi-batch transfer", async () => {
    const b = await api.purchases.bills.create({
      supplierId: supplier,
      godownId: g1,
      billDate: date,
      supplierBillNo: "THIRD",
      items: [{ productId: raw, enteredQty: 1, enteredUnit: "L", rate: 250 }],
    });
    await api.inventory.transfer({
      productId: raw,
      fromGodownId: g1,
      toGodownId: g2,
      qty: 11,
      unit: "L",
      txDate: date,
    });
    const batches = (await api.inventory.batches({ productId: raw })).filter(
      row => row.godownId === g2
    );
    expect(batches).toHaveLength(2);
    expect(batches.map(row => row.costRate).sort((a, b) => a - b)).toEqual([
      200, 250,
    ]);
    expect(batches.reduce((sum, row) => sum + row.qty, 0)).toBe(11000);
    await expect(api.purchases.bills.cancel({ id: b.id })).rejects.toThrow();
  });

  it("applies advances against old balances once and shows excess credit", async () => {
    const before = (
      await api.payments.outstanding({ partyType: "customer" })
    ).find(row => row.id === customer)!;
    expect(before.days90plus).toBe(200);
    const pay = await api.payments.create({
      type: "receipt",
      partyType: "customer",
      partyId: customer,
      payDate: date,
      amount: 300,
      mode: "bank",
    });
    const row = (
      await api.payments.outstanding({ partyType: "customer" })
    ).find(row => row.id === customer)!;
    expect(row.outstanding).toBe(-100);
    expect(row.creditBalance).toBe(100);
    expect(row.days90plus).toBe(0);
    expect(
      row.current +
        row.days1to30 +
        row.days31to60 +
        row.days61to90 +
        row.days90plus
    ).toBe(row.outstanding);
    expect(
      (await api.payments.outstanding({ partyType: "customer" })).find(
        row => row.id === customer
      )?.outstanding
    ).toBe(-100);
    await api.payments.remove({ id: pay.id! });
  });

  it("prevents sales staff from bypassing the distributor credit limit", async () => {
    const d = await db();
    await d
      .update(customers)
      .set({ creditLimit: 200 })
      .where(eq(customers.id, customer));
    const input = {
      docType: "invoice" as const,
      docDate: date,
      customerId: customer,
      godownId: g1,
      placeOfSupplyCode: "33",
      overrideCredit: true,
      items: [
        {
          productId: finished,
          enteredQty: 1,
          enteredUnit: "pcs" as const,
          rate: 300,
        },
      ],
    };
    try {
      await expect(caller("sales").sales.create(input)).rejects.toThrow(
        "CREDIT_LIMIT"
      );
      const overridden = await api.sales.create(input);
      await api.sales.cancelInvoice({ id: overridden.id });
    } finally {
      await d
        .update(customers)
        .set({ creditLimit: 100000 })
        .where(eq(customers.id, customer));
    }
  });

  it("uses configured fiscal boundaries and atomic document counters", async () => {
    const d = await db();
    await d
      .update(companySettings)
      .set({ fyStartMonth: 7 })
      .where(eq(companySettings.id, 1));
    try {
      const numbers = await Promise.all(
        Array.from({ length: 6 }, () =>
          d.transaction(tx => nextNo(tx, "TEST", "2026-06-01"))
        )
      );
      expect(new Set(numbers).size).toBe(6);
      expect(numbers.every(no => no.startsWith("TEST/2025-26/"))).toBe(true);
      expect(await d.transaction(tx => nextNo(tx, "TEST", "2026-07-01"))).toBe(
        "TEST/2026-27/0001"
      );
    } finally {
      await d
        .update(companySettings)
        .set({ fyStartMonth: 4 })
        .where(eq(companySettings.id, 1));
    }
  });
});
