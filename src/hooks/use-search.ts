"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import type { SearchResponse } from "@/types/search";

const noopSubscribe = () => () => {};
const readUrlSearchId = () => new URL(window.location.href).searchParams.get("search");

/**
 * Starts a search and polls its progress so provider results appear as each
 * provider finishes. The search id is kept in the URL (?search=) so a reload
 * restores the results.
 */
export function useSearch() {
  const urlSearchId = useSyncExternalStore(noopSubscribe, readUrlSearchId, () => null);
  const [startedId, setStartedId] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);
  const [result, setResult] = useState<{ id: string; data: SearchResponse | null; error: string | null } | null>(null);

  const searchId = startedId ?? urlSearchId;

  useEffect(() => {
    if (!searchId) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let attempt = 0;
    let failures = 0;

    const tick = async () => {
      try {
        const res = await fetch(`/api/search/${searchId}`, { cache: "no-store" });
        const body = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(body.error ?? `Request failed (${res.status})`);
        if (cancelled) return;
        failures = 0;
        setResult({ id: searchId, data: body as SearchResponse, error: null });
        if ((body as SearchResponse).status === "completed") return;
      } catch (e) {
        if (cancelled) return;
        failures++;
        if (failures > 3) {
          const message = e instanceof Error ? e.message : "Could not load results.";
          setResult((prev) => ({ id: searchId, data: prev?.id === searchId ? prev.data : null, error: message }));
          return;
        }
      }
      attempt++;
      // Poll quickly at first, then back off.
      timer = setTimeout(tick, attempt < 20 ? 1000 : 2500);
    };
    void tick();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [searchId]);

  const search = useCallback(async (query: string, zipCode: string) => {
    setStarting(true);
    setStartError(null);
    try {
      const res = await fetch("/api/search", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ query, zipCode }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.issues?.[0]?.message ?? body.error ?? `Search failed (${res.status})`);
      const url = new URL(window.location.href);
      url.searchParams.set("search", body.searchId);
      window.history.replaceState(null, "", url);
      setStartedId(body.searchId);
    } catch (e) {
      setStartError(e instanceof Error ? e.message : "Search failed.");
    } finally {
      setStarting(false);
    }
  }, []);

  const current = result && result.id === searchId ? result : null;
  const data = current?.data ?? null;
  const error = startError ?? current?.error ?? null;
  const polling = !!searchId && !error && data?.status !== "completed";

  return {
    data,
    error,
    search,
    starting,
    isSearching: starting || polling,
  };
}
