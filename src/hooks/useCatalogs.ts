import { useQuery } from "@tanstack/react-query";
import { listCatalogs, getCatalogProducts } from "@/lib/facebook-api/catalogs";
import { STALE_TIMES } from "@/lib/queryKeys";

export function useCatalogs(accountId: string | undefined) {
  return useQuery({
    queryKey: ["catalogs", accountId],
    queryFn: () => listCatalogs(accountId!),
    enabled: !!accountId,
    staleTime: STALE_TIMES.SLOW_CHANGING,
  });
}

export function useCatalogProducts(catalogId: string | undefined, params: { limit?: number; after?: string } = {}) {
  const stableKey = JSON.stringify(params);
  return useQuery({
    queryKey: ["catalog-products", catalogId, stableKey],
    queryFn: () => getCatalogProducts(catalogId!, params),
    enabled: !!catalogId,
    staleTime: STALE_TIMES.SLOW_CHANGING,
  });
}
