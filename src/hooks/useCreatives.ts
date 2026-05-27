import { useQuery } from "@tanstack/react-query";
import { getCreativesByAccount } from "@/lib/facebook-api/creatives";
import type { CreativeQueryParams } from "@/lib/facebook-api/creatives";
import { STALE_TIMES } from "@/lib/queryKeys";

export function useCreatives(accountId: string | undefined, params: CreativeQueryParams = {}) {
  const stableKey = JSON.stringify(params);
  return useQuery({
    queryKey: ["creatives", accountId, stableKey],
    queryFn: () => getCreativesByAccount(accountId!, params),
    enabled: !!accountId,
    staleTime: STALE_TIMES.STANDARD,
  });
}
