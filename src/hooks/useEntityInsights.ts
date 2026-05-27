import { useQuery } from "@tanstack/react-query";
import { getCampaignInsights, getAdSetInsights, getAdInsights } from "@/lib/facebook-api/insights";
import type { InsightsParams } from "@/lib/facebook-api/insights";
import { STALE_TIMES } from "@/lib/queryKeys";

type EntityType = "campaign" | "adset" | "ad";

const fetcherMap: Record<EntityType, (id: string, params: InsightsParams) => Promise<any>> = {
  campaign: getCampaignInsights,
  adset: getAdSetInsights,
  ad: getAdInsights,
};

export function useEntityInsights(
  entityId: string | undefined,
  entityType: EntityType,
  params: InsightsParams = {}
) {
  const stableKey = JSON.stringify(params);
  return useQuery({
    queryKey: ["insights", entityId, entityType, stableKey],
    queryFn: () => fetcherMap[entityType](entityId!, params),
    enabled: !!entityId,
    staleTime: STALE_TIMES.REALTIME,
  });
}
