"use client";

import { useMemo, useState } from "react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { unitPriceIn } from "@/lib/comparison/calculate-unit-price";
import type { Product } from "@/types/product";
import type { ProviderInfo, ProviderResult } from "@/types/provider";
import type { ComparisonSummary } from "@/types/search";
import { ProductCard, type HighlightKind } from "./product-card";

type Sort = "unit" | "price" | "store";

interface Row {
  product: Product;
  provider: ProviderInfo;
  cached: boolean;
}

export function ProductGrid({
  providers,
  results,
  comparison,
  selectedProvider,
  onSelectProvider,
  loading,
}: {
  providers: ProviderInfo[];
  results: ProviderResult[];
  comparison: ComparisonSummary;
  selectedProvider: string | null;
  onSelectProvider: (id: string | null) => void;
  loading: boolean;
}) {
  const [sort, setSort] = useState<Sort>("unit");
  const [showAll, setShowAll] = useState(false);

  const info = useMemo(() => new Map(providers.map((p) => [p.id, p])), [providers]);

  const highlightMap = useMemo(() => {
    const m = new Map<string, HighlightKind[]>();
    const add = (id: string | undefined, h: HighlightKind) => {
      if (!id) return;
      m.set(id, [...(m.get(id) ?? []), h]);
    };
    add(comparison.cheapestOverall?.productId, "lowest-price");
    add(comparison.cheapestUnitPrice?.productId, "lowest-unit");
    add(comparison.bestDeal?.productId, "best-deal");
    return m;
  }, [comparison]);

  const all: Row[] = useMemo(
    () =>
      results.flatMap((r) =>
        r.products.map((product) => ({ product, provider: info.get(r.provider)!, cached: r.source === "cache" })),
      ),
    [results, info],
  );

  const rows = useMemo(() => {
    let list = all.filter((r) => (selectedProvider ? r.provider.id === selectedProvider : true));
    const hiddenCount = list.filter((r) => !r.product.relevant).length;
    if (!showAll) list = list.filter((r) => r.product.relevant);
    const byUnit = (r: Row) => {
      const p = r.product;
      if (p.unitPrice === null || !p.unit) return Number.POSITIVE_INFINITY;
      // Compare weight prices in oz so lb- and oz-priced items sort together.
      return p.unit === "lb" ? (unitPriceIn("oz", p.unitPrice, "lb") ?? Infinity) : p.unitPrice;
    };
    // Unit prices only compare within a dimension: the most common one goes first.
    const dimOf = (r: Row) => (r.product.unit === "lb" ? "oz" : (r.product.unit ?? "none"));
    const freq = new Map<string, number>();
    for (const r of list) freq.set(dimOf(r), (freq.get(dimOf(r)) ?? 0) + 1);
    const rank = (r: Row) => (dimOf(r) === "none" ? -1 : (freq.get(dimOf(r)) ?? 0));
    const sorted = [...list].sort((a, b) => {
      if (sort === "price") return (a.product.price ?? Infinity) - (b.product.price ?? Infinity);
      if (sort === "store") return providers.indexOf(a.provider) - providers.indexOf(b.provider);
      return dimOf(a) === dimOf(b) ? byUnit(a) - byUnit(b) : rank(b) - rank(a);
    });
    return { list: sorted, hiddenCount };
  }, [all, selectedProvider, showAll, sort, providers]);

  const counts = useMemo(() => {
    const c = new Map<string, number>();
    for (const r of all) if (showAll || r.product.relevant) c.set(r.provider.id, (c.get(r.provider.id) ?? 0) + 1);
    return c;
  }, [all, showAll]);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
          <Chip active={!selectedProvider} onClick={() => onSelectProvider(null)}>
            All stores
          </Chip>
          {providers
            .filter((p) => (counts.get(p.id) ?? 0) > 0)
            .map((p) => (
              <Chip key={p.id} active={selectedProvider === p.id} onClick={() => onSelectProvider(selectedProvider === p.id ? null : p.id)}>
                <span className="size-2 rounded-full" style={{ backgroundColor: p.brandColor }} />
                {p.name}
                <span className="text-neutral-400">{counts.get(p.id)}</span>
              </Chip>
            ))}
        </div>
        <div className="flex items-center gap-3">
          <label className="flex items-center gap-2 text-sm text-neutral-600">
            <input type="checkbox" checked={showAll} onChange={(e) => setShowAll(e.target.checked)} className="size-4 accent-neutral-900" />
            Show less relevant
          </label>
          <Select value={sort} onValueChange={(v) => setSort(v as Sort)}>
            <SelectTrigger className="h-9 w-44 rounded-lg" aria-label="Sort products">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="unit">Sort: Unit price</SelectItem>
              <SelectItem value="price">Sort: Price</SelectItem>
              <SelectItem value="store">Sort: Store</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {rows.list.length === 0 && !loading ? (
        <p className="rounded-2xl border border-dashed border-neutral-200 p-8 text-center text-neutral-500">
          {all.length === 0
            ? "No products retrieved yet."
            : `No closely matching products${rows.hiddenCount ? `, ${rows.hiddenCount} less relevant hidden` : ""}.`}
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {rows.list.map((r) => (
            <ProductCard
              key={`${r.provider.id}-${r.product.id}`}
              product={r.product}
              providerId={r.provider.id}
              providerName={r.provider.name}
              brandColor={r.provider.brandColor}
              highlights={highlightMap.get(r.product.id) ?? []}
              cached={r.cached}
            />
          ))}
          {loading &&
            Array.from({ length: rows.list.length ? 2 : 4 }).map((_, i) => (
              <div key={`sk-${i}`} className="flex flex-col gap-3 rounded-2xl border border-neutral-200 p-4">
                <Skeleton className="aspect-[4/3] w-full rounded-xl" />
                <Skeleton className="h-4 w-3/4" />
                <Skeleton className="h-4 w-1/2" />
                <Skeleton className="h-6 w-1/3" />
              </div>
            ))}
        </div>
      )}
      {!showAll && rows.hiddenCount > 0 && rows.list.length > 0 && (
        <p className="text-sm text-neutral-500">{rows.hiddenCount} less relevant products hidden.</p>
      )}
    </div>
  );
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm transition-colors",
        active ? "border-neutral-950 bg-neutral-950 text-white" : "border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-100",
      )}
    >
      {children}
    </button>
  );
}
