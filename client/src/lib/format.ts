import {
  formatQty as formatSharedQty,
  fmtNum,
  inr,
  type EntryUnit,
  type StockUnit,
} from "@shared/erp";

export { inr, fmtNum };

export function formatQty(
  value: number,
  unit?: EntryUnit | StockUnit
): string {
  return formatSharedQty(value, unit);
}

export function fmtDate(value: Date | string | number | null | undefined): string {
  if (value === null || value === undefined || value === "") return "—";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
}

export function fmtDateTime(value: Date | string | number | null | undefined): string {
  if (value === null || value === undefined || value === "") return "—";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

export function downloadCSV(
  filename: string,
  rows: Record<string, unknown>[]
): void {
  const headers = rows.length ? Object.keys(rows[0]) : [];
  const escape = (value: unknown) => {
    let text = value === null || value === undefined ? "" : String(value);
    if (typeof value === "string" && /^[=+\-@]/.test(text.trimStart())) text = "'" + text;
    return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  const csv = [
    headers.map(escape).join(","),
    ...rows.map(row => headers.map(header => escape(row[header])).join(",")),
  ].join("\r\n");
  const blob = new Blob(["\uFEFF",csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

export function errMsg(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === "string") return error;
  if (error && typeof error === "object" && "message" in error) {
    return String((error as { message: unknown }).message);
  }
  return "Something went wrong. Please try again.";
}

function localDateString(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function monthStartStr(date = new Date()): string {
  return localDateString(new Date(date.getFullYear(), date.getMonth(), 1));
}

export function fyStartStr(date = new Date()): string {
  const year = date.getMonth() >= 3 ? date.getFullYear() : date.getFullYear() - 1;
  return `${year}-04-01`;
}

export function qtyText(
  value: number | null | undefined,
  unit?: EntryUnit | StockUnit
): string {
  return value === null || value === undefined ? "—" : formatQty(value, unit);
}
