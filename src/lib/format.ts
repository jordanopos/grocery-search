import type { Unit } from "@/types/product";

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

export function formatPrice(price: number | null | undefined): string {
  return price === null || price === undefined ? "—" : usd.format(price);
}

/** "$0.22/oz", "$5.47/lb", "$0.31/ea". Sub-dollar unit prices keep 3 decimals. */
export function formatUnitPrice(unitPrice: number | null | undefined, unit: Unit | null | undefined): string {
  if (unitPrice === null || unitPrice === undefined || !unit) return "—";
  const value =
    unitPrice < 1
      ? `$${unitPrice.toFixed(3)}`
      : usd.format(unitPrice);
  return `${value}/${unit === "count" ? "ea" : unit}`;
}

export function formatRelativeTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const secs = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
  if (secs < 10) return "just now";
  if (secs < 60) return `${secs}s ago`;
  const mins = Math.round(secs / 60);
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  return new Date(iso).toLocaleDateString();
}

export function formatDuration(ms: number | null | undefined): string {
  if (ms === null || ms === undefined) return "—";
  return ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(1)} s`;
}
