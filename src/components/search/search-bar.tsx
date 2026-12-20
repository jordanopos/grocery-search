"use client";

import { Loader2, MapPin, Search } from "lucide-react";
import { forwardRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export const SUGGESTIONS = ["Chobani Greek Yogurt", "Ground beef 93/7", "Eggs", "Chicken breast", "Milk"];

interface SearchBarProps {
  defaultQuery?: string;
  zipCode: string;
  onZipCodeChange: (zip: string) => void;
  onSearch: (query: string, zipCode: string) => void;
  isSearching: boolean;
}

/** Product search input, ZIP code selector and Search button. */
export const SearchBar = forwardRef<HTMLInputElement, SearchBarProps>(function SearchBar(
  { defaultQuery = "", zipCode, onZipCodeChange, onSearch, isSearching },
  zipRef,
) {
  const [query, setQuery] = useState(defaultQuery);
  const [touched, setTouched] = useState(false);
  const zipValid = /^\d{5}$/.test(zipCode);
  const queryValid = query.trim().length >= 2;

  const submit = (e?: FormEvent) => {
    e?.preventDefault();
    setTouched(true);
    if (!queryValid || !zipValid || isSearching) return;
    onSearch(query.trim(), zipCode);
  };

  return (
    <form onSubmit={submit} className="rounded-2xl border border-neutral-200 bg-white p-3 shadow-xs sm:p-4" role="search">
      <div className="flex flex-col gap-3 md:flex-row">
        <label className="relative flex-1">
          <span className="sr-only">Product name</span>
          <Search className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-neutral-400" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search a product, e.g. Chobani Greek Yogurt"
            className="h-12 rounded-xl border-neutral-200 pl-12 text-base md:text-base"
            maxLength={100}
            aria-invalid={touched && !queryValid}
            autoFocus
          />
        </label>
        <div className="flex gap-3">
          <label className="relative w-full md:w-36">
            <span className="sr-only">ZIP code</span>
            <MapPin className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-neutral-400" />
            <Input
              ref={zipRef}
              value={zipCode}
              onChange={(e) => onZipCodeChange(e.target.value.replace(/\D/g, "").slice(0, 5))}
              inputMode="numeric"
              placeholder="ZIP"
              className="h-12 rounded-xl border-neutral-200 pl-9 text-base tabular-nums md:text-base"
              aria-invalid={!zipValid}
              aria-label="ZIP code"
            />
          </label>
          <Button type="submit" disabled={isSearching} className="h-12 rounded-xl bg-neutral-950 px-6 text-base text-white hover:bg-neutral-800">
            {isSearching ? <Loader2 className="size-4 animate-spin" /> : <Search className="size-4" />}
            {isSearching ? "Searching" : "Search"}
          </Button>
        </div>
      </div>
      {touched && (!queryValid || !zipValid) && (
        <p className="mt-2 px-1 text-sm text-red-600">
          {!queryValid ? "Enter at least 2 characters." : "ZIP code must be 5 digits."}
        </p>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-2 px-1">
        <span className="text-sm text-neutral-500">Try:</span>
        {SUGGESTIONS.map((s) => (
          <button
            key={s}
            type="button"
            disabled={isSearching}
            onClick={() => {
              setQuery(s);
              if (zipValid) onSearch(s, zipCode);
            }}
            className="rounded-full border border-neutral-200 px-3 py-1 text-sm text-neutral-700 transition-colors hover:bg-neutral-100 disabled:opacity-50"
          >
            {s}
          </button>
        ))}
      </div>
    </form>
  );
});
