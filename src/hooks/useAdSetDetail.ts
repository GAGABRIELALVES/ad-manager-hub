import { useQuery } from "@tanstack/react-query";
import { getAdSetById } from "@/lib/facebook-api/adsets";
import { STALE_TIMES } from "@/lib/queryKeys";

const FIELDS = [
  "name", "campaign_id", "effective_status", "optimization_goal",
  "billing_event", "daily_budget", "lifetime_budget", "targeting",
  "start_time", "end_time", "created_time",
];

export function useAdSetDetail(adsetId: string | undefined) {
  return useQuery({
    queryKey: ["adset", adsetId],
    queryFn: () => getAdSetById(adsetId!, { fields: FIELDS }),
    enabled: !!adsetId,
    staleTime: STALE_TIMES.STANDARD,
  });
}
