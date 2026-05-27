import { parseNumeric, type ExtendedInsightsRow } from "@/lib/facebook-api/types";

/**
 * Aggregates account-level insight rows from multiple accounts into a single synthetic row.
 * - Sums: spend, impressions, clicks, reach, actions, action_values
 * - Recalculates: ctr, cpc, cpm (weighted)
 * - Merges purchase_roas as weighted by spend
 */
export function aggregateAccountRows(rows: ExtendedInsightsRow[]): ExtendedInsightsRow | null {
  if (!rows || rows.length === 0) return null;

  let spend = 0;
  let impressions = 0;
  let clicks = 0;
  let reach = 0;
  const actionsMap = new Map<string, number>();
  const actionValuesMap = new Map<string, number>();
  let purchaseValueTotal = 0;

  for (const r of rows) {
    if (!r) continue;
    spend += parseNumeric(r.spend);
    impressions += parseNumeric(r.impressions);
    clicks += parseNumeric(r.clicks);
    reach += parseNumeric(r.reach);

    (r.actions as any[] | undefined)?.forEach((a) => {
      actionsMap.set(a.action_type, (actionsMap.get(a.action_type) || 0) + parseNumeric(a.value));
    });
    (r.action_values as any[] | undefined)?.forEach((a) => {
      const v = parseNumeric(a.value);
      actionValuesMap.set(a.action_type, (actionValuesMap.get(a.action_type) || 0) + v);
      if (a.action_type === "purchase" || a.action_type === "omni_purchase") {
        purchaseValueTotal += v;
      }
    });
  }

  const ctr = impressions > 0 ? (clicks / impressions) * 100 : 0;
  const cpc = clicks > 0 ? spend / clicks : 0;
  const cpm = impressions > 0 ? (spend / impressions) * 1000 : 0;
  const frequency = reach > 0 ? impressions / reach : 0;
  const roasValue = spend > 0 ? purchaseValueTotal / spend : 0;

  const actions = Array.from(actionsMap.entries()).map(([action_type, value]) => ({
    action_type,
    value: String(value),
  }));
  const action_values = Array.from(actionValuesMap.entries()).map(([action_type, value]) => ({
    action_type,
    value: String(value),
  }));

  return {
    spend: String(spend),
    impressions: String(impressions),
    clicks: String(clicks),
    reach: String(reach),
    ctr: String(ctr),
    cpc: String(cpc),
    cpm: String(cpm),
    frequency: String(frequency),
    actions: actions as any,
    action_values: action_values as any,
    purchase_roas: roasValue > 0 ? ([{ action_type: "purchase", value: String(roasValue) }] as any) : undefined,
  } as ExtendedInsightsRow;
}

/**
 * Aggregates daily-trend rows across accounts by date_start.
 */
export function aggregateDailyRows(rows: Array<Record<string, any>>): Array<Record<string, any>> {
  const byDate = new Map<string, { date_start: string; spend: number; clicks: number; impressions: number; ctr: number }>();

  for (const r of rows) {
    const key = r.date_start;
    if (!key) continue;
    const acc = byDate.get(key) || { date_start: key, spend: 0, clicks: 0, impressions: 0, ctr: 0 };
    acc.spend += parseNumeric(r.spend);
    acc.clicks += parseNumeric(r.clicks);
    acc.impressions += parseNumeric(r.impressions);
    byDate.set(key, acc);
  }

  return Array.from(byDate.values())
    .map((v) => ({
      date_start: v.date_start,
      spend: String(v.spend),
      clicks: String(v.clicks),
      impressions: String(v.impressions),
      ctr: v.impressions > 0 ? String((v.clicks / v.impressions) * 100) : "0",
    }))
    .sort((a, b) => a.date_start.localeCompare(b.date_start));
}

/**
 * Concatenates campaign rows from multiple accounts and sorts by spend desc.
 */
export function aggregateCampaignRows(rows: Array<Record<string, any>>, limit = 50): Array<Record<string, any>> {
  return [...rows]
    .sort((a, b) => parseNumeric(b.spend) - parseNumeric(a.spend))
    .slice(0, limit);
}
