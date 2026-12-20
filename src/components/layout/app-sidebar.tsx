"use client";

import { BookOpen, ChevronRight, MapPin, Scale, ShoppingBasket, Store } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const NAV = [
  { href: "#compare", label: "Compare prices", icon: Scale },
  { href: "#providers", label: "Stores", icon: Store },
];
const SECONDARY = [{ href: "#how-it-works", label: "How it works", icon: BookOpen }];

export function AppSidebar({
  zipCode,
  aiLabel,
  onChangeZip,
  onNavigate,
  className,
}: {
  zipCode: string;
  aiLabel: string | null;
  onChangeZip: () => void;
  onNavigate?: () => void;
  className?: string;
}) {
  return (
    <aside className={cn("flex h-full w-64 flex-col bg-white", className)}>
      <div className="flex h-16 items-center gap-2.5 px-5">
        <span className="flex size-9 items-center justify-center rounded-xl bg-neutral-950 text-white">
          <ShoppingBasket className="size-5" strokeWidth={1.75} />
        </span>
        <span className="text-[15px] font-semibold tracking-tight">Grocery Compare</span>
      </div>

      <nav className="mt-3 flex flex-col gap-1 px-3">
        {NAV.map((item, i) => (
          <a
            key={item.href}
            href={item.href}
            onClick={onNavigate}
            className={cn(
              "flex items-center gap-3 rounded-lg px-3 py-2 text-[15px] text-neutral-800 transition-colors hover:bg-neutral-100",
              i === 0 && "bg-neutral-100 font-medium text-neutral-950",
            )}
          >
            <item.icon className="size-[18px]" strokeWidth={1.75} />
            {item.label}
          </a>
        ))}
      </nav>

      <div className="mx-3 my-4 border-t border-neutral-200" />

      <nav className="flex flex-col gap-1 px-3">
        {SECONDARY.map((item) => (
          <a
            key={item.href}
            href={item.href}
            onClick={onNavigate}
            className="flex items-center gap-3 rounded-lg px-3 py-2 text-[15px] text-neutral-800 transition-colors hover:bg-neutral-100"
          >
            <item.icon className="size-[18px]" strokeWidth={1.75} />
            {item.label}
          </a>
        ))}
      </nav>

      <div className="mt-auto flex flex-col gap-3 p-3">
        <div className="rounded-xl border border-neutral-200 p-4 shadow-xs">
          <p className="text-[15px] font-medium">Shopping near</p>
          <p className="mt-1 flex items-center gap-1.5 text-sm text-neutral-500">
            <MapPin className="size-3.5" /> ZIP code {zipCode}
          </p>
          <Button variant="secondary" className="mt-3 h-9 w-full rounded-lg text-[15px]" onClick={onChangeZip}>
            Change ZIP code
          </Button>
        </div>
        <a
          href="#how-it-works"
          onClick={onNavigate}
          className="flex items-center justify-between rounded-xl border border-neutral-200 px-4 py-3 shadow-xs hover:bg-neutral-50"
        >
          <span>
            <span className="block text-xs text-neutral-500">Product extraction</span>
            <span className="block text-sm font-medium">{aiLabel ?? "Checking…"}</span>
          </span>
          <ChevronRight className="size-4 text-neutral-500" />
        </a>
      </div>
    </aside>
  );
}
