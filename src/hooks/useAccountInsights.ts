import { useQueries, useQuery } from "@tanstack/react-query";
import { getAccountInsights } from "@/lib/facebook-api/insights";
import type { InsightsParams } from "@/lib/facebook-api/insights";
import { STALE_TIMES } from "@/lib/queryKeys";

export function useAccountInsights(
  accountId: string | undefined,
  params: InsightsParams = {}
) {
  const stableKey = JSON.stringify(params);

  return useQuery({
    queryKey: ["account-insights", accountId, stableKey],
    queryFn: () => getAccountInsights(accountId!, params),
    enabled: !!accountId,
    staleTime: STALE_TIMES.REALTIME,
  });
}

/**
 * Fetches account-level insights for multiple accounts in parallel.
 * Returns concatenated `data` rows (no automatic aggregation — caller decides).
 */
export function useMultiAccountInsights(
  accountIds: string[],
  params: InsightsParams = {}
) {
  const stableKey = JSON.stringify(params);

  const queries = useQueries({
    queries: accountIds.map((id) => ({
      queryKey: ["account-insights", id, stableKey],
      queryFn: () => getAccountInsights(id, params),
      enabled: accountIds.length > 0,
      staleTime: STALE_TIMES.REALTIME,
    })),
  });

  const isLoading = queries.some((q) => q.isLoading);
  const error = queries.find((q) => q.error)?.error as Error | undefined;
  const rows = queries.flatMap((q) => (q.data as any)?.data || []);

  return { rows, isLoading, error, queries };
}
