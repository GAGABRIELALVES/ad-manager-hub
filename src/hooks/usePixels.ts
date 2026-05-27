import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { listPixels, getPixelStats, listCustomConversions, createCustomConversion, deleteCustomConversion } from "@/lib/facebook-api/pixels";
import type { CreateCustomConversionData } from "@/lib/facebook-api/pixels";
import { useToast } from "@/hooks/use-toast";
import { STALE_TIMES } from "@/lib/queryKeys";

export function usePixels(accountId: string | undefined) {
  return useQuery({
    queryKey: ["pixels", accountId],
    queryFn: () => listPixels(accountId!),
    enabled: !!accountId,
    staleTime: STALE_TIMES.SLOW_CHANGING,
  });
}

export function usePixelStats(pixelId: string | undefined) {
  return useQuery({
    queryKey: ["pixel-stats", pixelId],
    queryFn: () => getPixelStats(pixelId!),
    enabled: !!pixelId,
    staleTime: STALE_TIMES.SLOW_CHANGING,
  });
}

export function useCustomConversions(accountId: string | undefined) {
  return useQuery({
    queryKey: ["custom-conversions", accountId],
    queryFn: () => listCustomConversions(accountId!),
    enabled: !!accountId,
    staleTime: STALE_TIMES.SLOW_CHANGING,
  });
}

export function useCreateCustomConversion() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: ({ actId, data }: { actId: string; data: CreateCustomConversionData }) =>
      createCustomConversion(actId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["custom-conversions"] });
      toast({ title: "Conversão customizada criada" });
    },
    onError: (err: Error) => {
      toast({ title: "Erro ao criar conversão", description: err.message, variant: "destructive" });
    },
  });
}

export function useDeleteCustomConversion() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: (conversionId: string) => deleteCustomConversion(conversionId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["custom-conversions"] });
      toast({ title: "Conversão excluída" });
    },
    onError: (err: Error) => {
      toast({ title: "Erro ao excluir", description: err.message, variant: "destructive" });
    },
  });
}
