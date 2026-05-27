import { useState } from "react";
import { useComments, useReplyToComment, useHideComment } from "@/hooks/useComments";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { MessageCircle, Send, EyeOff, Eye, ThumbsUp, Loader2 } from "lucide-react";

interface CommentThreadProps {
  postId: string;
}

export function CommentThread({ postId }: CommentThreadProps) {
  const { data, isLoading } = useComments(postId);
  const replyMutation = useReplyToComment();
  const hideMutation = useHideComment();
  const [replyingTo, setReplyingTo] = useState<string | null>(null);
  const [replyText, setReplyText] = useState("");

  const handleReply = (commentId: string) => {
    if (!replyText.trim()) return;
    replyMutation.mutate(
      { commentId, message: replyText },
      { onSuccess: () => { setReplyingTo(null); setReplyText(""); } }
    );
  };

  const comments = data?.data || [];

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-sm flex items-center gap-2">
          <MessageCircle className="h-4 w-4" />
          Comentários ({comments.length})
        </CardTitle>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="space-y-4">
            {[...Array(3)].map((_, i) => (
              <div key={i} className="space-y-2">
                <Skeleton className="h-4 w-1/3" />
                <Skeleton className="h-4 w-full" />
              </div>
            ))}
          </div>
        ) : comments.length > 0 ? (
          <div className="space-y-4">
            {comments.map((comment) => (
              <div key={comment.id} className="border rounded-lg p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium">{comment.from?.name || "Usuário"}</span>
                    <span className="text-xs text-muted-foreground">
                      {new Date(comment.created_time).toLocaleString("pt-BR")}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    {comment.is_hidden && <Badge variant="secondary" className="text-xs">Oculto</Badge>}
                    {comment.like_count !== undefined && comment.like_count > 0 && (
                      <span className="flex items-center gap-1 text-xs text-muted-foreground">
                        <ThumbsUp className="h-3 w-3" /> {comment.like_count}
                      </span>
                    )}
                  </div>
                </div>
                <p className="text-sm">{comment.message}</p>
                <div className="flex gap-2">
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-7 text-xs"
                    onClick={() => setReplyingTo(replyingTo === comment.id ? null : comment.id)}
                  >
                    <MessageCircle className="mr-1 h-3 w-3" /> Responder
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-7 text-xs"
                    onClick={() => hideMutation.mutate({ commentId: comment.id, isHidden: !comment.is_hidden })}
                  >
                    {comment.is_hidden ? (
                      <><Eye className="mr-1 h-3 w-3" /> Mostrar</>
                    ) : (
                      <><EyeOff className="mr-1 h-3 w-3" /> Ocultar</>
                    )}
                  </Button>
                </div>
                {replyingTo === comment.id && (
                  <div className="flex gap-2 mt-2 animate-fade-in">
                    <Input
                      placeholder="Escreva uma resposta..."
                      value={replyText}
                      onChange={(e) => setReplyText(e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && handleReply(comment.id)}
                      className="text-sm h-8"
                    />
                    <Button
                      size="sm"
                      className="h-8"
                      onClick={() => handleReply(comment.id)}
                      disabled={!replyText.trim() || replyMutation.isPending}
                    >
                      {replyMutation.isPending ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <Send className="h-3 w-3" />
                      )}
                    </Button>
                  </div>
                )}
              </div>
            ))}
          </div>
        ) : (
          <p className="text-center text-muted-foreground py-8 text-sm">
            Nenhum comentário encontrado.
          </p>
        )}
      </CardContent>
    </Card>
  );
}
