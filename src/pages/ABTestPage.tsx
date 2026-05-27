import { useState, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { useAuthStore } from "@/store/useAuthStore";
import { useProfile } from "@/hooks/useProfile";
import { useAdSets } from "@/hooks/useAdSets";
import { useABTests, useCreateABTest, useUpdateABTest, type ABTestRecord } from "@/hooks/useABTests";
import { useEntityInsights } from "@/hooks/useEntityInsights";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { createAdSet } from "@/lib/facebook-api/mutations";
import { bulkUpdateStatus } from "@/lib/facebook-api/mutations";
import type { CreateAdSetData } from "@/lib/facebook-api/mutations";
import { zTestTwoProportions, minSampleSize } from "@/lib/statistics";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { ConnectionBanner } from "@/components/ConnectionBanner";
import { AIInsightsPanel } from "@/components/AIInsightsPanel";
import { useToast } from "@/hooks/use-toast";
import { FlaskConical, Loader2, Plus, Trophy, Pause, TrendingUp } from "lucide-react";

type VariableType = "creative" | "audience" | "placement" | "bidding";

const METRIC_OPTIONS = [
  { value: "cpa", label: "CPA (Custo por Ação)" },
  { value: "cpc", label: "CPC" },
  { value: "ctr", label: "CTR (%)" },
  { value: "roas", label: "ROAS" },
];

export default function ABTestPage() {
  const navigate = useNavigate();
  const { selectedAccount } = useAuthStore();
  const accountId = selectedAccount?.id;
  const { profile } = useProfile();
  const userId = profile?.id;
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const [step, setStep] = useState(1);
  const [selectedAdSetId, setSelectedAdSetId] = useState("");
  const [variable, setVariable] = useState<VariableType>("creative");
  const [testName, setTestName] = useState("");
  const [variants, setVariants] = useState(2);
  const [primaryMetric, setPrimaryMetric] = useState("cpa");

  const { data: adSetsData, isLoading: adSetsLoading } = useAdSets(accountId ?? undefined, {
    fields: ["name", "campaign_id", "effective_status", "optimization_goal", "daily_budget", "billing_event", "targeting"],
    limit: 100,
  });

  const { data: abTests, isLoading: testsLoading } = useABTests(userId);
  const createABTest = useCreateABTest();
  const updateABTest = useUpdateABTest();

  const duplicateMutation = useMutation({
    mutationFn: async () => {
      const sourceAdSet = adSetsData?.data?.find((a) => a.id === selectedAdSetId);
      if (!sourceAdSet || !accountId) throw new Error("Ad Set não encontrado");

      const promises = Array.from({ length: variants }, (_, i) => {
        const data: CreateAdSetData = {
          name: `${testName || sourceAdSet.name} - Variante ${String.fromCharCode(65 + i)}`,
          campaign_id: sourceAdSet.campaign_id!,
          optimization_goal: sourceAdSet.optimization_goal || "LINK_CLICKS",
          billing_event: sourceAdSet.billing_event || "IMPRESSIONS",
          targeting: sourceAdSet.targeting || { geo_locations: { countries: ["BR"] } },
          daily_budget: sourceAdSet.daily_budget ? parseInt(sourceAdSet.daily_budget) : undefined,
          status: "PAUSED",
        };
        return createAdSet(accountId, data);
      });

      return Promise.all(promises);
    },
    onSuccess: (results) => {
      queryClient.invalidateQueries({ queryKey: ["adsets"] });

      // Save to Supabase
      if (userId) {
        createABTest.mutate({
          user_id: userId,
          test_name: testName || "Teste A/B",
          variable_type: variable,
          base_adset_id: selectedAdSetId,
          variant_adset_ids: results.map((r) => r.id),
          status: "running",
          primary_metric: primaryMetric,
          snapshots: [],
        });
      }

      toast({ title: `${results.length} variantes criadas com sucesso!` });
      setStep(1);
      setSelectedAdSetId("");
      setTestName("");
    },
    onError: (err: Error) => {
      toast({ title: "Erro ao criar teste", description: err.message, variant: "destructive" });
    },
  });

  if (!accountId) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-bold tracking-tight">Testes A/B</h1>
        <ConnectionBanner />
      </div>
    );
  }

  const adSets = adSetsData?.data || [];
  const runningTests = abTests?.filter((t) => t.status === "running") || [];
  const completedTests = abTests?.filter((t) => t.status !== "running") || [];

  const insightPrompt = useMemo(() => {
    if (!runningTests.length && !completedTests.length) return null;
    const running = runningTests.map((t) =>
      `- [ativo] "${t.test_name}" | variável: ${t.variable_type} | métrica: ${t.primary_metric} | ${t.variant_adset_ids?.length || 0} variantes`
    );
    const completed = completedTests.slice(0, 5).map((t) =>
      `- [encerrado] "${t.test_name}" | variável: ${t.variable_type} | métrica: ${t.primary_metric}`
    );
    const variaveis = [...new Set([...runningTests, ...completedTests].map(t => t.variable_type))];
    return `Programa de testes A/B da conta Meta Ads.
${runningTests.length} testes em andamento, ${completedTests.length} encerrados. Variáveis testadas: ${variaveis.join(", ") || "nenhuma ainda"}.
${running.length ? `Testes ativos:\n${running.join("\n")}` : ""}
${completed.length ? `Testes recentes encerrados:\n${completed.join("\n")}` : ""}
Analise a maturidade do programa de testes, cobertura de variáveis, e sugira próximas hipóteses prioritárias para maximizar aprendizado e performance.`;
  }, [runningTests, completedTests]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Testes A/B</h1>
        <p className="text-muted-foreground">Crie testes e analise resultados com significância estatística</p>
      </div>

      <AIInsightsPanel prompt={insightPrompt} context="Testes A/B" />

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Left: Create test */}
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-sm flex items-center gap-2">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary text-primary-foreground text-xs font-bold">1</span>
                Novo Teste
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label>Ad Set Base</Label>
                {adSetsLoading ? (
                  <Skeleton className="h-10 w-full" />
                ) : (
                  <Select value={selectedAdSetId} onValueChange={(v) => { setSelectedAdSetId(v); setStep(2); }}>
                    <SelectTrigger><SelectValue placeholder="Selecione um Ad Set..." /></SelectTrigger>
                    <SelectContent>
                      {adSets.map((a) => (
                        <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              </div>

              {step >= 2 && (
                <>
                  <div className="space-y-2">
                    <Label>Nome do Teste</Label>
                    <Input placeholder="Ex: Teste criativo Q1" value={testName} onChange={(e) => setTestName(e.target.value)} />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-2">
                      <Label>Variável</Label>
                      <Select value={variable} onValueChange={(v) => setVariable(v as VariableType)}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="creative">Criativo</SelectItem>
                          <SelectItem value="audience">Público</SelectItem>
                          <SelectItem value="placement">Placement</SelectItem>
                          <SelectItem value="bidding">Lance</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <Label>Métrica Principal</Label>
                      <Select value={primaryMetric} onValueChange={setPrimaryMetric}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          {METRIC_OPTIONS.map((m) => (
                            <SelectItem key={m.value} value={m.value}>{m.label}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label>Variantes</Label>
                    <Select value={String(variants)} onValueChange={(v) => setVariants(parseInt(v, 10))}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="2">2 variantes (A/B)</SelectItem>
                        <SelectItem value="3">3 variantes (A/B/C)</SelectItem>
                        <SelectItem value="4">4 variantes (A/B/C/D)</SelectItem>
                      </SelectContent>
                    </Select>
                    <p className="text-xs text-muted-foreground">
                      As variantes serão criadas como PAUSED. Altere o {variable === "creative" ? "criativo" : variable === "audience" ? "público" : variable === "placement" ? "placement" : "lance"} em cada variante antes de ativar.
                    </p>
                  </div>
                  <Button
                    className="w-full"
                    onClick={() => duplicateMutation.mutate()}
                    disabled={!selectedAdSetId || duplicateMutation.isPending}
                  >
                    {duplicateMutation.isPending ? (
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    ) : (
                      <FlaskConical className="mr-2 h-4 w-4" />
                    )}
                    Criar {variants} Variantes
                  </Button>
                </>
              )}
            </CardContent>
          </Card>

          {/* Sample size calculator */}
          <SampleSizeCalculator />
        </div>

        {/* Right: Running tests */}
        <div className="space-y-4">
          <h2 className="text-lg font-semibold">Testes em Andamento</h2>
          {testsLoading ? (
            <Skeleton className="h-32 w-full" />
          ) : runningTests.length > 0 ? (
            runningTests.map((test) => (
              <ABTestCard
                key={test.id}
                test={test}
                accountId={accountId}
                onComplete={(winnerId, confidence) => {
                  updateABTest.mutate({
                    id: test.id,
                    status: "completed",
                    winner_adset_id: winnerId,
                    confidence_level: confidence,
                    ended_at: new Date().toISOString(),
                  });
                }}
                onStop={() => {
                  updateABTest.mutate({ id: test.id, status: "stopped", ended_at: new Date().toISOString() });
                }}
              />
            ))
          ) : (
            <Card>
              <CardContent className="py-8 text-center text-sm text-muted-foreground">
                Nenhum teste em andamento
              </CardContent>
            </Card>
          )}

          {completedTests.length > 0 && (
            <>
              <h2 className="text-lg font-semibold">Concluídos</h2>
              {completedTests.map((test) => (
                <Card key={test.id} className="opacity-75">
                  <CardContent className="p-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="font-medium">{test.test_name}</p>
                        <p className="text-xs text-muted-foreground">{test.variable_type} · {test.variant_adset_ids.length} variantes</p>
                      </div>
                      <Badge variant={test.status === "completed" ? "default" : "secondary"}>
                        {test.status === "completed" ? "Concluído" : "Parado"}
                      </Badge>
                    </div>
                    {test.winner_adset_id && (
                      <p className="text-sm mt-2">
                        <Trophy className="inline h-3.5 w-3.5 text-yellow-500 mr-1" />
                        Vencedor: {test.winner_adset_id} ({test.confidence_level?.toFixed(1)}% confiança)
                      </p>
                    )}
                  </CardContent>
                </Card>
              ))}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function ABTestCard({
  test,
  accountId,
  onComplete,
  onStop,
}: {
  test: ABTestRecord;
  accountId: string;
  onComplete: (winnerId: string, confidence: number) => void;
  onStop: () => void;
}) {
  const allIds = [test.base_adset_id, ...test.variant_adset_ids];
  const { toast } = useToast();

  // Fixed hook calls (max 5 variants: base + 4)
  const q0 = useEntityInsights(allIds[0], "adset", { date_preset: "last_7d" });
  const q1 = useEntityInsights(allIds.length > 1 ? allIds[1] : undefined, "adset", { date_preset: "last_7d" });
  const q2 = useEntityInsights(allIds.length > 2 ? allIds[2] : undefined, "adset", { date_preset: "last_7d" });
  const q3 = useEntityInsights(allIds.length > 3 ? allIds[3] : undefined, "adset", { date_preset: "last_7d" });
  const q4 = useEntityInsights(allIds.length > 4 ? allIds[4] : undefined, "adset", { date_preset: "last_7d" });
  const queries = [q0, q1, q2, q3, q4].slice(0, allIds.length);

  const isLoading = queries.some((q) => q.isLoading);
  const variantData = allIds.map((id, idx) => {
    const row = queries[idx]?.data?.data?.[0];
    const impressions = parseFloat(row?.impressions || "0");
    const clicks = parseFloat(row?.clicks || "0");
    const spend = parseFloat(row?.spend || "0");
    const ctr = impressions > 0 ? (clicks / impressions) * 100 : 0;
    const cpc = clicks > 0 ? spend / clicks : 0;
    return { id, impressions, clicks, spend, ctr, cpc, label: idx === 0 ? "Base" : `Var ${String.fromCharCode(64 + idx)}` };
  });

  // Statistical analysis (base vs first variant)
  const base = variantData[0];
  const bestVariant = variantData.length > 1 ? variantData.slice(1).sort((a, b) => b.ctr - a.ctr)[0] : null;

  let analysis: { zScore: number; pValue: number; confidence: number } | null = null;
  if (base && bestVariant && base.impressions > 0 && bestVariant.impressions > 0) {
    analysis = zTestTwoProportions(
      base.clicks,
      base.impressions,
      bestVariant.clicks,
      bestVariant.impressions
    );
  }

  const hasWinner = analysis && analysis.confidence >= 95;
  const winnerId = hasWinner && bestVariant ? (bestVariant.ctr > base.ctr ? bestVariant.id : base.id) : null;

  const handleScaleWinner = async () => {
    if (!winnerId) return;
    const losers = allIds.filter((id) => id !== winnerId);
    try {
      await bulkUpdateStatus(losers, "PAUSED");
      toast({ title: "Variantes perdedoras pausadas" });
      if (analysis) onComplete(winnerId, analysis.confidence);
    } catch {
      toast({ title: "Erro ao escalar vencedor", variant: "destructive" });
    }
  };

  const minN = minSampleSize(0.02, 0.005);

  return (
    <Card>
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <CardTitle className="text-sm">{test.test_name}</CardTitle>
          <div className="flex gap-1">
            {hasWinner && (
              <Button size="sm" variant="default" onClick={handleScaleWinner}>
                <TrendingUp className="mr-1 h-3 w-3" /> Escalar Vencedor
              </Button>
            )}
            <Button size="sm" variant="outline" onClick={onStop}>
              <Pause className="mr-1 h-3 w-3" /> Parar
            </Button>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        {isLoading ? (
          <Skeleton className="h-16 w-full" />
        ) : (
          <>
            {/* Variant metrics table */}
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b text-muted-foreground">
                    <th className="text-left py-1.5 font-medium">Variante</th>
                    <th className="text-right py-1.5 font-medium">Impressões</th>
                    <th className="text-right py-1.5 font-medium">Cliques</th>
                    <th className="text-right py-1.5 font-medium">CTR</th>
                    <th className="text-right py-1.5 font-medium">CPC</th>
                    <th className="text-right py-1.5 font-medium">Gasto</th>
                  </tr>
                </thead>
                <tbody>
                  {variantData.map((v) => (
                    <tr key={v.id} className="border-b last:border-0">
                      <td className="py-1.5 font-medium">
                        {v.label}
                        {winnerId === v.id && <Trophy className="inline h-3 w-3 text-yellow-500 ml-1" />}
                      </td>
                      <td className="text-right py-1.5">{v.impressions.toLocaleString("pt-BR")}</td>
                      <td className="text-right py-1.5">{v.clicks.toLocaleString("pt-BR")}</td>
                      <td className="text-right py-1.5">{v.ctr.toFixed(2)}%</td>
                      <td className="text-right py-1.5">R$ {v.cpc.toFixed(2)}</td>
                      <td className="text-right py-1.5">R$ {v.spend.toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Statistical analysis */}
            {analysis && (
              <div className="rounded border p-3 space-y-1 bg-muted/30">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">Confiança Estatística</span>
                  <Badge variant={analysis.confidence >= 95 ? "default" : analysis.confidence >= 80 ? "secondary" : "outline"}>
                    {analysis.confidence.toFixed(1)}%
                  </Badge>
                </div>
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>Z-Score: {analysis.zScore}</span>
                  <span>P-Value: {analysis.pValue.toFixed(4)}</span>
                </div>
                <div className="text-xs text-muted-foreground">
                  Amostra mínima recomendada: {minN.toLocaleString("pt-BR")} impressões/variante
                </div>
                {analysis.confidence >= 95 && (
                  <p className="text-xs font-medium text-green-600">
                    Resultado estatisticamente significativo! Vencedor identificado.
                  </p>
                )}
                {analysis.confidence < 95 && analysis.confidence >= 80 && (
                  <p className="text-xs text-yellow-600">
                    Tendência observada, mas ainda sem significância estatística. Continue coletando dados.
                  </p>
                )}
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}

function SampleSizeCalculator() {
  const [baseline, setBaseline] = useState("2");
  const [mde, setMde] = useState("0.5");

  const baselineRate = parseFloat(baseline) / 100 || 0.02;
  const mdeRate = parseFloat(mde) / 100 || 0.005;
  const n = baselineRate > 0 && mdeRate > 0 ? minSampleSize(baselineRate, mdeRate) : 0;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-sm">Calculadora de Tamanho Amostral</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1">
            <Label className="text-xs">Taxa de conversão baseline (%)</Label>
            <Input type="number" min="0.1" step="0.1" value={baseline} onChange={(e) => setBaseline(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Mínimo detectável (pp)</Label>
            <Input type="number" min="0.1" step="0.1" value={mde} onChange={(e) => setMde(e.target.value)} />
          </div>
        </div>
        {n > 0 && (
          <div className="rounded border p-2 bg-muted/30 text-center">
            <p className="text-sm">Amostra mínima por variante:</p>
            <p className="text-lg font-bold">{n.toLocaleString("pt-BR")}</p>
            <p className="text-xs text-muted-foreground">80% poder · 95% confiança</p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
