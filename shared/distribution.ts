export const DISTRIBUTOR_VIEWS = [
  "front",
  "right",
  "back",
  "left",
  "top",
  "bottom",
] as const;

export type DistributorView = (typeof DISTRIBUTOR_VIEWS)[number];
export type ImageViews = Partial<Record<DistributorView, string>>;

const LEGACY_VIEW_ORDER: DistributorView[] = [...DISTRIBUTOR_VIEWS];

/** Parse the legacy JSON array and the canonical {front,...} object form. */
export function parseImages360(value: unknown): ImageViews {
  if (!value) return {};
  let parsed: unknown = value;
  if (typeof value === "string") {
    try {
      parsed = JSON.parse(value);
    } catch {
      return {};
    }
  }
  if (Array.isArray(parsed)) {
    return parsed.reduce<ImageViews>((result, item, index) => {
      if (
        index < LEGACY_VIEW_ORDER.length &&
        typeof item === "string" &&
        item.trim()
      )
        result[LEGACY_VIEW_ORDER[index]] = item.trim();
      return result;
    }, {});
  }
  if (typeof parsed !== "object" || parsed === null) return {};
  return DISTRIBUTOR_VIEWS.reduce<ImageViews>((result, view) => {
    const candidate = (parsed as Record<string, unknown>)[view];
    if (typeof candidate === "string" && candidate.trim())
      result[view] = candidate.trim();
    return result;
  }, {});
}

export function serializeImages360(views: ImageViews): string {
  return JSON.stringify(
    DISTRIBUTOR_VIEWS.reduce<Record<string, string>>((result, view) => {
      if (views[view]) result[view] = views[view]!;
      return result;
    }, {})
  );
}

export function quantityPrecision(stockUnit: "ml" | "g" | "pcs"): number {
  return stockUnit === "pcs" ? 0 : 3;
}

export function roundBaseQuantity(
  quantity: number,
  stockUnit: "ml" | "g" | "pcs"
): number {
  const precision = quantityPrecision(stockUnit);
  if (!Number.isFinite(quantity)) return 0;
  if (precision === 0) return Math.round(quantity);
  const factor = 10 ** precision;
  return Math.round((quantity + Number.EPSILON) * factor) / factor;
}

/**
 * Distributor stock is reserved against both manufacturer cap and physical stock.
 * `activeReservedQty` is subtracted exactly once from each side of the min().
 */
export function availableDistributorQty(input: {
  distributorStockLimit: number;
  physicalStock: number;
  activeReservedQty: number;
  stockUnit: "ml" | "g" | "pcs";
}): number {
  const limit = Number.isFinite(input.distributorStockLimit)
    ? input.distributorStockLimit
    : 0;
  const physical = Number.isFinite(input.physicalStock)
    ? input.physicalStock
    : 0;
  const reserved = Number.isFinite(input.activeReservedQty)
    ? Math.max(0, input.activeReservedQty)
    : 0;
  return roundBaseQuantity(
    Math.max(0, Math.min(limit - reserved, physical - reserved)),
    input.stockUnit
  );
}

export function orderingEnabled(input: {
  distributorOrderingEnabled: boolean;
  availableQty: number;
}): boolean {
  return input.distributorOrderingEnabled && input.availableQty > 0;
}

export function disabledReason(input: {
  distributorOrderingEnabled: boolean;
  availableQty: number;
  stockUnit: "ml" | "g" | "pcs";
}): string | null {
  if (!input.distributorOrderingEnabled)
    return "Ordering is paused by the manufacturer.";
  if (input.availableQty <= 0) return `Out of stock (${input.stockUnit}).`;
  return null;
}

export function sameOrderFingerprint(
  left: Array<{ productId: number; quantity: number }>,
  right: Array<{ productId: number; quantity: number }>
): boolean {
  if (left.length !== right.length) return false;
  return left.every(
    (item, index) =>
      item.productId === right[index]?.productId &&
      item.quantity === right[index]?.quantity
  );
}
