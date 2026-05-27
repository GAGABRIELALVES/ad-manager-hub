import { useState } from "react";
import { useParams, Link } from "react-router-dom";
import { useAdDetail } from "@/hooks/useAdDetail";
import { useEntityInsights } from "@/hooks/useEntityInsights";
import { useCreativeDetail } from "@/hooks/useCreativeDetail";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart";
import { LineChart, Line, XAxis, YAxis, CartesianGrid } from "recharts";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "@/components/ui/breadcrumb";
import { DollarSign, Eye, MousePointerClick, Percent, TrendingUp, Users, Loader2, Pencil, ExternalLink, Image as ImageIcon, Copy, AlertCircle, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AdPreviewPanel } from "@/components/AdPreviewPanel";
import { BreakdownCharts } from "@/components/BreakdownCharts";
import { AdReviewBadge } from "@/components/AdReviewBadge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const INSIGHT_FIELDS = ["impressions", "clicks", "spend", "ctr", "cpc", "cpm", "reach", "frequency", "actions", "cost_per_action_type"];
const chartConfig = { spend: { label: "Gasto (R$)", color: "hsl(214 89% 52%)" }, clicks: { label: "Cliques", color: "hsl(142 71% 45%)" } };

function fmt$(v: string | number) { const n = typeof v === "string" ? parseFloat(v) : v; return isNaN(n) ? "R$ 0,00" : n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" }); }
function fmtN(v: string | number) { const n = typeof v === "string" ? parseInt(String(v), 10) : v; return isNaN(n) ? "0" : n.toLocaleString("pt-BR"); }
function fmtP(v: string | number) { const n = typeof v === "string" ? parseFloat(v) : v; return isNaN(n) ? "0,00%" : `${n.toFixed(2)}%`; }

const DATE_PRESETS = [
  { value: "last_7d", label: "Últimos 7 dias" },
  { value: "last_14d", label: "Últimos 14 dias" },
  { value: "last_30d", label: "Últimos 30 dias" },
  { value: "last_90d", label: "Últimos 90 dias" },
  { value: "maximum", label: "Máximo" },
];

export default function AdDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [datePreset, setDatePreset] = useState("last_7d");
  const { data: ad, isLoading } = useAdDetail(id);

  const { data: kpi, isLoading: kpiLoading, isError: kpiError, error: kpiErrorObj, refetch: refetchKpi } = useEntityInsights(id, "ad", {
    fields: INSIGHT_FIELDS, date_preset: datePreset,
  });

  const { data: daily, isLoading: dailyLoading } = useEntityInsights(id, "ad", {
    fields: ["spend", "clicks", "impressions"], date_preset: datePreset, time_increment: 1,
  });

  const { data: creative, isLoading: creativeLoading } = useCreativeDetail(ad?.creative?.id);

  if (isLoading) return <div className="flex items-center justify-center h-64"><Loader2 className="h-8 w-8 animate-spin text-muted-foreground" /></div>;
  if (!ad) return <p className="text-center text-muted-foreground py-12">Anúncio não encontrado.</p>;

  const row = kpi?.data?.[0];
  const metrics = [
    { title: "Gasto", value: row ? fmt$(row.spend) : "—", icon: DollarSign },
    { title: "Impressões", value: row ? fmtN(row.impressions) : "—", icon: Eye },
    { title: "Cliques", value: row ? fmtN(row.clicks) : "—", icon: MousePointerClick },
    { title: "CTR", value: row ? fmtP(row.ctr) : "—", icon: Percent },
    { title: "CPC", value: row ? fmt$(row.cpc) : "—", icon: TrendingUp },
    { title: "Alcance", value: row ? fmtN(row.reach) : "—", icon: Users },
  ];

  const chartData = daily?.data?.map((d: any) => ({
    date: d.date_start?.slice(5), spend: parseFloat(d.spend || "0"), clicks: parseInt(d.clicks || "0", 10),
  })) || [];

  return (
    <div className="space-y-6">
      <Breadcrumb>
        <BreadcrumbList>
          <BreadcrumbItem><BreadcrumbLink asChild><Link to="/dashboard">Dashboard</Link></BreadcrumbLink></BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem><BreadcrumbLink asChild><Link to="/ads">Anúncios</Link></BreadcrumbLink></BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem><BreadcrumbPage>{ad.name}</BreadcrumbPage></BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>

      <div className="flex items-center gap-3 flex-wrap">
        <h1 className="text-2xl font-bold tracking-tight">{ad.name}</h1>
        <StatusBadge status={ad.effective_status} />
        <div className="ml-auto flex gap-2 items-center">
          <Select value={datePreset} onValueChange={setDatePreset}>
            <SelectTrigger className="w-[180px] h-8 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {DATE_PRESETS.map((p) => (
                <SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button variant="outline" size="sm" asChild><Link to={`/ads/new?duplicate=${id}`}><Copy className="mr-2 h-4 w-4" />Duplicar</Link></Button>
          <Button variant="outline" size="sm" asChild><Link to={`/ads/${id}/edit`}><Pencil className="mr-2 h-4 w-4" />Editar</Link></Button>
        </div>
      </div>

      {ad.creative?.id && (
        <Card>
          <CardHeader><CardTitle className="text-sm">Criativo</CardTitle></CardHeader>
          <CardContent>
            {creativeLoading ? (
              <div className="flex gap-4">
                <Skeleton className="w-48 h-48 rounded-lg shrink-0" />
                <div className="space-y-2 flex-1">
                  <Skeleton className="h-5 w-40" />
                  <Skeleton className="h-4 w-full" />
                  <Skeleton className="h-4 w-3/4" />
                </div>
              </div>
            ) : creative ? (
              <div className="flex gap-4">
                {(creative.thumbnail_url || creative.image_url) && (
                  <div className="w-48 h-48 shrink-0 rounded-lg overflow-hidden bg-muted">
                    <img
                      src={creative.thumbnail_url || creative.image_url}
                      alt={creative.name}
                      className="w-full h-full object-cover"
                      onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }}
                    />
                  </div>
                )}
                {!creative.thumbnail_url && !creative.image_url && (
                  <div className="w-48 h-48 shrink-0 rounded-lg bg-muted flex items-center justify-center">
                    <ImageIcon className="h-8 w-8 text-muted-foreground" />
                  </div>
                )}
                <div className="space-y-2 flex-1 min-w-0">
                  <p className="font-medium">{creative.name}</p>
                  {creative.title && (
                    <div>
                      <span className="text-xs text-muted-foreground">Headline</span>
                      <p className="text-sm font-semibold">{creative.title}</p>
                    </div>
                  )}
                  {creative.body && (
                    <div>
                      <span className="text-xs text-muted-foreground">Texto</span>
                      <p className="text-sm">{creative.body.length > 200 ? creative.body.slice(0, 200) + "..." : creative.body}</p>
                    </div>
                  )}
                  {creative.call_to_action_type && (
                    <Badge variant="outline">{creative.call_to_action_type}</Badge>
                  )}
                  {(creative.link_url || creative.object_story_spec?.link_data?.link) && (
                    <div className="flex items-center gap-1.5">
                      <ExternalLink className="h-3 w-3 text-muted-foreground" />
                      <p className="text-xs text-muted-foreground truncate">{creative.link_url || creative.object_story_spec?.link_data?.link}</p>
                    </div>
                  )}
                  <p className="text-xs text-muted-foreground">ID: {creative.id}</p>
                </div>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">ID: {ad.creative.id}</p>
            )}
          </CardContent>
        </Card>
      )}

      {kpiError && (
        <Card className="border-destructive/50 bg-destructive/5">
          <CardContent className="flex items-center gap-3 py-4">
            <AlertCircle className="h-5 w-5 text-destructive shrink-0" />
            <div className="flex-1">
              <p className="text-sm font-medium text-destructive">Erro ao carregar métricas</p>
              <p className="text-xs text-muted-foreground">{(kpiErrorObj as Error)?.message || "Tente novamente ou altere o período."}</p>
            </div>
            <Button variant="outline" size="sm" onClick={() => refetchKpi()}>
              <RefreshCw className="mr-2 h-3 w-3" />Tentar novamente
            </Button>
          </CardContent>
        </Card>
      )}

      <div className="grid gap-4 grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        {metrics.map((m) => (
          <Card key={m.title}>
            <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
              <CardTitle className="text-sm font-medium text-muted-foreground">{m.title}</CardTitle>
              <m.icon className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              {kpiLoading ? <Skeleton className="h-7 w-20" /> : <div className="text-2xl font-bold">{m.value}</div>}
            </CardContent>
          </Card>
        ))}
      </div>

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
          ) : <p className="text-center text-muted-foreground py-12">Sem dados para o período.</p>}
        </CardContent>
      </Card>

      <BreakdownCharts entityId={id!} entityType="ad" datePreset={datePreset} />

      {/* Ad Review Status */}
      {ad.ad_review_feedback && (
        <Card>
          <CardHeader><CardTitle className="text-sm">Status de Revisão</CardTitle></CardHeader>
          <CardContent>
            <div className="flex items-center gap-3">
              <AdReviewBadge reviewFeedback={ad.ad_review_feedback} />
              {Object.entries(ad.ad_review_feedback).map(([key, val]) =>
                val.reason ? <p key={key} className="text-sm text-muted-foreground">{val.reason}</p> : null
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Ad Preview by Placement */}
      {id && <AdPreviewPanel adId={id} />}
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  switch (status) {
    case "ACTIVE": return <Badge className="bg-[hsl(var(--success))] text-[hsl(var(--success-foreground))]">Active</Badge>;
    case "PAUSED": return <Badge variant="secondary">Paused</Badge>;
    case "CAMPAIGN_PAUSED": return <Badge className="bg-[hsl(var(--warning))] text-[hsl(var(--warning-foreground))]">Campaign Paused</Badge>;
    case "ADSET_PAUSED": return <Badge className="bg-[hsl(var(--warning))] text-[hsl(var(--warning-foreground))]">Ad Set Paused</Badge>;
    case "ARCHIVED": return <Badge variant="outline">Archived</Badge>;
    default: return <Badge variant="outline">{status}</Badge>;
  }
}
