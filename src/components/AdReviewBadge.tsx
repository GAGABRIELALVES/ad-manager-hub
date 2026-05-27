import { Badge } from "@/components/ui/badge";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { CheckCircle, Clock, XCircle } from "lucide-react";

interface AdReviewBadgeProps {
  reviewFeedback?: Record<string, any>;
}

export function AdReviewBadge({ reviewFeedback }: AdReviewBadgeProps) {
  if (!reviewFeedback) return null;

  const global = reviewFeedback.global;
  if (!global) return null;

  const status = global.status;

  if (!status) {
    return (
      <Badge variant="outline" className="gap-1 text-xs">
        <Clock className="h-3 w-3" />Em Revisão
      </Badge>
    );
  }

  // Check for rejections across all placements
  const rejections: string[] = [];
  for (const [key, value] of Object.entries(reviewFeedback)) {
    if (key === "global") continue;
    const v = value as any;
    if (v?.status && v.status !== "" && v.status.toLowerCase().includes("reject")) {
      rejections.push(`${key}: ${v.reason || "Rejeitado"}`);
    }
  }

  if (rejections.length > 0 || (status && status.toLowerCase().includes("reject"))) {
    return (
      <TooltipProvider>
        <Tooltip>
          <TooltipTrigger>
            <Badge variant="destructive" className="gap-1 text-xs">
              <XCircle className="h-3 w-3" />Rejeitado
            </Badge>
          </TooltipTrigger>
          <TooltipContent className="max-w-xs">
            <div className="space-y-1 text-xs">
              {rejections.length > 0 ? rejections.map((r, i) => <p key={i}>{r}</p>) : <p>{status}</p>}
            </div>
          </TooltipContent>
        </Tooltip>
      </TooltipProvider>
    );
  }

  return (
    <Badge className="gap-1 text-xs bg-[hsl(var(--success))] text-[hsl(var(--success-foreground))]">
      <CheckCircle className="h-3 w-3" />Aprovado
    </Badge>
  );
}
