import { useMemo, useState } from "react";
import { Link } from "wouter";
import {
  ArrowRight,
  ChevronDown,
  Search,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ProductViewer } from "@/components/storefront/ProductViewer";
import { StorefrontHeader } from "@/components/storefront/StorefrontChrome";
import { trpc } from "@/lib/trpc";
import {
  fmtNum,
  inr,
  priceFactor,
  priceUnitLabel,
  type StockUnit,
} from "@shared/erp";
import type { ProductMediaInput } from "@shared/productMedia";

export type PublicProduct = {
  id: number;
  sku?: string | null;
  name: string;
  oilType?: string | null;
  kind?: string | null;
  stockUnit: StockUnit;
  packSize?: number | null;
  packUnit?: string | null;
  density?: number | null;
  hsnCode?: string | null;
  gstRate: number;
  salePrice: number;
  mrp?: number | null;
  imageUrl?: string | null;
  images360?: ProductMediaInput;
  description?: string | null;
  availableQty: number;
  orderingEnabled: boolean;
  disabledReason?: string | null;
};

function displayQty(product: PublicProduct) {
  const value =
    Number(product.availableQty ?? 0) / priceFactor(product.stockUnit);
  return `${fmtNum(value)} ${priceUnitLabel(product.stockUnit)}`;
}

function ProductCard({ product }: { product: PublicProduct }) {
  const available =
    Number(product.availableQty ?? 0) > 0 && product.orderingEnabled;
  return (
    <article className="group overflow-hidden rounded-[1.5rem] border border-[#e1d9ca] bg-[#fffdf7] shadow-[0_12px_35px_rgba(82,96,59,0.06)] transition duration-300 hover:-translate-y-1 hover:shadow-[0_18px_42px_rgba(82,96,59,0.12)]">
      <ProductViewer
        media={product.images360}
        fallback={product.imageUrl}
        alt={product.name}
        compact
        className="m-2"
      />
      <div className="p-5 pt-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#9a7a3a]">
              {product.oilType || product.kind || "Edible oil"}
            </p>
            <h2 className="mt-1 font-display text-xl font-bold leading-tight text-[#465335]">
              {product.name}
            </h2>
          </div>
          <span className="rounded-full bg-[#f2ecdd] px-2 py-1 text-[10px] font-bold uppercase tracking-[0.12em] text-[#6e653f]">
            {product.stockUnit}
          </span>
        </div>
        {product.description && (
          <p className="mt-3 line-clamp-2 text-sm leading-5 text-[#777064]">
            {product.description}
          </p>
        )}
        <div className="mt-5 flex items-end justify-between gap-3">
          <div>
            <p className="font-display text-xl font-bold tabular text-[#465335]">
              {inr(Number(product.salePrice))}
            </p>
            <p className="mt-0.5 text-[11px] text-[#8a8275]">
              per {priceUnitLabel(product.stockUnit)} · GST{" "}
              {fmtNum(Number(product.gstRate), 0)}%
            </p>
          </div>
          <span
            className={
              available
                ? "text-right text-xs font-semibold text-[#58713d]"
                : "text-right text-xs font-semibold text-[#a15242]"
            }
          >
            {available
              ? `${displayQty(product)} available`
              : product.disabledReason || "Currently unavailable"}
          </span>
        </div>
        <div className="mt-4 flex items-center justify-between gap-3 border-t border-[#eee8dc] pt-4">
          <span className="text-[11px] text-[#8a8275]">
            Wholesale orders only
          </span>
          <Link href="/client-auth">
            <Button
              type="button"
              size="sm"
              disabled={!available}
              className="rounded-full bg-[#52603b] px-4 text-white hover:bg-[#465335]"
            >
              {available ? "Order access" : "Out of stock"}
              {available && <ArrowRight className="size-3.5" />}
            </Button>
          </Link>
        </div>
      </div>
    </article>
  );
}

export function Storefront() {
  const { data, isLoading, error } = trpc.storefront.listProducts.useQuery();
  const [search, setSearch] = useState("");
  const [oilFilter, setOilFilter] = useState("all");
  const products = (data ?? []) as unknown as PublicProduct[];
  const oilTypes = useMemo(
    () =>
      Array.from(
        new Set(
          products
            .map(product => product.oilType)
            .filter((value): value is string => Boolean(value))
        )
      ).sort(),
    [products]
  );
  const filteredProducts = useMemo(() => {
    const query = search.trim().toLowerCase();
    return products.filter(product => {
      const matchesOil = oilFilter === "all" || product.oilType === oilFilter;
      const matchesQuery =
        !query ||
        [
          product.name,
          product.oilType,
          product.kind,
          product.sku,
          product.description,
        ].some(value =>
          String(value ?? "")
            .toLowerCase()
            .includes(query)
        );
      return matchesOil && matchesQuery;
    });
  }, [oilFilter, products, search]);

  return (
    <div className="min-h-screen bg-[#fffdf7] text-[#413f36]">
      <StorefrontHeader />
      <main>
        <section className="relative overflow-hidden border-b border-[#e5dece] bg-[#f1ece0]">
          <div className="mx-auto grid max-w-7xl gap-10 px-5 py-14 sm:px-8 sm:py-20 lg:grid-cols-[1.05fr_.95fr] lg:items-center lg:py-24">
            <div className="relative z-10 max-w-2xl">
              <p className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.24em] text-[#9a7a3a]">
                <Sparkles className="size-3.5" /> Crafted for the trade
              </p>
              <h1 className="mt-5 max-w-xl font-display text-4xl font-bold leading-[1.08] tracking-tight text-[#465335] sm:text-6xl">
                Good oil starts with a good source.
              </h1>
              <p className="mt-5 max-w-lg text-base leading-7 text-[#6f695d] sm:text-lg">
                Explore Ramali Edibles’ published wholesale range. See the stock
                released for distributors, then apply for access to place an
                order.
              </p>
              <div className="mt-8 flex flex-wrap items-center gap-3">
                <a href="#catalogue">
                  <Button className="h-11 rounded-full bg-[#52603b] px-6 text-white hover:bg-[#465335]">
                    Explore catalogue <ChevronDown className="size-4" />
                  </Button>
                </a>
                <Link href="/client-auth">
                  <Button
                    variant="outline"
                    className="h-11 rounded-full border-[#b8ad95] bg-transparent px-6 text-[#52603b]"
                  >
                    Distributor sign in <ArrowRight className="size-4" />
                  </Button>
                </Link>
              </div>
              <div className="mt-10 flex flex-wrap gap-x-6 gap-y-3 text-xs font-semibold text-[#6b7052]">
                <span className="inline-flex items-center gap-2">
                  <ShieldCheck className="size-4 text-[#9a7a3a]" />{" "}
                  Manufacturer-released stock
                </span>
                <span>GST-ready wholesale ordering</span>
              </div>
            </div>
            <div className="relative mx-auto w-full max-w-[520px] lg:justify-self-end">
              <div className="absolute -left-7 -top-7 size-28 rounded-full border border-[#c8b98f]/70" />
              <div className="absolute -bottom-7 -right-5 size-36 rounded-full border border-[#c8b98f]/50" />
              <div className="relative overflow-hidden rounded-[2rem] border-8 border-[#fffdf7]/70 bg-[#d8d0bc] shadow-[0_20px_60px_rgba(82,96,59,0.18)]">
                <img
                  src="/images/storefront-oils.jpg"
                  alt="Neutral bowls of edible oils"
                  className="aspect-square w-full object-cover"
                />
              </div>
              <p className="absolute -bottom-4 left-5 rounded-full bg-[#52603b] px-4 py-2 text-[11px] font-semibold text-white shadow-lg">
                A considered range for considered trade
              </p>
            </div>
          </div>
        </section>

        <section
          id="catalogue"
          className="mx-auto max-w-7xl px-5 py-12 sm:px-8 sm:py-16"
        >
          <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-[#9a7a3a]">
                Published range
              </p>
              <h2 className="mt-2 font-display text-3xl font-bold text-[#465335] sm:text-4xl">
                The Ramali catalogue
              </h2>
              <p className="mt-2 max-w-xl text-sm leading-6 text-[#7b7468]">
                Only active products published by the manufacturer appear here.
                Quantities are shown in customer-friendly units; the order
                system uses precise base units behind the scenes.
              </p>
            </div>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <div className="relative min-w-56">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[#9a9181]" />
                <Input
                  value={search}
                  onChange={event => setSearch(event.target.value)}
                  placeholder="Search oils or SKU"
                  className="h-10 rounded-full border-[#dcd5c6] bg-white pl-9"
                />
              </div>
              <select
                value={oilFilter}
                onChange={event => setOilFilter(event.target.value)}
                aria-label="Filter by oil type"
                className="h-10 rounded-full border border-[#dcd5c6] bg-white px-4 text-sm text-[#52603b] outline-none focus:border-[#9a7a3a]"
              >
                <option value="all">All oil types</option>
                {oilTypes.map(type => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {isLoading && (
            <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              <div className="h-96 animate-pulse rounded-[1.5rem] bg-[#f1ece0]" />
              <div className="h-96 animate-pulse rounded-[1.5rem] bg-[#f1ece0]" />
              <div className="h-96 animate-pulse rounded-[1.5rem] bg-[#f1ece0]" />
            </div>
          )}
          {error && (
            <div className="mt-10 rounded-2xl border border-[#ead2cc] bg-[#fff4f1] p-5 text-sm text-[#a15242]">
              We couldn’t load the published catalogue right now. Please try
              again shortly.
            </div>
          )}
          {!isLoading && !error && filteredProducts.length === 0 && (
            <div className="mt-10 rounded-2xl border border-dashed border-[#d8cfbd] bg-[#faf7ef] px-6 py-14 text-center">
              <h3 className="font-display text-xl font-bold text-[#52603b]">
                No matching products
              </h3>
              <p className="mt-2 text-sm text-[#847b6d]">
                Try a different search or browse all oil types.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearch("");
                  setOilFilter("all");
                }}
                className="mt-4 text-sm font-bold text-[#9a7a3a] underline"
              >
                Clear filters
              </button>
            </div>
          )}
          {!isLoading && !error && filteredProducts.length > 0 && (
            <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {filteredProducts.map(product => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          )}
        </section>
      </main>
      <footer className="border-t border-[#e5dece] bg-[#52603b] text-[#f7f2e7]">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-5 py-8 text-sm sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <p className="font-display font-bold">Ramali Edibles</p>
          <p className="text-[#d8d2b5]">
            Wholesale orders are reviewed and fulfilled by the manufacturer.
          </p>
        </div>
      </footer>
    </div>
  );
}
