import { useState, useMemo } from "react";
import { useAccountInsights } from "@/hooks/useAccountInsights";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, PieChart, Pie, Cell } from "recharts";
import { Skeleton } from "@/components/ui/skeleton";
import { computeRoas, computeConversions, type ExtendedInsightsRow } from "@/lib/facebook-api/types";
import type { DatePreset } from "@/lib/periodUtils";

interface DashboardBreakdownsProps {
  accountId: string;
  datePreset: DatePreset;
  dateParams: Record<string, any>;
}

const BREAKDOWN_TABS = [
  { key: "age", label: "Idade" },
  { key: "gender", label: "Gênero" },
  { key: "device_platform", label: "Dispositivo" },
  { key: "publisher_platform", label: "Plataforma" },
  { key: "country", label: "País" },
];

const COLORS = ["#6366f1", "#22c55e", "#f59e0b", "#ef4444", "#8b5cf6", "#06b6d4", "#ec4899", "#14b8a6"];

const chartConfig = {
  spend: { label: "Gasto", color: "#6366f1" },
  clicks: { label: "Cliques", color: "#22c55e" },
  impressions: { label: "Impressões", color: "#f59e0b" },
};

function formatCurrency(v: string | number): string {
  const n = typeof v === "string" ? parseFloat(v) : v;
  return isNaN(n) ? "R$ 0" : n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

function formatNumber(v: string | number): string {
  const n = typeof v === "string" ? parseFloat(v) : v;
  return isNaN(n) ? "0" : n.toLocaleString("pt-BR");
}

export function DashboardBreakdowns({ accountId, dateParams }: DashboardBreakdownsProps) {
  const [activeTab, setActiveTab] = useState("age");

  return (
    <Card>
      <CardHeader>
        <CardTitle>Breakdowns de Performance</CardTitle>
      </CardHeader>
      <CardContent>
        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList>
            {BREAKDOWN_TABS.map((t) => (
              <TabsTrigger key={t.key} value={t.key}>{t.label}</TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        <BreakdownPanel key={activeTab} accountId={accountId} breakdown={activeTab} dateParams={dateParams} />
      </CardContent>
    </Card>
  );
}

function BreakdownPanel({
  accountId,
  breakdown,
  dateParams,
}: {
  accountId: string;
  breakdown: string;
  dateParams: Record<string, any>;
}) {
  const { data, isLoading } = useAccountInsights(accountId, {
    fields: ["spend", "impressions", "clicks", "ctr", "cpc", "actions", "cost_per_action_type", "action_values", "purchase_roas"],
    ...dateParams,
    breakdowns: [breakdown],
    limit: 20,
  });

  if (isLoading) return <Skeleton className="h-64 w-full mt-4" />;

  const rows = data?.data || [];
  if (rows.length === 0) return <p className="text-sm text-muted-foreground py-8 text-center">Sem dados para este breakdown.</p>;

  const chartData = rows.map((r: any) => ({
    name: r[breakdown] || "Desconhecido",
    spend: parseFloat(r.spend || "0"),
    clicks: parseInt(r.clicks || "0", 10),
    impressions: parseInt(r.impressions || "0", 10),
  }));

  const pieData = chartData.map((d, i) => ({ ...d, fill: COLORS[i % COLORS.length] }));

  return (
    <div className="space-y-4 mt-4">
      <div className="grid gap-4 lg:grid-cols-2">
        {/* Bar Chart */}
        <ChartContainer config={chartConfig} className="h-56">
          <BarChart data={chartData}>
            <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
            <XAxis dataKey="name" className="text-xs" />
            <YAxis className="text-xs" />
            <ChartTooltip content={<ChartTooltipContent />} />
            <Bar dataKey="spend" fill="var(--color-spend)" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ChartContainer>

        {/* Pie Chart */}
        <ChartContainer config={chartConfig} className="h-56">
          <PieChart>
            <Pie
              data={pieData}
              dataKey="spend"
              nameKey="name"
              cx="50%"
              cy="50%"
              outerRadius={80}
              label={(entry) => entry.name}
            >
              {pieData.map((entry, idx) => (
                <Cell key={idx} fill={entry.fill} />
              ))}
            </Pie>
            <ChartTooltip content={<ChartTooltipContent />} />
          </PieChart>
        </ChartContainer>
      </div>

      {/* Data Table */}
      <BreakdownTable rows={rows} breakdown={breakdown} />
    </div>
  );
}

function BreakdownTable({ rows, breakdown }: { rows: any[]; breakdown: string }) {
  const enriched = useMemo(() => {
    const list = rows.map((r: any) => ({
      raw: r,
      label: r[breakdown] || "Desconhecido",
      roas: computeRoas(r as ExtendedInsightsRow),
      conversions: computeConversions(r as ExtendedInsightsRow),
    }));
    return list;
  }, [rows, breakdown]);

  const bestRoasIdx = useMemo(() => {
    let best = -1, bestVal = 0;
    enriched.forEach((e, i) => { if (e.roas > bestVal) { bestVal = e.roas; best = i; } });
    return bestVal > 0 ? best : -1;
  }, [enriched]);

  return (
    <div className="overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{BREAKDOWN_TABS.find((t) => t.key === breakdown)?.label}</TableHead>
            <TableHead className="text-right">Gasto</TableHead>
            <TableHead className="text-right">Impressões</TableHead>
            <TableHead className="text-right">Cliques</TableHead>
            <TableHead className="text-right">CTR</TableHead>
            <TableHead className="text-right">CPC</TableHead>
            <TableHead className="text-right">ROAS</TableHead>
            <TableHead className="text-right">Conv.</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {enriched.map((e, i) => (
            <TableRow key={i}>
              <TableCell className="font-medium">
                {e.label}
                {i === bestRoasIdx && <Badge className="ml-2 bg-green-600 text-white text-[10px] px-1.5 py-0">Melhor</Badge>}
              </TableCell>
              <TableCell className="text-right">{formatCurrency(e.raw.spend)}</TableCell>
              <TableCell className="text-right">{formatNumber(e.raw.impressions)}</TableCell>
              <TableCell className="text-right">{formatNumber(e.raw.clicks)}</TableCell>
              <TableCell className="text-right">{parseFloat(e.raw.ctr || "0").toFixed(2)}%</TableCell>
              <TableCell className="text-right">{formatCurrency(e.raw.cpc)}</TableCell>
              <TableCell className="text-right font-medium">
                {e.roas > 0 ? <span className={e.roas >= 2 ? "text-green-600" : e.roas >= 1 ? "" : "text-red-600"}>{e.roas.toFixed(2)}x</span> : "—"}
              </TableCell>
              <TableCell className="text-right">{e.conversions > 0 ? formatNumber(e.conversions) : "—"}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
