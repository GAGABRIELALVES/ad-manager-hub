import { executePipedriveTool } from "./pipedrive-executor";
import { executeShopifyTool } from "./shopify-executor";
import { executeHubSpotTool } from "./hubspot-executor";
import { getAccountInsights } from "@/lib/facebook-api/insights";
import { getAdInsights } from "@/lib/facebook-api/insights";
import { getAdsByCampaign } from "@/lib/facebook-api/ads";
import { bulkUpdateStatus, updateCampaign } from "@/lib/facebook-api/mutations";
import { classifyCampaigns } from "@/lib/strategicInsights";
import {
  computeRoas,
  computeConversions,
  computeCpa,
  parseNumeric,
  type ExtendedInsightsRow,
} from "@/lib/facebook-api/types";

const INSIGHT_FIELDS = [
  "spend",
  "impressions",
  "clicks",
  "ctr",
  "cpc",
  "cpm",
  "reach",
  "frequency",
  "actions",
  "action_values",
  "purchase_roas",
  "cost_per_action_type",
];

export async function executeToolCall(
  toolName: string,
  toolInput: Record<string, any>,
  context: { accountId: string }
): Promise<string> {
  const { accountId } = context;

  switch (toolName) {
    case "get_account_overview": {
      const preset = toolInput.date_preset || "last_7d";

      const [accountData, campaignData] = await Promise.all([
        getAccountInsights(accountId, {
          fields: INSIGHT_FIELDS,
          date_preset: preset,
          level: "account",
        }),
        getAccountInsights(accountId, {
          fields: [...INSIGHT_FIELDS, "campaign_name", "campaign_id"],
          date_preset: preset,
          level: "campaign",
          limit: 50,
        }),
      ]);

      const row = accountData.data?.[0] as ExtendedInsightsRow | undefined;
      if (!row) {
        return JSON.stringify({ error: "Sem dados para o período selecionado." });
      }

      const roas = computeRoas(row);
      const conversions = computeConversions(row);
      const cpa = computeCpa(row);
      const spend = parseNumeric(row.spend);

      const classified = classifyCampaigns(
        (campaignData.data || []) as ExtendedInsightsRow[]
      );
      const winners = classified.filter((c) => c.classification === "winner");
      const bleeders = classified.filter((c) => c.classification === "bleeder");

      return JSON.stringify({
        period: preset,
        spend,
        impressions: parseInt(row.impressions || "0"),
        clicks: parseInt(row.clicks || "0"),
        ctr: parseFloat(row.ctr || "0"),
        cpc: parseFloat(row.cpc || "0"),
        cpm: parseFloat(row.cpm || "0"),
        reach: parseInt(row.reach || "0"),
        frequency: parseFloat(row.frequency || "0"),
        roas,
        conversions,
        cpa: cpa > 0 ? cpa : null,
        winners: winners.map((w) => ({
          id: w.campaign_id,
          name: w.campaign_name,
          roas: w.roas,
          spend: w.spend,
          conversions: w.conversions,
        })),
        bleeders: bleeders.map((b) => ({
          id: b.campaign_id,
          name: b.campaign_name,
          roas: b.roas,
          spend: b.spend,
          reasons: b.reasons,
        })),
        totalCampaigns: classified.length,
      });
    }

    case "list_campaigns": {
      const preset = toolInput.date_preset || "last_7d";
      const limit = toolInput.limit || 25;

      const data = await getAccountInsights(accountId, {
        fields: [...INSIGHT_FIELDS, "campaign_name", "campaign_id"],
        date_preset: preset,
        level: "campaign",
        limit,
        sort: ["spend_descending"],
      });

      const rows = (data.data || []) as ExtendedInsightsRow[];
      const classified = classifyCampaigns(rows);

      return JSON.stringify(
        classified.map((c) => ({
          id: c.campaign_id,
          name: c.campaign_name,
          classification: c.classification,
          spend: c.spend,
          roas: c.roas,
          conversions: c.conversions,
          cpa: c.cpa > 0 ? c.cpa : null,
          reasons: c.reasons,
        }))
      );
    }

    case "list_ads": {
      const { campaign_id, date_preset = "last_7d" } = toolInput;

      const adsRes = await getAdsByCampaign(campaign_id, {
        fields: ["id", "name", "status"],
      });
      const ads = adsRes.data || [];

      if (ads.length === 0) {
        return JSON.stringify({ message: "Nenhum anúncio encontrado nesta campanha." });
      }

      const adInsightFields = [
        "ad_id",
        "ad_name",
        "impressions",
        "clicks",
        "spend",
        "ctr",
        "cpc",
        "cpm",
        "reach",
        "frequency",
        "actions",
        "cost_per_action_type",
        "action_values",
        "purchase_roas",
      ];

      const insightsResults = await Promise.allSettled(
        ads.slice(0, 20).map((ad) =>
          getAdInsights(ad.id, { fields: adInsightFields, date_preset }).then(
            (r) => r.data?.[0]
          )
        )
      );

      const validInsights = insightsResults
        .filter((r): r is PromiseFulfilledResult<ExtendedInsightsRow> => r.status === "fulfilled" && !!r.value)
        .map((r) => r.value);

      return JSON.stringify(
        validInsights.map((row) => ({
          id: (row as any).ad_id || (row as any).id,
          name: (row as any).ad_name || (row as any).name,
          spend: parseNumeric(row.spend),
          ctr: parseFloat(row.ctr || "0"),
          cpc: parseFloat(row.cpc || "0"),
          cpm: parseFloat(row.cpm || "0"),
          frequency: parseFloat(row.frequency || "0"),
          roas: computeRoas(row),
          conversions: computeConversions(row),
          cpa: computeCpa(row) || null,
        }))
      );
    }

    case "pause_campaigns": {
      const { campaign_ids } = toolInput as { campaign_ids: string[] };
      const results = await bulkUpdateStatus(campaign_ids, "PAUSED");
      const success = results.filter((r) => r.success).length;
      const failed = results.filter((r) => !r.success).length;
      return JSON.stringify({
        success,
        failed,
        message: `${success} campanha(s) pausada(s) com sucesso${failed > 0 ? `, ${failed} com erro` : ""}.`,
      });
    }

    case "activate_campaigns": {
      const { campaign_ids } = toolInput as { campaign_ids: string[] };
      const results = await bulkUpdateStatus(campaign_ids, "ACTIVE");
      const success = results.filter((r) => r.success).length;
      const failed = results.filter((r) => !r.success).length;
      return JSON.stringify({
        success,
        failed,
        message: `${success} campanha(s) ativada(s) com sucesso${failed > 0 ? `, ${failed} com erro` : ""}.`,
      });
    }

    case "update_campaign_budget": {
      const { campaign_id, daily_budget } = toolInput;
      // Facebook API uses cents
      await updateCampaign(campaign_id, {
        daily_budget: Math.round(daily_budget * 100),
      });
      return JSON.stringify({
        success: true,
        campaign_id,
        new_daily_budget_brl: daily_budget,
        message: `Budget diário atualizado para R$ ${daily_budget.toFixed(2)}.`,
      });
    }

    case "pause_ads": {
      const { ad_ids } = toolInput as { ad_ids: string[] };
      const results = await bulkUpdateStatus(ad_ids, "PAUSED");
      const success = results.filter((r) => r.success).length;
      const failed = results.filter((r) => !r.success).length;
      return JSON.stringify({
        success,
        failed,
        message: `${success} anúncio(s) pausado(s)${failed > 0 ? `, ${failed} com erro` : ""}.`,
      });
    }

    // ─── Pipedrive tools ────────────────────────────────────────────────────────
    case "get_pipedrive_deal_fields":
    case "list_pipedrive_pipelines":
    case "list_pipedrive_deals":
    case "correlate_pipedrive_with_meta":
      return executePipedriveTool(toolName, toolInput);

    // ─── Shopify tools ──────────────────────────────────────────────────────────
    case "get_shopify_revenue_summary":
    case "correlate_shopify_with_meta":
    case "get_shopify_real_roas":
      return executeShopifyTool(toolName, toolInput);

    // ─── HubSpot tools ──────────────────────────────────────────────────────────
    case "get_hubspot_overview":
    case "correlate_hubspot_with_meta":
    case "get_hubspot_contacts_count":
      return executeHubSpotTool(toolName, toolInput);

    default:
      return JSON.stringify({ error: `Ferramenta desconhecida: ${toolName}` });
  }
}
