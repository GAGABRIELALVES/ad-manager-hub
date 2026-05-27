import { useState, useMemo, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { useAuthStore } from "@/store/useAuthStore";
import { useCampaigns } from "@/hooks/useCampaigns";
import { getAdsByCampaign } from "@/lib/facebook-api/ads";
import { getAdInsights } from "@/lib/facebook-api/insights";
import { updateAd } from "@/lib/facebook-api/mutations";
import { classifyAds, type ClassifiedAd } from "@/lib/ai/classifyAds";
import { detectFatigue, type FatigueAlert } from "@/lib/ai/fatigueDetector";
import { CONFIG } from "@/config";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { ConnectionBanner } from "@/components/ConnectionBanner";
import { AIInsightsPanel } from "@/components/AIInsightsPanel";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import {
  TrendingUp, TrendingDown, Minus, Loader2, Zap, AlertTriangle, ArrowRight,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useIntegrationsStore } from "@/store/useIntegrationsStore";
import { executeShopifyTool } from "@/lib/agent/shopify-executor";
import { executePipedriveTool } from "@/lib/agent/pipedrive-executor";
import { executeHubSpotTool } from "@/lib/agent/hubspot-executor";

const DATE_PRESETS = [
  { label: "7 dias", value: "last_7d" },
  { label: "14 dias", value: "last_14d" },
  { label: "30 dias", value: "last_30d" },
] as const;

const INSIGHTS_FIELDS = [
  "ad_id", "ad_name", "impressions", "clicks", "spend", "ctr", "cpc",
  "cpm", "reach", "frequency", "actions", "cost_per_action_type",
];

export default function OptimizerPage() {
  const { selectedAccount } = useAuthStore();
  const accountId = selectedAccount?.id;
  const isConnected = !!accountId;
  const navigate = useNavigate();
  const { toast } = useToast();

  const [campaignId, setCampaignId] = useState("");
  const [datePreset, setDatePreset] = useState("last_7d");
  const [cpaTarget, setCpaTarget] = useState("30");
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [classified, setClassified] = useState<ClassifiedAd[]>([]);
  const [fatigueAlerts, setFatigueAlerts] = useState<FatigueAlert[]>([]);
  const [hasResults, setHasResults] = useState(false);
  const [crmRevenueContext, setCrmRevenueContext] = useState<string | null>(null);
  const { shopify, pipedrive, hubspot } = useIntegrationsStore();

  const { data: campaignsData, isLoading: loadingCampaigns, error: campaignsError } = useCampaigns(accountId ?? undefined, {
    fields: ["id", "name", "status"],
    effective_status: ["ACTIVE", "PAUSED"],
    limit: 100,
  });

  const handleAnalyze = useCallback(async () => {
    if (!campaignId) return;
    setIsAnalyzing(true);
    setHasResults(false);
    try {
      const adsRes = await getAdsByCampaign(campaignId, { fields: ["id", "name", "status"] });
      const ads = adsRes.data || [];
      if (ads.length === 0) {
        toast({ title: "Nenhum anúncio encontrado", description: "Esta campanha não possui anúncios.", variant: "destructive" });
        setIsAnalyzing(false);
        return;
      }

      // Fetch insights for each ad + daily insights for fatigue
      const [insightsResults, dailyResults] = await Promise.all([
        Promise.all(ads.map(ad => getAdInsights(ad.id, { fields: INSIGHTS_FIELDS, date_preset: datePreset }).then(r => r.data?.[0]).catch(() => null))),
        Promise.all(ads.map(ad => getAdInsights(ad.id, { fields: ["ad_id", "ad_name", "ctr", "cpc", "frequency"], time_increment: 1, date_preset: "last_14d" }).then(r => r.data || []).catch(() => []))),
      ]);

      const validInsights = insightsResults.filter(Boolean);
      const allDaily = dailyResults.flat();

      if (validInsights.length === 0) {
        toast({ title: "Sem dados de performance", description: "Nenhum anúncio retornou métricas para o período selecionado.", variant: "destructive" });
        setIsAnalyzing(false);
        return;
      }

      setClassified(classifyAds(validInsights, parseFloat(cpaTarget) || 30));
      setFatigueAlerts(detectFatigue(allDaily));
      setHasResults(true);

      // Fetch real revenue from integrations in background
      const days = datePreset === "last_7d" ? 7 : datePreset === "last_14d" ? 14 : 30;
      const toDate = new Date();
      const fromDate = new Date();
      fromDate.setDate(fromDate.getDate() - days);
      const fromStr = fromDate.toISOString().split("T")[0];
      const toStr = toDate.toISOString().split("T")[0];
      const crmLines: string[] = [];

      if (shopify.isConnected) {
        const raw = await executeShopifyTool("get_shopify_revenue_summary", {
          created_at_min: fromStr + "T00:00:00-03:00",
          created_at_max: toStr + "T23:59:59-03:00",
          financial_status: "paid",
        }).catch(() => "{}");
        const parsed = JSON.parse(raw);
        if (!parsed.error && parsed.total_revenue) {
          const totalSpend = validInsights.reduce((s: number, i: any) => s + parseFloat(i.spend || "0"), 0);
          const realRoas = totalSpend > 0 ? (parseFloat(parsed.total_revenue) / totalSpend).toFixed(2) : "N/A";
          crmLines.push(`Shopify: R$${parseFloat(parsed.total_revenue).toFixed(2)} receita | ${parsed.order_count} pedidos | ROAS real: ${realRoas}x`);
        }
      }
      if (pipedrive.isConnected) {
        const raw = await executePipedriveTool("correlate_pipedrive_with_meta", { start_date: fromStr, end_date: toStr }).catch(() => "{}");
        const parsed = JSON.parse(raw);
        if (!parsed.error && parsed.total_deals_analyzed) {
          crmLines.push(`Pipedrive: ${parsed.total_deals_analyzed} deals | Won value: R$${parsed.by_campaign?.reduce((s: number, r: any) => s + parseFloat(r.won_value), 0).toFixed(2) ?? "0"}`);
        }
      }
      if (hubspot.isConnected) {
        const raw = await executeHubSpotTool("get_hubspot_overview", { start_date: fromStr, end_date: toStr }).catch(() => "{}");
        const parsed = JSON.parse(raw);
        if (!parsed.error && parsed.total_deals !== undefined) {
          crmLines.push(`HubSpot: ${parsed.total_deals} deals | Won: ${parsed.won_deals} | Receita ganha: R$${parseFloat(parsed.won_value || "0").toFixed(2)}`);
        }
      }

      setCrmRevenueContext(crmLines.length > 0 ? crmLines.join("\n") : null);
    } catch (err: any) {
      toast({ title: "Erro na análise", description: err.message, variant: "destructive" });
    } finally {
      setIsAnalyzing(false);
    }
  }, [campaignId, datePreset, cpaTarget, toast]);

  const handlePause = useCallback(async (adId: string) => {
    try {
      await updateAd(adId, { status: "PAUSED" });
      toast({ title: "Anúncio pausado com sucesso" });
      setClassified(prev => prev.filter(a => a.id !== adId));
    } catch (err: any) {
      toast({ title: "Erro ao pausar", description: err.message, variant: "destructive" });
    }
  }, [toast]);

  const bleeders = useMemo(() => classified.filter(a => a.classification === "bleeder"), [classified]);
  const winners = useMemo(() => classified.filter(a => a.classification === "winner"), [classified]);
  const neutrals = useMemo(() => classified.filter(a => a.classification === "neutral"), [classified]);

  const insightPrompt = useMemo(() => {
    if (!classified.length) return null;
    const campanha = (campaignsData?.data || []).find(c => c.id === campaignId)?.name || campaignId;
    const fatigueMap = new Map(fatigueAlerts.map(f => [f.adId, f]));
    const lines = classified.slice(0, 15).map((a) => {
      const fat = fatigueMap.get(a.id);
      const fatigueNote = fat ? ` | fadiga: ${fat.level}` : "";
      const cpa = a.metrics.cpa && a.metrics.cpa > 0 ? `CPA R$${a.metrics.cpa.toFixed(2)}` : "sem conversão";
      const spend = `R$${a.metrics.spend.toFixed(0)} gasto`;
      return `- [${a.classification.toUpperCase()}] ${a.name} | ${spend} | ${cpa}${fatigueNote}`;
    });
    const fatCritical = fatigueAlerts.filter(f => f.level === "critical").length;
    return `Análise de otimização — campanha "${campanha}" (${datePreset}).
Meta CPA: R$${cpaTarget}. Resultados: ${winners.length} winners, ${bleeders.length} bleeders, ${neutrals.length} neutros. ${fatCritical > 0 ? `${fatCritical} com fadiga crítica.` : ""}
${lines.join("\n")}
Interprete o padrão de performance, priorize as ações mais impactantes e sugira próximos passos para escalar winners e conter bleeders.${crmRevenueContext ? `\n\nRECEITA REAL (CRM/Loja):\n${crmRevenueContext}` : ""}`;
  }, [classified, fatigueAlerts, campaignId, campaignsData, datePreset, cpaTarget, winners, bleeders, neutrals, crmRevenueContext]);

  if (!isConnected) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-bold tracking-tight">Otimizador de Anúncios</h1>
        <ConnectionBanner />
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-5xl">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Otimizador de Anúncios</h1>
        <p className="text-muted-foreground">Classifique anúncios como Bleeder/Winner e detecte fadiga criativa</p>
      </div>

      {/* Controls */}
      <Card>
        <CardContent className="pt-6">
          <div className="flex flex-wrap items-end gap-4">
            <div className="space-y-2 flex-1 min-w-[200px]">
              <Label>Campanha</Label>
              {campaignsError ? (
                <p className="text-xs text-destructive">Erro ao carregar campanhas — verifique o token.</p>
              ) : (
                <Select value={campaignId} onValueChange={setCampaignId} disabled={loadingCampaigns}>
                  <SelectTrigger>
                    {loadingCampaigns
                      ? <span className="flex items-center gap-2 text-muted-foreground"><Loader2 className="h-3.5 w-3.5 animate-spin" />Carregando...</span>
                      : <SelectValue placeholder="Selecione uma campanha" />
                    }
                  </SelectTrigger>
                  <SelectContent>
                    {(campaignsData?.data || []).map(c => (
                      <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>
            <div className="space-y-2">
              <Label>Meta CPA (R$)</Label>
              <Input type="number" min="1" className="w-28" value={cpaTarget} onChange={e => setCpaTarget(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>Período</Label>
              <Select value={datePreset} onValueChange={setDatePreset}>
                <SelectTrigger className="w-32"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {DATE_PRESETS.map(p => <SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <Button onClick={handleAnalyze} disabled={!campaignId || isAnalyzing}>
              {isAnalyzing ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Zap className="mr-2 h-4 w-4" />}
              Analisar Anúncios
            </Button>
          </div>
        </CardContent>
      </Card>

      {isAnalyzing && (
        <div className="space-y-3">
          {[...Array(3)].map((_, i) => <Skeleton key={i} className="h-24 w-full rounded-lg" />)}
        </div>
      )}

      {hasResults && !isAnalyzing && (
        <>
          <AIInsightsPanel prompt={insightPrompt} context="Otimizador" />

          {/* Summary badges */}
          <div className="flex flex-wrap gap-3">
            <Badge variant="destructive" className="text-sm px-3 py-1">
              <TrendingDown className="mr-1 h-3 w-3" /> {bleeders.length} Bleeders
            </Badge>
            <Badge className="text-sm px-3 py-1 bg-green-600 hover:bg-green-700">
              <TrendingUp className="mr-1 h-3 w-3" /> {winners.length} Winners
            </Badge>
            <Badge variant="secondary" className="text-sm px-3 py-1">
              <Minus className="mr-1 h-3 w-3" /> {neutrals.length} Neutros
            </Badge>
          </div>

          {/* Bleeders section */}
          {bleeders.length > 0 && (
            <ClassificationSection
              title="BLEEDERS — Pausar Imediatamente"
              borderClass="border-destructive/50"
              ads={bleeders}
              renderAction={(ad) => (
                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <Button variant="destructive" size="sm">Pausar Anúncio</Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>Pausar anúncio?</AlertDialogTitle>
                      <AlertDialogDescription>Tem certeza que deseja pausar "{ad.name}"?</AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>Cancelar</AlertDialogCancel>
                      <AlertDialogAction onClick={() => handlePause(ad.id)}>Pausar</AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              )}
            />
          )}

          {/* Winners section */}
          {winners.length > 0 && (
            <ClassificationSection
              title="WINNERS — Escalar"
              borderClass="border-green-500/50"
              ads={winners}
              renderAction={() => (
                <Button variant="outline" size="sm" onClick={() => navigate("/ai/scale-calculator")}>
                  <ArrowRight className="mr-1 h-3 w-3" /> Ir para Scale Calculator
                </Button>
              )}
            />
          )}

          {/* Neutros section */}
          {neutrals.length > 0 && (
            <ClassificationSection
              title="NEUTROS — Monitorar"
              borderClass="border-muted"
              ads={neutrals}
              compact
            />
          )}

          {/* Fatigue alerts */}
          {fatigueAlerts.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <AlertTriangle className="h-5 w-5" /> Alertas de Fadiga Criativa
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {fatigueAlerts.map(alert => (
                  <div key={alert.adId} className={`p-3 rounded-lg border ${alert.level === "critical" ? "border-destructive/50 bg-destructive/5" : "border-yellow-500/50 bg-yellow-500/5"}`}>
                    <div className="flex items-center gap-2 mb-1">
                      <AlertTriangle className={`h-4 w-4 ${alert.level === "critical" ? "text-destructive" : "text-yellow-500"}`} />
                      <span className="font-medium text-sm">{alert.adName}</span>
                      <Badge variant={alert.level === "critical" ? "destructive" : "secondary"} className="text-xs">
                        {alert.level.toUpperCase()}
                      </Badge>
                    </div>
                    {alert.alerts.map((text, i) => (
                      <p key={i} className="text-xs text-muted-foreground ml-6">• {text}</p>
                    ))}
                  </div>
                ))}
              </CardContent>
            </Card>
          )}
        </>
      )}
    </div>
  );
}

// ─── Sub-component for classification sections ─────────────

function ClassificationSection({ title, borderClass, ads, renderAction, compact }: {
  title: string;
  borderClass: string;
  ads: ClassifiedAd[];
  renderAction?: (ad: ClassifiedAd) => React.ReactNode;
  compact?: boolean;
}) {
  const fmt = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

  return (
    <Card className={`border-2 ${borderClass}`}>
      <CardHeader className="pb-3">
        <CardTitle className="text-base">{title}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {ads.map(ad => (
          <div key={ad.id} className={`p-3 rounded-lg border bg-card ${compact ? "py-2" : ""}`}>
            <div className="flex items-start justify-between gap-3">
              <div className="flex-1 min-w-0">
                <p className="font-medium text-sm truncate">{ad.name}</p>
                <div className="flex flex-wrap gap-x-4 gap-y-1 mt-1 text-xs text-muted-foreground">
                  <span>CTR: {ad.metrics.ctr.toFixed(2)}%</span>
                  <span>Gasto: {fmt(ad.metrics.spend)}</span>
                  {ad.metrics.cpa !== null && <span>CPA: {fmt(ad.metrics.cpa)}</span>}
                  {ad.metrics.frequency > 0 && <span>Freq: {ad.metrics.frequency.toFixed(1)}</span>}
                </div>
                {!compact && ad.reasons.length > 0 && (
                  <div className="mt-2 space-y-0.5">
                    {ad.reasons.map((r, i) => <p key={i} className="text-xs text-muted-foreground">• {r}</p>)}
                    <p className="text-xs font-medium mt-1">{ad.recommendation}</p>
                  </div>
                )}
              </div>
              {renderAction && <div className="shrink-0">{renderAction(ad)}</div>}
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
