import { useQuery } from "@tanstack/react-query";
import { getAdSetsByAccount } from "@/lib/facebook-api/adsets";
import type { AdSetQueryParams } from "@/lib/facebook-api/adsets";
import { STALE_TIMES } from "@/lib/queryKeys";

export function useAdSets(accountId: string | undefined, params: AdSetQueryParams = {}) {
  const stableKey = JSON.stringify(params);
  return useQuery({
    queryKey: ["adsets", accountId, stableKey],
    queryFn: () => getAdSetsByAccount(accountId!, params),
    enabled: !!accountId,
    staleTime: STALE_TIMES.STANDARD,
  });
}
