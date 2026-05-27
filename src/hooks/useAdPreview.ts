import { useQuery } from "@tanstack/react-query";
import { getAdPreview } from "@/lib/facebook-api/ads";
import type { AdFormat } from "@/lib/facebook-api/ads";
import { STALE_TIMES } from "@/lib/queryKeys";

export function useAdPreview(adId: string | undefined, adFormat: AdFormat) {
  return useQuery({
    queryKey: ["ad-preview", adId, adFormat],
    queryFn: () => getAdPreview(adId!, adFormat),
    enabled: !!adId,
    staleTime: STALE_TIMES.STATIC,
  });
}
