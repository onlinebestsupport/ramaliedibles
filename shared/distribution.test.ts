import { describe, expect, it } from "vitest";
import {
  availableDistributorQty,
  disabledReason,
  orderingEnabled,
  parseImages360,
  roundBaseQuantity,
  sameOrderFingerprint,
  serializeImages360,
} from "./distribution";

describe("distributor commerce helpers", () => {
  it("normalizes legacy cardinal/six image arrays and canonical objects", () => {
    expect(parseImages360(JSON.stringify(["f", "r", "b", "l"]))).toEqual({
      front: "f",
      right: "r",
      back: "b",
      left: "l",
    });
    expect(parseImages360({ front: "f", top: "t", ignored: "x" })).toEqual({
      front: "f",
      top: "t",
    });
    expect(
      JSON.parse(serializeImages360({ front: "f", bottom: "bt" }))
    ).toEqual({
      front: "f",
      bottom: "bt",
    });
  });

  it("subtracts active holds exactly once from both cap and physical stock", () => {
    expect(
      availableDistributorQty({
        distributorStockLimit: 100,
        physicalStock: 80,
        activeReservedQty: 30,
        stockUnit: "pcs",
      })
    ).toBe(50);
    expect(
      availableDistributorQty({
        distributorStockLimit: 1000,
        physicalStock: 900,
        activeReservedQty: 900,
        stockUnit: "ml",
      })
    ).toBe(0);
    expect(
      availableDistributorQty({
        distributorStockLimit: 10,
        physicalStock: 20,
        activeReservedQty: 1.2349,
        stockUnit: "g",
      })
    ).toBe(8.765);
  });

  it("rounds pieces to whole units and liquids/mass to three decimals", () => {
    expect(roundBaseQuantity(2.6, "pcs")).toBe(3);
    expect(roundBaseQuantity(2.3456, "ml")).toBe(2.346);
    expect(roundBaseQuantity(2.3456, "g")).toBe(2.346);
  });

  it("reports pause and out-of-stock ordering states", () => {
    expect(
      orderingEnabled({ distributorOrderingEnabled: false, availableQty: 20 })
    ).toBe(false);
    expect(
      orderingEnabled({ distributorOrderingEnabled: true, availableQty: 20 })
    ).toBe(true);
    expect(
      disabledReason({
        distributorOrderingEnabled: false,
        availableQty: 20,
        stockUnit: "pcs",
      })
    ).toContain("paused");
    expect(
      disabledReason({
        distributorOrderingEnabled: true,
        availableQty: 0,
        stockUnit: "pcs",
      })
    ).toContain("Out of stock");
    expect(
      disabledReason({
        distributorOrderingEnabled: true,
        availableQty: 2,
        stockUnit: "pcs",
      })
    ).toBeNull();
  });

  it("compares normalized order fingerprints for duplicate-submit handling", () => {
    expect(
      sameOrderFingerprint(
        [
          { productId: 1, quantity: 2 },
          { productId: 4, quantity: 1 },
        ],
        [
          { productId: 1, quantity: 2 },
          { productId: 4, quantity: 1 },
        ]
      )
    ).toBe(true);
    expect(
      sameOrderFingerprint(
        [{ productId: 1, quantity: 2 }],
        [{ productId: 1, quantity: 3 }]
      )
    ).toBe(false);
  });
});
