import "server-only";
import type { ProviderId, ProviderInfo } from "@/types/provider";
import { AldiAdapter } from "./aldi.adapter";
import { DoorDashAdapter } from "./doordash.adapter";
import { InstacartAdapter } from "./instacart.adapter";
import { KrogerAdapter } from "./kroger.adapter";
import type { ProviderAdapter } from "./provider.interface";
import { TargetAdapter } from "./target.adapter";
import { WalmartAdapter } from "./walmart.adapter";

/** Register new providers here. Order is the display order in the UI. */
const adapters: ProviderAdapter[] = [
  new WalmartAdapter(),
  new KrogerAdapter(),
  new AldiAdapter(),
  new TargetAdapter(),
  new DoorDashAdapter(),
  new InstacartAdapter(),
];

const byId = new Map(adapters.map((a) => [a.config.id, a]));

export function getProviders(): ProviderAdapter[] {
  return adapters;
}

export function getProvider(id: ProviderId): ProviderAdapter | undefined {
  return byId.get(id);
}

export function describeProviders(exampleQuery = "Chobani Greek Yogurt", zip = "53211"): ProviderInfo[] {
  return adapters.map((a) => ({
    id: a.config.id,
    name: a.config.name,
    brandColor: a.config.brandColor,
    searchUrlExample: a.buildSearchUrl(exampleQuery, zip),
    strategy: a.config.strategy,
    supportsZipCode: a.config.supportsZipCode,
    enabled: a.isEnabled(),
    notes: a.config.notes,
  }));
}
