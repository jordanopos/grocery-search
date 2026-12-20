"use client";

import { AlertTriangle, CheckCircle2, Circle, Database, Loader2, MinusCircle, ShieldAlert } from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { formatDuration, formatPrice, formatRelativeTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { ProviderInfo, ProviderResult } from "@/types/provider";
import { ProviderMark } from "./provider-badge";

const BLOCK_CODES = new Set(["blocked", "robots_disallowed", "browser_required", "not_configured"]);

export function statusText(r: ProviderResult | undefined): string {
  if (!r) return "Not searched";
  switch (r.status) {
    case "pending":
    case "running":
      return "Searching…";
    case "success":
      return `Found ${r.products.length} product${r.products.length === 1 ? "" : "s"}`;
    case "empty":
      return "No matching products";
    case "error":
      return r.errorCode === "robots_disallowed"
        ? "Not permitted (robots.txt)"
        : r.errorCode === "blocked"
          ? "Blocked by site"
          : r.errorCode === "not_configured"
            ? "Not configured"
            : r.errorCode === "browser_required"
              ? "Needs browser rendering"
              : "Failed to retrieve results";
  }
}

function StatusIcon({ r }: { r: ProviderResult | undefined }) {
  if (!r) return <Circle className="size-4 text-neutral-300" />;
  if (r.status === "pending" || r.status === "running") return <Loader2 className="size-4 animate-spin text-neutral-500" />;
  if (r.status === "success") return <CheckCircle2 className="size-4 text-emerald-600" />;
  if (r.status === "empty") return <MinusCircle className="size-4 text-neutral-400" />;
  if (r.errorCode && BLOCK_CODES.has(r.errorCode)) return <ShieldAlert className="size-4 text-amber-600" />;
  return <AlertTriangle className="size-4 text-red-600" />;
}

function dotColor(r: ProviderResult | undefined) {
  if (!r || r.status === "pending" || r.status === "running") return "bg-neutral-300";
  if (r.status === "success") return "bg-emerald-500";
  if (r.status === "empty") return "bg-neutral-400";
  return r.errorCode && BLOCK_CODES.has(r.errorCode) ? "bg-amber-500" : "bg-red-500";
}

/**
 * Per-provider progress table: status, product count, lowest price, how the
 * data was retrieved, and whether it is live or cached. On small screens the
 * rows become stacked cards.
 */
export function ProviderStatusTable({
  providers,
  results,
  selected,
  onSelect,
  faded = false,
}: {
  providers: ProviderInfo[];
  results: ProviderResult[] | null;
  selected: string | null;
  onSelect: (id: string | null) => void;
  faded?: boolean;
}) {
  const byId = new Map(results?.map((r) => [r.provider, r]));

  return (
    <div className={cn("overflow-hidden rounded-2xl border border-neutral-200 bg-white", faded && "pointer-events-none opacity-40 blur-[1.5px] select-none")}>
      <table className="w-full text-left text-[15px]">
        <thead className="hidden border-b border-neutral-200 bg-neutral-50/60 text-sm text-neutral-500 md:table-header-group">
          <tr>
            <th className="px-5 py-3 font-normal">Store</th>
            <th className="px-3 py-3 font-normal">Status</th>
            <th className="px-3 py-3 font-normal">Products</th>
            <th className="px-3 py-3 font-normal">Lowest price</th>
            <th className="px-3 py-3 font-normal">Method</th>
            <th className="px-5 py-3 font-normal">Retrieved</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-neutral-100">
          {providers.map((p) => {
            const r = byId.get(p.id);
            const prices = r?.products.filter((x) => x.relevant && x.price !== null).map((x) => x.price!) ?? [];
            const lowest = prices.length ? Math.min(...prices) : null;
            const isSelected = selected === p.id;
            const clickable = !!r && r.products.length > 0;
            return (
              <tr
                key={p.id}
                onClick={() => clickable && onSelect(isSelected ? null : p.id)}
                className={cn(
                  "flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 md:table-row md:p-0",
                  clickable && "cursor-pointer hover:bg-neutral-50",
                  isSelected && "bg-neutral-50",
                )}
                aria-selected={isSelected}
              >
                <td className="flex min-w-0 basis-full items-center gap-3 md:table-cell md:basis-auto md:px-5 md:py-3.5">
                  <span className="flex items-center gap-3">
                    <span className={cn("size-2 shrink-0 rounded-full", dotColor(r))} />
                    <ProviderMark id={p.id} color={p.brandColor} />
                    <span className="font-medium">{p.name}</span>
                  </span>
                </td>
                <td className="md:px-3 md:py-3.5">
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <span className="inline-flex items-center gap-1.5 text-neutral-700 [&>svg]:shrink-0">
                        <StatusIcon r={r} />
                        {statusText(r)}
                      </span>
                    </TooltipTrigger>
                    {(r?.error || p.notes) && (
                      <TooltipContent className="max-w-sm text-left leading-relaxed">{r?.error ?? p.notes}</TooltipContent>
                    )}
                  </Tooltip>
                </td>
                <td className="hidden text-neutral-700 tabular-nums md:table-cell md:px-3 md:py-3.5">
                  {r?.status === "success" ? r.products.length : "—"}
                </td>
                <td className={cn("font-medium tabular-nums md:table-cell md:px-3 md:py-3.5", lowest === null && "hidden")}>
                  <span className="font-normal text-neutral-500 md:hidden">· from </span>
                  {formatPrice(lowest)}
                </td>
                <td className="hidden text-sm text-neutral-500 md:table-cell md:px-3 md:py-3.5">
                  {r?.fetchMethod ? r.fetchMethod.toUpperCase() : r?.status === "error" ? "Failed" : p.strategy.toUpperCase()}
                  {r?.durationMs ? ` · ${formatDuration(r.durationMs)}` : ""}
                </td>
                <td className="hidden text-sm text-neutral-500 md:table-cell md:px-5 md:py-3.5">
                  {r?.source === "cache" ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2 py-0.5 text-xs font-medium text-sky-700">
                      <Database className="size-3" /> Cached · {formatRelativeTime(r.retrievedAt)}
                    </span>
                  ) : r?.source === "live" ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700">
                      Live · {formatRelativeTime(r.retrievedAt)}
                    </span>
                  ) : (
                    "—"
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
