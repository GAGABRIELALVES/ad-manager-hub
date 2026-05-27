import { useQuery } from "@tanstack/react-query";
import { getCreativeById } from "@/lib/facebook-api/creatives";
import { STALE_TIMES } from "@/lib/queryKeys";

export function useCreativeDetail(creativeId: string | undefined) {
  return useQuery({
    queryKey: ["creative", creativeId],
    queryFn: () => getCreativeById(creativeId!),
    enabled: !!creativeId,
    staleTime: STALE_TIMES.STANDARD,
  });
}
