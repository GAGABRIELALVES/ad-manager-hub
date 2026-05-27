import { useQuery } from "@tanstack/react-query";
import { getAccountActivities } from "@/lib/facebook-api/activities";
import { STALE_TIMES } from "@/lib/queryKeys";

export function useActivities(
  accountId: string | undefined,
  params: { limit?: number; after?: string; since?: string; until?: string; category?: string } = {}
) {
  return useQuery({
    queryKey: ["activities", accountId, params],
    queryFn: () => getAccountActivities(accountId!, params),
    enabled: !!accountId,
    staleTime: STALE_TIMES.STANDARD,
  });
}
