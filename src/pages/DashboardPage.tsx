import { useState, useMemo, useRef } from "react";
import { SetupProgressCard } from "@/components/SetupProgressCard";
import { useQuery } from "@tanstack/react-query";
import { motion } from "motion/react";

import { useNavigate } from "react-router-dom";
import { useAuthStore } from "@/store/useAuthStore";
import { useAccountInsights, useMultiAccountInsights } from "@/hooks/useAccountInsights";
import { useAccountBilling } from "@/hooks/useAccountBilling";
import { AccountSelector } from "@/components/AccountSelector";
import { aggregateAccountRows, aggregateDailyRows, aggregateCampaignRows } from "@/lib/aggregateInsights";
import { useUpdateCampaign } from "@/hooks/useCampaignMutations";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart";
import { LineChart, Line, XAxis, YAxis, CartesianGrid } from "recharts";
import { Alert, AlertTitle, AlertDescription } from "@/components/ui/alert";
import { DollarSign, Eye, MousePointerClick, Percent, TrendingUp, Loader2, Users, ArrowLeftRight, AlertTriangle, Bug, ShoppingCart, BarChart3, Pause, Rocket, Heart, Wallet, TrendingDown, Store } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { ConnectionBanner } from "@/components/ConnectionBanner";
import { Button } from "@/components/ui/button";
import { KpiCardWithDelta } from "@/components/KpiCardWithDelta";
import { ExportButton } from "@/components/ExportButton";
import { getPreviousPeriodRange, getPresetTimeRange, getPresetDays, calculateDelta, isDeltaPositive } from "@/lib/periodUtils";
import type { DatePreset } from "@/lib/periodUtils";
import { AttributionSelector, parseAttributionWindows } from "@/components/AttributionSelector";
import { CustomDateRangePicker } from "@/components/CustomDateRangePicker";
import { DashboardBreakdowns } from "@/components/DashboardBreakdowns";
import { computeRoas, computeConversions, computeRevenue, parseNumeric, type ExtendedInsightsRow } from "@/lib/facebook-api/types";
import { computeHealthScore, classifyCampaigns, computeBudgetProjection, detectAnomalies } from "@/lib/strategicInsights";
import type { ClassifiedCampaign } from "@/lib/strategicInsights";
import { AIInsightsPanel } from "@/components/AIInsightsPanel";
import { useIntegrationsStore } from "@/store/useIntegrationsStore";
import { executeShopifyTool } from "@/lib/agent/shopify-executor";

const DATE_PRESETS = [
  { label: "7d", value: "last_7d" as DatePreset },
  { label: "14d", value: "last_14d" as DatePreset },
  { label: "30d", value: "last_30d" as DatePreset },
  { label: "60d", value: "last_60d" as DatePreset },
  { label: "90d", value: "last_90d" as DatePreset },
  { label: "Este mês", value: "this_month" as DatePreset },
  { label: "Mês anterior", value: "last_month" as DatePreset },
];

const INSIGHT_FIELDS = [
  "impressions", "clicks", "spend", "ctr", "cpc", "cpm",
  "reach", "frequency", "actions", "cost_per_action_type",
  "action_values", "purchase_roas",
];

const chartConfig = {
  spend: { label: "Gasto (R$)", color: "hsl(247 100% 71%)" },
  clicks: { label: "Cliques", color: "hsl(75 99% 45%)" },
};

function formatCurrency(value: string | number): string {
  const num = typeof value === "string" ? parseFloat(value) : value;
  if (isNaN(num)) return "R$ 0,00";
  return num.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

function formatNumber(value: string | number): string {
  const num = typeof value === "string" ? parseFloat(value) : Math.round(value);
  if (isNaN(num)) return "0";
  return num.toLocaleString("pt-BR");
}

function formatPercent(value: string | number): string {
  const num = typeof value === "string" ? parseFloat(value) : value;
  if (isNaN(num)) return "0,00%";
  return `${num.toFixed(2)}%`;
}

const EXPORT_COLUMNS = [
  { key: "campaign_name", label: "Campanha" },
  { key: "spend", label: "Gasto" },
  { key: "clicks", label: "Cliques" },
  { key: "ctr", label: "CTR" },
];

function getDashboardDates(preset: string, customRange: { since: string; until: string } | null) {
  if (customRange) return customRange;
  const timeRange = getPresetTimeRange(preset as DatePreset);
  if (timeRange) return timeRange;
  const days = getPresetDays(preset as DatePreset);
  const to = new Date();
  const from = new Date();
  from.setDate(from.getDate() - days);
  return {
    since: from.toISOString().split("T")[0],
    until: to.toISOString().split("T")[0],
  };
}

export default function DashboardPage() {
  const navigate = useNavigate();
  const { selectedAccount, accounts, isAllAccounts, token } = useAuthStore();
  const singleAccountId = selectedAccount?.id;
  const isConnected = !!token && (isAllAccounts ? accounts.length > 0 : !!singleAccountId);
  const [datePreset, setDatePreset] = useState<DatePreset>("last_7d");
  const [customRange, setCustomRange] = useState<{ since: string; until: string } | null>(null);
  const [compareMode, setCompareMode] = useState(false);
  const [attribution, setAttribution] = useState("7d_click,1d_view");
  const [showDebug, setShowDebug] = useState(false);
  

  const updateCampaign = useUpdateCampaign();
  const { data: billingData } = useAccountBilling(isAllAccounts ? undefined : (singleAccountId ?? undefined));

  const isCustom = datePreset === "custom";
  const presetTimeRange = getPresetTimeRange(datePreset);

  // Build params based on preset or custom range
  const dateParams = isCustom && customRange
    ? { time_range: customRange }
    : presetTimeRange
      ? { time_range: presetTimeRange }
      : { date_preset: datePreset };

  // ── SINGLE-ACCOUNT MODE QUERIES ──────────────────────────────
  const singleId = isAllAccounts ? undefined : (singleAccountId ?? undefined);
  const { data: kpiDataSingle, isLoading: kpiLoadingSingle, error: kpiError } = useAccountInsights(
    singleId,
    { fields: INSIGHT_FIELDS, ...dateParams, level: "account", action_attribution_windows: parseAttributionWindows(attribution) }
  );

  const previousRange = getPreviousPeriodRange(datePreset);
  const { data: prevKpiDataSingle, error: prevError } = useAccountInsights(
    compareMode && !isCustom && !isAllAccounts ? singleId : undefined,
    { fields: INSIGHT_FIELDS, time_range: previousRange, level: "account" }
  );

  const { data: dailyDataSingle, isLoading: dailyLoadingSingle, error: dailyError } = useAccountInsights(
    singleId,
    { fields: ["spend", "clicks", "impressions", "ctr"], ...dateParams, time_increment: 1 }
  );

  const { data: allCampaignInsightsSingle, isLoading: topLoadingSingle, error: topError } = useAccountInsights(
    singleId,
    {
      fields: [...INSIGHT_FIELDS, "campaign_name", "campaign_id"],
      ...dateParams,
      level: "campaign",
      sort: ["spend_descending"],
      limit: 50,
    }
  );

  // ── ALL-ACCOUNTS MODE QUERIES (aggregated) ───────────────────
  const aggIds = isAllAccounts ? accounts.map((a) => a.id) : [];

  const kpiMulti = useMultiAccountInsights(aggIds, {
    fields: INSIGHT_FIELDS,
    ...dateParams,
    level: "account",
    action_attribution_windows: parseAttributionWindows(attribution),
  });
  const prevKpiMulti = useMultiAccountInsights(
    compareMode && !isCustom && isAllAccounts ? aggIds : [],
    { fields: INSIGHT_FIELDS, time_range: previousRange, level: "account" }
  );
  const dailyMulti = useMultiAccountInsights(aggIds, {
    fields: ["spend", "clicks", "impressions", "ctr"],
    ...dateParams,
    time_increment: 1,
  });
  const topMulti = useMultiAccountInsights(aggIds, {
    fields: [...INSIGHT_FIELDS, "campaign_name", "campaign_id"],
    ...dateParams,
    level: "campaign",
    sort: ["spend_descending"],
    limit: 20,
  });

  // ── UNIFIED VIEW (single or aggregated) ──────────────────────
  const kpiLoading = isAllAccounts ? kpiMulti.isLoading : kpiLoadingSingle;
  const dailyLoading = isAllAccounts ? dailyMulti.isLoading : dailyLoadingSingle;
  const topLoading = isAllAccounts ? topMulti.isLoading : topLoadingSingle;

  const aggregatedRow = useMemo(
    () => isAllAccounts ? aggregateAccountRows(kpiMulti.rows as ExtendedInsightsRow[]) : null,
    [isAllAccounts, kpiMulti.rows]
  );
  const aggregatedPrevRow = useMemo(
    () => isAllAccounts ? aggregateAccountRows(prevKpiMulti.rows as ExtendedInsightsRow[]) : null,
    [isAllAccounts, prevKpiMulti.rows]
  );

  const kpiData = isAllAccounts
    ? (aggregatedRow ? { data: [aggregatedRow] } : { data: [] })
    : kpiDataSingle;
  const prevKpiData = isAllAccounts
    ? (aggregatedPrevRow ? { data: [aggregatedPrevRow] } : { data: [] })
    : prevKpiDataSingle;
  const dailyData = isAllAccounts
    ? { data: aggregateDailyRows(dailyMulti.rows) }
    : dailyDataSingle;
  const allCampaignInsights = isAllAccounts
    ? { data: aggregateCampaignRows(topMulti.rows, 50) }
    : allCampaignInsightsSingle;

  const accountId = isAllAccounts ? undefined : singleAccountId;

  // Shopify real revenue — only when connected
  const { shopify } = useIntegrationsStore();
  const { data: shopifyData } = useQuery({
    queryKey: ["dashboard-shopify", datePreset, customRange],
    queryFn: async () => {
      const { since, until } = getDashboardDates(datePreset, customRange);
      const raw = await executeShopifyTool("get_shopify_revenue_summary", {
        created_at_min: since + "T00:00:00-03:00",
        created_at_max: until + "T23:59:59-03:00",
        financial_status: "paid",
      });
      const parsed = JSON.parse(raw);
      if (parsed.error) return null;
      return parsed as { order_count: number; total_revenue: string; aov: string; currency: string };
    },
    enabled: shopify.isConnected && isConnected && !isAllAccounts,
    staleTime: 5 * 60 * 1000,
  });

  const apiErrors = [
    kpiError && { source: "KPI (account-level insights)", message: (kpiError as Error).message },
    prevError && { source: "Comparação de período", message: (prevError as Error).message },
    dailyError && { source: "Dados diários (trend)", message: (dailyError as Error).message },
    topError && { source: "Campanhas", message: (topError as Error).message },
  ].filter(Boolean) as { source: string; message: string }[];

  if (!isConnected) {
    return (
      <div className="space-y-6">
        <div className="flex items-start justify-between flex-wrap gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Dashboard</h1>
            <p className="text-muted-foreground">Visão geral da performance</p>
          </div>
          <AccountSelector />
        </div>
        <ConnectionBanner />
      </div>
    );
  }


  const row = kpiData?.data?.[0] as ExtendedInsightsRow | undefined;
  const prevRow = prevKpiData?.data?.[0] as ExtendedInsightsRow | undefined;

  const roas = row ? computeRoas(row) : 0;
  const conversions = row ? computeConversions(row) : 0;
  const revenue = row ? computeRevenue(row) : 0;
  const prevRoas = prevRow ? computeRoas(prevRow) : 0;
  const prevConversions = prevRow ? computeConversions(prevRow) : 0;
  const prevRevenue = prevRow ? computeRevenue(prevRow) : 0;

  // Strategic computations
  const healthScore = useMemo(() => row ? computeHealthScore(row, prevRow) : null, [row, prevRow]);

  const classified = useMemo(() => {
    const rows = (allCampaignInsights?.data || []) as ExtendedInsightsRow[];
    return rows.length > 0 ? classifyCampaigns(rows) : [];
  }, [allCampaignInsights]);

  const winners = useMemo(() => classified.filter(c => c.classification === "winner").slice(0, 3), [classified]);
  const bleeders = useMemo(() => classified.filter(c => c.classification === "bleeder").slice(0, 3), [classified]);

  const budgetProjection = useMemo(() => {
    if (!row) return null;
    const totalSpend = parseNumeric(row.spend);
    const days = getPresetDays(datePreset);
    const spendCap = billingData?.spend_cap ? parseInt(billingData.spend_cap, 10) / 100 : undefined;
    return computeBudgetProjection(totalSpend, days, spendCap);
  }, [row, datePreset, billingData]);

  const anomalies = useMemo(() => {
    if (!row || !prevRow || !compareMode) return [];
    return detectAnomalies(row, prevRow);
  }, [row, prevRow, compareMode]);

  // Real ROAS from Shopify (declared before useMemo that references them)
  const shopifyRevenue = shopifyData ? parseFloat(shopifyData.total_revenue) : null;
  const metaSpend = row ? parseNumeric(row.spend) : 0;
  const realRoas = shopifyRevenue !== null && metaSpend > 0 ? shopifyRevenue / metaSpend : null;

  const insightPrompt = useMemo(() => {
    if (!row) return null;

    const freq = parseNumeric(row.frequency);
    const ctr = parseNumeric(row.ctr);
    const cpc = parseNumeric(row.cpc);
    const cpm = parseNumeric(row.cpm);
    const totalSpend = parseNumeric(row.spend);

    const campaignCount = (allCampaignInsights?.data || []).length;
    const topCampaigns = (allCampaignInsights?.data || []).slice(0, 6).map((c: any) => {
      const cr = computeRoas(c as ExtendedInsightsRow);
      const cc = computeConversions(c as ExtendedInsightsRow);
      const cpaVal = cc > 0 ? parseNumeric(c.spend) / cc : null;
      return {
        campanha: c.campaign_name,
        status: cr >= 2 ? "winner" : cr >= 1 ? "neutro" : parseNumeric(c.spend) > 0 ? "bleeder" : "sem dados",
        roas: cr > 0 ? `${cr.toFixed(2)}x` : "sem conversão",
        participacao_budget: totalSpend > 0 ? `${((parseNumeric(c.spend) / totalSpend) * 100).toFixed(0)}% do gasto` : "—",
        cpa: cpaVal ? `R$${cpaVal.toFixed(0)}` : "—",
      };
    });

    const hasHighFreq = freq > 3.5;
    const hasLowCtr = ctr < 0.8;
    const hasMultipleWinners = topCampaigns.filter(c => c.status === "winner").length > 1;
    const hasBleeders = topCampaigns.filter(c => c.status === "bleeder").length > 0;

    return `Contexto: conta Meta Ads com ${campaignCount} campanhas. Período analisado: ${datePreset.replace("last_", "últimos ").replace("d", " dias").replace("this_month", "mês atual").replace("last_month", "mês anterior")}.

SITUAÇÃO ATUAL:
- Frequência média: ${freq.toFixed(1)} ${hasHighFreq ? "(acima do ideal)" : "(dentro do normal)"}
- CTR médio: ${ctr.toFixed(2)}% ${hasLowCtr ? "(abaixo de 1% — possível problema de relevância)" : "(razoável)"}
- CPC médio: R$${cpc.toFixed(2)}, CPM: R$${cpm.toFixed(0)}
- ROAS consolidado: ${roas > 0 ? `${roas.toFixed(2)}x` : "sem dados de conversão"}
- Conversões totais: ${conversions > 0 ? conversions : "nenhuma rastreada"}
${healthScore ? `- Saúde da conta: ${healthScore.label} (${healthScore.overall}/100)` : ""}

DISTRIBUIÇÃO DAS CAMPANHAS:
${topCampaigns.map(c => `- ${c.campanha}: ${c.status}, ROAS ${c.roas}, ${c.participacao_budget}, CPA ${c.cpa}`).join("\n")}

${hasHighFreq ? "⚠ Frequência elevada detectada — risco de fadiga de audiência." : ""}
${hasMultipleWinners ? "✓ Múltiplas campanhas com ROAS positivo." : ""}
${hasBleeders ? "⚠ Há campanhas consumindo budget sem retorno." : ""}

Interprete o momento desta conta e escreva 3 insights para o gestor.${shopifyRevenue !== null ? `

RECEITA REAL (Shopify): R$${shopifyRevenue.toFixed(2)} | ROAS real: ${realRoas ? realRoas.toFixed(2) + "x" : "N/A"} vs ROAS Meta pixel: ${roas.toFixed(2)}x` : ""}`;
  }, [row, allCampaignInsights, datePreset, roas, conversions, healthScore, shopifyRevenue, realRoas]);

  const getDelta = (metric: string) => {
    if (!compareMode || !row || !prevRow) return undefined;
    if (metric === "roas") return calculateDelta(roas, prevRoas);
    if (metric === "conversions") return calculateDelta(conversions, prevConversions);
    if (metric === "revenue") return calculateDelta(revenue, prevRevenue);
    const curr = parseFloat((row as any)[metric] || "0");
    const prev = parseFloat((prevRow as any)[metric] || "0");
    return calculateDelta(curr, prev);
  };

  const metrics = [
    { title: "Gasto", value: row ? formatCurrency(row.spend) : "—", icon: DollarSign, metric: "spend" },
    { title: "Impressões", value: row ? formatNumber(row.impressions) : "—", icon: Eye, metric: "impressions" },
    { title: "Cliques", value: row ? formatNumber(row.clicks) : "—", icon: MousePointerClick, metric: "clicks" },
    { title: "CTR", value: row ? formatPercent(row.ctr) : "—", icon: Percent, metric: "ctr" },
    { title: "CPC", value: row ? formatCurrency(row.cpc) : "—", icon: TrendingUp, metric: "cpc" },
    { title: "Alcance", value: row ? formatNumber(row.reach) : "—", icon: Users, metric: "reach" },
    { title: "ROAS", value: roas > 0 ? `${roas.toFixed(2)}x` : "—", icon: BarChart3, metric: "roas" },
    { title: "Conversões", value: conversions > 0 ? formatNumber(conversions) : "—", icon: ShoppingCart, metric: "conversions" },
    { title: "Receita", value: revenue > 0 ? formatCurrency(revenue) : "—", icon: DollarSign, metric: "revenue" },
  ];

  

  const chartData = dailyData?.data?.map((d) => ({
    date: d.date_start?.slice(5),
    spend: parseFloat(d.spend || "0"),
    clicks: parseInt(d.clicks || "0", 10),
  })) || [];

  const handleCustomRange = (range: { since: string; until: string }) => {
    setCustomRange(range);
    setDatePreset("custom" as DatePreset);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between flex-wrap gap-4">
        <div>
          <h1 className="page-title">Dashboard</h1>
          <p className="page-subtitle">Visão geral da performance</p>
        </div>
        <div className="flex gap-2 flex-wrap items-center">
          <AccountSelector />
          <Button
            variant={compareMode ? "default" : "outline"}
            size="sm"
            onClick={() => setCompareMode(!compareMode)}
          >
            <ArrowLeftRight className="mr-2 h-4 w-4" />
            Comparar
          </Button>
          <AttributionSelector value={attribution} onChange={setAttribution} />
          {DATE_PRESETS.map((p) => (
            <Button
              key={p.value}
              variant={datePreset === p.value ? "default" : "outline"}
              size="sm"
              onClick={() => { setDatePreset(p.value); setCustomRange(null); }}
            >
              {p.label}
            </Button>
          ))}
          <CustomDateRangePicker onApply={handleCustomRange} />
        </div>
      </div>

      <SetupProgressCard />

      {/* Error Alerts */}
      {apiErrors.length > 0 && (
        <Alert variant="destructive">
          <AlertTriangle className="h-4 w-4" />
          <AlertTitle>Erro na API do Facebook ({apiErrors.length} requisição(ões) falharam)</AlertTitle>
          <AlertDescription>
            <ul className="mt-2 space-y-1 text-sm">
              {apiErrors.map((err, i) => (
                <li key={i}>
                  <strong>{err.source}:</strong>{" "}
                  <code className="bg-destructive/10 px-1 py-0.5 rounded text-xs break-all">{err.message}</code>
                </li>
              ))}
            </ul>
            <Button
              variant="outline"
              size="sm"
              className="mt-3"
              onClick={() => setShowDebug((v) => !v)}
            >
              <Bug className="mr-2 h-3 w-3" />
              {showDebug ? "Ocultar" : "Mostrar"} Debug Info
            </Button>
            {showDebug && (
              <pre className="mt-2 p-3 bg-muted rounded text-xs overflow-auto max-h-48">
{JSON.stringify({
  accountId,
  datePreset,
  customRange,
  attribution,
  parsedWindows: parseAttributionWindows(attribution),
  kpiDataRaw: kpiData ?? "null",
  dailyDataRaw: dailyData ?? "null",
  topCampaignsRaw: allCampaignInsights ?? "null",
}, null, 2)}
              </pre>
            )}
          </AlertDescription>
        </Alert>
      )}

      {/* KPI Cards — 3 rows of 3, staggered */}
      <motion.div
        className="grid gap-4 grid-cols-3"
        initial="hidden"
        animate="visible"
        variants={{
          hidden: {},
          visible: { transition: { staggerChildren: 0.06 } },
        }}
      >
        {metrics.map((m, i) => {
          const delta = getDelta(m.metric);
          return (
            <motion.div
              key={m.title}
              variants={{
                hidden: { opacity: 0, y: 16 },
                visible: { opacity: 1, y: 0, transition: { duration: 0.35, ease: [0.4, 0, 0.2, 1] } },
              }}
            >
              <KpiCardWithDelta
                title={m.title}
                value={m.value}
                icon={m.icon}
                isLoading={kpiLoading}
                delta={delta}
                deltaPositive={delta != null ? isDeltaPositive(m.metric, delta) : undefined}
              />
            </motion.div>
          );
        })}
      </motion.div>

      {/* Shopify Real Revenue Card */}
      {shopify.isConnected && shopifyData && (
        <Card className="border-primary/20 bg-primary/5">
          <CardContent className="pt-4 pb-3">
            <div className="flex items-center justify-between flex-wrap gap-4">
              <div className="flex items-center gap-2">
                <Store className="h-4 w-4 text-primary" />
                <span className="text-sm font-medium">Receita Real — Shopify</span>
                <span className="text-xs text-muted-foreground">({shopifyData.order_count} pedidos pagos)</span>
              </div>
              <div className="flex items-center gap-6">
                <div className="text-right">
                  <p className="text-xs text-muted-foreground">Receita real</p>
                  <p className="text-lg font-bold font-mono">{formatCurrency(shopifyData.total_revenue)}</p>
                </div>
                <div className="text-right">
                  <p className="text-xs text-muted-foreground">ROAS real</p>
                  <p className={`text-lg font-bold font-mono ${realRoas && realRoas >= (roas * 0.9) ? "text-success" : "text-warning"}`}>
                    {realRoas ? `${realRoas.toFixed(2)}x` : "—"}
                  </p>
                </div>
                {roas > 0 && realRoas !== null && (
                  <div className="text-right">
                    <p className="text-xs text-muted-foreground">ROAS Meta (pixel)</p>
                    <p className="text-lg font-bold font-mono text-muted-foreground">{roas.toFixed(2)}x</p>
                  </div>
                )}
              </div>
            </div>
            {roas > 0 && realRoas !== null && Math.abs(roas - realRoas) > 0.1 && (
              <p className="text-xs text-muted-foreground mt-2">
                {realRoas < roas
                  ? `⚠ ROAS real ${((1 - realRoas / roas) * 100).toFixed(0)}% menor que o reportado pelo pixel — possível over-attribution.`
                  : `✓ ROAS real alinhado com o reportado pelo pixel.`}
              </p>
            )}
          </CardContent>
        </Card>
      )}

      {/* AI Insights */}
      <AIInsightsPanel prompt={insightPrompt} context="Dashboard" />

      {/* Strategic: Health Score + Budget Intelligence */}
      {row && (
        <div className="grid gap-4 lg:grid-cols-2">
          {/* Health Score */}
          {healthScore && (
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2"><Heart className="h-5 w-5" />Saúde da Conta</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="flex items-center gap-6">
                  <div className={`flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl text-white text-2xl font-bold font-mono tabular-nums ${healthScore.color}`}>
                    {healthScore.overall}
                  </div>
                  <div className="flex-1 space-y-2">
                    <p className="text-base font-semibold">{healthScore.label}</p>
                    <div className="grid grid-cols-2 gap-x-4 gap-y-1.5">
                      {healthScore.signals.map((s) => (
                        <div key={s.name} className="flex items-center gap-1.5 text-xs">
                          <span className={`h-1.5 w-1.5 rounded-full shrink-0 ${s.status === "good" ? "bg-success" : s.status === "warning" ? "bg-warning" : "bg-destructive"}`} />
                          <span className="text-muted-foreground">{s.name}:</span>
                          <span className="font-medium text-foreground">{s.detail}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Budget Intelligence */}
          {budgetProjection && (
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2"><Wallet className="h-5 w-5" />Inteligência de Orçamento</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <p className="text-muted-foreground">Burn rate diário</p>
                    <p className="text-lg font-semibold">{formatCurrency(budgetProjection.dailyBurnRate)}</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Projeção mensal</p>
                    <p className="text-lg font-semibold">{formatCurrency(budgetProjection.projectedMonthlySpend)}</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Dias restantes no mês</p>
                    <p className="text-lg font-semibold">{budgetProjection.daysRemaining}</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">
                      {budgetProjection.budgetRemaining !== null ? "Orçamento restante" : "Gasto no período"}
                    </p>
                    <p className="text-lg font-semibold">
                      {budgetProjection.budgetRemaining !== null
                        ? formatCurrency(budgetProjection.budgetRemaining)
                        : formatCurrency(budgetProjection.totalSpentPeriod)}
                    </p>
                  </div>
                </div>
                {budgetProjection.budgetRemaining !== null && budgetProjection.daysUntilExhaustion !== null && (
                  <div className="space-y-1">
                    <div className="flex justify-between text-xs text-muted-foreground">
                      <span>Consumo do budget</span>
                      <span>{budgetProjection.daysUntilExhaustion}d até exaustão</span>
                    </div>
                    <Progress
                      value={Math.min(100, 100 - (budgetProjection.budgetRemaining / (budgetProjection.totalSpentPeriod + budgetProjection.budgetRemaining)) * 100)}
                      className={`h-2 ${budgetProjection.burnRateStatus === "critical" ? "[&>div]:bg-destructive" : budgetProjection.burnRateStatus === "warning" ? "[&>div]:bg-warning" : "[&>div]:bg-success"}`}
                    />
                  </div>
                )}
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {/* Winners vs Bleeders */}
      {(winners.length > 0 || bleeders.length > 0) && (
        <div className="grid gap-4 lg:grid-cols-2">
          <CampaignClassTable
            title="Winners"
            icon={<Rocket className="h-4 w-4 text-success" />}
            items={winners}
            badgeVariant="success"
            emptyText="Nenhuma campanha com ROAS >= 2x"
            onNavigate={(id) => navigate(`/campaigns/${id}`)}
          />
          <CampaignClassTable
            title="Bleeders"
            icon={<TrendingDown className="h-4 w-4 text-destructive" />}
            items={bleeders}
            badgeVariant="destructive"
            emptyText="Nenhuma campanha com prejuízo"
            onNavigate={(id) => navigate(`/campaigns/${id}`)}
            onPause={(id) => updateCampaign.mutate({ campaignId: id, data: { status: "PAUSED" } })}
          />
        </div>
      )}

      {/* Anomaly Alerts */}
      {anomalies.length > 0 && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2"><AlertTriangle className="h-5 w-5" />Alertas de Anomalia</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {anomalies.map((a) => (
                <div key={a.metric} className={`rounded-lg border p-3 ${a.severity === "critical" ? "border-destructive/30 bg-destructive/5" : a.severity === "warning" ? "border-warning/30 bg-warning/5" : "border-border bg-card"}`}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-sm truncate">{a.metricLabel}</span>
                    <Badge variant={a.isPositive ? "success" : "destructive"}>
                      {a.changePercent > 0 ? "+" : ""}{a.changePercent.toFixed(0)}%
                    </Badge>
                  </div>
                  <p className="text-xs text-muted-foreground mt-1 font-mono tabular-nums">{a.previous.toFixed(2)} → {a.current.toFixed(2)}</p>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Daily chart */}
      <Card>
        <CardHeader><CardTitle>Performance diária</CardTitle></CardHeader>
        <CardContent>
          {dailyLoading ? (
            <div className="flex items-center justify-center h-64"><Loader2 className="h-8 w-8 animate-spin text-muted-foreground" /></div>
          ) : chartData.length > 0 ? (
            <ChartContainer config={chartConfig} className="h-64 w-full">
              <LineChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                <XAxis dataKey="date" className="text-xs" />
                <YAxis className="text-xs" />
                <ChartTooltip content={<ChartTooltipContent />} />
                <Line type="monotone" dataKey="spend" stroke="var(--color-spend)" strokeWidth={2} dot={false} />
                <Line type="monotone" dataKey="clicks" stroke="var(--color-clicks)" strokeWidth={2} dot={false} />
              </LineChart>
            </ChartContainer>
          ) : (
            <p className="text-center text-muted-foreground py-12">Sem dados para o período.</p>
          )}
        </CardContent>
      </Card>

      {/* Breakdowns */}
      {!isAllAccounts && accountId && (
        <DashboardBreakdowns accountId={accountId} datePreset={datePreset} dateParams={dateParams} />
      )}

      {/* Top campaigns */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>Top Campanhas por Gasto</CardTitle>
          <ExportButton data={allCampaignInsights?.data || []} columns={EXPORT_COLUMNS} filename="top-campanhas" />
        </CardHeader>
        <CardContent>
          {topLoading ? (
            <div className="space-y-2">{[...Array(5)].map((_, i) => <Skeleton key={i} className="h-10 w-full" />)}</div>
          ) : allCampaignInsights?.data && allCampaignInsights.data.length > 0 ? (
            <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Campanha</TableHead>
                  <TableHead className="text-right">Gasto</TableHead>
                  <TableHead className="text-right">ROAS</TableHead>
                  <TableHead className="text-right">CPA</TableHead>
                  <TableHead className="text-right">Conv.</TableHead>
                  <TableHead className="text-right">CTR</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {allCampaignInsights.data.slice(0, 10).map((c: any) => {
                  const rr = computeRoas(c as ExtendedInsightsRow);
                  const cc = computeConversions(c as ExtendedInsightsRow);
                  const cpa = cc > 0 ? parseNumeric(c.spend) / cc : 0;
                  return (
                    <TableRow key={c.campaign_id || c.date_start} className="cursor-pointer" onClick={() => c.campaign_id && navigate(`/campaigns/${c.campaign_id}`)}>
                      <TableCell className="font-medium">{c.campaign_name || "—"}</TableCell>
                      <TableCell className="text-right">{formatCurrency(c.spend)}</TableCell>
                      <TableCell className="text-right font-medium">
                        {rr > 0 ? <span className={`font-mono tabular-nums ${rr >= 2 ? "text-success" : rr >= 1 ? "text-foreground" : "text-destructive"}`}>{rr.toFixed(2)}x</span> : "—"}
                      </TableCell>
                      <TableCell className="text-right">{cpa > 0 ? formatCurrency(cpa) : "—"}</TableCell>
                      <TableCell className="text-right">{cc > 0 ? formatNumber(cc) : "—"}</TableCell>
                      <TableCell className="text-right">{formatPercent(c.ctr)}</TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
            </div>
          ) : (
            <p className="text-center text-muted-foreground py-8">Nenhuma campanha encontrada.</p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function CampaignClassTable({
  title, icon, items, badgeVariant, emptyText, onNavigate, onPause,
}: {
  title: string;
  icon: React.ReactNode;
  items: ClassifiedCampaign[];
  badgeVariant: "success" | "destructive";
  emptyText: string;
  onNavigate: (id: string) => void;
  onPause?: (id: string) => void;
}) {
  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2">{icon}{title}</CardTitle>
      </CardHeader>
      <CardContent className="p-0">
        {items.length > 0 ? (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-6">Campanha</TableHead>
                <TableHead className="text-right">ROAS</TableHead>
                <TableHead className="text-right">Gasto</TableHead>
                <TableHead className="text-right pr-6">Conv.</TableHead>
                {onPause && <TableHead className="w-12"></TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((c) => (
                <TableRow key={c.campaign_id} className="cursor-pointer" onClick={() => onNavigate(c.campaign_id)}>
                  <TableCell className="font-medium text-sm max-w-[180px] truncate pl-6">{c.campaign_name}</TableCell>
                  <TableCell className="text-right">
                    <Badge variant={badgeVariant} className="font-mono tabular-nums">{c.roas.toFixed(2)}x</Badge>
                  </TableCell>
                  <TableCell className="text-right text-sm font-mono tabular-nums">{formatCurrency(c.spend)}</TableCell>
                  <TableCell className="text-right text-sm font-mono tabular-nums pr-6">{c.conversions > 0 ? formatNumber(c.conversions) : "0"}</TableCell>
                  {onPause && (
                    <TableCell onClick={(e) => e.stopPropagation()}>
                      <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => onPause(c.campaign_id)} title="Pausar">
                        <Pause className="h-3.5 w-3.5 text-destructive" />
                      </Button>
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : (
          <p className="text-sm text-muted-foreground text-center py-6">{emptyText}</p>
        )}
      </CardContent>
    </Card>
  );
}
