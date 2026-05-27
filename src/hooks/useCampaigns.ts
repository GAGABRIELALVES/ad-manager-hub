import { useQuery } from "@tanstack/react-query";
import { getCampaignsByAccount } from "@/lib/facebook-api/campaigns";
import type { CampaignQueryParams } from "@/lib/facebook-api/campaigns";
import { STALE_TIMES } from "@/lib/queryKeys";

export function useCampaigns(
  accountId: string | undefined,
  params: CampaignQueryParams = {}
) {
  const stableKey = JSON.stringify(params);

  return useQuery({
    queryKey: ["campaigns", accountId, stableKey],
    queryFn: () => getCampaignsByAccount(accountId!, params),
    enabled: !!accountId,
    staleTime: STALE_TIMES.STANDARD,
  });
}
