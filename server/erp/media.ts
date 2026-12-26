import { and, eq } from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import {
  productImages,
  products,
  type User,
} from "../../drizzle/schema";
import { COOKIE_NAME } from "@shared/const";
import { verifySession, findUserById } from "../auth";
import { getDb } from "../db";
import { can } from "../../shared/erp";

export const PRODUCT_IMAGE_VIEWS = [
  "front",
  "right",
  "back",
  "left",
  "top",
  "bottom",
] as const;
export type ProductImageView = (typeof PRODUCT_IMAGE_VIEWS)[number];
export type ProductImageMimeType = "image/jpeg" | "image/png" | "image/webp";

export type ProductImageUploadInput = {
  productId: number;
  view: ProductImageView;
  mimeType: ProductImageMimeType;
  base64: string;
};

export type CanonicalImages360 = Partial<Record<ProductImageView, string>>;

const MAX_DECODED_BYTES = 450 * 1024;
const dataUrlPrefix = /^data:(image\/(?:jpeg|png|webp));base64,/i;

function badImage(message: string): never {
  throw new TRPCError({ code: "BAD_REQUEST", message });
}

function decodeImage(input: ProductImageUploadInput): Buffer {
  if (!PRODUCT_IMAGE_VIEWS.includes(input.view)) badImage("Unknown product image view.");
  if (!["image/jpeg", "image/png", "image/webp"].includes(input.mimeType)) {
    badImage("Only JPEG, PNG, and WebP images are allowed.");
  }

  const match = input.base64.match(dataUrlPrefix);
  const encoded = (match ? input.base64.slice(match[0].length) : input.base64).trim();
  if (!encoded || !/^[A-Za-z0-9+/]*={0,2}$/.test(encoded) || encoded.length % 4 === 1) {
    badImage("Image data must be valid base64.");
  }
  const bytes = Buffer.from(encoded, "base64");
  if (!bytes.length || bytes.length > MAX_DECODED_BYTES) {
    badImage("Each compressed image must be at most 450KB.");
  }

  const jpeg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  const png = bytes.subarray(0, 8).equals(
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
  );
  const webp =
    bytes.length >= 12 &&
    bytes.toString("ascii", 0, 4) === "RIFF" &&
    bytes.toString("ascii", 8, 12) === "WEBP";
  const matchesMime =
    (input.mimeType === "image/jpeg" && jpeg) ||
    (input.mimeType === "image/png" && png) ||
    (input.mimeType === "image/webp" && webp);
  if (!matchesMime) badImage("Image bytes do not match the declared raster MIME type.");
  return bytes;
}

export function validateProductImagePayload(input: ProductImageUploadInput): Buffer {
  return decodeImage(input);
}

export function parseCanonicalImages360(raw: string | null): CanonicalImages360 {
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return Object.fromEntries(
        PRODUCT_IMAGE_VIEWS.map((view, index) =>
          typeof parsed[index] === "string" ? [view, parsed[index]] : []
        ).filter((entry): entry is [string, string] => entry.length === 2)
      ) as CanonicalImages360;
    }
    if (parsed && typeof parsed === "object") {
      const result: CanonicalImages360 = {};
      for (const view of PRODUCT_IMAGE_VIEWS) {
        const value = (parsed as Record<string, unknown>)[view];
        if (typeof value === "string" && value.length <= 1000) result[view] = value;
      }
      return result;
    }
  } catch {
    // A malformed legacy value is replaced only when an explicit upload occurs.
  }
  return {};
}

/**
 * Store one compressed raster image in MySQL and update the product's canonical
 * six-view JSON. Permission is intentionally enforced by the products write
 * procedure that orchestrates uploads; this helper only accepts the agreed input.
 */
export async function uploadProductImage(input: ProductImageUploadInput) {
  const bytes = decodeImage(input);
  const database = await getDb();
  if (!database) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "The database is unavailable." });

  return database.transaction(async tx => {
    const [product] = await tx
      .select({ id: products.id, images360: products.images360 })
      .from(products)
      .where(eq(products.id, input.productId))
      .for("update");
    if (!product) throw new TRPCError({ code: "NOT_FOUND", message: "Product not found." });

    const imageData = bytes.toString("base64");
    await tx
      .insert(productImages)
      .values({
        productId: input.productId,
        view: input.view,
        mimeType: input.mimeType,
        imageData,
        updatedAt: new Date(),
      })
      .onDuplicateKeyUpdate({
        set: { mimeType: input.mimeType, imageData, updatedAt: new Date() },
      });
    const [stored] = await tx
      .select({ id: productImages.id })
      .from(productImages)
      .where(
        and(
          eq(productImages.productId, input.productId),
          eq(productImages.view, input.view)
        )
      )
      .limit(1);
    if (!stored) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Image could not be stored." });

    const url = `/api/product-images/${stored.id}`;
    const images360 = parseCanonicalImages360(product.images360);
    images360[input.view] = url;
    await tx
      .update(products)
      .set({
        images360: JSON.stringify(images360),
        ...(input.view === "front" ? { imageUrl: url } : {}),
      })
      .where(eq(products.id, input.productId));

    return {
      url,
      imageUrl: input.view === "front" ? url : images360.front ?? null,
      images360,
    };
  });
}

function isAuthorizedStaff(user: User | null): boolean {
  return Boolean(user && user.role !== "user" && can(user.role, "products", "read"));
}

/** Express handler for GET /api/product-images/:id. Hidden products are staff-only. */
export async function serveProductImage(req: any, res: any): Promise<void> {
  const imageId = Number(req.params?.id);
  if (!Number.isInteger(imageId) || imageId <= 0) {
    res.status(404).end();
    return;
  }

  let user: User | null = null;
  try {
    const token = req.cookies?.[COOKIE_NAME];
    const userId = token ? await verifySession(token) : null;
    if (userId) user = await findUserById(userId);
  } catch {
    user = null;
  }

  const database = await getDb();
  if (!database) {
    res.status(503).end();
    return;
  }
  const [row] = await database
    .select({
      id: productImages.id,
      mimeType: productImages.mimeType,
      imageData: productImages.imageData,
      active: products.active,
      visibleToClients: products.visibleToClients,
    })
    .from(productImages)
    .innerJoin(products, eq(products.id, productImages.productId))
    .where(eq(productImages.id, imageId))
    .limit(1);
  if (!row || (!isAuthorizedStaff(user) && (!row.active || !row.visibleToClients))) {
    res.status(404).end();
    return;
  }

  res.setHeader("Content-Type", row.mimeType);
  res.setHeader(
    "Cache-Control",
    isAuthorizedStaff(user) ? "private, no-store" : "public, max-age=3600"
  );
  res.send(Buffer.from(row.imageData, "base64"));
}
