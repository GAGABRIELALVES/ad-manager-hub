import { useState, useEffect } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { useCampaignDetail } from "@/hooks/useCampaignDetail";
import { useEntityInsights } from "@/hooks/useEntityInsights";
import { useQuery } from "@tanstack/react-query";
import { getAdSetsByCampaign } from "@/lib/facebook-api/adsets";
import { useCampaignLabels, useLabelAssignments, useAssignLabel, useUnassignLabel } from "@/hooks/useCampaignLabels";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart";
import { LineChart, Line, XAxis, YAxis, CartesianGrid } from "recharts";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "@/components/ui/breadcrumb";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { DollarSign, Eye, MousePointerClick, Percent, TrendingUp, Users, Loader2, Copy, Tags, AlertCircle, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { BreakdownCharts } from "@/components/BreakdownCharts";
import { LabelBadge } from "@/components/LabelBadge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const INSIGHT_FIELDS = ["impressions", "clicks", "spend", "ctr", "cpc", "cpm", "reach", "frequency", "actions", "cost_per_action_type"];
const chartConfig = { spend: { label: "Gasto (R$)", color: "hsl(214 89% 52%)" }, clicks: { label: "Cliques", color: "hsl(142 71% 45%)" } };

function fmt$(v: string | number) { const n = typeof v === "string" ? parseFloat(v) : v; return isNaN(n) ? "R$ 0,00" : n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" }); }
function fmtN(v: string | number) { const n = typeof v === "string" ? parseInt(String(v), 10) : v; return isNaN(n) ? "0" : n.toLocaleString("pt-BR"); }
function fmtP(v: string | number) { const n = typeof v === "string" ? parseFloat(v) : v; return isNaN(n) ? "0,00%" : `${n.toFixed(2)}%`; }
function fmtBudget(c?: string) { if (!c) return "—"; return (parseInt(c, 10) / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" }); }

const DATE_PRESETS = [
  { value: "last_7d", label: "Últimos 7 dias" },
  { value: "last_14d", label: "Últimos 14 dias" },
  { value: "last_30d", label: "Últimos 30 dias" },
  { value: "last_90d", label: "Últimos 90 dias" },
  { value: "maximum", label: "Máximo" },
];

export default function CampaignDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [datePreset, setDatePreset] = useState("last_7d");
  const { data: campaign, isLoading } = useCampaignDetail(id);

  // Labels
  const [userId, setUserId] = useState<string>();
  const { data: labels } = useCampaignLabels(userId);
  const { data: assignments } = useLabelAssignments(userId);
  const assignLabel = useAssignLabel();
  const unassignLabel = useUnassignLabel();

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => { if (data.user) setUserId(data.user.id); });
  }, []);

  const campaignLabels = id && assignments && labels
    ? labels.filter((l) => assignments.some((a) => a.campaign_id === id && a.label_id === l.id))
    : [];

  const { data: kpi, isLoading: kpiLoading, isError: kpiError, error: kpiErrorObj, refetch: refetchKpi } = useEntityInsights(id, "campaign", {
    fields: INSIGHT_FIELDS, date_preset: datePreset,
  });

  const { data: daily, isLoading: dailyLoading } = useEntityInsights(id, "campaign", {
    fields: ["spend", "clicks", "impressions"], date_preset: datePreset, time_increment: 1,
  });

  const { data: adsets } = useQuery({
    queryKey: ["campaign-adsets", id],
    queryFn: () => getAdSetsByCampaign(id!, {
      fields: ["name", "effective_status", "optimization_goal", "daily_budget", "lifetime_budget"],
      limit: 50,
    }),
    enabled: !!id,
  });

  if (isLoading) return <div className="flex items-center justify-center h-64"><Loader2 className="h-8 w-8 animate-spin text-muted-foreground" /></div>;
  if (!campaign) return <p className="text-center text-muted-foreground py-12">Campanha não encontrada.</p>;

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
          <BreadcrumbItem><BreadcrumbLink asChild><Link to="/campaigns">Campanhas</Link></BreadcrumbLink></BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem><BreadcrumbPage>{campaign.name}</BreadcrumbPage></BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>

      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3 flex-wrap">
          <h1 className="text-2xl font-bold tracking-tight">{campaign.name}</h1>
          <StatusBadge status={campaign.effective_status} />
          <span className="text-sm text-muted-foreground">{campaign.objective}</span>
          {campaignLabels.map((l) => (
            <LabelBadge key={l.id} name={l.name} color={l.color} onRemove={() => id && unassignLabel.mutate({ campaignId: id, labelId: l.id })} />
          ))}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="sm"><Tags className="mr-1 h-4 w-4" />Labels</Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              {labels && labels.length > 0 ? labels.map((l) => {
                const has = campaignLabels.some((cl) => cl.id === l.id);
                return (
                  <DropdownMenuItem key={l.id} onClick={() => id && (has ? unassignLabel.mutate({ campaignId: id, labelId: l.id }) : assignLabel.mutate({ campaignId: id, labelId: l.id }))}>
                    <span className="w-3 h-3 rounded-full mr-2" style={{ backgroundColor: l.color }} />
                    {l.name} {has ? "✓" : ""}
                  </DropdownMenuItem>
                );
              }) : (
                <div className="px-3 py-2 text-sm text-muted-foreground">Nenhuma label criada</div>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => navigate(`/campaigns/new?duplicate=${id}`)}><Copy className="mr-2 h-4 w-4" />Duplicar</Button>
          <Button variant="outline" onClick={() => navigate(`/campaigns/${id}/edit`)}>Editar</Button>
        </div>
      </div>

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

      <BreakdownCharts entityId={id!} entityType="campaign" datePreset={datePreset} />

      <Card>
        <CardHeader><CardTitle>Ad Sets</CardTitle></CardHeader>
        <CardContent>
          {adsets?.data && adsets.data.length > 0 ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nome</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Otimização</TableHead>
                  <TableHead>Orçamento</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {adsets.data.map((a) => (
                  <TableRow key={a.id} className="cursor-pointer" onClick={() => navigate(`/adsets/${a.id}`)}>
                    <TableCell className="font-medium">{a.name}</TableCell>
                    <TableCell><StatusBadge status={a.effective_status} /></TableCell>
                    <TableCell className="text-muted-foreground text-sm">{a.optimization_goal || "—"}</TableCell>
                    <TableCell className="text-sm">
                      {a.daily_budget ? `${fmtBudget(a.daily_budget)}/dia` : a.lifetime_budget ? `${fmtBudget(a.lifetime_budget)} total` : "—"}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : <p className="text-center text-muted-foreground py-8">Nenhum ad set encontrado.</p>}
        </CardContent>
      </Card>
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  switch (status) {
    case "ACTIVE": return <Badge className="bg-[hsl(var(--success))] text-[hsl(var(--success-foreground))]">Active</Badge>;
    case "PAUSED": return <Badge variant="secondary">Paused</Badge>;
    case "CAMPAIGN_PAUSED": return <Badge className="bg-[hsl(var(--warning))] text-[hsl(var(--warning-foreground))]">Campaign Paused</Badge>;
    case "ARCHIVED": return <Badge variant="outline">Archived</Badge>;
    default: return <Badge variant="outline">{status}</Badge>;
  }
}
