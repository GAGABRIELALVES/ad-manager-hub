import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { getPostComments, replyToComment, hideComment } from "@/lib/facebook-api/comments";
import { useToast } from "@/hooks/use-toast";
import { STALE_TIMES } from "@/lib/queryKeys";

export function useComments(postId: string | undefined, params: { after?: string } = {}) {
  return useQuery({
    queryKey: ["comments", postId, params],
    queryFn: () => getPostComments(postId!, params),
    enabled: !!postId,
    staleTime: STALE_TIMES.STANDARD,
  });
}

export function useReplyToComment() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: ({ commentId, message }: { commentId: string; message: string }) =>
      replyToComment(commentId, message),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["comments"] });
      toast({ title: "Resposta enviada" });
    },
    onError: (err: Error) => {
      toast({ title: "Erro ao responder", description: err.message, variant: "destructive" });
    },
  });
}

export function useHideComment() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: ({ commentId, isHidden }: { commentId: string; isHidden: boolean }) =>
      hideComment(commentId, isHidden),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["comments"] });
      toast({ title: "Comentário atualizado" });
    },
  });
}
