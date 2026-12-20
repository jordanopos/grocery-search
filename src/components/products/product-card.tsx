/* eslint-disable @next/next/no-img-element -- product images come from many retailer CDNs */
import { ArrowUpRight, ImageOff, Star } from "lucide-react";
import { formatPrice, formatUnitPrice } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Product } from "@/types/product";
import { ProviderMark } from "@/components/providers/provider-badge";

export type HighlightKind = "lowest-price" | "lowest-unit" | "best-deal";

const HIGHLIGHT_LABEL: Record<HighlightKind, string> = {
  "lowest-price": "Lowest price",
  "lowest-unit": "Lowest unit price",
  "best-deal": "Best comparable deal",
};
const HIGHLIGHT_STYLE: Record<HighlightKind, string> = {
  "lowest-price": "bg-emerald-50 text-emerald-700 ring-emerald-200",
  "lowest-unit": "bg-sky-50 text-sky-700 ring-sky-200",
  "best-deal": "bg-pink-50 text-pink-700 ring-pink-200",
};

const AVAILABILITY: Record<Product["availability"], { label: string; dot: string }> = {
  available: { label: "In stock", dot: "bg-emerald-500" },
  limited: { label: "Limited stock", dot: "bg-amber-500" },
  out_of_stock: { label: "Out of stock", dot: "bg-red-500" },
  unknown: { label: "Availability unknown", dot: "bg-neutral-300" },
};

export function ProductCard({
  product,
  providerId,
  providerName,
  brandColor,
  highlights,
  cached,
}: {
  product: Product;
  providerId: string;
  providerName: string;
  brandColor: string;
  highlights: HighlightKind[];
  cached: boolean;
}) {
  const avail = AVAILABILITY[product.availability];
  return (
    <article
      className={cn(
        "group flex h-full flex-col overflow-hidden rounded-2xl border border-neutral-200 bg-white transition-shadow hover:shadow-md",
        highlights.includes("best-deal") && "border-pink-300 ring-1 ring-pink-200",
        !product.relevant && "opacity-70",
      )}
    >
      <div className="relative flex aspect-[4/3] items-center justify-center overflow-hidden bg-neutral-50">
        {product.imageUrl ? (
          <img
            src={product.imageUrl}
            alt={product.name}
            loading="lazy"
            referrerPolicy="no-referrer"
            className="absolute inset-0 size-full object-contain p-4 mix-blend-multiply"
          />
        ) : (
          <ImageOff className="size-8 text-neutral-300" aria-label="No image available" />
        )}
        <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
          {highlights.map((h) => (
            <span key={h} className={cn("rounded-full px-2 py-0.5 text-xs font-medium ring-1", HIGHLIGHT_STYLE[h])}>
              {HIGHLIGHT_LABEL[h]}
            </span>
          ))}
        </div>
      </div>

      <div className="flex flex-1 flex-col gap-2 p-4">
        <div className="flex items-center gap-2 text-sm text-neutral-600">
          <ProviderMark id={providerId} color={brandColor} className="size-5 rounded-md text-[10px]" />
          <span className="truncate">{product.storeName ?? providerName}</span>
          {cached && <span className="ml-auto shrink-0 rounded bg-sky-50 px-1.5 text-[11px] text-sky-700">cached</span>}
        </div>

        <h3 className="line-clamp-2 text-[15px] leading-snug font-medium text-neutral-950" title={product.name}>
          {product.name}
        </h3>
        <p className="text-sm text-neutral-500">
          {[product.brand, product.size].filter(Boolean).join(" · ") || "Size not listed"}
        </p>

        <div className="mt-auto flex items-end justify-between gap-2 pt-2">
          <div>
            <p className="text-xl font-semibold tabular-nums">
              {product.price === null ? <span className="text-base font-normal text-neutral-500">Price not shown</span> : formatPrice(product.price)}
            </p>
            <p className="text-sm text-neutral-500 tabular-nums">{formatUnitPrice(product.unitPrice, product.unit)}</p>
          </div>
          {product.rating !== null && (
            <p className="flex items-center gap-1 text-sm text-neutral-600">
              <Star className="size-3.5 fill-amber-400 text-amber-400" />
              {product.rating.toFixed(1)}
              {product.reviewCount !== null && <span className="text-neutral-400">({product.reviewCount.toLocaleString()})</span>}
            </p>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-neutral-100 pt-3 text-sm">
          <span className="flex items-center gap-1.5 text-neutral-600">
            <span className={cn("size-1.5 rounded-full", avail.dot)} />
            {avail.label}
          </span>
          {product.productUrl ? (
            <a
              href={product.productUrl}
              target="_blank"
              rel="noopener noreferrer nofollow"
              className="inline-flex items-center gap-0.5 font-medium text-neutral-900 hover:underline"
            >
              View at {providerName}
              <ArrowUpRight className="size-3.5" />
            </a>
          ) : (
            <span className="text-neutral-400">No link</span>
          )}
        </div>
      </div>
    </article>
  );
}
