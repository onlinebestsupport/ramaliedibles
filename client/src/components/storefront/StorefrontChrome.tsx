import { Link } from "wouter";
import { ArrowRight, ShieldCheck, ShoppingBag, Sprout } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  inr,
  priceFactor,
  priceUnitLabel,
  fmtNum,
  type StockUnit,
} from "@shared/erp";

export function StorefrontHeader({
  cartCount = 0,
  portal = false,
}: {
  cartCount?: number;
  portal?: boolean;
}) {
  return (
    <header className="sticky top-0 z-30 border-b border-[#ded7c7]/80 bg-[#fffdf7]/90 backdrop-blur-xl">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-5 py-4 sm:flex-nowrap sm:px-8">
        <Link
          href={portal ? "/portal" : "/store"}
          className="flex shrink-0 items-center gap-3"
          aria-label="Ramali home"
        >
          <span className="grid size-10 place-items-center rounded-2xl bg-[#52603b] text-[#fffdf7] shadow-[0_6px_16px_rgba(82,96,59,0.2)]">
            <Sprout className="size-5" />
          </span>
          <span>
            <span className="block font-display text-lg font-bold tracking-tight text-[#465335]">
              Ramali
            </span>
            <span className="block text-[10px] font-semibold uppercase tracking-[0.2em] text-[#9a7a3a]">
              Edibles
            </span>
          </span>
        </Link>
        <nav
          aria-label="Storefront navigation"
          className="flex flex-wrap items-center gap-3 sm:gap-4"
        >
          {portal ? (
            <Link
              href="/store"
              className="hidden text-sm font-semibold text-[#6d675b] transition-colors hover:text-[#52603b] sm:inline"
            >
              Browse oils
            </Link>
          ) : (
            <>
              <Link
                href="/client-auth"
                className="inline-flex min-h-11 items-center whitespace-nowrap text-sm font-semibold text-[#52603b] transition-colors hover:text-[#9a7a3a]"
              >
                Distributor access
              </Link>
              <Button
                asChild
                className="h-11 rounded-xl bg-[#52603b] px-4 text-white hover:bg-[#465335]"
              >
                <Link href="/staff-login" className="whitespace-nowrap">
                  <ShieldCheck className="size-4" aria-hidden="true" />
                  Admin Login
                </Link>
              </Button>
            </>
          )}
          {portal && (
            <span
              className="relative grid size-9 place-items-center rounded-full bg-[#f1ece0] text-[#52603b]"
              aria-label={`${cartCount} cart items`}
            >
              <ShoppingBag className="size-4" />
              {cartCount > 0 && (
                <span className="absolute -right-1 -top-1 grid min-w-4 place-items-center rounded-full bg-[#b7791f] px-1 text-[10px] font-bold text-white">
                  {cartCount}
                </span>
              )}
            </span>
          )}
        </nav>
      </div>
    </header>
  );
}

type CartLine = {
  productId: number;
  name: string;
  quantity: number;
  stockUnit: StockUnit;
  salePrice: number;
  gstRate: number;
  maxQty: number;
};

export function CartSummary({
  lines,
  notes,
  onNotesChange,
  onQuantityChange,
  onRemove,
  onSubmit,
  isSubmitting,
  error,
}: {
  lines: CartLine[];
  notes: string;
  onNotesChange: (value: string) => void;
  onQuantityChange: (productId: number, quantity: number) => void;
  onRemove: (productId: number) => void;
  onSubmit: () => void;
  isSubmitting?: boolean;
  error?: string;
}) {
  const subtotal = lines.reduce(
    (sum, line) =>
      sum + (line.quantity / priceFactor(line.stockUnit)) * line.salePrice,
    0
  );
  const tax = lines.reduce(
    (sum, line) =>
      sum +
      ((line.quantity / priceFactor(line.stockUnit)) *
        line.salePrice *
        line.gstRate) /
        100,
    0
  );
  const total = subtotal + tax;
  return (
    <aside className="rounded-[1.5rem] border border-[#ded7c7] bg-[#fffdf7] p-5 shadow-[0_15px_45px_rgba(82,96,59,0.08)] sm:p-6">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#9a7a3a]">
            Your order
          </p>
          <h2 className="mt-1 font-display text-xl font-bold text-[#465335]">
            Wholesale basket
          </h2>
        </div>
        <ShoppingBag className="size-5 text-[#9a7a3a]" />
      </div>
      {lines.length === 0 ? (
        <div className="mt-8 rounded-2xl bg-[#f4f1e9] px-4 py-8 text-center">
          <p className="text-sm font-semibold text-[#52603b]">
            Your basket is empty
          </p>
          <p className="mt-1 text-xs leading-5 text-[#817a6d]">
            Add published stock to start a distributor order.
          </p>
        </div>
      ) : (
        <>
          <div className="mt-5 space-y-4">
            {lines.map(line => (
              <div
                key={line.productId}
                className="border-b border-[#ece7dc] pb-4 last:border-0 last:pb-0"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-[#413f36]">
                      {line.name}
                    </p>
                    <p className="mt-1 text-xs text-[#847b6c]">
                      {inr(line.salePrice)} / {priceUnitLabel(line.stockUnit)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onRemove(line.productId)}
                    className="text-xs font-semibold text-[#a15242] hover:underline"
                  >
                    Remove
                  </button>
                </div>
                <div className="mt-3 flex items-center justify-between gap-3">
                  <div className="flex items-center rounded-lg border border-[#dcd5c6] bg-white">
                    <button
                      type="button"
                      className="px-2.5 py-1.5 text-[#52603b]"
                      onClick={() =>
                        onQuantityChange(
                          line.productId,
                          Math.max(
                            0,
                            line.quantity -
                              (line.stockUnit === "pcs"
                                ? 1
                                : priceFactor(line.stockUnit))
                          )
                        )
                      }
                      aria-label={`Decrease ${line.name}`}
                    >
                      −
                    </button>
                    <span className="min-w-16 px-1 text-center text-xs font-bold tabular text-[#403e35]">
                      {fmtNum(line.quantity / priceFactor(line.stockUnit))}{" "}
                      {priceUnitLabel(line.stockUnit)}
                    </span>
                    <button
                      type="button"
                      className="px-2.5 py-1.5 text-[#52603b] disabled:opacity-40"
                      disabled={line.quantity >= line.maxQty}
                      onClick={() =>
                        onQuantityChange(
                          line.productId,
                          Math.min(
                            line.maxQty,
                            line.quantity +
                              (line.stockUnit === "pcs"
                                ? 1
                                : priceFactor(line.stockUnit))
                          )
                        )
                      }
                      aria-label={`Increase ${line.name}`}
                    >
                      +
                    </button>
                  </div>
                  <span className="text-sm font-bold tabular text-[#465335]">
                    {inr(
                      (line.quantity / priceFactor(line.stockUnit)) *
                        line.salePrice
                    )}
                  </span>
                </div>
              </div>
            ))}
          </div>
          <textarea
            value={notes}
            onChange={event => onNotesChange(event.target.value)}
            rows={3}
            placeholder="Delivery notes (optional)"
            className="mt-5 w-full resize-none rounded-xl border border-[#dcd5c6] bg-white px-3 py-2.5 text-sm outline-none transition focus:border-[#9a7a3a] focus:ring-2 focus:ring-[#9a7a3a]/20"
          />
          <div className="mt-5 space-y-2 border-t border-[#e7e0d2] pt-4 text-sm">
            <div className="flex justify-between text-[#7b7467]">
              <span>Estimated subtotal</span>
              <span className="tabular">{inr(subtotal)}</span>
            </div>
            <div className="flex justify-between text-[#7b7467]">
              <span>Estimated GST</span>
              <span className="tabular">{inr(tax)}</span>
            </div>
            <div className="flex justify-between pt-2 font-display text-lg font-bold text-[#465335]">
              <span>Estimated total</span>
              <span className="tabular">{inr(total)}</span>
            </div>
            <p className="pt-1 text-[11px] leading-5 text-[#8a8275]">
              Final pricing, GST and availability are confirmed by Ramali when
              the order is reviewed.
            </p>
          </div>
          {error && (
            <p className="mt-4 rounded-xl bg-[#fff0ed] px-3 py-2 text-xs leading-5 text-[#a15242]">
              {error}
            </p>
          )}
          <Button
            type="button"
            className="mt-5 h-11 w-full rounded-xl bg-[#52603b] text-white hover:bg-[#465335]"
            disabled={isSubmitting}
            onClick={onSubmit}
          >
            {isSubmitting ? "Placing order…" : "Place wholesale order"}
            {!isSubmitting && <ArrowRight className="size-4" />}
          </Button>
        </>
      )}
    </aside>
  );
}
