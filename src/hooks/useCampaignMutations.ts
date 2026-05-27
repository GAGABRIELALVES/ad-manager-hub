import { useMutation, useQueryClient } from "@tanstack/react-query";
import { createCampaign, updateCampaign, deleteObject } from "@/lib/facebook-api/mutations";
import type { CreateCampaignData, UpdateCampaignData } from "@/lib/facebook-api/mutations";
import { useToast } from "@/hooks/use-toast";

export function useCreateCampaign() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: ({ actId, data }: { actId: string; data: CreateCampaignData }) =>
      createCampaign(actId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["campaigns"] });
      toast({ title: "Campanha criada", description: "A campanha foi criada com status PAUSADA." });
    },
    onError: (err: Error) => {
      toast({ title: "Erro ao criar campanha", description: err.message, variant: "destructive" });
    },
  });
}

export function useUpdateCampaign() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: ({ campaignId, data }: { campaignId: string; data: UpdateCampaignData }) =>
      updateCampaign(campaignId, data),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ["campaign", variables.campaignId] });
      queryClient.invalidateQueries({ queryKey: ["campaigns"] });
      toast({ title: "Campanha atualizada" });
    },
    onError: (err: Error) => {
      toast({ title: "Erro ao atualizar campanha", description: err.message, variant: "destructive" });
    },
  });
}

export function useDeleteObject() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: (objectId: string) => deleteObject(objectId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["campaigns"] });
      queryClient.invalidateQueries({ queryKey: ["adsets"] });
      queryClient.invalidateQueries({ queryKey: ["ads"] });
      toast({ title: "Objeto arquivado" });
    },
    onError: (err: Error) => {
      toast({ title: "Erro ao arquivar", description: err.message, variant: "destructive" });
    },
  });
}
