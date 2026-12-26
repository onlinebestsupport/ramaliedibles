import { useState } from "react";
import { Link } from "wouter";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";

function Product360({
  frames,
  fallback,
}: {
  frames: string[];
  fallback?: string | null;
}) {
  const [idx, setIdx] = useState(0);

  if (!frames?.length) {
    return fallback ? (
      <img src={fallback} alt="product" className="w-full rounded-xl" />
    ) : (
      <div className="w-full h-64 bg-muted rounded-xl" />
    );
  }

  return (
    <div className="relative select-none">
      <img src={frames[idx]} alt="360 view" className="w-full rounded-xl" />
      <input
        type="range"
        min={0}
        max={frames.length - 1}
        value={idx}
        onChange={(e) => setIdx(Number(e.target.value))}
        className="absolute bottom-2 left-2 right-2"
      />
    </div>
  );
}

export function ClientPortal() {
  const { user, logout } = useAuth();
  const { data: products = [], isLoading, error } =
    trpc.storefront.listProducts.useQuery();
  const { data: stock = [] } = trpc.storefront.stockSummary.useQuery();

  const stockFor = (productId: number) =>
    stock
      .filter((s: any) => s.productId === productId)
      .reduce((sum: number, s: any) => sum + Number(s.qty ?? 0), 0);

  const requestOrder = (p: any) => {
    const msg = `Order enquiry for ${p.name} (₹${p.salePrice}) by ${
      user?.name ?? "Client"
    } (${user?.email ?? ""})`;
    console.log(msg);
    alert(
      `${msg}\n\nPlease contact Ramali Edibles to confirm your order.`
    );
  };

  return (
    <div className="min-h-screen bg-[#FAF8F1] p-6">
      <header className="flex justify-between items-center mb-8">
        <div>
          <h1 className="text-2xl font-bold">
            Welcome, {user?.name ?? "Client"}
          </h1>
          <p className="text-sm text-muted-foreground">
            Available stock & products
          </p>
        </div>
        <div className="flex gap-4">
          <Link href="/store">
            <a className="underline">Storefront</a>
          </Link>
          <button className="underline" onClick={() => logout()}>
            Sign out
          </button>
        </div>
      </header>

      {isLoading && (
        <p className="text-sm text-muted-foreground">Loading products...</p>
      )}

      {error && (
        <p className="text-sm text-red-600">
          Could not load products: {error.message}
        </p>
      )}

      {!isLoading && !error && products.length === 0 && (
        <p className="text-sm text-muted-foreground">
          No products are visible to clients yet. Please ask the admin to mark
          finished products as visible.
        </p>
      )}

      <div className="grid gap-6 md:grid-cols-3">
        {products.map((p: any) => {
          let frames: string[] = [];
          try {
            frames = p.images360 ? JSON.parse(p.images360) : [];
          } catch {}
          const qty = stockFor(p.id);
          return (
            <div key={p.id} className="bg-white rounded-2xl p-4 shadow">
              <Product360 frames={frames} fallback={p.imageUrl} />
              <h2 className="mt-3 font-semibold">{p.name}</h2>
              <p className="text-sm text-muted-foreground">{p.oilType}</p>
              {p.description && (
                <p className="text-xs mt-1">{p.description}</p>
              )}
              <p className="mt-1 font-bold">₹{p.salePrice}</p>
              <p className="text-xs text-muted-foreground mt-1">
                Stock: {qty} {p.stockUnit}
              </p>
              <button
                className="mt-3 w-full rounded-lg bg-olive text-white py-2 text-sm"
                onClick={() => requestOrder(p)}
              >
                Order / Enquire
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
