import { useMutation, useQueryClient } from "@tanstack/react-query";
import { createAdSet, updateAdSet } from "@/lib/facebook-api/mutations";
import type { CreateAdSetData, UpdateAdSetData } from "@/lib/facebook-api/mutations";
import { useToast } from "@/hooks/use-toast";

export function useCreateAdSet() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: ({ actId, data }: { actId: string; data: CreateAdSetData }) =>
      createAdSet(actId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["adsets"] });
      toast({ title: "Ad Set criado", description: "O Ad Set foi criado com status PAUSADO." });
    },
    onError: (err: Error) => {
      toast({ title: "Erro ao criar Ad Set", description: err.message, variant: "destructive" });
    },
  });
}

export function useUpdateAdSet() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: ({ adsetId, data }: { adsetId: string; data: UpdateAdSetData }) =>
      updateAdSet(adsetId, data),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ["adset", variables.adsetId] });
      queryClient.invalidateQueries({ queryKey: ["adsets"] });
      toast({ title: "Ad Set atualizado" });
    },
    onError: (err: Error) => {
      toast({ title: "Erro ao atualizar Ad Set", description: err.message, variant: "destructive" });
    },
  });
}
