export const PRODUCT_VIEWS = [
  "front",
  "right",
  "back",
  "left",
  "top",
  "bottom",
] as const;

export type ProductView = (typeof PRODUCT_VIEWS)[number];
export type ProductMediaInput =
  | string
  | string[]
  | Partial<Record<ProductView, string | null | undefined>>
  | null
  | undefined;

export type ProductMedia = {
  views: Record<ProductView, string | null>;
  horizontal: string[];
  source:
    | "none"
    | "fallback"
    | "legacy-cardinal"
    | "legacy-six"
    | "spin"
    | "canonical";
};

const emptyViews = (): Record<ProductView, string | null> => ({
  front: null,
  right: null,
  back: null,
  left: null,
  top: null,
  bottom: null,
});

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function cleanUrl(value: unknown): string | null {
  return typeof value === "string" && value.trim().length > 0
    ? value.trim()
    : null;
}

function parseValue(value: ProductMediaInput): unknown {
  if (typeof value !== "string") return value;
  const trimmed = value.trim();
  if (!trimmed) return null;
  try {
    return JSON.parse(trimmed);
  } catch {
    // A plain URL is also a useful legacy fallback.
    return trimmed;
  }
}

/**
 * Normalises the product image formats used by the ERP.
 *
 * Arrays of four are front/right/back/left. Arrays of six add top/bottom.
 * Longer arrays are an ordered horizontal spin sequence, not six named views.
 * Missing sides remain null so the UI can disable those controls instead of
 * implying a photo exists.
 */
export function parseProductMedia(
  input: ProductMediaInput,
  fallback?: string | null
): ProductMedia {
  const result = emptyViews();
  const parsed = parseValue(input);
  const safeFallback = cleanUrl(fallback);

  if (isRecord(parsed)) {
    for (const view of PRODUCT_VIEWS) result[view] = cleanUrl(parsed[view]);
    if (!result.front && safeFallback) result.front = safeFallback;
    const horizontal = PRODUCT_VIEWS.slice(0, 4)
      .map(view => result[view])
      .filter((url): url is string => Boolean(url));
    return {
      views: result,
      horizontal,
      source: "canonical",
    };
  }

  if (typeof parsed === "string") {
    const url = cleanUrl(parsed);
    if (url) {
      result.front = url;
      return { views: result, horizontal: [url], source: "fallback" };
    }
  }

  if (Array.isArray(parsed)) {
    const frames = parsed
      .map(cleanUrl)
      .filter((url): url is string => Boolean(url));
    if (frames.length > 6) {
      return {
        views: result,
        horizontal: frames,
        source: "spin",
      };
    }
    if (frames.length >= 4) {
      ["front", "right", "back", "left"].forEach((view, index) => {
        result[view as ProductView] = frames[index] ?? null;
      });
      if (frames.length === 6) {
        result.top = frames[4] ?? null;
        result.bottom = frames[5] ?? null;
      }
      return {
        views: result,
        horizontal: frames.slice(0, 4),
        source: frames.length === 6 ? "legacy-six" : "legacy-cardinal",
      };
    }
    if (frames.length > 0) {
      result.front = frames[0] ?? null;
      return { views: result, horizontal: frames, source: "legacy-cardinal" };
    }
  }

  if (safeFallback) {
    result.front = safeFallback;
    return { views: result, horizontal: [safeFallback], source: "fallback" };
  }

  return { views: result, horizontal: [], source: "none" };
}

export function viewLabel(view: ProductView): string {
  return view[0].toUpperCase() + view.slice(1);
}
