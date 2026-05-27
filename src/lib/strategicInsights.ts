import type { ExtendedInsightsRow } from "@/lib/facebook-api/types";
import { computeRoas, computeConversions, computeCpa, parseNumeric } from "@/lib/facebook-api/types";
import { isDeltaPositive } from "@/lib/periodUtils";

// ─── Health Score ─────────────────────────────────────────

export interface HealthSignal {
  name: string;
  score: number;
  weight: number;
  status: "good" | "warning" | "critical";
  detail: string;
}

export interface HealthScore {
  overall: number;
  label: "Excelente" | "Bom" | "Atenção" | "Crítico";
  color: string;
  signals: HealthSignal[];
}

function clampScore(v: number): number {
  return Math.max(0, Math.min(100, Math.round(v)));
}

export function computeHealthScore(
  current: ExtendedInsightsRow,
  previous?: ExtendedInsightsRow
): HealthScore {
  const ctr = parseNumeric(current.ctr);
  const roas = computeRoas(current);
  const freq = parseNumeric(current.frequency);
  const cpm = parseNumeric(current.cpm);
  const cpa = computeCpa(current);
  const prevCpa = previous ? computeCpa(previous) : null;

  // 1. CTR Signal (weight 0.20)
  const ctrScore = ctr >= 2 ? 100 : ctr >= 1 ? 70 : ctr >= 0.5 ? 40 : 10;
  const ctrSignal: HealthSignal = {
    name: "CTR",
    score: ctrScore,
    weight: 0.20,
    status: ctrScore >= 70 ? "good" : ctrScore >= 40 ? "warning" : "critical",
    detail: `${ctr.toFixed(2)}%`,
  };

  // 2. ROAS Signal (weight 0.30)
  const roasScore = roas >= 3 ? 100 : roas >= 2 ? 80 : roas >= 1 ? 50 : roas > 0 ? 20 : 0;
  const roasSignal: HealthSignal = {
    name: "ROAS",
    score: roasScore,
    weight: 0.30,
    status: roasScore >= 70 ? "good" : roasScore >= 40 ? "warning" : "critical",
    detail: `${roas.toFixed(2)}x`,
  };

  // 3. CPA Trend Signal (weight 0.20)
  let cpaTrendScore = 60;
  let cpaTrendDetail = "Sem dados anteriores";
  if (prevCpa !== null && prevCpa > 0 && cpa > 0) {
    const cpaDelta = ((cpa - prevCpa) / prevCpa) * 100;
    cpaTrendScore = cpaDelta <= -10 ? 100 : cpaDelta <= 5 ? 70 : cpaDelta <= 30 ? 40 : 10;
    cpaTrendDetail = `${cpaDelta > 0 ? "+" : ""}${cpaDelta.toFixed(0)}% vs anterior`;
  }
  const cpaTrendSignal: HealthSignal = {
    name: "CPA",
    score: cpaTrendScore,
    weight: 0.20,
    status: cpaTrendScore >= 70 ? "good" : cpaTrendScore >= 40 ? "warning" : "critical",
    detail: cpaTrendDetail,
  };

  // 4. Frequency Signal (weight 0.15)
  const freqScore = freq < 2 ? 100 : freq < 3 ? 70 : freq < 4 ? 40 : 10;
  const freqSignal: HealthSignal = {
    name: "Frequência",
    score: freqScore,
    weight: 0.15,
    status: freqScore >= 70 ? "good" : freqScore >= 40 ? "warning" : "critical",
    detail: `${freq.toFixed(1)}x`,
  };

  // 5. CPM Efficiency Signal (weight 0.15)
  const cpmScore = cpm < 15 ? 100 : cpm < 30 ? 70 : cpm < 50 ? 40 : 10;
  const cpmSignal: HealthSignal = {
    name: "CPM",
    score: cpmScore,
    weight: 0.15,
    status: cpmScore >= 70 ? "good" : cpmScore >= 40 ? "warning" : "critical",
    detail: `R$ ${cpm.toFixed(2)}`,
  };

  const signals = [ctrSignal, roasSignal, cpaTrendSignal, freqSignal, cpmSignal];
  const overall = clampScore(
    signals.reduce((sum, s) => sum + s.score * s.weight, 0)
  );

  let label: HealthScore["label"];
  let color: string;
  if (overall >= 80) { label = "Excelente"; color = "bg-green-600"; }
  else if (overall >= 60) { label = "Bom"; color = "bg-blue-600"; }
  else if (overall >= 40) { label = "Atenção"; color = "bg-yellow-500"; }
  else { label = "Crítico"; color = "bg-red-600"; }

  return { overall, label, color, signals };
}

// ─── Anomaly Detection ────────────────────────────────────

export interface Anomaly {
  metric: string;
  metricLabel: string;
  current: number;
  previous: number;
  changePercent: number;
  severity: "info" | "warning" | "critical";
  direction: "up" | "down";
  isPositive: boolean;
  message: string;
}

const METRIC_LABELS: Record<string, string> = {
  spend: "Gasto",
  ctr: "CTR",
  cpc: "CPC",
  cpm: "CPM",
  frequency: "Frequência",
  roas: "ROAS",
  conversions: "Conversões",
  cpa: "CPA",
};

export function detectAnomalies(
  current: ExtendedInsightsRow,
  previous: ExtendedInsightsRow,
  thresholdPercent = 20
): Anomaly[] {
  const anomalies: Anomaly[] = [];

  const metrics: Array<{ key: string; currentVal: number; prevVal: number }> = [
    { key: "spend", currentVal: parseNumeric(current.spend), prevVal: parseNumeric(previous.spend) },
    { key: "ctr", currentVal: parseNumeric(current.ctr), prevVal: parseNumeric(previous.ctr) },
    { key: "cpc", currentVal: parseNumeric(current.cpc), prevVal: parseNumeric(previous.cpc) },
    { key: "cpm", currentVal: parseNumeric(current.cpm), prevVal: parseNumeric(previous.cpm) },
    { key: "frequency", currentVal: parseNumeric(current.frequency), prevVal: parseNumeric(previous.frequency) },
    { key: "roas", currentVal: computeRoas(current), prevVal: computeRoas(previous) },
    { key: "conversions", currentVal: computeConversions(current), prevVal: computeConversions(previous) },
    { key: "cpa", currentVal: computeCpa(current), prevVal: computeCpa(previous) },
  ];

  for (const { key, currentVal, prevVal } of metrics) {
    if (prevVal === 0 && currentVal === 0) continue;
    const change = prevVal === 0 ? 100 : ((currentVal - prevVal) / prevVal) * 100;
    const absChange = Math.abs(change);

    if (absChange >= thresholdPercent) {
      const direction: "up" | "down" = change > 0 ? "up" : "down";
      const isPositive = isDeltaPositive(key, change);
      const severity: Anomaly["severity"] = absChange >= 50 ? "critical" : absChange >= thresholdPercent ? "warning" : "info";
      const dirLabel = direction === "up" ? "subiu" : "caiu";
      const emoji = isPositive ? "✓" : "⚠";

      anomalies.push({
        metric: key,
        metricLabel: METRIC_LABELS[key] || key,
        current: currentVal,
        previous: prevVal,
        changePercent: change,
        severity,
        direction,
        isPositive,
        message: `${emoji} ${METRIC_LABELS[key] || key} ${dirLabel} ${absChange.toFixed(0)}% (${prevVal.toFixed(2)} → ${currentVal.toFixed(2)})`,
      });
    }
  }

  return anomalies.sort((a, b) => {
    const severityOrder = { critical: 0, warning: 1, info: 2 };
    return severityOrder[a.severity] - severityOrder[b.severity];
  });
}

// ─── Campaign Classification ──────────────────────────────

export type CampaignClass = "winner" | "bleeder" | "neutral";

export interface ClassifiedCampaign {
  campaign_id: string;
  campaign_name: string;
  classification: CampaignClass;
  roas: number;
  spend: number;
  conversions: number;
  cpa: number;
  reasons: string[];
}

export function classifyCampaigns(
  campaignInsights: ExtendedInsightsRow[],
  options?: { minSpend?: number; roasTarget?: number }
): ClassifiedCampaign[] {
  const minSpend = options?.minSpend ?? 10;
  const roasTarget = options?.roasTarget ?? 1.0;

  return campaignInsights
    .filter(row => row.campaign_id)
    .map(row => {
      const roas = computeRoas(row);
      const spend = parseNumeric(row.spend);
      const conversions = computeConversions(row);
      const cpa = computeCpa(row);
      const reasons: string[] = [];

      let classification: CampaignClass = "neutral";

      if (spend >= minSpend && roas >= 2.0) {
        classification = "winner";
        reasons.push(`ROAS ${roas.toFixed(2)}x — acima da meta`);
        if (conversions > 0) reasons.push(`${conversions} conversões a R$ ${cpa.toFixed(2)}/conv.`);
      } else if (spend >= minSpend && (roas < roasTarget || (roas === 0 && spend >= minSpend * 3))) {
        classification = "bleeder";
        if (roas === 0) reasons.push(`Zero conversões com R$ ${spend.toFixed(2)} gastos`);
        else reasons.push(`ROAS ${roas.toFixed(2)}x — abaixo do break-even`);
        if (cpa > 0) reasons.push(`CPA R$ ${cpa.toFixed(2)}`);
      }

      return {
        campaign_id: row.campaign_id!,
        campaign_name: row.campaign_name || row.campaign_id!,
        classification,
        roas,
        spend,
        conversions,
        cpa,
        reasons,
      };
    })
    .sort((a, b) => {
      const classOrder = { bleeder: 0, winner: 1, neutral: 2 };
      if (classOrder[a.classification] !== classOrder[b.classification])
        return classOrder[a.classification] - classOrder[b.classification];
      return b.spend - a.spend;
    });
}

// ─── Budget Projection ────────────────────────────────────

export interface BudgetProjection {
  dailyBurnRate: number;
  totalSpentPeriod: number;
  projectedMonthlySpend: number;
  daysElapsed: number;
  daysRemaining: number;
  budgetRemaining: number | null;
  daysUntilExhaustion: number | null;
  burnRateStatus: "safe" | "warning" | "critical";
}

export function computeBudgetProjection(
  totalSpend: number,
  daysInPeriod: number,
  monthlyBudgetCap?: number
): BudgetProjection {
  const today = new Date();
  const daysElapsed = today.getDate();
  const daysInMonth = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate();
  const daysRemaining = daysInMonth - daysElapsed;

  const dailyBurnRate = daysInPeriod > 0 ? totalSpend / daysInPeriod : 0;
  const projectedMonthlySpend = dailyBurnRate * daysInMonth;

  let budgetRemaining: number | null = null;
  let daysUntilExhaustion: number | null = null;
  let burnRateStatus: BudgetProjection["burnRateStatus"] = "safe";

  if (monthlyBudgetCap && monthlyBudgetCap > 0) {
    budgetRemaining = Math.max(0, monthlyBudgetCap - totalSpend);
    daysUntilExhaustion = dailyBurnRate > 0 ? Math.round(budgetRemaining / dailyBurnRate) : null;

    if (daysUntilExhaustion !== null) {
      if (daysUntilExhaustion < 5) burnRateStatus = "critical";
      else if (daysUntilExhaustion < 10) burnRateStatus = "warning";
    }
  } else {
    if (projectedMonthlySpend > 0 && daysRemaining < 5) burnRateStatus = "warning";
  }

  return {
    dailyBurnRate,
    totalSpentPeriod: totalSpend,
    projectedMonthlySpend,
    daysElapsed,
    daysRemaining,
    budgetRemaining,
    daysUntilExhaustion,
    burnRateStatus,
  };
}
