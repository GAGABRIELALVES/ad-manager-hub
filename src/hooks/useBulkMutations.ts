import { useMutation, useQueryClient } from "@tanstack/react-query";
import { bulkUpdateStatus } from "@/lib/facebook-api/mutations";
import { useToast } from "@/hooks/use-toast";

export function useBulkUpdateStatus() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: ({ ids, status }: { ids: string[]; status: "ACTIVE" | "PAUSED" | "ARCHIVED" }) =>
      bulkUpdateStatus(ids, status),
    onMutate: async ({ ids, status }) => {
      // Cancel outgoing refetches
      await queryClient.cancelQueries({ queryKey: ["campaigns"] });
      await queryClient.cancelQueries({ queryKey: ["adsets"] });
      await queryClient.cancelQueries({ queryKey: ["ads"] });

      // Snapshot previous data for rollback
      const snapshots: Array<{ key: string[]; data: unknown }> = [];

      const updateCache = (baseKey: string) => {
        const queries = queryClient.getQueriesData({ queryKey: [baseKey] });
        for (const [key, data] of queries) {
          snapshots.push({ key: key as string[], data });
          if (data && typeof data === "object" && "data" in (data as any)) {
            queryClient.setQueryData(key, {
              ...(data as any),
              data: (data as any).data.map((item: any) =>
                ids.includes(item.id)
                  ? { ...item, effective_status: status, status }
                  : item
              ),
            });
          }
        }
      };

      updateCache("campaigns");
      updateCache("adsets");
      updateCache("ads");

      return { snapshots };
    },
    onError: (err: Error, _variables, context) => {
      // Rollback on error
      if (context?.snapshots) {
        for (const { key, data } of context.snapshots) {
          queryClient.setQueryData(key, data);
        }
      }
      toast({ title: "Erro na operação em massa", description: err.message, variant: "destructive" });
    },
    onSuccess: (results) => {
      const successCount = results.filter((r) => r.success).length;
      const failCount = results.length - successCount;
      toast({
        title: `${successCount} item(ns) atualizado(s)`,
        description: failCount > 0 ? `${failCount} falharam.` : undefined,
        variant: failCount > 0 ? "destructive" : "default",
      });
    },
    onSettled: () => {
      // Refetch to ensure server consistency
      queryClient.invalidateQueries({ queryKey: ["campaigns"] });
      queryClient.invalidateQueries({ queryKey: ["adsets"] });
      queryClient.invalidateQueries({ queryKey: ["ads"] });
    },
  });
}
