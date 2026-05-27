import { useState, useMemo } from "react";
import { useAuthStore } from "@/store/useAuthStore";
import { useAccountInsights } from "@/hooks/useAccountInsights";
import { detectFatigue, type FatigueAlert, type FatigueLevel } from "@/lib/ai/fatigueDetector";
import { CONFIG } from "@/config";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { ConnectionBanner } from "@/components/ConnectionBanner";
import { AIInsightsPanel } from "@/components/AIInsightsPanel";
import { Skeleton } from "@/components/ui/skeleton";
import { Label } from "@/components/ui/label";
import { Activity, AlertTriangle, CheckCircle, Eye } from "lucide-react";

const LEVEL_CONFIG: Record<FatigueLevel, { label: string; badgeClass: string; rowClass: string }> = {
  critical: { label: "Critical", badgeClass: "bg-destructive text-destructive-foreground", rowClass: "bg-destructive/5" },
  warning: { label: "Warning", badgeClass: "bg-yellow-500 text-white", rowClass: "bg-yellow-500/5" },
  healthy: { label: "Healthy", badgeClass: "bg-green-600 text-white", rowClass: "" },
};

export default function DiagnosticPage() {
  const { selectedAccount } = useAuthStore();
  const accountId = selectedAccount?.id;
  const isConnected = !!accountId;

  const [datePreset, setDatePreset] = useState("last_14d");

  const { data: insightsData, isLoading } = useAccountInsights(
    accountId ?? undefined,
    {
      fields: ["ad_id", "ad_name", "ctr", "cpc", "frequency", "impressions", "spend"],
      date_preset: datePreset,
      level: "ad",
      time_increment: 1,
      limit: 500,
    }
  );

  const fatigueAlerts = useMemo(() => {
    if (!insightsData?.data) return [];
    return detectFatigue(insightsData.data);
  }, [insightsData]);

  const uniqueAdIds = useMemo(() => {
    if (!insightsData?.data) return new Set<string>();
    return new Set(insightsData.data.map((r: any) => r.ad_id).filter(Boolean));
  }, [insightsData]);

  const counts = useMemo(() => ({
    total: uniqueAdIds.size,
    critical: fatigueAlerts.filter((a) => a.level === "critical").length,
    warning: fatigueAlerts.filter((a) => a.level === "warning").length,
    healthy: uniqueAdIds.size - fatigueAlerts.length,
  }), [fatigueAlerts, uniqueAdIds]);

  const insightPrompt = useMemo(() => {
    if (!counts.total) return null;
    const lines = fatigueAlerts.slice(0, 10).map((a) => {
      const ctrDrop = a.metrics.ctrDropPercent > 0 ? `-${a.metrics.ctrDropPercent.toFixed(0)}% CTR` : "";
      const cpcUp = a.metrics.cpcIncreasePercent > 0 ? `+${a.metrics.cpcIncreasePercent.toFixed(0)}% CPC` : "";
      const freq = `freq ${a.metrics.frequency.toFixed(1)}`;
      const signals = [ctrDrop, cpcUp, freq].filter(Boolean).join(", ");
      return `- [${a.level.toUpperCase()}] ${a.adName} | ${signals}`;
    });
    const saudaveis = counts.healthy > 0 ? `${counts.healthy} criativos saudáveis sem sinais de fadiga.` : "";
    return `Diagnóstico de fadiga criativa — últimos ${datePreset === "last_14d" ? "14" : "30"} dias.
${counts.total} anúncios analisados: ${counts.critical} críticos, ${counts.warning} em alerta, ${counts.healthy} saudáveis. ${saudaveis}
${fatigueAlerts.length > 0 ? `Anúncios com fadiga detectada:\n${lines.join("\n")}` : "Nenhuma fadiga detectada na conta."}
Interprete os padrões de desgaste criativo, priorize ações e sugira estratégias de renovação de criativos.`;
  }, [fatigueAlerts, counts, datePreset]);

  if (!isConnected) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-bold tracking-tight">Diagnóstico de Fadiga Criativa</h1>
        <ConnectionBanner />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Diagnóstico de Fadiga Criativa</h1>
        <p className="text-muted-foreground">
          Detecta criativos desgastados analisando CTR, frequência e CPC ao longo do tempo
        </p>
      </div>

      <AIInsightsPanel prompt={insightPrompt} context="Diagnóstico de Fadiga" />

      {/* Period selector */}
      <Card>
        <CardContent className="pt-6">
          <div className="space-y-2">
            <Label>Período de análise</Label>
            <div className="flex gap-2">
              {[
                { label: "14 dias", value: "last_14d" },
                { label: "30 dias", value: "last_30d" },
              ].map((p) => (
                <Button
                  key={p.value}
                  variant={datePreset === p.value ? "default" : "outline"}
                  size="sm"
                  onClick={() => setDatePreset(p.value)}
                >
                  {p.label}
                </Button>
              ))}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Summary cards */}
      {!isLoading && counts.total > 0 && (
        <div className="grid gap-4 sm:grid-cols-4">
          <Card>
            <CardContent className="pt-6 text-center">
              <Eye className="h-6 w-6 mx-auto mb-1 text-muted-foreground" />
              <div className="text-2xl font-bold">{counts.total}</div>
              <p className="text-xs text-muted-foreground">Total analisados</p>
            </CardContent>
          </Card>
          <Card className="border-destructive/30">
            <CardContent className="pt-6 text-center">
              <AlertTriangle className="h-6 w-6 mx-auto mb-1 text-destructive" />
              <div className="text-2xl font-bold text-destructive">{counts.critical}</div>
              <p className="text-xs text-muted-foreground">Critical</p>
            </CardContent>
          </Card>
          <Card className="border-yellow-500/30">
            <CardContent className="pt-6 text-center">
              <Activity className="h-6 w-6 mx-auto mb-1 text-yellow-500" />
              <div className="text-2xl font-bold text-yellow-600">{counts.warning}</div>
              <p className="text-xs text-muted-foreground">Warning</p>
            </CardContent>
          </Card>
          <Card className="border-green-500/30">
            <CardContent className="pt-6 text-center">
              <CheckCircle className="h-6 w-6 mx-auto mb-1 text-green-600" />
              <div className="text-2xl font-bold text-green-600">{counts.healthy}</div>
              <p className="text-xs text-muted-foreground">Healthy</p>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Critical alert */}
      {counts.critical > 0 && (
        <Alert variant="destructive">
          <AlertTriangle className="h-4 w-4" />
          <AlertDescription>
            <strong>{counts.critical} anúncio(s)</strong> com fadiga crítica detectada.
            Considere pausar e rotacionar os criativos imediatamente.
          </AlertDescription>
        </Alert>
      )}

      {/* Results table */}
      <Card>
        <CardHeader>
          <CardTitle>Resultados da Análise</CardTitle>
          <CardDescription>
            CTR drop ≥{CONFIG.FATIGUE_CTR_DROP_PERCENT}% por {CONFIG.FATIGUE_CTR_DROP_DAYS}d = Critical | Freq {">"} {CONFIG.FATIGUE_FREQUENCY_MAX} = Warning | CPC +{CONFIG.FATIGUE_CPC_INCREASE_PERCENT}% = Warning
          </CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="space-y-2">
              {[...Array(5)].map((_, i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          ) : fatigueAlerts.length > 0 ? (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Anúncio</TableHead>
                    <TableHead className="text-center">Nível</TableHead>
                    <TableHead className="text-right">CTR Atual</TableHead>
                    <TableHead className="text-right">CTR Pico</TableHead>
                    <TableHead className="text-right">Drop%</TableHead>
                    <TableHead className="text-right">Freq.</TableHead>
                    <TableHead className="text-right">CPC Atual</TableHead>
                    <TableHead className="text-right">CPC Base</TableHead>
                    <TableHead className="text-right">CPC Δ%</TableHead>
                    <TableHead>Alertas</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {fatigueAlerts.map((alert) => {
                    const cfg = LEVEL_CONFIG[alert.level];
                    return (
                      <TableRow key={alert.adId} className={cfg.rowClass}>
                        <TableCell className="font-medium max-w-[180px] truncate" title={alert.adName}>
                          {alert.adName}
                        </TableCell>
                        <TableCell className="text-center">
                          <Badge className={cfg.badgeClass}>{cfg.label}</Badge>
                        </TableCell>
                        <TableCell className="text-right">{alert.metrics.currentCtr.toFixed(2)}%</TableCell>
                        <TableCell className="text-right">{alert.metrics.peakCtr.toFixed(2)}%</TableCell>
                        <TableCell className="text-right">
                          {alert.metrics.ctrDropPercent > 0 ? `-${alert.metrics.ctrDropPercent.toFixed(0)}%` : "—"}
                        </TableCell>
                        <TableCell className="text-right">{alert.metrics.frequency.toFixed(1)}</TableCell>
                        <TableCell className="text-right">R${alert.metrics.currentCpc.toFixed(2)}</TableCell>
                        <TableCell className="text-right">R${alert.metrics.baselineCpc.toFixed(2)}</TableCell>
                        <TableCell className="text-right">
                          {alert.metrics.cpcIncreasePercent > 0 ? `+${alert.metrics.cpcIncreasePercent.toFixed(0)}%` : "—"}
                        </TableCell>
                        <TableCell className="max-w-[250px]">
                          <div className="space-y-1">
                            {alert.alerts.map((a, i) => (
                              <p key={i} className="text-xs text-muted-foreground">• {a}</p>
                            ))}
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          ) : (
            <p className="text-center text-muted-foreground py-12">
              {counts.total === 0
                ? "Nenhum dado de anúncio encontrado no período."
                : "Nenhuma fadiga detectada — seus criativos estão saudáveis! 🎉"}
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
