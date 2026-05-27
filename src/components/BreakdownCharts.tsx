import { useState } from "react";
import { useEntityInsights } from "@/hooks/useEntityInsights";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, Legend } from "recharts";

const BREAKDOWN_FIELDS = ["impressions", "clicks", "spend", "ctr", "cpc"];
const COLORS = ["hsl(214, 89%, 52%)", "hsl(142, 71%, 45%)", "hsl(47, 100%, 50%)", "hsl(0, 84%, 60%)", "hsl(280, 70%, 55%)", "hsl(190, 80%, 45%)"];

function formatCurrency(v: string | number): string {
  const n = typeof v === "string" ? parseFloat(v) : v;
  return isNaN(n) ? "R$ 0,00" : n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}
function formatNumber(v: string | number): string {
  const n = typeof v === "string" ? parseInt(String(v), 10) : v;
  return isNaN(n) ? "0" : n.toLocaleString("pt-BR");
}
function formatPercent(v: string | number): string {
  const n = typeof v === "string" ? parseFloat(v) : v;
  return isNaN(n) ? "0,00%" : `${n.toFixed(2)}%`;
}

const GENDER_LABELS: Record<string, string> = { male: "Masculino", female: "Feminino", unknown: "Desconhecido" };
const DEVICE_LABELS: Record<string, string> = { desktop: "Desktop", iphone: "iPhone", ipad: "iPad", android_smartphone: "Android", android_tablet: "Tablet Android", other: "Outro" };

interface BreakdownChartsProps {
  entityId: string;
  entityType: "campaign" | "adset" | "ad";
  datePreset?: string;
}

function BreakdownTab({ entityId, entityType, datePreset, breakdown, labelMap }: BreakdownChartsProps & { breakdown: string; labelMap?: Record<string, string> }) {
  const { data, isLoading } = useEntityInsights(entityId, entityType, {
    fields: BREAKDOWN_FIELDS,
    date_preset: datePreset || "last_7d",
    breakdowns: [breakdown],
  });

  if (isLoading) return <Skeleton className="h-64 w-full" />;

  const rows = data?.data || [];
  if (rows.length === 0) return <p className="text-sm text-muted-foreground text-center py-8">Sem dados para este breakdown.</p>;

  const chartData = rows.map((r: any) => ({
    name: labelMap?.[r[breakdown]] || r[breakdown] || "N/A",
    spend: parseFloat(r.spend || "0"),
    clicks: parseInt(r.clicks || "0", 10),
    impressions: parseInt(r.impressions || "0", 10),
  }));

  const isBarChart = breakdown === "age" || breakdown === "device_platform";

  return (
    <div className="space-y-4">
      <div className="h-64">
        <ResponsiveContainer width="100%" height="100%">
          {isBarChart ? (
            <BarChart data={chartData} layout="vertical" margin={{ left: 80 }}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis type="number" tickFormatter={(v) => `R$${v}`} />
              <YAxis type="category" dataKey="name" width={70} tick={{ fontSize: 12 }} />
              <Tooltip formatter={(v: number) => formatCurrency(v)} />
              <Bar dataKey="spend" fill={COLORS[0]} radius={[0, 4, 4, 0]} />
            </BarChart>
          ) : (
            <PieChart>
              <Pie data={chartData} dataKey="spend" nameKey="name" cx="50%" cy="50%" outerRadius={80} label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}>
                {chartData.map((_: any, i: number) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
              </Pie>
              <Legend />
              <Tooltip formatter={(v: number) => formatCurrency(v)} />
            </PieChart>
          )}
        </ResponsiveContainer>
      </div>

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Segmento</TableHead>
            <TableHead className="text-right">Gasto</TableHead>
            <TableHead className="text-right">Impressões</TableHead>
            <TableHead className="text-right">Cliques</TableHead>
            <TableHead className="text-right">CTR</TableHead>
            <TableHead className="text-right">CPC</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((r: any, i: number) => (
            <TableRow key={i}>
              <TableCell className="font-medium">{labelMap?.[r[breakdown]] || r[breakdown]}</TableCell>
              <TableCell className="text-right">{formatCurrency(r.spend)}</TableCell>
              <TableCell className="text-right">{formatNumber(r.impressions)}</TableCell>
              <TableCell className="text-right">{formatNumber(r.clicks)}</TableCell>
              <TableCell className="text-right">{formatPercent(r.ctr)}</TableCell>
              <TableCell className="text-right">{formatCurrency(r.cpc)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

export function BreakdownCharts({ entityId, entityType, datePreset }: BreakdownChartsProps) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Performance por Segmento</CardTitle>
      </CardHeader>
      <CardContent>
        <Tabs defaultValue="age">
          <TabsList>
            <TabsTrigger value="age">Idade</TabsTrigger>
            <TabsTrigger value="gender">Gênero</TabsTrigger>
            <TabsTrigger value="device_platform">Dispositivo</TabsTrigger>
            <TabsTrigger value="publisher_platform">Plataforma</TabsTrigger>
          </TabsList>
          <TabsContent value="age" className="mt-4">
            <BreakdownTab entityId={entityId} entityType={entityType} datePreset={datePreset} breakdown="age" />
          </TabsContent>
          <TabsContent value="gender" className="mt-4">
            <BreakdownTab entityId={entityId} entityType={entityType} datePreset={datePreset} breakdown="gender" labelMap={GENDER_LABELS} />
          </TabsContent>
          <TabsContent value="device_platform" className="mt-4">
            <BreakdownTab entityId={entityId} entityType={entityType} datePreset={datePreset} breakdown="device_platform" labelMap={DEVICE_LABELS} />
          </TabsContent>
          <TabsContent value="publisher_platform" className="mt-4">
            <BreakdownTab entityId={entityId} entityType={entityType} datePreset={datePreset} breakdown="publisher_platform" />
          </TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  );
}
