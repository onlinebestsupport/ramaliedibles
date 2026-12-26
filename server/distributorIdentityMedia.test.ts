import { describe, expect, it } from "vitest";
import {
  isInvalidClientSession,
  normalizeEmail,
  toSafeUserDto,
} from "./auth";
import {
  parseCanonicalImages360,
  validateProductImagePayload,
} from "./erp/media";
import type { User } from "../drizzle/schema";

const user = {
  id: 7,
  openId: "client-test",
  name: "Distributor",
  email: "distributor@example.com",
  passwordHash: "must-never-leave-auth",
  loginMethod: "password",
  role: "user" as const,
  isClient: true,
  approvalStatus: "approved" as const,
  customerId: 12,
  createdAt: new Date(),
  updatedAt: new Date(),
  lastSignedIn: new Date(),
} satisfies User;

describe("distributor identity and media boundaries", () => {
  it("normalizes email addresses before lookup/application use", () => {
    expect(normalizeEmail("  Distributor@Example.COM ")).toBe(
      "distributor@example.com"
    );
  });

  it("never includes passwordHash in the safe user DTO", () => {
    const safe = toSafeUserDto(user);
    expect(safe).not.toHaveProperty("passwordHash");
    expect(safe).toMatchObject({
      id: 7,
      email: "distributor@example.com",
      approvalStatus: "approved",
      customerId: 12,
    });
  });

  it("invalidates pending and rejected clients but not staff or approved clients", () => {
    expect(isInvalidClientSession({ isClient: true, approvalStatus: "pending" })).toBe(true);
    expect(isInvalidClientSession({ isClient: true, approvalStatus: "rejected" })).toBe(true);
    expect(isInvalidClientSession({ isClient: true, approvalStatus: "approved" })).toBe(false);
    expect(isInvalidClientSession({ isClient: false, approvalStatus: "pending" })).toBe(false);
  });

  it("accepts matching JPEG signatures and rejects mismatched raster MIME", () => {
    const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0x00, 0x01]).toString("base64");
    expect(
      validateProductImagePayload({
        productId: 1,
        view: "front",
        mimeType: "image/jpeg",
        base64: jpeg,
      }).subarray(0, 3)
    ).toEqual(Buffer.from([0xff, 0xd8, 0xff]));
    expect(() =>
      validateProductImagePayload({
        productId: 1,
        view: "front",
        mimeType: "image/png",
        base64: jpeg,
      })
    ).toThrow("do not match");
  });

  it("rejects decoded images over 450KB and maps legacy arrays safely", () => {
    const oversized = Buffer.alloc(450 * 1024 + 1, 0).toString("base64");
    expect(() =>
      validateProductImagePayload({
        productId: 1,
        view: "front",
        mimeType: "image/jpeg",
        base64: oversized,
      })
    ).toThrow("450KB");

    expect(parseCanonicalImages360(JSON.stringify(["front.jpg", "right.jpg"]))).toEqual({
      front: "front.jpg",
      right: "right.jpg",
    });
    expect(parseCanonicalImages360(JSON.stringify({ front: "/front", bottom: "/bottom" }))).toEqual({
      front: "/front",
      bottom: "/bottom",
    });
  });
});
