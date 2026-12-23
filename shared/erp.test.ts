import { describe, expect, it } from "vitest";
import {
  amountInWords,
  can,
  calcDoc,
  calcLine,
  fromBase,
  isInterstate,
  toBase,
} from "./erp";

describe("Oil Ledger ERP domain helpers", () => {
  it("converts volume and mass using density in both directions", () => {
    expect(toBase(2, "L", "ml")).toBe(2000);
    expect(toBase(2, "L", "g", 0.92)).toBe(1840);
    expect(toBase(1840, "g", "ml", 0.92)).toBeCloseTo(2000);
    expect(fromBase(2000, "kg", "g", 0.92)).toBeCloseTo(2);
    expect(fromBase(2000, "kg", "ml", 0.92)).toBeCloseTo(1.84);
    expect(fromBase(2000, "L", "ml")).toBe(2);
  });

  it("calculates intra-state CGST/SGST and interstate IGST", () => {
    const intra = calcLine({
      qtyBase: 1000,
      stockUnit: "ml",
      rate: 100,
      gstRate: 18,
      interstate: false,
    });
    expect(intra.gross).toBe(100);
    expect(intra.cgst).toBe(9);
    expect(intra.sgst).toBe(9);
    expect(intra.igst).toBe(0);
    const inter = calcLine({
      qtyBase: 1000,
      stockUnit: "ml",
      rate: 100,
      discountPct: 10,
      gstRate: 18,
      interstate: true,
    });
    expect(inter.taxable).toBe(90);
    expect(inter.igst).toBe(16.2);
    expect(inter.cgst).toBe(0);
    expect(isInterstate("29", "Karnataka")).toBe(false);
    expect(isInterstate("29", "27")).toBe(true);
  });

  it("rounds the document total to the nearest rupee and exposes round-off", () => {
    const line = calcLine({
      qtyBase: 1000,
      stockUnit: "ml",
      rate: 99.99,
      gstRate: 5,
      interstate: false,
    });
    const doc = calcDoc([line], 0.1);
    expect(doc.total).toBe(105);
    expect(doc.roundOff).toBe(-0.09);
    expect(doc.taxable + doc.cgst + doc.sgst + doc.igst + doc.otherCharges + doc.roundOff).toBeCloseTo(doc.total,2);
  });

  it("writes Indian currency amounts in words", () => {
    expect(amountInWords(0)).toBe("Rupees Zero Only");
    expect(amountInWords(1234.56)).toBe(
      "Rupees One Thousand Two Hundred Thirty Four and Fifty Six Paise Only"
    );
    expect(amountInWords(10000000)).toBe("Rupees One Crore Only");
  });

  it("enforces the shared role matrix", () => {
    expect(can("admin", "users", "write")).toBe(true);
    expect(can("accounts", "reports", "read")).toBe(true);
    expect(can("accounts", "payments", "write")).toBe(true);
    expect(can("accounts", "users", "read")).toBe(false);
    expect(can("stores", "inventory", "read")).toBe(true);
    expect(can("stores", "inventory", "write")).toBe(true);
    expect(can("stores", "reports", "read")).toBe(false);
    expect(can("sales", "customers", "write")).toBe(true);
    expect(can("sales", "products", "read")).toBe(true);
    expect(can("sales", "inventory", "read")).toBe(true);
    expect(can("sales", "payments", "read")).toBe(false);
    expect(can("user", "dashboard", "read")).toBe(false);
  });
});
