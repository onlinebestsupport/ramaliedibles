import { useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ImageOff,
  Loader2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  PRODUCT_VIEWS,
  parseProductMedia,
  viewLabel,
  type ProductMediaInput,
  type ProductView,
} from "@shared/productMedia";

type ProductViewerProps = {
  media?: ProductMediaInput;
  fallback?: string | null;
  alt: string;
  className?: string;
  compact?: boolean;
};

const cardinalViews = PRODUCT_VIEWS.slice(0, 4) as ProductView[];

export function ProductViewer({
  media,
  fallback,
  alt,
  className,
  compact = false,
}: ProductViewerProps) {
  const parsed = useMemo(
    () => parseProductMedia(media, fallback),
    [media, fallback]
  );
  const [view, setView] = useState<ProductView>("front");
  const [frame, setFrame] = useState(0);
  const [imageState, setImageState] = useState<"loading" | "loaded" | "error">(
    "loading"
  );
  const pointerStart = useRef<{ x: number; y: number } | null>(null);

  const isSpin = parsed.source === "spin";
  const selectedUrl = isSpin
    ? (parsed.horizontal[frame] ?? null)
    : (parsed.views[view] ?? null);
  const selectedLabel = isSpin
    ? `Frame ${frame + 1} of ${parsed.horizontal.length}`
    : viewLabel(view);

  useEffect(() => {
    setImageState(selectedUrl ? "loading" : "error");
  }, [selectedUrl]);

  useEffect(() => {
    setView("front");
    setFrame(0);
  }, [media, fallback]);

  const moveHorizontal = (direction: 1 | -1) => {
    if (isSpin) {
      setFrame(current => {
        const count = parsed.horizontal.length;
        return count ? (current + direction + count) % count : 0;
      });
      return;
    }
    const available = cardinalViews.filter(item => Boolean(parsed.views[item]));
    if (available.length < 2) return;
    const currentIndex = Math.max(0, available.indexOf(view));
    setView(
      available[
        (currentIndex + direction + available.length) % available.length
      ]
    );
  };

  const selectVertical = (direction: 1 | -1) => {
    const target = direction < 0 ? "top" : "bottom";
    if (parsed.views[target]) setView(target);
  };

  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      moveHorizontal(-1);
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      moveHorizontal(1);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      selectVertical(-1);
    } else if (event.key === "ArrowDown") {
      event.preventDefault();
      selectVertical(1);
    }
  };

  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    pointerStart.current = { x: event.clientX, y: event.clientY };
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };

  const onPointerUp = (event: React.PointerEvent<HTMLDivElement>) => {
    const start = pointerStart.current;
    pointerStart.current = null;
    if (!start) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
    if (Math.abs(dx) >= Math.abs(dy)) moveHorizontal(dx > 0 ? -1 : 1);
    else selectVertical(dy > 0 ? 1 : -1);
  };

  return (
    <div
      className={cn("group relative", className)}
      tabIndex={0}
      role="group"
      aria-label={`${alt} product views`}
      onKeyDown={onKeyDown}
      onPointerDown={onPointerDown}
      onPointerUp={onPointerUp}
    >
      <div
        className={cn(
          "relative aspect-square overflow-hidden rounded-[1.25rem] bg-[#f1ece0]",
          compact ? "aspect-[4/3]" : "aspect-square"
        )}
      >
        {selectedUrl && imageState !== "error" ? (
          <img
            key={selectedUrl}
            src={selectedUrl}
            alt={`${alt} — ${selectedLabel}`}
            className="h-full w-full select-none object-contain p-5 transition-opacity duration-300"
            draggable={false}
            onLoad={() => setImageState("loaded")}
            onError={() => setImageState("error")}
          />
        ) : null}
        {selectedUrl && imageState === "loading" && (
          <div
            className="absolute inset-0 grid place-items-center"
            aria-label="Loading product image"
          >
            <Loader2 className="size-6 animate-spin text-[#9a7a3a]" />
          </div>
        )}
        {(!selectedUrl || imageState === "error") && (
          <div className="absolute inset-0 grid place-items-center px-5 text-center text-[#847b68]">
            <div>
              <ImageOff className="mx-auto mb-2 size-7 opacity-60" />
              <p className="text-xs font-medium">
                Image unavailable for this view
              </p>
            </div>
          </div>
        )}

        <div className="pointer-events-none absolute inset-x-3 top-3 flex items-center justify-between">
          <span className="rounded-full bg-white/85 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#52603b] shadow-sm backdrop-blur">
            {isSpin ? "Ordered spin" : selectedLabel}
          </span>
          <span className="rounded-full bg-[#52603b]/90 px-2.5 py-1 text-[10px] font-medium text-white">
            {isSpin ? `${frame + 1}/${parsed.horizontal.length}` : "Photo view"}
          </span>
        </div>

        <div className="absolute inset-x-2 top-1/2 flex -translate-y-1/2 justify-between opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
          <Button
            type="button"
            size="icon"
            variant="secondary"
            className="size-8 rounded-full bg-white/90 shadow"
            onClick={() => moveHorizontal(-1)}
            aria-label="Previous product view"
          >
            <ChevronLeft className="size-4" />
          </Button>
          <Button
            type="button"
            size="icon"
            variant="secondary"
            className="size-8 rounded-full bg-white/90 shadow"
            onClick={() => moveHorizontal(1)}
            aria-label="Next product view"
          >
            <ChevronRight className="size-4" />
          </Button>
        </div>

        {!isSpin && (parsed.views.top || parsed.views.bottom) && (
          <div className="absolute bottom-3 right-3 flex flex-col gap-1">
            <Button
              type="button"
              size="icon-sm"
              variant="secondary"
              className="size-7 rounded-full bg-white/90 shadow"
              disabled={!parsed.views.top}
              onClick={() => selectVertical(-1)}
              aria-label="Top product view"
            >
              <ChevronUp className="size-3.5" />
            </Button>
            <Button
              type="button"
              size="icon-sm"
              variant="secondary"
              className="size-7 rounded-full bg-white/90 shadow"
              disabled={!parsed.views.bottom}
              onClick={() => selectVertical(1)}
              aria-label="Bottom product view"
            >
              <ChevronDown className="size-3.5" />
            </Button>
          </div>
        )}
      </div>

      {!compact && !isSpin && (
        <div
          className="mt-3 flex flex-wrap gap-1.5"
          aria-label="Product view controls"
        >
          {PRODUCT_VIEWS.map(item => {
            const available = Boolean(parsed.views[item]);
            return (
              <button
                type="button"
                key={item}
                disabled={!available}
                aria-pressed={view === item}
                onClick={() => available && setView(item)}
                className={cn(
                  "rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors",
                  view === item
                    ? "border-[#52603b] bg-[#52603b] text-white"
                    : "border-[#ddd5c4] bg-white/70 text-[#6e6759] hover:border-[#9a7a3a]",
                  !available &&
                    "cursor-not-allowed border-[#ebe6dc] bg-[#f4f1eb] text-[#b4ad9f] opacity-70"
                )}
              >
                {viewLabel(item)}
              </button>
            );
          })}
        </div>
      )}

      {isSpin && parsed.horizontal.length > 1 && (
        <input
          type="range"
          min={0}
          max={parsed.horizontal.length - 1}
          value={frame}
          onChange={event => setFrame(Number(event.target.value))}
          aria-label="Rotate product view"
          className="mt-3 w-full accent-[#52603b]"
        />
      )}
      {!compact && (
        <p className="mt-2 text-[11px] text-[#8c8578]">
          Swipe or use arrow keys to inspect available photos. This is not a
          continuous 3D model.
        </p>
      )}
    </div>
  );
}
