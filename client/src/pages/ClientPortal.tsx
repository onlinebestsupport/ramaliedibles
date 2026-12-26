import { useMemo, useState } from "react";
import { Link } from "wouter";
import {
  ArrowRight,
  ClipboardList,
  LogOut,
  PackageCheck,
  RefreshCw,
  ShoppingBag,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { ProductViewer } from "@/components/storefront/ProductViewer";
import {
  CartSummary,
  StorefrontHeader,
} from "@/components/storefront/StorefrontChrome";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";
import {
  calcDoc,
  calcLine,
  fmtNum,
  fromBase,
  inr,
  isInterstate,
  priceFactor,
  priceUnitLabel,
  type StockUnit,
} from "@shared/erp";
import type { ProductMediaInput } from "@shared/productMedia";
import type { PublicProduct } from "./Storefront";

type CartItem = { productId: number; quantity: number };
type Order = {
  id: number;
  docNo: string;
  docDate?: string | Date | null;
  status: string;
  total: number;
  items?: Array<{ productId?: number; quantity?: number; name?: string }>;
};

function ProductPortalCard({
  product,
  quantity,
  onQuantityChange,
  onAdd,
}: {
  product: PublicProduct;
  quantity: string;
  onQuantityChange: (value: string) => void;
  onAdd: () => void;
}) {
  const maxQty = Math.max(0, Number(product.availableQty ?? 0));
  const canOrder = product.orderingEnabled && maxQty > 0;
  const entered = Number(quantity);
  const exceeds =
    Number.isFinite(entered) &&
    entered > 0 &&
    entered * priceFactor(product.stockUnit) > maxQty;
  return (
    <article className="overflow-hidden rounded-[1.5rem] border border-[#e1d9ca] bg-white shadow-[0_10px_32px_rgba(82,96,59,0.06)]">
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
            <h2 className="mt-1 font-display text-lg font-bold leading-tight text-[#465335]">
              {product.name}
            </h2>
          </div>
          <span className="rounded-full bg-[#edf2e5] px-2 py-1 text-[10px] font-bold uppercase text-[#58713d]">
            {fmtNum(maxQty / priceFactor(product.stockUnit))}{" "}
            {priceUnitLabel(product.stockUnit)} available
          </span>
        </div>
        <p className="mt-2 text-xs text-[#847b6d]">
          {inr(Number(product.salePrice))} / {priceUnitLabel(product.stockUnit)}{" "}
          · GST {fmtNum(Number(product.gstRate), 0)}%
        </p>
        <div className="mt-4 flex gap-2">
          <div className="flex min-w-0 flex-1 items-center rounded-xl border border-[#dcd5c6] bg-[#fffdf7]">
            <input
              type="number"
              min="0"
              step={product.stockUnit === "pcs" ? 1 : 0.001}
              value={quantity}
              onChange={event => onQuantityChange(event.target.value)}
              aria-label={`Quantity for ${product.name}`}
              className="h-11 min-w-0 flex-1 bg-transparent px-3 text-sm font-semibold outline-none"
            />
            <span className="pr-3 text-xs font-semibold text-[#7d7568]">
              {priceUnitLabel(product.stockUnit)}
            </span>
          </div>
          <Button
            type="button"
            onClick={onAdd}
            disabled={
              !canOrder || exceeds || !Number.isFinite(entered) || entered <= 0
            }
            className="h-11 rounded-xl bg-[#52603b] px-4 text-white hover:bg-[#465335]"
          >
            <ShoppingBag className="size-4" />
            <span className="hidden sm:inline">Add</span>
          </Button>
        </div>
        {exceeds && (
          <p className="mt-2 text-xs text-[#a15242]">
            Quantity exceeds the released stock cap.
          </p>
        )}
        {!canOrder && (
          <p className="mt-2 text-xs font-semibold text-[#a15242]">
            {product.disabledReason || "Ordering is paused for this product."}
          </p>
        )}
      </div>
    </article>
  );
}

function formatOrderDate(value: Order["docDate"]) {
  if (!value) return "Date unavailable";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? String(value)
    : new Intl.DateTimeFormat("en-IN", { dateStyle: "medium" }).format(date);
}

export function ClientPortal() {
  const { user, logout } = useAuth();
  const distributors = (trpc as any).distributors;
  const {
    data: productsData,
    isLoading: productsLoading,
    error: productsError,
    refetch: refetchProducts,
  } = trpc.storefront.listProducts.useQuery();
  const {
    data: meData,
    error: meError,
    isLoading: meLoading,
  } = distributors.me.useQuery(undefined, { retry: false });
  const {
    data: ordersData,
    isLoading: ordersLoading,
    refetch: refetchOrders,
  } = distributors.myOrders.useQuery(undefined, { retry: false });
  const placeOrder = distributors.placeOrder.useMutation();
  const cancelOrder = distributors.cancelOrder.useMutation();
  const products = (productsData ?? []) as unknown as PublicProduct[];
  const orders = (ordersData ?? []) as Order[];
  const [cart, setCart] = useState<CartItem[]>([]);
  const [quantities, setQuantities] = useState<Record<number, string>>({});
  const [notes, setNotes] = useState("");
  const [orderError, setOrderError] = useState("");
  const [placedOrder, setPlacedOrder] = useState<{
    id: number;
    docNo: string;
    total: number;
  } | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);

  const productById = useMemo(
    () => new Map(products.map(product => [product.id, product])),
    [products]
  );
  const cartLines = useMemo(
    () =>
      cart
        .map(item => {
          const product = productById.get(item.productId);
          return product ? { ...item, product } : null;
        })
        .filter((item): item is CartItem & { product: PublicProduct } =>
          Boolean(item)
        ),
    [cart, productById]
  );

  const companyState =
    meData?.stateCode ??
    meData?.application?.stateCode ??
    meData?.customer?.stateCode;
  const destinationState =
    meData?.manufacturerStateCode ?? meData?.companyStateCode ?? companyState;
  const interstate = isInterstate(companyState, destinationState);
  const estimate = useMemo(() => {
    const lines = cartLines.map(({ product, quantity }) =>
      calcLine({
        qtyBase: quantity,
        stockUnit: product.stockUnit,
        rate: Number(product.salePrice),
        gstRate: Number(product.gstRate),
        interstate,
      })
    );
    return calcDoc(lines);
  }, [cartLines, interstate]);

  const addToCart = (product: PublicProduct) => {
    const input = Number(quantities[product.id]);
    const factor = priceFactor(product.stockUnit);
    const baseQuantity =
      product.stockUnit === "pcs"
        ? Math.floor(input)
        : Math.round(input * factor * 1000) / 1000;
    if (
      !Number.isFinite(baseQuantity) ||
      baseQuantity <= 0 ||
      baseQuantity > Number(product.availableQty ?? 0)
    )
      return;
    setOrderError("");
    setCart(current => {
      const existing = current.find(item => item.productId === product.id);
      if (!existing)
        return [...current, { productId: product.id, quantity: baseQuantity }];
      return current.map(item =>
        item.productId === product.id
          ? {
              ...item,
              quantity: Math.min(
                Number(product.availableQty ?? 0),
                item.quantity + baseQuantity
              ),
            }
          : item
      );
    });
    setQuantities(current => ({ ...current, [product.id]: "" }));
  };

  const setCartQuantity = (productId: number, quantity: number) => {
    const product = productById.get(productId);
    if (!product) return;
    const max = Number(product.availableQty ?? 0);
    setCart(current =>
      current
        .map(item =>
          item.productId === productId
            ? { ...item, quantity: Math.max(0, Math.min(max, quantity)) }
            : item
        )
        .filter(item => item.quantity > 0)
    );
  };

  const submitOrder = async () => {
    if (!cart.length) return;
    setOrderError("");
    try {
      const response = await placeOrder.mutateAsync({
        items: cart,
        notes: notes.trim() || undefined,
      });
      setPlacedOrder({
        id: response.id,
        docNo: response.docNo,
        total: Number(response.total),
      });
      setCart([]);
      setNotes("");
      await Promise.all([refetchProducts(), refetchOrders()]);
    } catch (error: any) {
      setOrderError(
        error?.message ||
          "The order could not be placed. Stock may have changed; refresh and try again."
      );
    }
  };

  const handleCancel = async (order: Order) => {
    if (!window.confirm(`Cancel order ${order.docNo}?`)) return;
    setOrderError("");
    try {
      await cancelOrder.mutateAsync({ id: order.id });
      await Promise.all([refetchOrders(), refetchProducts()]);
    } catch (error: any) {
      setOrderError(error?.message || "This order could not be cancelled.");
    }
  };

  const accessPending =
    meError || (meData && meData.status && meData.status !== "approved");
  if (meLoading || (productsLoading && !products.length))
    return (
      <div className="min-h-screen bg-[#fffdf7]">
        <StorefrontHeader portal />
        <div className="mx-auto max-w-7xl px-5 py-12 sm:px-8">
          <div className="h-8 w-56 animate-pulse rounded bg-[#f1ece0]" />
          <div className="mt-8 h-72 animate-pulse rounded-[1.5rem] bg-[#f1ece0]" />
        </div>
      </div>
    );
  if (accessPending)
    return (
      <div className="min-h-screen bg-[#fffdf7]">
        <StorefrontHeader portal />
        <main className="mx-auto grid min-h-[calc(100vh-74px)] max-w-xl place-items-center px-5 py-12">
          <div className="rounded-[2rem] border border-[#ded7c7] bg-white p-8 text-center shadow-[0_18px_50px_rgba(82,96,59,0.08)]">
            <PackageCheck className="mx-auto size-12 text-[#9a7a3a]" />
            <h1 className="mt-5 font-display text-2xl font-bold text-[#465335]">
              Distributor access is not active
            </h1>
            <p className="mt-3 text-sm leading-6 text-[#746d61]">
              Your account must be approved and linked to an active customer
              before wholesale ordering is available.
            </p>
            <div className="mt-6 flex justify-center gap-3">
              <Link href="/store">
                <Button variant="outline" className="rounded-full">
                  Browse catalogue
                </Button>
              </Link>
              <Button
                className="rounded-full bg-[#52603b] hover:bg-[#465335]"
                onClick={() => logout()}
              >
                <LogOut className="size-4" /> Sign out
              </Button>
            </div>
          </div>
        </main>
      </div>
    );

  return (
    <div className="min-h-screen bg-[#fffdf7] text-[#413f36]">
      <StorefrontHeader portal cartCount={cart.length} />
      <main className="mx-auto max-w-7xl px-5 py-10 sm:px-8 sm:py-14">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#9a7a3a]">
              Approved distributor desk
            </p>
            <h1 className="mt-2 font-display text-3xl font-bold text-[#465335] sm:text-4xl">
              Good to see you, {user?.name?.split(" ")[0] || "there"}.
            </h1>
            <p className="mt-2 text-sm leading-6 text-[#7b7468]">
              Build a basket from current manufacturer-released quantities.
              Orders are sent to Ramali for fulfilment; no payment gateway is
              involved here.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              className="rounded-full border-[#dcd5c6]"
              onClick={() => {
                void refetchProducts();
                void refetchOrders();
              }}
            >
              <RefreshCw className="size-4" /> Refresh
            </Button>
            <Button
              type="button"
              variant="ghost"
              className="rounded-full text-[#746d61]"
              onClick={() => logout()}
            >
              <LogOut className="size-4" /> Sign out
            </Button>
          </div>
        </div>
        {placedOrder && (
          <div className="mt-7 flex flex-col gap-4 rounded-2xl border border-[#cbdcbf] bg-[#f0f6ea] p-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex gap-3">
              <PackageCheck className="mt-0.5 size-5 shrink-0 text-[#58713d]" />
              <div>
                <p className="font-bold text-[#52603b]">
                  Order {placedOrder.docNo} was placed.
                </p>
                <p className="mt-1 text-sm text-[#6d795e]">
                  Ramali will review quantities and fulfilment details before
                  dispatch.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setPlacedOrder(null)}
              className="self-end text-[#58713d] sm:self-auto"
            >
              <X className="size-4" />
            </button>
          </div>
        )}
        {productsError && (
          <div className="mt-7 rounded-2xl border border-[#ead2cc] bg-[#fff4f1] p-4 text-sm text-[#a15242]">
            We couldn’t refresh the released catalogue. Your existing basket is
            unchanged.
          </div>
        )}
        <div className="mt-10 grid gap-8 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start">
          <section>
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="font-display text-xl font-bold text-[#465335]">
                  Available to order
                </h2>
                <p className="mt-1 text-xs text-[#847b6d]">
                  Prices are shown per L, kg or piece. Quantities sent to the
                  server stay in base units.
                </p>
              </div>
              <span className="rounded-full bg-[#f1ece0] px-3 py-1 text-xs font-semibold text-[#6f695d]">
                {products.length} products
              </span>
            </div>
            {products.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#d8cfbd] p-10 text-center text-sm text-[#847b6d]">
                No published products are available for ordering yet.
              </div>
            ) : (
              <div className="grid gap-5 sm:grid-cols-2">
                {products.map(product => (
                  <ProductPortalCard
                    key={product.id}
                    product={product}
                    quantity={quantities[product.id] ?? ""}
                    onQuantityChange={value =>
                      setQuantities(current => ({
                        ...current,
                        [product.id]: value,
                      }))
                    }
                    onAdd={() => addToCart(product)}
                  />
                ))}
              </div>
            )}
          </section>
          <CartSummary
            lines={cartLines.map(({ productId, quantity, product }) => ({
              productId,
              quantity,
              name: product.name,
              stockUnit: product.stockUnit,
              salePrice: Number(product.salePrice),
              gstRate: Number(product.gstRate),
              maxQty: Number(product.availableQty ?? 0),
            }))}
            notes={notes}
            onNotesChange={setNotes}
            onQuantityChange={setCartQuantity}
            onRemove={productId =>
              setCart(current =>
                current.filter(item => item.productId !== productId)
              )
            }
            onSubmit={() => {
              void submitOrder();
            }}
            isSubmitting={placeOrder.isPending}
            error={orderError}
          />
        </div>
        <section className="mt-12">
          <button
            type="button"
            onClick={() => setHistoryOpen(open => !open)}
            className="flex w-full items-center justify-between border-b border-[#e2dccf] pb-4 text-left"
          >
            <span>
              <span className="flex items-center gap-2 font-display text-xl font-bold text-[#465335]">
                <ClipboardList className="size-5 text-[#9a7a3a]" /> Order
                history
              </span>
              <span className="mt-1 block text-xs text-[#847b6d]">
                Your distributor orders and their current fulfilment status.
              </span>
            </span>
            <ArrowRight
              className={`size-5 text-[#52603b] transition-transform ${historyOpen ? "rotate-90" : ""}`}
            />
          </button>
          {historyOpen && (
            <div className="mt-5">
              {ordersLoading ? (
                <p className="text-sm text-[#847b6d]">Loading orders…</p>
              ) : orders.length === 0 ? (
                <p className="rounded-2xl bg-[#f5f1e7] p-5 text-sm text-[#847b6d]">
                  No orders yet. Your placed wholesale orders will appear here.
                </p>
              ) : (
                <div className="space-y-3">
                  {orders.map(order => (
                    <div
                      key={order.id}
                      className="flex flex-col gap-4 rounded-2xl border border-[#e2dccf] bg-white p-4 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-bold text-[#52603b]">
                            {order.docNo}
                          </p>
                          <span className="rounded-full bg-[#f1ece0] px-2 py-1 text-[10px] font-bold uppercase tracking-[0.12em] text-[#6f695d]">
                            {order.status}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-[#847b6d]">
                          {formatOrderDate(order.docDate)} ·{" "}
                          {inr(Number(order.total))}
                        </p>
                      </div>
                      {["cancelled", "invoiced", "paid", "completed"].every(
                        status => String(order.status).toLowerCase() !== status
                      ) && (
                        <Button
                          type="button"
                          variant="outline"
                          className="rounded-full border-[#ead2cc] text-[#a15242] hover:bg-[#fff4f1]"
                          disabled={cancelOrder.isPending}
                          onClick={() => {
                            void handleCancel(order);
                          }}
                        >
                          Cancel order
                        </Button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
