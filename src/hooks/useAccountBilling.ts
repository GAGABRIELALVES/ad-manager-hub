import { useQuery } from "@tanstack/react-query";
import { getAccountBilling } from "@/lib/facebook-api/accounts";

export function useAccountBilling(accountId: string | undefined) {
  return useQuery({
    queryKey: ["account-billing", accountId],
    queryFn: () => getAccountBilling(accountId!),
    enabled: !!accountId,
    staleTime: 5 * 60 * 1000,
  });
}
