import { and, desc, eq, gte, isNull, lte } from "drizzle-orm";
import { z } from "zod";
import {
  customers,
  dispatches,
  expenses,
  products,
  purchaseItems,
  purchases,
  payments,
  salesDocItems,
  salesDocs,
  suppliers,
} from "../../drizzle/schema";
import { balances, db, guard } from "./core";

const dateSchema = z.iso.date();
const rangeSchema = z
  .object({ from: dateSchema, to: dateSchema })
  .refine(
    value => value.from <= value.to,
    "From date must be on or before to date"
  );

function number(value: unknown): number {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
}

function monthKey(value: string): string {
  return value.slice(0, 7);
}

function add(
  map: Map<number, { sales: number; cogs: number }>,
  key: number,
  sales: number,
  cogs: number
) {
  const current = map.get(key) ?? { sales: 0, cogs: 0 };
  current.sales += sales;
  current.cogs += cogs;
  map.set(key, current);
}

function within(value: string | null | undefined, from: string, to: string) {
  return Boolean(value && value >= from && value <= to);
}

async function reportData(from: string, to: string) {
  const [docs, items, expenseRows, freightRows] = await Promise.all([
    db().then(d =>
      d
        .select()
        .from(salesDocs)
        .where(
          and(
            eq(salesDocs.docType, "invoice"),
            eq(salesDocs.status, "issued"),
            gte(salesDocs.docDate, from),
            lte(salesDocs.docDate, to)
          )
        )
    ),
    db().then(d => d.select().from(salesDocItems)),
    db().then(d =>
      d
        .select()
        .from(expenses)
        .where(and(gte(expenses.expDate, from), lte(expenses.expDate, to)))
    ),
    db().then(d =>
      d
        .select({
          id: dispatches.id,
          invoiceId: dispatches.invoiceId,
          freightAmount: dispatches.freightAmount,
          deliveredOn: dispatches.deliveredOn,
          status: dispatches.status,
          freightPaidBy: dispatches.freightPaidBy,
        })
        .from(dispatches)
        .innerJoin(salesDocs, eq(salesDocs.id, dispatches.invoiceId))
        .where(
          and(
            eq(dispatches.status, "delivered"),
            eq(salesDocs.status, "issued"),
            eq(dispatches.freightPaidBy, "consignor"),
            gte(dispatches.deliveredOn, from),
            lte(dispatches.deliveredOn, to)
          )
        )
    ),
  ]);
  const docIds = new Set(docs.map(doc => doc.id));
  return {
    docs,
    items: items.filter(item => docIds.has(item.docId)),
    expenses: expenseRows,
    freight: freightRows,
  };
}

export const reportsRouter = {
  pnl: guard("reports", "read")
    .input(rangeSchema)
    .query(async ({ input }) => {
      const [
        { docs, items, expenses: expenseRows, freight },
        customerRows,
        productRows,
      ] = await Promise.all([
        reportData(input.from, input.to),
        db().then(d =>
          d.select({ id: customers.id, name: customers.name }).from(customers)
        ),
        db().then(d =>
          d.select({ id: products.id, name: products.name }).from(products)
        ),
      ]);
      const customerMap = new Map(customerRows.map(row => [row.id, row.name]));
      const productMap = new Map(productRows.map(row => [row.id, row.name]));
      const docMap = new Map(docs.map(doc => [doc.id, doc]));
      const byProductMap = new Map<number, { sales: number; cogs: number }>();
      const byCustomerMap = new Map<number, { sales: number; cogs: number }>();
      const monthMap = new Map<
        string,
        { sales: number; cogs: number; expenses: number }
      >();
      let sales = 0;
      let cogs = 0;
      for (const doc of docs) {
        const revenue =
          number(doc.taxable) + number(doc.otherCharges) + number(doc.roundOff);
        sales += revenue;
        cogs += number(doc.cogs);
        const month = monthMap.get(monthKey(doc.docDate)) ?? {
          sales: 0,
          cogs: 0,
          expenses: 0,
        };
        month.sales += revenue;
        month.cogs += number(doc.cogs);
        monthMap.set(monthKey(doc.docDate), month);
      }
      for (const item of items) {
        const doc = docMap.get(item.docId);
        if (!doc) continue;
        add(
          byProductMap,
          item.productId,
          number(item.taxable),
          number(item.cogs)
        );
        add(
          byCustomerMap,
          doc.customerId,
          number(item.taxable),
          number(item.cogs)
        );
      }
      const operatingExpenses = expenseRows.reduce(
        (sum, row) => sum + number(row.amount),
        0
      );
      for (const row of expenseRows) {
        const month = monthMap.get(monthKey(row.expDate)) ?? {
          sales: 0,
          cogs: 0,
          expenses: 0,
        };
        month.expenses += number(row.amount);
        monthMap.set(monthKey(row.expDate), month);
      }
      const freightExpense = freight.reduce(
        (sum, row) => sum + number(row.freightAmount),
        0
      );
      for (const row of freight) {
        if (!row.deliveredOn) continue;
        const month = monthMap.get(monthKey(row.deliveredOn)) ?? {
          sales: 0,
          cogs: 0,
          expenses: 0,
        };
        month.expenses += number(row.freightAmount);
        monthMap.set(monthKey(row.deliveredOn), month);
      }
      const grossProfit = sales - cogs;
      return {
        sales,
        cogs,
        grossProfit,
        expenses: operatingExpenses,
        freight: freightExpense,
        netProfit: grossProfit - operatingExpenses - freightExpense,
        byProduct: [...byProductMap.entries()]
          .map(([productId, row]) => ({
            productId,
            name: productMap.get(productId) ?? `Product #${productId}`,
            ...row,
            profit: row.sales - row.cogs,
          }))
          .sort((a, b) => b.sales - a.sales),
        byCustomer: [...byCustomerMap.entries()]
          .map(([customerId, row]) => ({
            customerId,
            name: customerMap.get(customerId) ?? `Customer #${customerId}`,
            ...row,
            profit: row.sales - row.cogs,
          }))
          .sort((a, b) => b.sales - a.sales),
        byMonth: [...monthMap.entries()]
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([month, row]) => ({
            month,
            ...row,
            profit: row.sales - row.cogs - row.expenses,
          })),
      };
    }),
  gst: guard("reports", "read")
    .input(rangeSchema)
    .query(async ({ input }) => {
      const [salesRows, purchaseRows, salesItemRows, purchaseItemRows] =
        await Promise.all([
          db().then(d =>
            d
              .select({
                id: salesDocs.id,
                docNo: salesDocs.docNo,
                docDate: salesDocs.docDate,
                taxable: salesDocs.taxable,
                cgst: salesDocs.cgst,
                sgst: salesDocs.sgst,
                igst: salesDocs.igst,
                total: salesDocs.total,
              })
              .from(salesDocs)
              .where(
                and(
                  eq(salesDocs.docType, "invoice"),
                  eq(salesDocs.status, "issued"),
                  gte(salesDocs.docDate, input.from),
                  lte(salesDocs.docDate, input.to)
                )
              )
          ),
          db().then(d =>
            d
              .select({
                id: purchases.id,
                docNo: purchases.purchaseNo,
                docDate: purchases.billDate,
                taxable: purchases.taxable,
                cgst: purchases.cgst,
                sgst: purchases.sgst,
                igst: purchases.igst,
                total: purchases.total,
              })
              .from(purchases)
              .where(
                and(
                  eq(purchases.status, "posted"),
                  gte(purchases.billDate, input.from),
                  lte(purchases.billDate, input.to)
                )
              )
          ),
          db().then(d =>
            d
              .select({
                docId: salesDocItems.docId,
                taxable: salesDocItems.taxable,
                cgst: salesDocItems.cgst,
                sgst: salesDocItems.sgst,
                igst: salesDocItems.igst,
                lineTotal: salesDocItems.lineTotal,
              })
              .from(salesDocItems)
          ),
          db().then(d =>
            d
              .select({
                purchaseId: purchaseItems.purchaseId,
                taxable: purchaseItems.taxable,
                cgst: purchaseItems.cgst,
                sgst: purchaseItems.sgst,
                igst: purchaseItems.igst,
                lineTotal: purchaseItems.lineTotal,
              })
              .from(purchaseItems)
          ),
        ]);
      const salesIds = new Set(salesRows.map(row => row.id));
      const purchaseIds = new Set(purchaseRows.map(row => row.id));
      const outputRows = salesItemRows.filter(row => salesIds.has(row.docId));
      const inputRows = purchaseItemRows.filter(row =>
        purchaseIds.has(row.purchaseId)
      );
      const sumTax = (
        rows: Array<{
          taxable: unknown;
          cgst: unknown;
          sgst: unknown;
          igst: unknown;
          lineTotal: unknown;
        }>
      ) =>
        rows.reduce(
          (acc, row) => ({
            taxable: acc.taxable + number(row.taxable),
            cgst: acc.cgst + number(row.cgst),
            sgst: acc.sgst + number(row.sgst),
            igst: acc.igst + number(row.igst),
            total:
              acc.total +
              number(row.cgst) +
              number(row.sgst) +
              number(row.igst),
          }),
          { taxable: 0, cgst: 0, sgst: 0, igst: 0, total: 0 }
        );
      const output = sumTax(outputRows);
      const inputTax = sumTax(inputRows);
      return {
        output,
        input: inputTax,
        net: {
          cgst: output.cgst - inputTax.cgst,
          sgst: output.sgst - inputTax.sgst,
          igst: output.igst - inputTax.igst,
          total: output.total - inputTax.total,
        },
        sales: salesRows.map(row => ({
          ...row,
          taxable: number(row.taxable),
          cgst: number(row.cgst),
          sgst: number(row.sgst),
          igst: number(row.igst),
          total: number(row.total),
        })),
        purchases: purchaseRows.map(row => ({
          ...row,
          taxable: number(row.taxable),
          cgst: number(row.cgst),
          sgst: number(row.sgst),
          igst: number(row.igst),
          total: number(row.total),
        })),
      };
    }),
  stockValuation: guard("reports", "read")
    .input(z.void())
    .query(() => balances()),
} as const;

export const dashboardRouter = {
  summary: guard("dashboard", "read")
    .input(z.void())
    .query(async () => {
      const now = new Date();
      const firstOfMonth = new Date(now.getFullYear(), now.getMonth(), 1)
        .toISOString()
        .slice(0, 10);
      const today = now.toISOString().slice(0, 10);
      const sixMonthsAgo = new Date(now.getFullYear(), now.getMonth() - 5, 1)
        .toISOString()
        .slice(0, 10);
      const [
        salesRows,
        purchaseRows,
        allInvoices,
        dispatchRows,
        stockRows,
        productRows,
        customerRows,
        supplierRows,
        expenseRows,
        customerDocs,
        supplierDocs,
        customerAdvances,
        supplierAdvances,
        customerUnallocated,
        supplierUnallocated,
      ] = await Promise.all([
        db().then(d =>
          d
            .select({
              taxable: salesDocs.taxable,
              otherCharges: salesDocs.otherCharges,
              roundOff: salesDocs.roundOff,
              cogs: salesDocs.cogs,
              docDate: salesDocs.docDate,
            })
            .from(salesDocs)
            .where(
              and(
                eq(salesDocs.docType, "invoice"),
                eq(salesDocs.status, "issued"),
                gte(salesDocs.docDate, firstOfMonth),
                lte(salesDocs.docDate, today)
              )
            )
        ),
        db().then(d =>
          d
            .select({ total: purchases.total, billDate: purchases.billDate })
            .from(purchases)
            .where(
              and(
                eq(purchases.status, "posted"),
                gte(purchases.billDate, firstOfMonth),
                lte(purchases.billDate, today)
              )
            )
        ),
        db().then(d =>
          d
            .select({
              id: salesDocs.id,
              docNo: salesDocs.docNo,
              docDate: salesDocs.docDate,
              total: salesDocs.total,
              paidAmount: salesDocs.paidAmount,
              dueDate: salesDocs.dueDate,
              customerId: salesDocs.customerId,
            })
            .from(salesDocs)
            .where(
              and(
                eq(salesDocs.docType, "invoice"),
                eq(salesDocs.status, "issued")
              )
            )
            .orderBy(desc(salesDocs.docDate), desc(salesDocs.id))
        ),
        db().then(d =>
          d
            .select({
              invoiceId: dispatches.invoiceId,
              status: dispatches.status,
            })
            .from(dispatches)
        ),
        balances(),
        db().then(d =>
          d
            .select({
              id: products.id,
              name: products.name,
              sku: products.sku,
              stockUnit: products.stockUnit,
              reorderLevel: products.reorderLevel,
              active: products.active,
            })
            .from(products)
            .where(eq(products.active, true))
        ),
        db().then(d =>
          d.select({ id: customers.id, name: customers.name }).from(customers)
        ),
        db().then(d =>
          d.select({ id: suppliers.id, name: suppliers.name }).from(suppliers)
        ),
        db().then(d =>
          d
            .select({ amount: expenses.amount })
            .from(expenses)
            .where(
              and(
                gte(expenses.expDate, firstOfMonth),
                lte(expenses.expDate, today)
              )
            )
        ),
        db().then(d =>
          d
            .select({
              total: salesDocs.total,
              paidAmount: salesDocs.paidAmount,
              dueDate: salesDocs.dueDate,
              customerId: salesDocs.customerId,
            })
            .from(salesDocs)
            .where(
              and(
                eq(salesDocs.docType, "invoice"),
                eq(salesDocs.status, "issued")
              )
            )
        ),
        db().then(d =>
          d
            .select({
              total: purchases.total,
              paidAmount: purchases.paidAmount,
              supplierId: purchases.supplierId,
            })
            .from(purchases)
            .where(eq(purchases.status, "posted"))
        ),
        db().then(d =>
          d
            .select({
              partyId: customers.id,
              openingBalance: customers.openingBalance,
            })
            .from(customers)
            .where(eq(customers.active, true))
        ),
        db().then(d =>
          d
            .select({
              partyId: suppliers.id,
              openingBalance: suppliers.openingBalance,
            })
            .from(suppliers)
            .where(eq(suppliers.active, true))
        ),
        db().then(d =>
          d
            .select({ amount: payments.amount })
            .from(payments)
            .where(
              and(
                eq(payments.partyType, "customer"),
                eq(payments.type, "receipt"),
                isNull(payments.refType),
                isNull(payments.refId)
              )
            )
        ),
        db().then(d =>
          d
            .select({ amount: payments.amount })
            .from(payments)
            .where(
              and(
                eq(payments.partyType, "supplier"),
                eq(payments.type, "payment"),
                isNull(payments.refType),
                isNull(payments.refId)
              )
            )
        ),
      ]);
      const customerMap = new Map(customerRows.map(row => [row.id, row.name]));
      const stockByProduct = new Map<
        number,
        { name: string; value: number; qty: number; stockUnit: string }
      >();
      for (const row of stockRows) {
        const current = stockByProduct.get(row.productId) ?? {
          name: row.productName,
          value: 0,
          qty: 0,
          stockUnit: row.stockUnit,
        };
        current.value += number(row.value);
        current.qty += number(row.qty);
        stockByProduct.set(row.productId, current);
      }
      const lowStock = productRows
        .map(product => ({
          ...product,
          qty: stockByProduct.get(product.id)?.qty ?? 0,
        }))
        .filter(
          product =>
            number(product.reorderLevel) > 0 &&
            product.qty < number(product.reorderLevel)
        );
      const dispatchedInvoiceIds = new Set(
        dispatchRows
          .filter(row => row.status !== "cancelled")
          .map(row => row.invoiceId)
      );
      const pendingDispatches = allInvoices.filter(
        invoice => !dispatchedInvoiceIds.has(invoice.id)
      );
      const monthSales = salesRows.reduce(
        (sum, row) =>
          sum +
          number(row.taxable) +
          number(row.otherCharges) +
          number(row.roundOff),
        0
      );
      const monthCogs = salesRows.reduce(
        (sum, row) => sum + number(row.cogs),
        0
      );
      const monthExpenses = expenseRows.reduce(
        (sum, row) => sum + number(row.amount),
        0
      );
      const receivables = Math.max(
        0,
        customerDocs.reduce(
          (sum, row) =>
            sum + Math.max(0, number(row.total) - number(row.paidAmount)),
          0
        ) +
          customerAdvances.reduce(
            (sum, row) => sum + number(row.openingBalance),
            0
          ) -
          customerUnallocated.reduce((sum, row) => sum + number(row.amount), 0)
      );
      const payables = Math.max(
        0,
        supplierDocs.reduce(
          (sum, row) =>
            sum + Math.max(0, number(row.total) - number(row.paidAmount)),
          0
        ) +
          supplierAdvances.reduce(
            (sum, row) => sum + number(row.openingBalance),
            0
          ) -
          supplierUnallocated.reduce((sum, row) => sum + number(row.amount), 0)
      );
      const trend: { month: string; sales: number; purchases: number }[] = [];
      for (let offset = 0; offset < 6; offset += 1) {
        const date = new Date(
          now.getFullYear(),
          now.getMonth() - (5 - offset),
          1
        );
        const month = date.toISOString().slice(0, 7);
        trend.push({ month, sales: 0, purchases: 0 });
      }
      const trendStart = trend[0]?.month ?? sixMonthsAgo.slice(0, 7);
      const trendSales = await db().then(d =>
        d
          .select({
            taxable: salesDocs.taxable,
            otherCharges: salesDocs.otherCharges,
            roundOff: salesDocs.roundOff,
            docDate: salesDocs.docDate,
          })
          .from(salesDocs)
          .where(
            and(
              eq(salesDocs.docType, "invoice"),
              eq(salesDocs.status, "issued"),
              gte(salesDocs.docDate, `${trendStart}-01`)
            )
          )
      );
      const trendPurchases = await db().then(d =>
        d
          .select({ total: purchases.total, billDate: purchases.billDate })
          .from(purchases)
          .where(
            and(
              eq(purchases.status, "posted"),
              gte(purchases.billDate, `${trendStart}-01`)
            )
          )
      );
      for (const row of trendSales)
        trend.find(item => item.month === monthKey(row.docDate))!.sales +=
          number(row.taxable) + number(row.otherCharges) + number(row.roundOff);
      for (const row of trendPurchases)
        trend.find(item => item.month === monthKey(row.billDate))!.purchases +=
          number(row.total);
      const stockValue = stockRows.reduce(
        (sum, row) => sum + number(row.value),
        0
      );
      const overdue = allInvoices
        .filter(
          row =>
            (row.dueDate ?? row.docDate) < today &&
            number(row.total) - number(row.paidAmount) > 0.005
        )
        .slice(0, 8)
        .map(row => ({
          ...row,
          customerName: customerMap.get(row.customerId) ?? "Customer",
        }));
      const monthlyFreight = (
        await reportData(firstOfMonth, today)
      ).freight.reduce((sum, row) => sum + number(row.freightAmount), 0);
      return {
        salesMonth: monthSales,
        purchasesMonth: purchaseRows.reduce(
          (sum, row) => sum + number(row.total),
          0
        ),
        stockValue,
        pendingDispatches: pendingDispatches.length,
        receivables,
        payables,
        profitMonth: monthSales - monthCogs - monthExpenses - monthlyFreight,
        salesTrend: trend,
        stockByOil: [...stockByProduct.values()]
          .sort((a, b) => b.value - a.value)
          .slice(0, 8),
        lowStock,
        recentInvoices: allInvoices.slice(0, 8).map(row => ({
          ...row,
          customerName: customerMap.get(row.customerId) ?? "Customer",
          link: `/sales/invoices/${row.id}`,
        })),
        overdue,
      };
    }),
} as const;
