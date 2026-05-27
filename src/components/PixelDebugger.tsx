import { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { graphGet } from "@/lib/facebook-api/graphClient";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Loader2, Activity } from "lucide-react";

interface PixelEvent {
  event: string;
  count: number;
}

interface PixelStatsResponse {
  data: PixelEvent[];
}

const EVENT_COLORS: Record<string, string> = {
  PageView: "bg-blue-500",
  Purchase: "bg-green-500",
  Lead: "bg-purple-500",
  AddToCart: "bg-orange-500",
  ViewContent: "bg-cyan-500",
  InitiateCheckout: "bg-yellow-500",
  CompleteRegistration: "bg-pink-500",
  Search: "bg-indigo-500",
};

function getEventColor(event: string): string {
  return EVENT_COLORS[event] || "bg-gray-500";
}

interface PixelDebuggerProps {
  pixelId: string;
  onClose: () => void;
}

export function PixelDebugger({ pixelId, onClose }: PixelDebuggerProps) {
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [filterEvent, setFilterEvent] = useState("ALL");
  const [refetchInterval, setRefetchInterval] = useState<number | false>(30000);

  useEffect(() => {
    setRefetchInterval(autoRefresh ? 30000 : false);
  }, [autoRefresh]);

  const { data, isLoading, dataUpdatedAt } = useQuery({
    queryKey: ["pixel-stats", pixelId],
    queryFn: () => graphGet<PixelStatsResponse>(`${pixelId}/stats`, {
      aggregation: "event",
    }),
    refetchInterval,
  });

  const events = data?.data || [];
  const filtered = filterEvent === "ALL" ? events : events.filter((e) => e.event === filterEvent);
  const totalCount = events.reduce((sum, e) => sum + e.count, 0);
  const uniqueEventNames = [...new Set(events.map((e) => e.event))];

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle className="flex items-center gap-2 text-base">
          <Activity className="h-4 w-4" />
          Depurador de Pixel — {pixelId}
        </CardTitle>
        <Button variant="outline" size="sm" onClick={onClose}>Fechar</Button>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2">
            <Switch checked={autoRefresh} onCheckedChange={setAutoRefresh} />
            <Label className="text-sm">Auto-refresh (30s)</Label>
          </div>
          <Select value={filterEvent} onValueChange={setFilterEvent}>
            <SelectTrigger className="w-48">
              <SelectValue placeholder="Filtrar evento" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">Todos os eventos</SelectItem>
              {uniqueEventNames.map((e) => (
                <SelectItem key={e} value={e}>{e}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          {dataUpdatedAt > 0 && (
            <span className="text-xs text-muted-foreground ml-auto">
              Atualizado: {new Date(dataUpdatedAt).toLocaleTimeString("pt-BR")}
            </span>
          )}
        </div>

        <div className="flex items-center gap-4 text-sm">
          <span className="text-muted-foreground">Total de eventos:</span>
          <strong>{totalCount.toLocaleString("pt-BR")}</strong>
          <span className="text-muted-foreground">Tipos:</span>
          <strong>{uniqueEventNames.length}</strong>
        </div>

        {isLoading ? (
          <div className="flex items-center justify-center py-8">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : filtered.length > 0 ? (
          <div className="space-y-2">
            {filtered
              .sort((a, b) => b.count - a.count)
              .map((event) => {
                const pct = totalCount > 0 ? (event.count / totalCount) * 100 : 0;
                return (
                  <div key={event.event} className="flex items-center gap-3">
                    <Badge className={`${getEventColor(event.event)} text-white text-xs w-40 justify-center`}>
                      {event.event}
                    </Badge>
                    <div className="flex-1 h-6 bg-muted rounded-full overflow-hidden">
                      <div
                        className={`h-full ${getEventColor(event.event)} rounded-full transition-all`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span className="text-sm font-medium w-20 text-right">
                      {event.count.toLocaleString("pt-BR")}
                    </span>
                    <span className="text-xs text-muted-foreground w-12 text-right">
                      {pct.toFixed(1)}%
                    </span>
                  </div>
                );
              })}
          </div>
        ) : (
          <p className="text-center text-muted-foreground py-6">Nenhum evento registrado.</p>
        )}

        <p className="text-xs text-muted-foreground">
          Nota: envio real de relatórios agendados requer Edge Function no Supabase (fase futura).
        </p>
      </CardContent>
    </Card>
  );
}
