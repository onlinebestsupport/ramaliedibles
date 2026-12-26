import { useState } from "react";
import { Link } from "wouter";
import { trpc } from "@/lib/trpc";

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

export function Storefront() {
  const { data: products = [] } = trpc.storefront.listProducts.useQuery();

  return (
    <div className="min-h-screen bg-[#FAF8F1] p-6">
      <header className="flex justify-between items-center mb-8">
        <h1 className="text-3xl font-bold text-olive">Ramali Edibles</h1>
        <div className="flex gap-4">
          <Link href="/client-auth">
            <a className="underline">Client Login / Sign Up</a>
          </Link>
          <Link href="/">
            <a className="underline">Staff Login</a>
          </Link>
        </div>
      </header>

      <div className="grid gap-6 md:grid-cols-3">
        {products.map((p: any) => {
          let frames: string[] = [];
          try {
            frames = p.images360 ? JSON.parse(p.images360) : [];
          } catch {}
          return (
            <div key={p.id} className="bg-white rounded-2xl p-4 shadow">
              <Product360 frames={frames} fallback={p.imageUrl} />
              <h2 className="mt-3 font-semibold">{p.name}</h2>
              <p className="text-sm text-muted-foreground">{p.oilType}</p>
              {p.description && (
                <p className="text-xs mt-1">{p.description}</p>
              )}
              <p className="mt-1 font-bold">₹{p.salePrice}</p>
            </div>
          );
        })}
      </div>
    </div>
  );
}
