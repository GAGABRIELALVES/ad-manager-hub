import { useMutation, useQueryClient } from "@tanstack/react-query";
import { createAd, updateAd, createAdCreative } from "@/lib/facebook-api/mutations";
import type { CreateAdData, UpdateAdData, CreateAdCreativeData } from "@/lib/facebook-api/mutations";
import { useToast } from "@/hooks/use-toast";

export function useCreateAd() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: ({ actId, data }: { actId: string; data: CreateAdData }) =>
      createAd(actId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["ads"] });
      toast({ title: "Anúncio criado", description: "O anúncio foi criado com status PAUSADO." });
    },
    onError: (err: Error) => {
      toast({ title: "Erro ao criar anúncio", description: err.message, variant: "destructive" });
    },
  });
}

export function useUpdateAd() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: ({ adId, data }: { adId: string; data: UpdateAdData }) =>
      updateAd(adId, data),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ["ad", variables.adId] });
      queryClient.invalidateQueries({ queryKey: ["ads"] });
      toast({ title: "Anúncio atualizado" });
    },
    onError: (err: Error) => {
      toast({ title: "Erro ao atualizar anúncio", description: err.message, variant: "destructive" });
    },
  });
}

export function useCreateAdCreative() {
  const { toast } = useToast();

  return useMutation({
    mutationFn: ({ actId, data }: { actId: string; data: CreateAdCreativeData }) =>
      createAdCreative(actId, data),
    onError: (err: Error) => {
      toast({ title: "Erro ao criar criativo", description: err.message, variant: "destructive" });
    },
  });
}
