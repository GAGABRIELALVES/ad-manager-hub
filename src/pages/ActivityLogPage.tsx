import { useState } from "react";
import { useAuthStore } from "@/store/useAuthStore";
import { useActivities } from "@/hooks/useActivities";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { ConnectionBanner } from "@/components/ConnectionBanner";
import { Clock, User, FileText, Loader2 } from "lucide-react";

const EVENT_CATEGORIES = [
  { label: "Todas", value: "" },
  { label: "Campanhas", value: "CAMPAIGN" },
  { label: "Ad Sets", value: "AD_SET" },
  { label: "Anúncios", value: "AD" },
  { label: "Criativos", value: "AD_CREATIVE" },
  { label: "Conta", value: "ACCOUNT" },
];

export default function ActivityLogPage() {
  const { selectedAccount } = useAuthStore();
  const accountId = selectedAccount?.id;
  const [category, setCategory] = useState("");
  const [cursor, setCursor] = useState<string | undefined>();

  const { data, isLoading } = useActivities(accountId ?? undefined, {
    limit: 50,
    after: cursor,
    ...(category ? { category } : {}),
  });

  if (!accountId) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-bold tracking-tight">Histórico de Atividades</h1>
        <ConnectionBanner />
      </div>
    );
  }

  const activities = data?.data || [];
  const hasNext = !!data?.paging?.next;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Histórico de Atividades</h1>
        <p className="text-muted-foreground">Log de mudanças na conta de anúncios</p>
      </div>

      <div className="flex gap-2 flex-wrap">
        {EVENT_CATEGORIES.map((cat) => (
          <Button
            key={cat.value}
            variant={category === cat.value ? "default" : "outline"}
            size="sm"
            onClick={() => { setCategory(cat.value); setCursor(undefined); }}
          >
            {cat.label}
          </Button>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm flex items-center gap-2">
            <Clock className="h-4 w-4" /> Timeline
          </CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="space-y-4">
              {[...Array(8)].map((_, i) => (
                <div key={i} className="flex gap-4">
                  <Skeleton className="h-10 w-10 rounded-full shrink-0" />
                  <div className="space-y-2 flex-1">
                    <Skeleton className="h-4 w-3/4" />
                    <Skeleton className="h-3 w-1/2" />
                  </div>
                </div>
              ))}
            </div>
          ) : activities.length > 0 ? (
            <div className="relative">
              <div className="absolute left-5 top-0 bottom-0 w-px bg-border" />
              <div className="space-y-6">
                {activities.map((act, i) => (
                  <div key={`${act.event_time}-${i}`} className="relative flex gap-4 pl-2">
                    <div className="relative z-10 flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-muted border">
                      <FileText className="h-4 w-4 text-muted-foreground" />
                    </div>
                    <div className="flex-1 min-w-0 pt-1">
                      <p className="text-sm font-medium">
                        {act.translated_event_type || act.event_type}
                      </p>
                      {act.object_name && (
                        <p className="text-sm text-muted-foreground truncate">
                          {act.object_name}
                        </p>
                      )}
                      <div className="flex items-center gap-2 mt-1">
                        <User className="h-3 w-3 text-muted-foreground" />
                        <span className="text-xs text-muted-foreground">{act.actor_name}</span>
                        <span className="text-xs text-muted-foreground">·</span>
                        <span className="text-xs text-muted-foreground">
                          {new Date(act.event_time).toLocaleString("pt-BR")}
                        </span>
                      </div>
                      {act.extra_data && (
                        <Badge variant="outline" className="mt-1 text-xs font-normal">
                          {act.extra_data.length > 100 ? act.extra_data.slice(0, 100) + "..." : act.extra_data}
                        </Badge>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <p className="text-center text-muted-foreground py-12">Nenhuma atividade encontrada.</p>
          )}

          {hasNext && (
            <div className="flex justify-center pt-6">
              <Button variant="outline" onClick={() => setCursor(data?.paging?.cursors?.after)}>
                Carregar mais
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
