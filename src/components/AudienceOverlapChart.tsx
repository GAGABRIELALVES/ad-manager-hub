import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { graphGet } from "@/lib/facebook-api/graphClient";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Loader2, AlertTriangle } from "lucide-react";
import { AIInsightsPanel } from "@/components/AIInsightsPanel";

interface OverlapData {
  audience_id_1: string;
  audience_id_2: string;
  overlap: number;
  size_1: number;
  size_2: number;
}

interface AudienceOverlapResponse {
  data: OverlapData[];
}

interface AudienceOverlapChartProps {
  accountId: string;
  audience1: { id: string; name: string };
  audience2: { id: string; name: string };
  onClose: () => void;
}

function formatCount(n: number) {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(0)}K`;
  return n.toLocaleString("pt-BR");
}

export function AudienceOverlapChart({ accountId, audience1, audience2, onClose }: AudienceOverlapChartProps) {
  const { data, isLoading, error } = useQuery({
    queryKey: ["audience-overlap", audience1.id, audience2.id],
    queryFn: () => graphGet<AudienceOverlapResponse>(`${accountId}/audienceoverlap`, {
      audience_ids: JSON.stringify([audience1.id, audience2.id]),
    }),
    enabled: !!audience1.id && !!audience2.id,
  });

  const overlap = data?.data?.[0];
  const overlapPct1 = overlap && overlap.size_1 > 0 ? (overlap.overlap / overlap.size_1) * 100 : 0;
  const overlapPct2 = overlap && overlap.size_2 > 0 ? (overlap.overlap / overlap.size_2) * 100 : 0;
  const maxOverlapPct = Math.max(overlapPct1, overlapPct2);

  const overlapLevel =
    maxOverlapPct >= 50 ? "crítica" :
    maxOverlapPct >= 30 ? "alta" :
    maxOverlapPct >= 15 ? "moderada" :
    maxOverlapPct > 0 ? "baixa" : "não detectada";

  const insightPrompt = useMemo(() => {
    if (!overlap) return null;
    return `Análise de sobreposição de públicos Meta Ads:

- Público A: "${audience1.name}" — tamanho: ${formatCount(overlap.size_1)} pessoas
- Público B: "${audience2.name}" — tamanho: ${formatCount(overlap.size_2)} pessoas
- Sobreposição absoluta: ${formatCount(overlap.overlap)} pessoas
- Sobreposição em relação ao Público A: ${overlapPct1.toFixed(1)}%
- Sobreposição em relação ao Público B: ${overlapPct2.toFixed(1)}%
- Classificação: sobreposição ${overlapLevel}

Considere o impacto na veiculação de campanhas que usam esses públicos simultaneamente (canibalização de leilão, custo elevado, frequência duplicada). Forneça 3 insights acionáveis:
1. Avalie o risco de competição interna entre campanhas
2. Recomende se deve excluir um público do outro, mesclar ou manter separado
3. Sugira uma estratégia de segmentação ou estrutura de campanha para esse cenário`;
  }, [overlap, audience1.name, audience2.name, overlapPct1, overlapPct2, overlapLevel]);

  // Circles move closer proportionally to overlap %
  const overlapOffset = Math.max(20, 80 - maxOverlapPct);
  const cx1 = 160 - overlapOffset / 2;
  const cx2 = 160 + overlapOffset / 2;

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between pb-3">
        <CardTitle className="text-base">Sobreposição de Públicos</CardTitle>
        <Button variant="outline" size="sm" onClick={onClose}>Fechar</Button>
      </CardHeader>
      <CardContent className="space-y-4">
        {isLoading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : error ? (
          <div className="flex items-center gap-2 text-destructive py-4 justify-center">
            <AlertTriangle className="h-4 w-4" />
            <p className="text-sm">Erro ao buscar dados de sobreposição.</p>
          </div>
        ) : overlap ? (
          <>
            {/* Venn Diagram — circles approach each other based on real overlap % */}
            <div className="flex justify-center py-2">
              <svg width="320" height="160" viewBox="0 0 320 160">
                <circle cx={cx1} cy="80" r="65" fill="hsl(247 100% 68%)" opacity="0.22" stroke="hsl(247 100% 68%)" strokeWidth="1.5" />
                <circle cx={cx2} cy="80" r="65" fill="hsl(142 71% 42%)" opacity="0.22" stroke="hsl(142 71% 42%)" strokeWidth="1.5" />

                <text x={cx1 - 24} y="68" textAnchor="middle" fontSize="10" fill="currentColor" opacity="0.75">
                  {audience1.name.length > 14 ? audience1.name.slice(0, 14) + "…" : audience1.name}
                </text>
                <text x={cx1 - 24} y="84" textAnchor="middle" fontSize="12" fill="currentColor" fontWeight="600">
                  {formatCount(overlap.size_1)}
                </text>

                <text x={cx2 + 24} y="68" textAnchor="middle" fontSize="10" fill="currentColor" opacity="0.75">
                  {audience2.name.length > 14 ? audience2.name.slice(0, 14) + "…" : audience2.name}
                </text>
                <text x={cx2 + 24} y="84" textAnchor="middle" fontSize="12" fill="currentColor" fontWeight="600">
                  {formatCount(overlap.size_2)}
                </text>

                <text x="160" y="74" textAnchor="middle" fontSize="16" fill="currentColor" fontWeight="700">
                  {maxOverlapPct.toFixed(1)}%
                </text>
                <text x="160" y="90" textAnchor="middle" fontSize="9" fill="currentColor" opacity="0.55">
                  {formatCount(overlap.overlap)} em comum
                </text>
              </svg>
            </div>

            {/* Stats */}
            <div className="grid grid-cols-4 gap-3 text-center text-sm">
              <div className="rounded-lg bg-muted/50 p-3">
                <div className="text-xs text-muted-foreground mb-1">Público A</div>
                <div className="font-semibold font-mono tabular-nums">{formatCount(overlap.size_1)}</div>
              </div>
              <div className="rounded-lg bg-muted/50 p-3">
                <div className="text-xs text-muted-foreground mb-1">Em comum</div>
                <div className="font-semibold font-mono tabular-nums">{formatCount(overlap.overlap)}</div>
              </div>
              <div className="rounded-lg bg-muted/50 p-3">
                <div className="text-xs text-muted-foreground mb-1">Público B</div>
                <div className="font-semibold font-mono tabular-nums">{formatCount(overlap.size_2)}</div>
              </div>
              <div className={`rounded-lg p-3 ${
                maxOverlapPct >= 30 ? "bg-destructive/10 text-destructive" :
                maxOverlapPct >= 15 ? "bg-warning/10 text-warning" :
                "bg-success/10 text-success"
              }`}>
                <div className="text-xs opacity-70 mb-1">Nível</div>
                <div className="font-semibold text-xs capitalize">{overlapLevel}</div>
              </div>
            </div>

            {/* AI Insights */}
            <AIInsightsPanel
              prompt={insightPrompt}
              context="Sobreposição de Públicos"
            />
          </>
        ) : (
          <p className="text-center text-muted-foreground py-4">Sem dados de sobreposição disponíveis para estes públicos.</p>
        )}
      </CardContent>
    </Card>
  );
}
