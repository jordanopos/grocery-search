import { BadgeDollarSign, Check, Info, Scale, Tag, Trophy } from "lucide-react";
import { formatPrice, formatUnitPrice } from "@/lib/format";
import type { ProviderInfo } from "@/types/provider";
import type { ComparisonSummary, Highlight } from "@/types/search";

const CARDS: {
  key: keyof Pick<ComparisonSummary, "cheapestOverall" | "cheapestUnitPrice" | "cheapestEquivalent" | "bestDeal">;
  title: string;
  icon: typeof Tag;
  empty: string;
}[] = [
  { key: "cheapestOverall", title: "Lowest price", icon: Tag, empty: "No priced products yet." },
  { key: "cheapestUnitPrice", title: "Lowest unit price", icon: Scale, empty: "Not enough size information to compute unit prices." },
  { key: "cheapestEquivalent", title: "Cheapest equivalent", icon: BadgeDollarSign, empty: "No equivalent product found at two or more stores." },
  { key: "bestDeal", title: "Best comparable deal", icon: Trophy, empty: "No winner: products are not comparable across stores." },
];

/** Highlight cards styled like the reference's outlined-icon feature cards. */
export function ComparisonSummaryCards({
  comparison,
  providers,
}: {
  comparison: ComparisonSummary;
  providers: ProviderInfo[];
}) {
  const nameOf = (id: string) => providers.find((p) => p.id === id)?.name ?? id;
  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {CARDS.map((c) => {
          const h: Highlight | null = comparison[c.key];
          return (
            <div key={c.key} className="flex flex-col gap-3 rounded-2xl border border-neutral-200 bg-white p-5">
              <div className="flex items-center gap-3">
                <span className="flex size-10 items-center justify-center rounded-xl border-[1.5px] border-pink-500 text-pink-600">
                  <c.icon className="size-5" strokeWidth={1.75} />
                </span>
                <h3 className="text-[17px] font-medium">{c.title}</h3>
              </div>
              {h ? (
                <>
                  <div>
                    <p className="text-2xl font-semibold tabular-nums">
                      {c.key === "cheapestOverall" ? formatPrice(h.price) : formatUnitPrice(h.unitPrice, h.unit)}
                    </p>
                    <p className="text-sm text-neutral-500">
                      at <span className="font-medium text-neutral-800">{nameOf(h.provider)}</span>
                      {c.key === "cheapestOverall" ? ` · ${formatUnitPrice(h.unitPrice, h.unit)}` : ` · ${formatPrice(h.price)}`}
                    </p>
                  </div>
                  <p className="line-clamp-2 text-sm text-neutral-800" title={h.productName}>
                    {h.productName}
                  </p>
                  <p className="flex gap-1.5 text-sm text-neutral-500">
                    <Check className="mt-0.5 size-3.5 shrink-0 text-pink-500" />
                    {h.note}
                  </p>
                </>
              ) : (
                <p className="text-sm text-neutral-500">{c.empty}</p>
              )}
            </div>
          );
        })}
      </div>
      {comparison.notes.length > 0 && (
        <div className="flex gap-2 rounded-xl bg-sky-50 px-4 py-3 text-sm text-sky-900">
          <Info className="mt-0.5 size-4 shrink-0 text-sky-600" />
          <div>{comparison.notes.map((n) => <p key={n}>{n}</p>)}</div>
        </div>
      )}
    </div>
  );
}
