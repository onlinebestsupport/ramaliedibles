import { describe, expect, it } from "vitest";
import { fromBase, priceFactor, toBase } from "./erp";
import { parseProductMedia } from "./productMedia";

describe("product media parsing", () => {
  it("maps four legacy frames to the four cardinal views", () => {
    const media = parseProductMedia(
      JSON.stringify(["front.jpg", "right.jpg", "back.jpg", "left.jpg"])
    );
    expect(media.source).toBe("legacy-cardinal");
    expect(media.views).toEqual({
      front: "front.jpg",
      right: "right.jpg",
      back: "back.jpg",
      left: "left.jpg",
      top: null,
      bottom: null,
    });
    expect(media.horizontal).toEqual([
      "front.jpg",
      "right.jpg",
      "back.jpg",
      "left.jpg",
    ]);
  });

  it("adds top and bottom only when six legacy frames exist", () => {
    const media = parseProductMedia([
      "front",
      "right",
      "back",
      "left",
      "top",
      "bottom",
    ]);
    expect(media.source).toBe("legacy-six");
    expect(media.views.top).toBe("top");
    expect(media.views.bottom).toBe("bottom");
  });

  it("keeps longer ordered sequences as horizontal spin frames", () => {
    const frames = Array.from({ length: 12 }, (_, index) => `frame-${index}`);
    const media = parseProductMedia(frames);
    expect(media.source).toBe("spin");
    expect(media.horizontal).toEqual(frames);
    expect(media.views.top).toBeNull();
    expect(media.views.front).toBeNull();
  });

  it("supports canonical named views and a main-image fallback without inventing sides", () => {
    const media = parseProductMedia(
      {
        front: "canonical-front",
        right: "canonical-right",
        top: "canonical-top",
      },
      "main.jpg"
    );
    expect(media.source).toBe("canonical");
    expect(media.views.front).toBe("canonical-front");
    expect(media.views.right).toBe("canonical-right");
    expect(media.views.top).toBe("canonical-top");
    expect(media.views.back).toBeNull();
    expect(media.views.bottom).toBeNull();
  });

  it("uses the safe fallback only when no media payload exists", () => {
    expect(parseProductMedia(null, "main.jpg").views.front).toBe("main.jpg");
    expect(parseProductMedia([""], "main.jpg").views.front).toBe("main.jpg");
  });
});

describe("distributor base-unit display conversions", () => {
  it("uses 1000 base units per litre or kilogram and one per piece", () => {
    expect(priceFactor("ml")).toBe(1000);
    expect(priceFactor("g")).toBe(1000);
    expect(priceFactor("pcs")).toBe(1);
    expect(toBase(2, "L", "ml")).toBe(2000);
    expect(toBase(3, "kg", "g")).toBe(3000);
    expect(toBase(4, "pcs", "pcs")).toBe(4);
  });

  it("round-trips a displayed quantity back to its base stock unit", () => {
    expect(fromBase(toBase(1.25, "L", "ml"), "L", "ml")).toBe(1250 / 1000);
    expect(fromBase(toBase(2.5, "kg", "g"), "kg", "g")).toBe(2.5);
    expect(fromBase(toBase(8, "pcs", "pcs"), "pcs", "pcs")).toBe(8);
  });
});
