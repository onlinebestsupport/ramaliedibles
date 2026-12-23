export type StockUnit = "ml" | "g" | "pcs";
export type EntryUnit = "ml" | "L" | "g" | "kg" | "pcs";

export const allowedUnits = (stockUnit: StockUnit): EntryUnit[] =>
  stockUnit === "pcs" ? ["pcs"] : ["ml", "L", "g", "kg"];

export const defaultEntryUnit = (stockUnit: StockUnit): EntryUnit => {
  if (stockUnit === "ml") return "L";
  if (stockUnit === "g") return "kg";
  return "pcs";
};

/** Number of base units represented by one price unit (L, kg, or pcs). */
export const priceFactor = (stockUnit: StockUnit): number =>
  stockUnit === "pcs" ? 1 : 1000;

export const priceUnitLabel = (stockUnit: StockUnit): "L" | "kg" | "pcs" =>
  stockUnit === "ml" ? "L" : stockUnit === "g" ? "kg" : "pcs";

const DEFAULT_DENSITY = 0.92;

function assertUnit(unit: EntryUnit, stockUnit: StockUnit) {
  if (!allowedUnits(stockUnit).includes(unit)) {
    throw new Error(`Unit ${unit} is not valid for stock unit ${stockUnit}`);
  }
}

/** Convert an entry quantity into the item's base stock unit. Density is kg/L. */
export function toBase(
  qty: number,
  unit: EntryUnit,
  stockUnit: StockUnit,
  density = DEFAULT_DENSITY
): number {
  assertUnit(unit, stockUnit);
  if (!Number.isFinite(qty))
    throw new Error("Quantity must be a finite number");
  if (stockUnit === "pcs") {
    if (!Number.isInteger(qty))
      throw new Error("Bottles and pieces must be whole numbers");
    return qty;
  }
  if (!Number.isFinite(density) || density <= 0)
    throw new Error("Density must be positive");

  const volumeMl = unit === "ml" ? qty : unit === "L" ? qty * 1000 : 0;
  const massG = unit === "g" ? qty : unit === "kg" ? qty * 1000 : 0;
  if (stockUnit === "ml") {
    return volumeMl || massG / density;
  }
  return massG || volumeMl * density;
}

/** Convert a base stock quantity to an entry unit. Density is kg/L. */
export function fromBase(
  qtyBase: number,
  unit: EntryUnit,
  stockUnit: StockUnit,
  density = DEFAULT_DENSITY
): number {
  assertUnit(unit, stockUnit);
  if (!Number.isFinite(qtyBase))
    throw new Error("Quantity must be a finite number");
  if (stockUnit === "pcs") return qtyBase;
  if (!Number.isFinite(density) || density <= 0)
    throw new Error("Density must be positive");

  if (stockUnit === "ml") {
    if (unit === "ml") return qtyBase;
    if (unit === "L") return qtyBase / 1000;
    if (unit === "g") return qtyBase * density;
    return (qtyBase * density) / 1000;
  }
  if (unit === "g") return qtyBase;
  if (unit === "kg") return qtyBase / 1000;
  if (unit === "ml") return qtyBase / density;
  return qtyBase / (density * 1000);
}

export function fmtNum(value: number, maximumFractionDigits = 2): string {
  return new Intl.NumberFormat("en-IN", {
    maximumFractionDigits,
    minimumFractionDigits: maximumFractionDigits === 0 ? 0 : 0,
  }).format(Number.isFinite(value) ? value : 0);
}

export function formatQty(value: number, unit?: EntryUnit | StockUnit): string {
  return `${fmtNum(value)}${unit ? ` ${unit}` : ""}`;
}

export function inr(value: number, decimals = 2): string {
  return `₹${fmtNum(value, decimals)}`;
}

export function today(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export const GST_RATES = [0, 5, 12, 18, 28] as const;
export type GSTRate = (typeof GST_RATES)[number];

export const INDIAN_STATES = [
  { code: "01", name: "Jammu and Kashmir" },
  { code: "02", name: "Himachal Pradesh" },
  { code: "03", name: "Punjab" },
  { code: "04", name: "Chandigarh" },
  { code: "05", name: "Uttarakhand" },
  { code: "06", name: "Haryana" },
  { code: "07", name: "Delhi" },
  { code: "08", name: "Rajasthan" },
  { code: "09", name: "Uttar Pradesh" },
  { code: "10", name: "Bihar" },
  { code: "11", name: "Sikkim" },
  { code: "12", name: "Arunachal Pradesh" },
  { code: "13", name: "Nagaland" },
  { code: "14", name: "Manipur" },
  { code: "15", name: "Mizoram" },
  { code: "16", name: "Tripura" },
  { code: "17", name: "Meghalaya" },
  { code: "18", name: "Assam" },
  { code: "19", name: "West Bengal" },
  { code: "20", name: "Jharkhand" },
  { code: "21", name: "Odisha" },
  { code: "22", name: "Chhattisgarh" },
  { code: "23", name: "Madhya Pradesh" },
  { code: "24", name: "Gujarat" },
  { code: "25", name: "Daman and Diu" },
  { code: "26", name: "Dadra and Nagar Haveli and Daman and Diu" },
  { code: "27", name: "Maharashtra" },
  { code: "28", name: "Andhra Pradesh" },
  { code: "29", name: "Karnataka" },
  { code: "30", name: "Goa" },
  { code: "31", name: "Lakshadweep" },
  { code: "32", name: "Kerala" },
  { code: "33", name: "Tamil Nadu" },
  { code: "34", name: "Puducherry" },
  { code: "35", name: "Andaman and Nicobar Islands" },
  { code: "36", name: "Telangana" },
  { code: "37", name: "Andhra Pradesh" },
  { code: "38", name: "Ladakh" },
] as const;

function stateCode(value: string | null | undefined): string {
  const normalized = String(value ?? "")
    .trim()
    .toLowerCase();
  const found = INDIAN_STATES.find(
    state =>
      state.code === normalized.padStart(2, "0") ||
      state.name.toLowerCase() === normalized
  );
  return found?.code ?? normalized;
}

export function isInterstate(
  companyState: string | null | undefined,
  place: string | null | undefined
): boolean {
  return stateCode(companyState) !== stateCode(place);
}

export interface CalcLineInput {
  qtyBase: number;
  stockUnit: StockUnit;
  rate: number;
  discountPct?: number;
  gstRate: number;
  interstate: boolean;
}

export interface CalcLineResult {
  gross: number;
  discount: number;
  taxable: number;
  cgst: number;
  sgst: number;
  igst: number;
  tax: number;
  total: number;
}

export const roundMoney = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;

export function calcLine({
  qtyBase,
  stockUnit,
  rate,
  discountPct = 0,
  gstRate,
  interstate,
}: CalcLineInput): CalcLineResult {
  if (![qtyBase,rate,discountPct,gstRate].every(Number.isFinite) || qtyBase < 0 || rate < 0 || discountPct < 0 || discountPct > 100 || gstRate < 0 || gstRate > 100) throw new Error("Invalid quantity, price, discount or tax rate");
  const gross = roundMoney((qtyBase / priceFactor(stockUnit)) * rate);
  const discount = roundMoney(gross * (discountPct / 100));
  const taxable = roundMoney(gross - discount);
  const cgst = interstate ? 0 : roundMoney(taxable * gstRate / 200);
  const sgst = cgst;
  const igst = interstate ? roundMoney(taxable * gstRate / 100) : 0;
  const tax = roundMoney(cgst + sgst + igst);
  return {
    gross,
    discount,
    taxable,
    cgst,
    sgst,
    igst,
    tax,
    total: roundMoney(taxable + tax),
  };
}

export interface CalcDocResult {
  gross: number;
  discount: number;
  taxable: number;
  cgst: number;
  sgst: number;
  igst: number;
  tax: number;
  otherCharges: number;
  roundOff: number;
  total: number;
}

export function calcDoc(
  lines: CalcLineResult[],
  otherCharges = 0
): CalcDocResult {
  const sums = lines.reduce(
    (acc, line) => ({
      gross: acc.gross + line.gross,
      discount: acc.discount + line.discount,
      taxable: acc.taxable + line.taxable,
      cgst: acc.cgst + line.cgst,
      sgst: acc.sgst + line.sgst,
      igst: acc.igst + line.igst,
      tax: acc.tax + line.tax,
    }),
    { gross: 0, discount: 0, taxable: 0, cgst: 0, sgst: 0, igst: 0, tax: 0 }
  );
  for (const key of Object.keys(sums) as (keyof typeof sums)[]) sums[key] = roundMoney(sums[key]);
  otherCharges = roundMoney(otherCharges);
  const beforeRoundOff = roundMoney(sums.taxable + sums.tax + otherCharges);
  const total = Math.round(beforeRoundOff);
  return { ...sums, otherCharges, roundOff: roundMoney(total - beforeRoundOff), total };
}

const ONES = [
  "Zero",
  "One",
  "Two",
  "Three",
  "Four",
  "Five",
  "Six",
  "Seven",
  "Eight",
  "Nine",
  "Ten",
  "Eleven",
  "Twelve",
  "Thirteen",
  "Fourteen",
  "Fifteen",
  "Sixteen",
  "Seventeen",
  "Eighteen",
  "Nineteen",
];
const TENS = [
  "",
  "",
  "Twenty",
  "Thirty",
  "Forty",
  "Fifty",
  "Sixty",
  "Seventy",
  "Eighty",
  "Ninety",
];

function underThousand(value: number): string {
  const parts: string[] = [];
  if (value >= 100) {
    parts.push(`${ONES[Math.floor(value / 100)]} Hundred`);
    value %= 100;
  }
  if (value >= 20) {
    parts.push(TENS[Math.floor(value / 10)]);
    value %= 10;
  }
  if (value > 0) parts.push(ONES[value]);
  return parts.join(" ");
}

function indianIntegerWords(value: number): string {
  if (value === 0) return "Zero";
  const groups: string[] = [];
  const crore = Math.floor(value / 10_000_000);
  value %= 10_000_000;
  const lakh = Math.floor(value / 100_000);
  value %= 100_000;
  const thousand = Math.floor(value / 1_000);
  value %= 1_000;
  if (crore) groups.push(`${underThousand(crore)} Crore`);
  if (lakh) groups.push(`${underThousand(lakh)} Lakh`);
  if (thousand) groups.push(`${underThousand(thousand)} Thousand`);
  if (value) groups.push(underThousand(value));
  return groups.join(" ");
}

export function amountInWords(amount: number): string {
  const negative = amount < 0;
  const paiseTotal = Math.round(Math.abs(amount) * 100);
  const rupees = Math.floor(paiseTotal / 100);
  const paise = paiseTotal % 100;
  let result = `Rupees ${indianIntegerWords(rupees)}`;
  if (paise) result += ` and ${indianIntegerWords(paise)} Paise`;
  return `${negative ? "Minus " : ""}${result} Only`;
}

export type Module =
  | "dashboard"
  | "products"
  | "inventory"
  | "suppliers"
  | "purchases"
  | "production"
  | "customers"
  | "sales"
  | "transport"
  | "payments"
  | "expenses"
  | "reports"
  | "settings"
  | "users";

export type Role = "user" | "admin" | "accounts" | "stores" | "sales";
export const ROLES: { value: Role; label: string }[] = [
  { value: "user", label: "User" },
  { value: "admin", label: "Administrator" },
  { value: "accounts", label: "Accounts" },
  { value: "stores", label: "Stores" },
  { value: "sales", label: "Sales" },
];

export type PermissionAction = "read" | "write";

const accountsWrite = new Set<Module>([
  "products",
  "suppliers",
  "customers",
  "purchases",
  "sales",
  "payments",
  "expenses",
]);
const storesRead = new Set<Module>([
  "products",
  "inventory",
  "production",
  "transport",
  "purchases",
  "suppliers",
  "customers",
  "settings",
]);
const storesWrite = new Set<Module>([
  "products",
  "inventory",
  "production",
  "transport",
]);
const salesRead = new Set<Module>([
  "products",
  "inventory",
  "customers",
  "sales",
  "transport",
  "settings",
]);

export function can(
  role: Role,
  module: Module,
  action: PermissionAction = "read"
): boolean {
  if (role === "admin") return true;
  if (role === "user") return false;
  if (role === "accounts") {
    if (module === "users") return false;
    return action === "read" || accountsWrite.has(module);
  }
  if (role === "stores")
    return action === "read" ? storesRead.has(module) : storesWrite.has(module);
  if (role === "sales") {
    return action === "read"
      ? salesRead.has(module)
      : module === "customers" || module === "sales";
  }
  return false;
}
