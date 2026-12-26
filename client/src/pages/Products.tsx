import * as React from "react";
import { ImagePlus, Plus, Search, Save, Upload, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import {
  PageHeader,
  Section,
  TableCard,
  EmptyState,
  LoadingBlock,
  Field,
  StatusBadge,
} from "@/components/erp/kit";
import { trpc } from "@/lib/trpc";
import { errMsg } from "@/lib/format";
import { inr, type StockUnit } from "@shared/erp";
import { useAuth } from "@/_core/hooks/useAuth";
import {
  compressProductImage,
  type CompressedProductImage,
} from "@/lib/imageCompression";

type ImageView = "front" | "right" | "back" | "left" | "top" | "bottom";
const IMAGE_VIEWS: ImageView[] = [
  "front",
  "right",
  "back",
  "left",
  "top",
  "bottom",
];
const IMAGE_LABELS: Record<ImageView, string> = {
  front: "Front / main",
  right: "Right",
  back: "Back",
  left: "Left",
  top: "Top",
  bottom: "Bottom",
};

type ImageMap = Record<ImageView, string>;
function emptyImages(): ImageMap {
  return { front: "", right: "", back: "", left: "", top: "", bottom: "" };
}

function readImages(value: unknown): ImageMap {
  const result = emptyImages();
  if (!value) return result;
  let parsed: unknown = value;
  if (typeof value === "string") {
    try {
      parsed = JSON.parse(value);
    } catch {
      return result;
    }
  }
  if (Array.isArray(parsed)) {
    IMAGE_VIEWS.forEach((view, index) => {
      if (typeof parsed[index] === "string") result[view] = parsed[index];
    });
    return result;
  }
  if (typeof parsed === "object" && parsed !== null) {
    IMAGE_VIEWS.forEach(view => {
      const candidate = (parsed as Record<string, unknown>)[view];
      if (typeof candidate === "string") result[view] = candidate;
    });
  }
  return result;
}

function canonicalImages(images: ImageMap): Record<string, string> {
  return IMAGE_VIEWS.reduce<Record<string, string>>((result, view) => {
    const url = images[view].trim();
    if (url) result[view] = url;
    return result;
  }, {});
}

const makeBlank = () => ({
  sku: "",
  name: "",
  oilType: "",
  kind: "raw" as "raw" | "packing" | "finished",
  stockUnit: "ml" as StockUnit,
  packSize: "",
  packUnit: "L",
  density: "0.916",
  hsnCode: "",
  gstRate: "5",
  salePrice: "",
  mrp: "",
  purchasePrice: "",
  reorderLevel: "",
  active: true,
  description: "",
  imageUrl: "",
  images360: emptyImages(),
  visibleToClients: true,
  distributorStockLimit: "0",
  distributorOrderingEnabled: false,
  hideWhenOutOfStock: false,
});
type ProductForm = ReturnType<typeof makeBlank>;
const number = (value: string) => (value === "" ? undefined : Number(value));

function stockUnitHint(unit: StockUnit) {
  if (unit === "ml")
    return "Inventory quantity is entered in base ml. 1 L equals 1,000 ml; orders use base units.";
  if (unit === "g")
    return "Inventory quantity is entered in base g. 1 kg equals 1,000 g; orders use base units.";
  return "Inventory quantity is entered in base pieces; distributor order quantities are whole pieces.";
}

function formFromRow(row: any): ProductForm {
  return {
    ...makeBlank(),
    sku: row.sku ?? "",
    name: row.name ?? "",
    oilType: row.oilType ?? "",
    kind: row.kind ?? "raw",
    stockUnit: row.stockUnit ?? "ml",
    packSize: row.packSize?.toString() ?? "",
    packUnit: row.packUnit ?? "L",
    density: String(row.density ?? 0.916),
    hsnCode: row.hsnCode ?? "",
    gstRate: String(row.gstRate ?? 5),
    salePrice: String(row.salePrice ?? ""),
    mrp: row.mrp == null ? "" : String(row.mrp),
    purchasePrice: String(row.purchasePrice ?? ""),
    reorderLevel: String(row.reorderLevel ?? ""),
    active: Boolean(row.active),
    description: row.description ?? "",
    imageUrl: row.imageUrl ?? "",
    images360: readImages(row.images360),
    visibleToClients: row.visibleToClients !== false,
    distributorStockLimit: String(row.distributorStockLimit ?? 0),
    distributorOrderingEnabled: Boolean(row.distributorOrderingEnabled),
    hideWhenOutOfStock: Boolean(row.hideWhenOutOfStock),
  };
}

export default function Products() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const [search, setSearch] = React.useState("");
  const [showInactive, setShowInactive] = React.useState(true);
  const [form, setForm] = React.useState<ProductForm>(makeBlank);
  const [editingId, setEditingId] = React.useState<number | undefined>();
  const [uploadingView, setUploadingView] = React.useState<ImageView | null>(
    null
  );
  const fileInputs = React.useRef<
    Partial<Record<ImageView, HTMLInputElement | null>>
  >({});
  const utils = trpc.useUtils() as any;
  const query = (trpc as any).products.list.useQuery({
    active: showInactive ? undefined : true,
    search: search || undefined,
  });
  const save = (trpc as any).products.upsert.useMutation({
    onSuccess: (result: any) => {
      const savedId = Number(result?.id ?? editingId);
      if (savedId) {
        setEditingId(savedId);
        toast.success(
          editingId
            ? "Product saved"
            : "Product saved. You can now upload its photos."
        );
      } else {
        toast.success("Product saved");
      }
      void utils.invalidate();
    },
    onError: (error: unknown) => toast.error(errMsg(error)),
  });
  const upload = (trpc as any).products.uploadImage.useMutation();
  const rows = query.data ?? [];
  const set = <K extends keyof ProductForm>(key: K, value: ProductForm[K]) =>
    setForm(current => ({ ...current, [key]: value }));

  const startNew = () => {
    setForm(makeBlank());
    setEditingId(undefined);
    setUploadingView(null);
  };

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const numeric = [
      "density",
      "gstRate",
      "salePrice",
      "purchasePrice",
      "reorderLevel",
    ] as const;
    if (!form.sku.trim() || !form.name.trim())
      return toast.error("SKU and product name are required.");
    if (
      numeric.some(
        key => !Number.isFinite(Number(form[key])) || Number(form[key]) < 0
      ) ||
      Number(form.density) <= 0
    )
      return toast.error("Check the numeric product fields.");
    if (
      form.kind === "finished" &&
      (!form.packSize || Number(form.packSize) <= 0 || !form.packUnit)
    )
      return toast.error(
        "Finished products need a positive pack size and unit."
      );

    const images = canonicalImages(form.images360);
    if (form.imageUrl.trim() && !images.front)
      images.front = form.imageUrl.trim();
    const payload: Record<string, unknown> = {
      id: editingId,
      sku: form.sku.trim(),
      name: form.name.trim(),
      oilType: form.oilType || null,
      kind: form.kind,
      stockUnit: form.stockUnit,
      packSize: number(form.packSize) ?? null,
      packUnit: form.packUnit
        ? (form.packUnit as "ml" | "L" | "g" | "kg")
        : null,
      density: Number(form.density),
      hsnCode: form.hsnCode || null,
      gstRate: Number(form.gstRate),
      salePrice: Number(form.salePrice || 0),
      mrp: number(form.mrp) ?? null,
      purchasePrice: Number(form.purchasePrice || 0),
      reorderLevel: Number(form.reorderLevel || 0),
      active: form.active,
      imageUrl: form.imageUrl.trim() || null,
      images360: JSON.stringify(images),
      description: form.description.trim() || null,
    };

    // Manufacturer controls are deliberately absent from non-admin updates.
    // This prevents a staff edit from resetting publication or distributor caps.
    if (isAdmin) {
      payload.visibleToClients = form.visibleToClients;
      payload.distributorStockLimit = Number(form.distributorStockLimit || 0);
      payload.distributorOrderingEnabled = form.distributorOrderingEnabled;
      payload.hideWhenOutOfStock = form.hideWhenOutOfStock;
    }
    save.mutate(payload);
  };

  const uploadImage = async (view: ImageView, file: File) => {
    if (!editingId) {
      toast.error("Save the new product before uploading photos.");
      return;
    }
    setUploadingView(view);
    try {
      const compressed: CompressedProductImage =
        await compressProductImage(file);
      const result = await upload.mutateAsync({
        productId: editingId,
        view,
        mimeType: compressed.mimeType,
        base64: compressed.base64,
      });
      const nextImages = readImages(result?.images360);
      if (!nextImages[view]) nextImages[view] = form.images360[view];
      setForm(current => ({
        ...current,
        images360: nextImages,
        imageUrl:
          result?.imageUrl ??
          result?.url ??
          (view === "front" ? current.imageUrl : current.imageUrl),
      }));
      toast.success(
        `${IMAGE_LABELS[view]} photo uploaded (${Math.round(compressed.bytes / 1024)}KB).`
      );
      void utils.invalidate();
    } catch (error: unknown) {
      toast.error(errMsg(error));
    } finally {
      setUploadingView(null);
      const input = fileInputs.current[view];
      if (input) input.value = "";
    }
  };

  return (
    <main className="mx-auto max-w-7xl p-4 sm:p-7">
      <PageHeader
        title="Products"
        eyebrow="Masters / catalogue"
        description="Keep every oil, pack and material tied to one stock unit. Unit changes are locked after the first ledger entry."
        actions={
          <Button onClick={startNew}>
            <Plus className="mr-2 size-4" />
            New product
          </Button>
        }
      />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_29rem]">
        <Section
          title="Product register"
          description={`${rows.length} product${rows.length === 1 ? "" : "s"} shown`}
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-2.5 size-4 text-muted-foreground" />
                <Input
                  value={search}
                  onChange={event => setSearch(event.target.value)}
                  placeholder="Search SKU or name"
                  className="w-56 pl-9"
                  aria-label="Search products"
                />
              </div>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={showInactive}
                  onChange={event => setShowInactive(event.target.checked)}
                />{" "}
                Show inactive
              </label>
            </div>
          }
        >
          {query.isLoading ? (
            <LoadingBlock />
          ) : query.isError ? (
            <EmptyState
              title="Products could not be loaded"
              description={errMsg(query.error)}
              action={
                <Button variant="outline" onClick={() => void query.refetch()}>
                  Try again
                </Button>
              }
            />
          ) : rows.length === 0 ? (
            <TableCard>
              <EmptyState
                title="No products yet"
                description="Add the first raw oil, package or finished pack."
                action={<Button onClick={startNew}>Add product</Button>}
              />
            </TableCard>
          ) : (
            <TableCard>
              <table>
                <thead>
                  <tr>
                    <th>SKU</th>
                    <th>Product</th>
                    <th>Kind</th>
                    <th>Unit</th>
                    <th className="numeric">Sale price</th>
                    <th className="numeric">Reorder</th>
                    <th>Visibility</th>
                    <th>Status</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row: any) => (
                    <tr key={row.id}>
                      <td className="font-semibold text-olive">{row.sku}</td>
                      <td>
                        <div className="font-semibold">{row.name}</div>
                        <div className="text-xs text-muted-foreground">
                          {row.oilType || row.hsnCode || "—"}
                        </div>
                      </td>
                      <td className="capitalize">{row.kind}</td>
                      <td>{row.stockUnit}</td>
                      <td className="numeric tabular">
                        {inr(Number(row.salePrice ?? 0))}
                      </td>
                      <td className="numeric tabular">
                        {row.reorderLevel
                          ? `${row.reorderLevel} ${row.stockUnit}`
                          : "—"}
                      </td>
                      <td>
                        <StatusBadge
                          status={
                            row.visibleToClients === false
                              ? "Hidden"
                              : "Published"
                          }
                        />
                      </td>
                      <td>
                        <StatusBadge
                          status={row.active ? "Active" : "Inactive"}
                        />
                      </td>
                      <td className="text-right">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            setEditingId(row.id);
                            setForm(formFromRow(row));
                          }}
                        >
                          Edit
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableCard>
          )}
        </Section>
        <Section
          title={editingId ? "Edit product" : "New product"}
          description="Rates are per price unit (L, kg or piece). Inventory and distributor order quantities remain in base stock units."
        >
          <form
            onSubmit={submit}
            className="space-y-4 rounded-xl border border-stone-200/80 bg-white p-5 shadow-sm"
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="SKU" required>
                <Input
                  value={form.sku}
                  onChange={e => set("sku", e.target.value)}
                  required
                  maxLength={40}
                />
              </Field>
              <Field label="Name" required>
                <Input
                  value={form.name}
                  onChange={e => set("name", e.target.value)}
                  required
                  maxLength={200}
                />
              </Field>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Kind">
                <select
                  className="h-10 w-full rounded-md border bg-white px-3 text-sm"
                  value={form.kind}
                  onChange={e =>
                    set("kind", e.target.value as ProductForm["kind"])
                  }
                >
                  <option value="raw">Raw oil</option>
                  <option value="packing">Packing</option>
                  <option value="finished">Finished pack</option>
                </select>
              </Field>
              <Field label="Stock unit" hint={stockUnitHint(form.stockUnit)}>
                <select
                  className="h-10 w-full rounded-md border bg-white px-3 text-sm"
                  value={form.stockUnit}
                  onChange={e => set("stockUnit", e.target.value as StockUnit)}
                >
                  <option value="ml">ml (base unit)</option>
                  <option value="g">g (base unit)</option>
                  <option value="pcs">pcs (base unit)</option>
                </select>
              </Field>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Oil type">
                <Input
                  value={form.oilType}
                  onChange={e => set("oilType", e.target.value)}
                  placeholder="Gingelly"
                  maxLength={60}
                />
              </Field>
              <Field label="HSN code">
                <Input
                  value={form.hsnCode}
                  onChange={e => set("hsnCode", e.target.value)}
                  maxLength={12}
                />
              </Field>
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Density" hint="kg/L">
                <Input
                  type="number"
                  min="0.001"
                  step="0.001"
                  value={form.density}
                  onChange={e => set("density", e.target.value)}
                />
              </Field>
              <Field label="Pack size">
                <Input
                  type="number"
                  min="0"
                  step="0.001"
                  value={form.packSize}
                  onChange={e => set("packSize", e.target.value)}
                />
              </Field>
              <Field label="Pack unit">
                <select
                  className="h-10 w-full rounded-md border bg-white px-3 text-sm"
                  value={form.packUnit}
                  onChange={e => set("packUnit", e.target.value)}
                >
                  <option value="L">L</option>
                  <option value="ml">ml</option>
                  <option value="kg">kg</option>
                  <option value="g">g</option>
                </select>
              </Field>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="GST %">
                <Input
                  type="number"
                  min="0"
                  max="100"
                  step="0.01"
                  value={form.gstRate}
                  onChange={e => set("gstRate", e.target.value)}
                />
              </Field>
              <Field
                label="Reorder level (base unit)"
                hint={`This quantity is in ${form.stockUnit}; it is not entered in L or kg.`}
              >
                <Input
                  type="number"
                  min="0"
                  step="0.001"
                  value={form.reorderLevel}
                  onChange={e => set("reorderLevel", e.target.value)}
                />
              </Field>
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Purchase price">
                <Input
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.purchasePrice}
                  onChange={e => set("purchasePrice", e.target.value)}
                />
              </Field>
              <Field label="Sale price">
                <Input
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.salePrice}
                  onChange={e => set("salePrice", e.target.value)}
                />
              </Field>
              <Field label="MRP">
                <Input
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.mrp}
                  onChange={e => set("mrp", e.target.value)}
                />
              </Field>
            </div>
            <Field
              label="Description"
              hint="Shown in the distributor storefront; avoid internal cost or raw-stock notes."
            >
              <Textarea
                value={form.description}
                onChange={e => set("description", e.target.value)}
                rows={3}
                maxLength={4000}
                placeholder="Tasting notes, pack details, or product story"
              />
            </Field>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={form.active}
                onChange={e => set("active", e.target.checked)}
              />{" "}
              Active in pickers
            </label>

            {isAdmin && (
              <div className="space-y-4 rounded-lg border border-amber-200 bg-amber-50/60 p-4">
                <div>
                  <h3 className="font-semibold text-olive">
                    Manufacturer controls
                  </h3>
                  <p className="text-xs leading-5 text-muted-foreground">
                    These controls affect what approved distributors can see and
                    order. Staff edits do not send these fields.
                  </p>
                </div>
                <label className="flex items-center justify-between gap-4 text-sm">
                  <span>
                    <span className="block font-semibold text-olive">
                      Publish to distributor storefront
                    </span>
                    <span className="text-xs text-muted-foreground">
                      Hidden products remain available to staff.
                    </span>
                  </span>
                  <Switch
                    checked={form.visibleToClients}
                    onCheckedChange={checked =>
                      set("visibleToClients", checked)
                    }
                    aria-label="Publish product to distributor storefront"
                  />
                </label>
                <label className="flex items-center justify-between gap-4 text-sm">
                  <span>
                    <span className="block font-semibold text-olive">
                      Distributor ordering enabled
                    </span>
                    <span className="text-xs text-muted-foreground">
                      Availability and server caps still apply.
                    </span>
                  </span>
                  <Switch
                    checked={form.distributorOrderingEnabled}
                    onCheckedChange={checked =>
                      set("distributorOrderingEnabled", checked)
                    }
                    aria-label="Enable distributor ordering"
                  />
                </label>
                <Field
                  label="Distributor stock limit (base unit)"
                  hint={`Maximum allocated quantity is in ${form.stockUnit}; for oil, 1 L equals 1,000 ml and 1 kg equals 1,000 g.`}
                >
                  <Input
                    type="number"
                    min="0"
                    step="0.001"
                    value={form.distributorStockLimit}
                    onChange={e => set("distributorStockLimit", e.target.value)}
                  />
                </Field>
                <label className="flex items-center justify-between gap-4 text-sm">
                  <span>
                    <span className="block font-semibold text-olive">
                      Hide when out of stock
                    </span>
                    <span className="text-xs text-muted-foreground">
                      The storefront omits this product when available quantity
                      reaches zero.
                    </span>
                  </span>
                  <Switch
                    checked={form.hideWhenOutOfStock}
                    onCheckedChange={checked =>
                      set("hideWhenOutOfStock", checked)
                    }
                    aria-label="Hide product when out of stock"
                  />
                </label>
              </div>
            )}

            <div className="space-y-4 rounded-lg border border-stone-200 bg-stone-50/70 p-4">
              <div>
                <h3 className="font-semibold text-olive">Product photos</h3>
                <p className="text-xs leading-5 text-muted-foreground">
                  Use real product photos only. Six views are stored as
                  canonical front/right/back/left/top/bottom images; they do not
                  create a continuous 3D model.
                </p>
              </div>
              <Field
                label="Main image URL"
                hint="The front image is also used as the catalogue thumbnail when available."
              >
                <Input
                  value={form.imageUrl}
                  onChange={e => set("imageUrl", e.target.value)}
                  maxLength={500}
                  placeholder="https://…"
                />
              </Field>
              <div className="grid gap-3 sm:grid-cols-2">
                {IMAGE_VIEWS.map(view => (
                  <div
                    key={view}
                    className="rounded-md border border-stone-200 bg-white p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-olive">
                        {IMAGE_LABELS[view]}
                      </p>
                      <ImagePlus className="size-4 text-muted-foreground" />
                    </div>
                    <Input
                      className="mt-2"
                      value={form.images360[view]}
                      onChange={e =>
                        setForm(current => ({
                          ...current,
                          images360: {
                            ...current.images360,
                            [view]: e.target.value,
                          },
                        }))
                      }
                      maxLength={500}
                      placeholder="Image URL"
                      aria-label={`${IMAGE_LABELS[view]} image URL`}
                    />
                    <input
                      ref={node => {
                        fileInputs.current[view] = node;
                      }}
                      className="hidden"
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={e => {
                        const file = e.target.files?.[0];
                        if (file) void uploadImage(view, file);
                      }}
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="mt-2 w-full"
                      disabled={!editingId || uploadingView !== null}
                      onClick={() => fileInputs.current[view]?.click()}
                      title={
                        !editingId
                          ? "Save the product before uploading photos"
                          : undefined
                      }
                    >
                      <Upload className="size-4" />
                      {uploadingView === view
                        ? "Compressing and uploading…"
                        : editingId
                          ? "Upload phone photo"
                          : "Save product first"}
                    </Button>
                    {form.images360[view] && (
                      <img
                        src={form.images360[view]}
                        alt={`${IMAGE_LABELS[view]} preview`}
                        className="mt-3 aspect-square w-full rounded object-contain"
                        loading="lazy"
                      />
                    )}
                  </div>
                ))}
              </div>
              {!editingId && (
                <p className="text-xs font-medium text-amber-800" role="status">
                  Save this product before choosing a phone photo. Uploads are
                  sent to the durable product image API after the product has an
                  ID.
                </p>
              )}
            </div>

            <div className="flex flex-wrap gap-2">
              <Button type="submit" disabled={save.isPending}>
                <Save className="mr-2 size-4" />
                {save.isPending ? "Saving…" : "Save product"}
              </Button>
              {editingId && (
                <Button type="button" variant="outline" onClick={startNew}>
                  <X className="mr-2 size-4" />
                  New product
                </Button>
              )}
            </div>
            {save.error && (
              <p className="text-sm text-destructive" role="alert">
                {errMsg(save.error)}
              </p>
            )}
          </form>
        </Section>
      </div>
    </main>
  );
}
