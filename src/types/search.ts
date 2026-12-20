import type { ComparisonSummary } from "@/lib/comparison/compare";
import type { ProviderInfo, ProviderResult } from "./provider";

export type { ComparisonSummary, Highlight } from "@/lib/comparison/compare";

export interface SearchResponse {
  searchId: string;
  searchQuery: string;
  zipCode: string;
  status: "pending" | "running" | "completed";
  createdAt: string;
  completedAt: string | null;
  providers: ProviderResult[];
  comparison: ComparisonSummary;
}

export interface ProvidersResponse {
  providers: ProviderInfo[];
  settings: {
    defaultZipCode: string;
    aiProvider: string;
    aiConfigured: boolean;
    krogerApiConfigured: boolean;
    respectRobotsTxt: boolean;
    browserFallbackEnabled: boolean;
    cacheTtlSeconds: number;
  };
}
