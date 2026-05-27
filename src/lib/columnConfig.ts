export interface ColumnDef {
  key: string;
  label: string;
  category: string;
  defaultVisible: boolean;
  align?: "left" | "right";
  format?: "currency" | "number" | "percent" | "text" | "date" | "budget";
}

export const CAMPAIGN_COLUMNS: ColumnDef[] = [
  { key: "name", label: "Nome", category: "Básico", defaultVisible: true, format: "text" },
  { key: "effective_status", label: "Status", category: "Básico", defaultVisible: true, format: "text" },
  { key: "objective", label: "Objetivo", category: "Básico", defaultVisible: true, format: "text" },
  { key: "daily_budget", label: "Orçamento Diário", category: "Orçamento", defaultVisible: true, format: "budget" },
  { key: "lifetime_budget", label: "Orçamento Total", category: "Orçamento", defaultVisible: false, format: "budget" },
  { key: "created_time", label: "Criado em", category: "Básico", defaultVisible: true, format: "date" },
  { key: "spend", label: "Gasto", category: "Performance", defaultVisible: true, align: "right", format: "currency" },
  { key: "impressions", label: "Impressões", category: "Performance", defaultVisible: true, align: "right", format: "number" },
  { key: "clicks", label: "Cliques", category: "Performance", defaultVisible: true, align: "right", format: "number" },
  { key: "ctr", label: "CTR", category: "Performance", defaultVisible: true, align: "right", format: "percent" },
  { key: "cpc", label: "CPC", category: "Performance", defaultVisible: false, align: "right", format: "currency" },
  { key: "cpm", label: "CPM", category: "Performance", defaultVisible: false, align: "right", format: "currency" },
  { key: "reach", label: "Alcance", category: "Performance", defaultVisible: false, align: "right", format: "number" },
  { key: "frequency", label: "Frequência", category: "Performance", defaultVisible: false, align: "right", format: "number" },
];

export const ADSET_COLUMNS: ColumnDef[] = [
  { key: "name", label: "Nome", category: "Básico", defaultVisible: true, format: "text" },
  { key: "effective_status", label: "Status", category: "Básico", defaultVisible: true, format: "text" },
  { key: "optimization_goal", label: "Otimização", category: "Básico", defaultVisible: true, format: "text" },
  { key: "daily_budget", label: "Orçamento Diário", category: "Orçamento", defaultVisible: true, format: "budget" },
  { key: "lifetime_budget", label: "Orçamento Total", category: "Orçamento", defaultVisible: false, format: "budget" },
  { key: "spend", label: "Gasto", category: "Performance", defaultVisible: true, align: "right", format: "currency" },
  { key: "impressions", label: "Impressões", category: "Performance", defaultVisible: true, align: "right", format: "number" },
  { key: "clicks", label: "Cliques", category: "Performance", defaultVisible: true, align: "right", format: "number" },
  { key: "ctr", label: "CTR", category: "Performance", defaultVisible: true, align: "right", format: "percent" },
  { key: "cpc", label: "CPC", category: "Performance", defaultVisible: false, align: "right", format: "currency" },
  { key: "cpm", label: "CPM", category: "Performance", defaultVisible: false, align: "right", format: "currency" },
  { key: "reach", label: "Alcance", category: "Performance", defaultVisible: false, align: "right", format: "number" },
];

export const AD_COLUMNS: ColumnDef[] = [
  { key: "name", label: "Nome", category: "Básico", defaultVisible: true, format: "text" },
  { key: "effective_status", label: "Status", category: "Básico", defaultVisible: true, format: "text" },
  { key: "spend", label: "Gasto", category: "Performance", defaultVisible: true, align: "right", format: "currency" },
  { key: "impressions", label: "Impressões", category: "Performance", defaultVisible: true, align: "right", format: "number" },
  { key: "clicks", label: "Cliques", category: "Performance", defaultVisible: true, align: "right", format: "number" },
  { key: "ctr", label: "CTR", category: "Performance", defaultVisible: true, align: "right", format: "percent" },
  { key: "cpc", label: "CPC", category: "Performance", defaultVisible: true, align: "right", format: "currency" },
  { key: "cpm", label: "CPM", category: "Performance", defaultVisible: false, align: "right", format: "currency" },
  { key: "reach", label: "Alcance", category: "Performance", defaultVisible: false, align: "right", format: "number" },
  { key: "frequency", label: "Frequência", category: "Performance", defaultVisible: false, align: "right", format: "number" },
];
