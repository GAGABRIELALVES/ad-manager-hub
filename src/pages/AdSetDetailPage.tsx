import { useState } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { useAdSetDetail } from "@/hooks/useAdSetDetail";
import { useEntityInsights } from "@/hooks/useEntityInsights";
import { useQuery } from "@tanstack/react-query";
import { getAdsByAdSet } from "@/lib/facebook-api/ads";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart";
import { LineChart, Line, XAxis, YAxis, CartesianGrid } from "recharts";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "@/components/ui/breadcrumb";
import { DollarSign, Eye, MousePointerClick, Percent, TrendingUp, Users, Loader2, Pencil, Copy, AlertCircle, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const INSIGHT_FIELDS = ["impressions", "clicks", "spend", "ctr", "cpc", "cpm", "reach", "frequency", "actions", "cost_per_action_type"];
const chartConfig = { spend: { label: "Gasto (R$)", color: "hsl(214 89% 52%)" }, clicks: { label: "Cliques", color: "hsl(142 71% 45%)" } };

function fmt$(v: string | number) { const n = typeof v === "string" ? parseFloat(v) : v; return isNaN(n) ? "R$ 0,00" : n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" }); }
function fmtN(v: string | number) { const n = typeof v === "string" ? parseInt(String(v), 10) : v; return isNaN(n) ? "0" : n.toLocaleString("pt-BR"); }
function fmtP(v: string | number) { const n = typeof v === "string" ? parseFloat(v) : v; return isNaN(n) ? "0,00%" : `${n.toFixed(2)}%`; }

function formatTargeting(targeting: any): string {
  if (!targeting) return "—";
  const parts: string[] = [];
  if (targeting.age_min || targeting.age_max) parts.push(`${targeting.age_min || 18}-${targeting.age_max || 65} anos`);
  if (targeting.genders?.length) parts.push(targeting.genders.includes(1) && targeting.genders.includes(2) ? "Todos" : targeting.genders.includes(1) ? "Masculino" : "Feminino");
  if (targeting.geo_locations?.countries?.length) parts.push(targeting.geo_locations.countries.join(", "));
  if (targeting.interests?.length) parts.push(`${targeting.interests.length} interesses`);
  return parts.join(" · ") || "Broad";
}

const DATE_PRESETS = [
  { value: "last_7d", label: "Últimos 7 dias" },
  { value: "last_14d", label: "Últimos 14 dias" },
  { value: "last_30d", label: "Últimos 30 dias" },
  { value: "last_90d", label: "Últimos 90 dias" },
  { value: "maximum", label: "Máximo" },
];

export default function AdSetDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [datePreset, setDatePreset] = useState("last_7d");
  const { data: adset, isLoading } = useAdSetDetail(id);

  const { data: kpi, isLoading: kpiLoading, isError: kpiError, error: kpiErrorObj, refetch: refetchKpi } = useEntityInsights(id, "adset", {
    fields: INSIGHT_FIELDS, date_preset: datePreset,
  });

  const { data: daily, isLoading: dailyLoading } = useEntityInsights(id, "adset", {
    fields: ["spend", "clicks", "impressions"], date_preset: datePreset, time_increment: 1,
  });

  const { data: ads } = useQuery({
    queryKey: ["adset-ads", id],
    queryFn: () => getAdsByAdSet(id!, {
      fields: ["name", "effective_status", "created_time"],
      limit: 50,
    }),
    enabled: !!id,
  });

  if (isLoading) return <div className="flex items-center justify-center h-64"><Loader2 className="h-8 w-8 animate-spin text-muted-foreground" /></div>;
  if (!adset) return <p className="text-center text-muted-foreground py-12">Ad Set não encontrado.</p>;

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
          <BreadcrumbItem><BreadcrumbLink asChild><Link to="/adsets">Ad Sets</Link></BreadcrumbLink></BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem><BreadcrumbPage>{adset.name}</BreadcrumbPage></BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>

      <div className="flex items-center gap-3 flex-wrap">
        <h1 className="text-2xl font-bold tracking-tight">{adset.name}</h1>
        <StatusBadge status={adset.effective_status} />
        <span className="text-sm text-muted-foreground">{adset.optimization_goal}</span>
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
          <Button variant="outline" size="sm" asChild><Link to={`/adsets/new?duplicate=${id}`}><Copy className="mr-2 h-4 w-4" />Duplicar</Link></Button>
          <Button variant="outline" size="sm" asChild><Link to={`/adsets/${id}/edit`}><Pencil className="mr-2 h-4 w-4" />Editar</Link></Button>
        </div>
      </div>

      <Card>
        <CardHeader><CardTitle className="text-sm">Targeting</CardTitle></CardHeader>
        <CardContent><p className="text-sm text-muted-foreground">{formatTargeting(adset.targeting)}</p></CardContent>
      </Card>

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

      <Card>
        <CardHeader><CardTitle>Anúncios</CardTitle></CardHeader>
        <CardContent>
          {ads?.data && ads.data.length > 0 ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nome</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Criado em</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {ads.data.map((a) => (
                  <TableRow key={a.id} className="cursor-pointer" onClick={() => navigate(`/ads/${a.id}`)}>
                    <TableCell className="font-medium">{a.name}</TableCell>
                    <TableCell><StatusBadge status={a.effective_status} /></TableCell>
                    <TableCell className="text-muted-foreground text-sm">{a.created_time ? new Date(a.created_time).toLocaleDateString("pt-BR") : "—"}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : <p className="text-center text-muted-foreground py-8">Nenhum anúncio encontrado.</p>}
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
