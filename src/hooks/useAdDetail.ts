import { useQuery } from "@tanstack/react-query";
import { getAdById } from "@/lib/facebook-api/ads";
import { STALE_TIMES } from "@/lib/queryKeys";

const FIELDS = [
  "name", "adset_id", "campaign_id", "effective_status",
  "creative", "created_time", "updated_time",
];

export function useAdDetail(adId: string | undefined) {
  return useQuery({
    queryKey: ["ad", adId],
    queryFn: () => getAdById(adId!, { fields: FIELDS }),
    enabled: !!adId,
    staleTime: STALE_TIMES.STANDARD,
  });
}
