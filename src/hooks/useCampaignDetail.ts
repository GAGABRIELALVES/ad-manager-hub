import { useQuery } from "@tanstack/react-query";
import { getCampaignById } from "@/lib/facebook-api/campaigns";
import { STALE_TIMES } from "@/lib/queryKeys";

const FIELDS = [
  "name", "objective", "effective_status", "daily_budget",
  "lifetime_budget", "created_time", "start_time", "updated_time",
  "stop_time", "special_ad_categories", "bid_strategy", "spend_cap", "buying_type",
];

export function useCampaignDetail(campaignId: string | undefined) {
  return useQuery({
    queryKey: ["campaign", campaignId],
    queryFn: () => getCampaignById(campaignId!, { fields: FIELDS }),
    enabled: !!campaignId,
    staleTime: STALE_TIMES.STANDARD,
  });
}
