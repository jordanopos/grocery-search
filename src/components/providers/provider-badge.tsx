import { cn } from "@/lib/utils";

const MONOGRAMS: Record<string, string> = {
  walmart: "W",
  kroger: "K",
  aldi: "A",
  target: "T",
  doordash: "D",
  instacart: "I",
};

/** A colored monogram tile in the provider's brand color. */
export function ProviderMark({
  id,
  color,
  className,
}: {
  id: string;
  color: string;
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={cn(
        "inline-flex size-7 shrink-0 items-center justify-center rounded-lg text-[13px] font-semibold text-white",
        className,
      )}
      style={{ backgroundColor: color }}
    >
      {MONOGRAMS[id] ?? id.slice(0, 1).toUpperCase()}
    </span>
  );
}
