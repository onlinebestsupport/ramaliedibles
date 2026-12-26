import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";

export function ClientPortal() {
  const { user } = useAuth();
  const { data: products = [] } = trpc.storefront.listProducts.useQuery();

  return (
    <div className="p-6">
      <h1 className="text-2xl font-bold">Welcome, {user?.name ?? "Client"}</h1>
      <p className="text-sm text-muted-foreground mb-6">Available stock & products</p>
      <div className="grid gap-4 md:grid-cols-3">
        {products.map((p: any) => (
          <div key={p.id} className="border rounded-xl p-4">
            {p.imageUrl && <img src={p.imageUrl} className="w-full rounded" />}
            <h3 className="font-semibold mt-2">{p.name}</h3>
            <p>₹{p.salePrice}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
