"use client";

import { ExternalLink, Info, Loader2, Menu, PanelLeft, Plus, ShieldCheck } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { AppSidebar } from "@/components/layout/app-sidebar";
import { ComparisonSummaryCards } from "@/components/comparison/comparison-summary";
import { ProductGrid } from "@/components/products/product-grid";
import { ProviderStatusTable } from "@/components/providers/provider-status";
import { SearchBar, SUGGESTIONS } from "@/components/search/search-bar";
import { useSearch } from "@/hooks/use-search";
import { cn } from "@/lib/utils";
import type { ProviderInfo } from "@/types/provider";
import type { ProvidersResponse } from "@/types/search";

export function Dashboard({ providers, defaultZip }: { providers: ProviderInfo[]; defaultZip: string }) {
  const { data, error, search, isSearching } = useSearch();
  const [zipInput, setZipCode] = useState<string | null>(null);
  const zipCode = zipInput ?? data?.zipCode ?? defaultZip;
  const [selected, setSelected] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState(false);
  const [mobileNav, setMobileNav] = useState(false);
  const [settings, setSettings] = useState<ProvidersResponse["settings"] | null>(null);
  const zipRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    fetch("/api/providers")
      .then((r) => r.json())
      .then((j: ProvidersResponse) => setSettings(j.settings))
      .catch(() => undefined);
  }, []);

  const runSearch = (q: string, zip: string) => {
    setSelected(null);
    void search(q, zip);
  };
  const focusZip = () => {
    setMobileNav(false);
    zipRef.current?.focus();
    zipRef.current?.select();
  };

  const aiLabel = settings
    ? settings.aiConfigured
      ? `AI: ${settings.aiProvider === "anthropic" ? "Claude" : "OpenAI"} · ready`
      : "AI: not configured"
    : null;
  const done = data?.providers.filter((p) => p.status !== "pending" && p.status !== "running").length ?? 0;
  const hasResults = !!data;

  const sidebar = (
    <AppSidebar zipCode={zipCode || defaultZip} aiLabel={aiLabel} onChangeZip={focusZip} onNavigate={() => setMobileNav(false)} />
  );

  return (
    <div className="flex min-h-dvh bg-white text-neutral-950">
      <div className={cn("sticky top-0 hidden h-dvh shrink-0 border-r border-neutral-200 lg:block", collapsed && "lg:hidden")}>
        {sidebar}
      </div>
      <Sheet open={mobileNav} onOpenChange={setMobileNav}>
        <SheetContent side="left" className="w-64 p-0">
          <SheetTitle className="sr-only">Navigation</SheetTitle>
          {sidebar}
        </SheetContent>
      </Sheet>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-neutral-200 bg-white/90 px-4 backdrop-blur sm:px-6">
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="icon" className="lg:hidden" onClick={() => setMobileNav(true)} aria-label="Open navigation">
              <Menu className="size-5" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="hidden lg:inline-flex"
              onClick={() => setCollapsed((c) => !c)}
              aria-label={collapsed ? "Show sidebar" : "Hide sidebar"}
            >
              <PanelLeft className="size-5" strokeWidth={1.75} />
            </Button>
          </div>
          <div className="flex items-center gap-4">
            {isSearching && data && (
              <span className="hidden items-center gap-2 text-sm text-neutral-500 sm:flex">
                <Loader2 className="size-4 animate-spin" /> {done} of {data.providers.length} stores done
              </span>
            )}
            <a href="#providers" className="flex items-center gap-1.5 text-[15px] text-neutral-900 hover:underline">
              Store status <ExternalLink className="size-4" />
            </a>
          </div>
        </header>

        <main className="mx-auto flex w-full max-w-[1400px] flex-col gap-10 px-4 py-8 sm:px-8 lg:px-12 lg:py-12">
          <section id="compare" className="flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
            <div>
              <h1 className="text-[28px] font-medium tracking-tight">Compare prices</h1>
              <p className="mt-1 text-[16px] text-neutral-700">Search once and compare grocery prices across six stores.</p>
            </div>
            <div className="flex items-center gap-4 rounded-xl bg-sky-50 px-5 py-4 lg:max-w-md">
              <Info className="size-5 shrink-0 text-sky-700" />
              <p className="text-[15px] leading-snug text-neutral-900">
                <span className="font-medium">Only real retrieved listings.</span> Stores that block access show an error,
                never made-up prices.
              </p>
              <Button asChild className="shrink-0 rounded-lg bg-neutral-950 text-white hover:bg-neutral-800">
                <a href="#how-it-works">Details</a>
              </Button>
            </div>
          </section>

          <SearchBar
            ref={zipRef}
            zipCode={zipCode}
            onZipCodeChange={setZipCode}
            onSearch={runSearch}
            isSearching={isSearching}
          />

          {error && (
            <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
              {error}
            </p>
          )}

          <section id="providers" className="flex flex-col gap-3 scroll-mt-20">
            <div className="flex items-baseline justify-between">
              <h2 className="text-[17px] text-neutral-500">
                {hasResults ? (
                  <>
                    Results for <span className="font-medium text-neutral-950">“{data.searchQuery}”</span> near {data.zipCode}
                  </>
                ) : (
                  "Stores"
                )}
              </h2>
              {selected && (
                <button className="text-sm text-neutral-600 hover:underline" onClick={() => setSelected(null)}>
                  Clear store filter
                </button>
              )}
            </div>
            <div className="relative">
              <ProviderStatusTable
                providers={providers}
                results={data?.providers ?? null}
                selected={selected}
                onSelect={setSelected}
                faded={!hasResults && !isSearching}
              />
              {!hasResults && !isSearching && <EmptyStateCard onPick={(q) => runSearch(q, zipCode)} zipValid={/^\d{5}$/.test(zipCode)} />}
            </div>
          </section>

          {hasResults && (
            <>
              <div className="-mx-4 border-t border-neutral-200 sm:-mx-8 lg:-mx-12" />
              <section className="flex flex-col gap-3">
                <h2 className="text-[17px] text-neutral-500">Price comparison</h2>
                <ComparisonSummaryCards comparison={data.comparison} providers={providers} />
              </section>
              <section className="flex flex-col gap-3">
                <h2 className="text-[17px] text-neutral-500">Products</h2>
                <ProductGrid
                  providers={providers}
                  results={data.providers}
                  comparison={data.comparison}
                  selectedProvider={selected}
                  onSelectProvider={setSelected}
                  loading={isSearching}
                />
              </section>
            </>
          )}

          <HowItWorks providers={providers} settings={settings} />
        </main>
      </div>
    </div>
  );
}

function EmptyStateCard({ onPick, zipValid }: { onPick: (q: string) => void; zipValid: boolean }) {
  return (
    <div className="absolute inset-0 flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-2xl border border-neutral-200 bg-white px-6 py-8 text-center shadow-lg sm:px-10">
        <span className="mx-auto flex size-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-700">
          <Plus className="size-6" strokeWidth={1.75} />
        </span>
        <h3 className="mt-5 text-xl font-medium">Search your first product</h3>
        <p className="mt-2 text-[15px] text-neutral-500">Prices from each store appear here as soon as they are found.</p>
        <Button
          className="mt-6 h-11 w-full rounded-lg bg-neutral-950 text-base text-white hover:bg-neutral-800"
          disabled={!zipValid}
          onClick={() => onPick(SUGGESTIONS[0])}
        >
          <Plus className="size-4" /> Try “{SUGGESTIONS[0]}”
        </Button>
      </div>
    </div>
  );
}

function HowItWorks({ providers, settings }: { providers: ProviderInfo[]; settings: ProvidersResponse["settings"] | null }) {
  return (
    <section id="how-it-works" className="grid scroll-mt-20 grid-cols-1 gap-6 border-t border-neutral-200 pt-10 lg:grid-cols-[1fr_360px]">
      <div className="flex flex-col gap-3">
        <h2 className="text-[17px] text-neutral-500">How results are retrieved</h2>
        <div className="rounded-2xl border border-neutral-200 p-6">
          <div className="flex gap-4">
            <span className="flex size-12 shrink-0 items-center justify-center rounded-xl border-[1.5px] border-pink-500 text-pink-600">
              <ShieldCheck className="size-6" strokeWidth={1.75} />
            </span>
            <div>
              <h3 className="text-lg font-medium">Retrieved, extracted, verified</h3>
              <p className="mt-1 text-[15px] text-neutral-700">
                Each store&apos;s search page is requested over plain HTTP. Embedded product data is reduced to a few KB,
                read by an AI model into a strict schema, then every price, size and link is checked against the source.
                Unit prices are calculated in code.
              </p>
              <ul className="mt-4 flex flex-col gap-2 text-[15px]">
                {[
                  `robots.txt ${settings?.respectRobotsTxt === false ? "is ignored (RESPECT_ROBOTS_TXT=false)" : "is respected"}`,
                  "CAPTCHAs and bot checks are never bypassed: those stores show as blocked",
                  `Kroger official API ${settings?.krogerApiConfigured ? "is connected" : "is not configured (KROGER_CLIENT_ID)"}`,
                  `Results cached for ${settings ? Math.round(settings.cacheTtlSeconds / 60) : 60} minutes`,
                ].map((t) => (
                  <li key={t} className="flex gap-2">
                    <span className="text-pink-500">✓</span>
                    {t}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </div>
      <div className="flex flex-col gap-3">
        <h2 className="text-[17px] text-neutral-500">Store notes</h2>
        <div className="flex flex-col divide-y divide-neutral-100 rounded-2xl border border-neutral-200">
          {providers.map((p) => (
            <details key={p.id} className="group px-5 py-3">
              <summary className="flex cursor-pointer list-none items-center justify-between text-[15px] font-medium">
                {p.name}
                <span className="text-xs font-normal text-neutral-500 uppercase">{p.strategy}</span>
              </summary>
              <p className="mt-2 text-sm text-neutral-600">{p.notes}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
