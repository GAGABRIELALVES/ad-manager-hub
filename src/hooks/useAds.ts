import { useQuery } from "@tanstack/react-query";
import { getAdsByAccount } from "@/lib/facebook-api/ads";
import type { AdQueryParams } from "@/lib/facebook-api/ads";
import { STALE_TIMES } from "@/lib/queryKeys";

export function useAds(accountId: string | undefined, params: AdQueryParams = {}) {
  const stableKey = JSON.stringify(params);
  return useQuery({
    queryKey: ["ads", accountId, stableKey],
    queryFn: () => getAdsByAccount(accountId!, params),
    enabled: !!accountId,
    staleTime: STALE_TIMES.STANDARD,
  });
}
