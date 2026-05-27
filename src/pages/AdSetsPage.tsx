import { useState, useMemo } from "react";
import { useNavigate, Link } from "react-router-dom";
import { useAuthStore } from "@/store/useAuthStore";
import { useAdSets } from "@/hooks/useAdSets";
import { useAccountInsights } from "@/hooks/useAccountInsights";
import { useUpdateAdSet } from "@/hooks/useAdSetMutations";
import { useDeleteObject } from "@/hooks/useCampaignMutations";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Checkbox } from "@/components/ui/checkbox";
import { ConnectionBanner } from "@/components/ConnectionBanner";
import { AIInsightsPanel } from "@/components/AIInsightsPanel";
import { CrudConfirmDialog } from "@/components/CrudConfirmDialog";
import { BulkActionBar } from "@/components/BulkActionBar";
import { ExportButton } from "@/components/ExportButton";
import { useBulkSelection } from "@/hooks/useBulkSelection";
import { MoreHorizontal, Plus, Play, Pause, Pencil, Archive, Copy } from "lucide-react";
import { computeRoas, computeConversions, parseNumeric, type ExtendedInsightsRow } from "@/lib/facebook-api/types";

const EXPORT_COLUMNS = [
  { key: "name", label: "Nome" },
  { key: "effective_status", label: "Status" },
  { key: "optimization_goal", label: "Otimização" },
  { key: "daily_budget", label: "Orçamento Diário" },
  { key: "spend", label: "Gasto" },
  { key: "roas", label: "ROAS" },
  { key: "conversions", label: "Conversões" },
  { key: "frequency", label: "Frequência" },
];

const ADSET_FIELDS = [
  "name", "campaign_id", "effective_status", "optimization_goal",
  "daily_budget", "lifetime_budget", "billing_event", "created_time",
];

const INSIGHT_FIELDS = [
  "impressions", "clicks", "spend", "ctr", "cpc", "cpm",
  "reach", "frequency", "actions", "cost_per_action_type",
  "action_values", "purchase_roas", "adset_id", "adset_name",
];

type StatusFilter = "ALL" | "ACTIVE" | "PAUSED" | "ARCHIVED";
const STATUS_OPTIONS: StatusFilter[] = ["ALL", "ACTIVE", "PAUSED", "ARCHIVED"];
const STATUS_MAP: Record<StatusFilter, string[] | undefined> = {
  ALL: undefined, ACTIVE: ["ACTIVE"], PAUSED: ["PAUSED"], ARCHIVED: ["ARCHIVED"],
};

function formatBudget(cents?: string): string {
  if (!cents) return "—";
  return (parseInt(cents, 10) / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}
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

export default function AdSetsPage() {
  const navigate = useNavigate();
  const { selectedAccount } = useAuthStore();
  const accountId = selectedAccount?.id;
  const isConnected = !!accountId;
  const [filter, setFilter] = useState<StatusFilter>("ALL");
  const [cursor, setCursor] = useState<string | undefined>();
  const [pendingAction, setPendingAction] = useState<{
    type: "pause" | "activate" | "archive";
    id: string; name: string; budget?: string; spend?: string;
  } | null>(null);

  const updateAdSet = useUpdateAdSet();
  const deleteObject = useDeleteObject();
  const { selectedIds, isSelected, toggleOne, toggleAll, clearSelection } = useBulkSelection();

  const { data, isLoading } = useAdSets(accountId ?? undefined, {
    fields: ADSET_FIELDS,
    effective_status: STATUS_MAP[filter],
    limit: 25,
    after: cursor,
  });

  const { data: insightsData } = useAccountInsights(accountId ?? undefined, {
    fields: INSIGHT_FIELDS,
    date_preset: "last_30d",
    level: "adset",
    limit: 100,
  });

  const insightsMap = new Map<string, any>();
  insightsData?.data?.forEach((row: any) => {
    if (row.adset_id) insightsMap.set(row.adset_id, row);
  });

  const insightPrompt = useMemo(() => {
    const adsets = data?.data || [];
    if (!adsets.length) return null;
    const lines = adsets.slice(0, 20).map((a) => {
      const ins = insightsMap.get(a.id);
      const roas = ins?.purchase_roas?.[0]?.value ? parseFloat(ins.purchase_roas[0].value).toFixed(2) + "x" : "sem ROAS";
      const freq = ins?.frequency ? parseFloat(ins.frequency).toFixed(1) : "—";
      const spend = ins?.spend ? `R$${parseFloat(ins.spend).toFixed(0)}` : "sem gasto";
      const goal = a.optimization_goal || "?";
      const budget = a.daily_budget ? `R$${(parseInt(a.daily_budget) / 100).toFixed(0)}/dia` : a.lifetime_budget ? `R$${(parseInt(a.lifetime_budget) / 100).toFixed(0)} total` : "sem orçamento";
      return `- [${a.effective_status}] ${a.name} | objetivo: ${goal} | orçamento: ${budget} | gasto: ${spend} | ROAS: ${roas} | freq: ${freq}`;
    });
    const ativos = adsets.filter((a) => a.effective_status === "ACTIVE").length;
    const comAlta = adsets.filter((a) => {
      const ins = insightsMap.get(a.id);
      return ins?.frequency && parseFloat(ins.frequency) > 3.5;
    }).length;
    return `Conta Meta Ads — visão de conjuntos de anúncios (últimos 30 dias).
${ativos} de ${adsets.length} ad sets ativos. ${comAlta > 0 ? `${comAlta} com frequência alta (>3.5).` : "Frequências sob controle."}
Detalhes por ad set:
${lines.join("\n")}
Analise o mix de objetivos de otimização, saturação de público (frequência), eficiência de orçamento e oportunidades de teste.`;
  }, [data, insightsMap]);

  const handleFilterChange = (s: StatusFilter) => { setFilter(s); setCursor(undefined); clearSelection(); };

  const handleCrudConfirm = () => {
    if (!pendingAction) return;
    if (pendingAction.type === "pause") updateAdSet.mutate({ adsetId: pendingAction.id, data: { status: "PAUSED" } });
    else if (pendingAction.type === "activate") updateAdSet.mutate({ adsetId: pendingAction.id, data: { status: "ACTIVE" } });
    else if (pendingAction.type === "archive") deleteObject.mutate(pendingAction.id);
    setPendingAction(null);
  };

  const openAction = (type: "pause" | "activate" | "archive", a: { id: string; name: string; daily_budget?: string; lifetime_budget?: string }) => {
    const ins = insightsMap.get(a.id);
    const budget = a.daily_budget
      ? `${(parseInt(a.daily_budget) / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}/dia`
      : a.lifetime_budget
      ? `${(parseInt(a.lifetime_budget) / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })} total`
      : undefined;
    const spend = ins?.spend
      ? parseFloat(ins.spend).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })
      : undefined;
    setPendingAction({ type, id: a.id, name: a.name, budget, spend });
  };

  if (!isConnected) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Conjuntos de Anúncios</h1>
          <p className="text-muted-foreground">Gerencie seus conjuntos de anúncios</p>
        </div>
        <ConnectionBanner />
      </div>
    );
  }

  const adsets = data?.data || [];
  const hasNext = !!data?.paging?.next;
  const nextCursor = data?.paging?.cursors?.after;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Conjuntos de Anúncios</h1>
          <p className="text-muted-foreground">Gerencie seus conjuntos de anúncios</p>
        </div>
        <div className="flex gap-2">
          <ExportButton data={adsets} columns={EXPORT_COLUMNS} filename="adsets" />
          <Button asChild><Link to="/adsets/new"><Plus className="mr-2 h-4 w-4" />Novo Conjunto</Link></Button>
        </div>
      </div>
      <AIInsightsPanel prompt={insightPrompt} context="Ad Sets" />

      <div className="flex gap-2">
        {STATUS_OPTIONS.map((s) => (
          <Button key={s} variant={filter === s ? "default" : "outline"} size="sm" onClick={() => handleFilterChange(s)}>
            {s === "ALL" ? "Todos" : s === "ACTIVE" ? "Ativos" : s === "PAUSED" ? "Pausados" : "Arquivados"}
          </Button>
        ))}
      </div>
      <Card>
        <CardContent className="pt-6">
          {isLoading ? (
            <div className="space-y-2">{[...Array(5)].map((_, i) => <Skeleton key={i} className="h-10 w-full" />)}</div>
          ) : adsets.length > 0 ? (
            <>
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-10">
                        <Checkbox
                          checked={adsets.length > 0 && adsets.every((a) => isSelected(a.id))}
                          onCheckedChange={() => toggleAll(adsets.map((a) => a.id))}
                        />
                      </TableHead>
                      <TableHead>Nome</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Otimização</TableHead>
                      <TableHead>Orçamento</TableHead>
                      <TableHead className="text-right">Gasto</TableHead>
                      <TableHead className="text-right">Impressões</TableHead>
                      <TableHead className="text-right">Cliques</TableHead>
                      <TableHead className="text-right">CTR</TableHead>
                      <TableHead className="text-right">ROAS</TableHead>
                      <TableHead className="text-right">Conv.</TableHead>
                      <TableHead className="text-right">Freq.</TableHead>
                      <TableHead className="w-10"></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {adsets.map((a) => {
                      const ins = insightsMap.get(a.id);
                      return (
                        <TableRow key={a.id} className="cursor-pointer" onClick={() => navigate(`/adsets/${a.id}`)}>
                          <TableCell onClick={(e) => e.stopPropagation()}>
                            <Checkbox checked={isSelected(a.id)} onCheckedChange={() => toggleOne(a.id)} />
                          </TableCell>
                          <TableCell className="font-medium">{a.name}</TableCell>
                          <TableCell><StatusBadge status={a.effective_status} /></TableCell>
                          <TableCell className="text-muted-foreground text-sm">{a.optimization_goal || "—"}</TableCell>
                          <TableCell className="text-sm">
                            {a.daily_budget ? `${formatBudget(a.daily_budget)}/dia` : a.lifetime_budget ? `${formatBudget(a.lifetime_budget)} total` : "—"}
                          </TableCell>
                          <TableCell className="text-right text-sm">{ins ? formatCurrency(ins.spend) : "—"}</TableCell>
                          <TableCell className="text-right text-sm">{ins ? formatNumber(ins.impressions) : "—"}</TableCell>
                          <TableCell className="text-right text-sm">{ins ? formatNumber(ins.clicks) : "—"}</TableCell>
                          <TableCell className="text-right text-sm">{ins ? formatPercent(ins.ctr) : "—"}</TableCell>
                          <TableCell className="text-right text-sm font-medium">
                            {ins ? (() => { const r = computeRoas(ins as ExtendedInsightsRow); return r > 0 ? <span className={r >= 2 ? "text-green-600" : r >= 1 ? "text-foreground" : "text-red-600"}>{r.toFixed(2)}x</span> : "—"; })() : "—"}
                          </TableCell>
                          <TableCell className="text-right text-sm">
                            {ins ? (() => { const c = computeConversions(ins as ExtendedInsightsRow); return c > 0 ? formatNumber(c) : "—"; })() : "—"}
                          </TableCell>
                          <TableCell className="text-right text-sm">
                            {ins ? (() => { const f = parseNumeric(ins.frequency); return f > 0 ? <span className={f > 3.5 ? "text-red-600" : ""}>{f.toFixed(1)}</span> : "—"; })() : "—"}
                          </TableCell>
                          <TableCell onClick={(e) => e.stopPropagation()}>
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild><Button variant="ghost" size="icon"><MoreHorizontal className="h-4 w-4" /></Button></DropdownMenuTrigger>
                              <DropdownMenuContent align="end">
                                {a.effective_status === "ACTIVE" ? (
                                  <DropdownMenuItem onClick={() => openAction("pause", a)}><Pause className="mr-2 h-4 w-4" />Pausar conjunto</DropdownMenuItem>
                                ) : a.effective_status === "PAUSED" ? (
                                  <DropdownMenuItem onClick={() => openAction("activate", a)}><Play className="mr-2 h-4 w-4" />Ativar conjunto</DropdownMenuItem>
                                ) : null}
                                <DropdownMenuItem onClick={() => navigate(`/adsets/${a.id}/edit`)}><Pencil className="mr-2 h-4 w-4" />Editar configurações</DropdownMenuItem>
                                <DropdownMenuItem onClick={() => navigate(`/adsets/new?duplicate=${a.id}`)}><Copy className="mr-2 h-4 w-4" />Duplicar conjunto</DropdownMenuItem>
                                <DropdownMenuItem className="text-destructive" onClick={() => openAction("archive", a)}><Archive className="mr-2 h-4 w-4" />Arquivar</DropdownMenuItem>
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
              {hasNext && nextCursor && (
                <div className="flex justify-center pt-4">
                  <Button variant="outline" onClick={() => setCursor(nextCursor)}>Carregar mais</Button>
                </div>
              )}
            </>
          ) : (
            <p className="text-center text-muted-foreground py-8">Nenhum conjunto de anúncios encontrado.</p>
          )}
        </CardContent>
      </Card>

      <BulkActionBar selectedIds={selectedIds} onClear={clearSelection} />

      <CrudConfirmDialog
        open={!!pendingAction}
        onOpenChange={(o) => { if (!o) setPendingAction(null); }}
        action={pendingAction?.type ?? "pause"}
        entityType="conjunto de anúncios"
        entityName={pendingAction?.name ?? ""}
        budget={pendingAction?.budget}
        spend={pendingAction?.spend}
        onConfirm={handleCrudConfirm}
      />
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  switch (status) {
    case "ACTIVE": return <Badge className="bg-[hsl(var(--success))] text-[hsl(var(--success-foreground))]">Ativo</Badge>;
    case "PAUSED": return <Badge variant="secondary">Pausado</Badge>;
    case "CAMPAIGN_PAUSED": return <Badge className="bg-[hsl(var(--warning))] text-[hsl(var(--warning-foreground))]">Campanha Pausada</Badge>;
    case "ARCHIVED": return <Badge variant="outline">Arquivado</Badge>;
    default: return <Badge variant="outline">{status}</Badge>;
  }
}
