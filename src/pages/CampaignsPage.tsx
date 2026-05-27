import { useState, useEffect, useMemo } from "react";
import { useNavigate, Link } from "react-router-dom";
import { useAuthStore } from "@/store/useAuthStore";
import { useCampaigns } from "@/hooks/useCampaigns";
import { useAccountInsights } from "@/hooks/useAccountInsights";
import { useUpdateCampaign, useDeleteObject } from "@/hooks/useCampaignMutations";
import { useBulkSelection } from "@/hooks/useBulkSelection";
import { useCampaignLabels, useLabelAssignments, useAssignLabel, useUnassignLabel } from "@/hooks/useCampaignLabels";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { ConnectionBanner } from "@/components/ConnectionBanner";
import { BulkActionBar } from "@/components/BulkActionBar";
import { ExportButton } from "@/components/ExportButton";
import { LabelBadge } from "@/components/LabelBadge";
import { LabelManager } from "@/components/LabelManager";
import { MoreHorizontal, Plus, Play, Pause, Pencil, Archive, Copy, Tags, ArrowUp, ArrowDown } from "lucide-react";
import { computeRoas, computeConversions, computeCpa, parseNumeric, type ExtendedInsightsRow } from "@/lib/facebook-api/types";
import { AIInsightsPanel } from "@/components/AIInsightsPanel";
import { CrudConfirmDialog } from "@/components/CrudConfirmDialog";

const CAMPAIGN_FIELDS = [
  "name", "objective", "effective_status", "daily_budget",
  "lifetime_budget", "created_time", "start_time", "updated_time",
];

const INSIGHT_FIELDS = [
  "impressions", "clicks", "spend", "ctr", "cpc", "cpm",
  "reach", "frequency", "actions", "cost_per_action_type",
  "action_values", "purchase_roas", "campaign_id", "campaign_name",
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

type SortKey = "name" | "spend" | "roas" | "cpa" | "conversions";
type SortDir = "asc" | "desc";

const EXPORT_COLUMNS = [
  { key: "name", label: "Nome" },
  { key: "effective_status", label: "Status" },
  { key: "objective", label: "Objetivo" },
  { key: "daily_budget", label: "Orçamento Diário" },
  { key: "spend", label: "Gasto" },
  { key: "roas", label: "ROAS" },
  { key: "cpa", label: "CPA" },
  { key: "conversions", label: "Conversões" },
  { key: "created_time", label: "Criado em" },
];

export default function CampaignsPage() {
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

  const [sortKey, setSortKey] = useState<SortKey>("spend");
  const [sortDir, setSortDir] = useState<SortDir>("desc");

  const updateMutation = useUpdateCampaign();
  const deleteMutation = useDeleteObject();
  const { selectedIds, isSelected, toggleOne, toggleAll, clearSelection } = useBulkSelection();

  // Labels
  const [userId, setUserId] = useState<string>();
  const [labelFilter, setLabelFilter] = useState<string>("ALL");
  const [showLabelManager, setShowLabelManager] = useState(false);
  const { data: labels } = useCampaignLabels(userId);
  const { data: assignments } = useLabelAssignments(userId);
  const assignLabel = useAssignLabel();
  const unassignLabel = useUnassignLabel();

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => { if (data.user) setUserId(data.user.id); });
  }, []);

  const getLabelsForCampaign = (campaignId: string) => {
    if (!assignments || !labels) return [];
    const labelIds = assignments.filter((a) => a.campaign_id === campaignId).map((a) => a.label_id);
    return labels.filter((l) => labelIds.includes(l.id));
  };

  const { data, isLoading } = useCampaigns(accountId ?? undefined, {
    fields: CAMPAIGN_FIELDS,
    effective_status: STATUS_MAP[filter],
    limit: 25,
    after: cursor,
  });

  const { data: insightsData } = useAccountInsights(accountId ?? undefined, {
    fields: INSIGHT_FIELDS,
    date_preset: "last_30d",
    level: "campaign",
    limit: 200,
  });

  const insightsMap = useMemo(() => {
    const map = new Map<string, ExtendedInsightsRow>();
    insightsData?.data?.forEach((row: any) => {
      if (row.campaign_id) map.set(row.campaign_id, row);
    });
    return map;
  }, [insightsData]);

  const handleSort = (key: SortKey) => {
    if (sortKey === key) setSortDir(d => d === "asc" ? "desc" : "asc");
    else { setSortKey(key); setSortDir("desc"); }
  };

  const handleFilterChange = (s: StatusFilter) => { setFilter(s); setCursor(undefined); clearSelection(); };

  const handleCrudConfirm = () => {
    if (!pendingAction) return;
    if (pendingAction.type === "pause") updateMutation.mutate({ campaignId: pendingAction.id, data: { status: "PAUSED" } });
    else if (pendingAction.type === "activate") updateMutation.mutate({ campaignId: pendingAction.id, data: { status: "ACTIVE" } });
    else if (pendingAction.type === "archive") deleteMutation.mutate(pendingAction.id);
    setPendingAction(null);
  };

  const openAction = (type: "pause" | "activate" | "archive", c: { id: string; name: string; daily_budget?: string; lifetime_budget?: string }) => {
    const ins = insightsMap.get(c.id);
    const budget = c.daily_budget
      ? `${(parseInt(c.daily_budget) / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}/dia`
      : c.lifetime_budget
      ? `${(parseInt(c.lifetime_budget) / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })} total`
      : undefined;
    const spend = ins?.spend
      ? parseFloat(ins.spend).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })
      : undefined;
    setPendingAction({ type, id: c.id, name: c.name, budget, spend });
  };

  if (!isConnected) {
    return (
      <div className="space-y-6">
        <div><h1 className="text-2xl font-bold tracking-tight">Campanhas</h1><p className="text-muted-foreground">Gerencie suas campanhas de anúncios</p></div>
        <ConnectionBanner />
      </div>
    );
  }

  const allCampaigns = data?.data || [];
  const filteredByLabel = labelFilter === "ALL" ? allCampaigns : allCampaigns.filter((c) => {
    const cLabels = getLabelsForCampaign(c.id);
    return cLabels.some((l) => l.id === labelFilter);
  });

  const campaigns = useMemo(() => {
    const list = [...filteredByLabel];
    list.sort((a, b) => {
      const insA = insightsMap.get(a.id);
      const insB = insightsMap.get(b.id);
      let valA = 0, valB = 0;
      if (sortKey === "name") {
        return sortDir === "asc" ? a.name.localeCompare(b.name) : b.name.localeCompare(a.name);
      }
      if (sortKey === "spend") { valA = parseNumeric(insA?.spend); valB = parseNumeric(insB?.spend); }
      else if (sortKey === "roas") { valA = insA ? computeRoas(insA) : 0; valB = insB ? computeRoas(insB) : 0; }
      else if (sortKey === "cpa") { valA = insA ? computeCpa(insA) : 0; valB = insB ? computeCpa(insB) : 0; }
      else if (sortKey === "conversions") { valA = insA ? computeConversions(insA) : 0; valB = insB ? computeConversions(insB) : 0; }
      return sortDir === "asc" ? valA - valB : valB - valA;
    });
    return list;
  }, [filteredByLabel, insightsMap, sortKey, sortDir]);

  const hasNext = !!data?.paging?.next;
  const nextCursor = data?.paging?.cursors?.after;
  const allIds = campaigns.map((c) => c.id);

  const insightPrompt = useMemo(() => {
    if (campaigns.length === 0) return null;

    const ativos = campaigns.filter((c) => c.effective_status === "ACTIVE").length;
    const pausados = campaigns.filter((c) => c.effective_status === "PAUSED").length;

    const withData = campaigns.slice(0, 10).map((c) => {
      const ins = insightsMap.get(c.id);
      const roas = ins ? computeRoas(ins) : 0;
      const cpa = ins ? computeCpa(ins) : 0;
      const conv = ins ? computeConversions(ins) : 0;
      const spend = ins ? parseNumeric(ins.spend) : 0;
      const budget = c.daily_budget ? parseInt(c.daily_budget, 10) / 100 : c.lifetime_budget ? parseInt(c.lifetime_budget, 10) / 100 : 0;
      const budgetUtil = budget > 0 && spend > 0 ? `gasto ~${((spend / (budget * 30)) * 100).toFixed(0)}% do budget` : "utilização desconhecida";

      return {
        campanha: c.name,
        objetivo: c.objective || "não definido",
        status: c.effective_status === "ACTIVE" ? "ativa" : c.effective_status === "PAUSED" ? "pausada" : c.effective_status,
        performance: roas >= 2 ? "winner (ROAS positivo)" : roas >= 1 ? "neutro (cobrindo custo)" : spend > 0 ? "bleeder (sem retorno)" : "sem dados de performance",
        cpa: cpa > 0 ? `CPA R$${cpa.toFixed(0)}` : "sem conversões",
        conversoes: conv > 0 ? `${conv} conversões` : "nenhuma",
        utilizacao_budget: budgetUtil,
      };
    });

    const winners = withData.filter(c => c.performance.includes("winner")).length;
    const bleeders = withData.filter(c => c.performance.includes("bleeder")).length;
    const semDados = withData.filter(c => c.performance.includes("sem dados")).length;

    return `Conta Meta Ads com ${campaigns.length} campanhas: ${ativos} ativas, ${pausados} pausadas. Dados dos últimos 30 dias.

PANORAMA: ${winners} campanhas com ROAS positivo, ${bleeders} consumindo budget sem retorno, ${semDados} sem dados de performance.

CAMPANHAS (classificadas por performance):
${withData.map(c => `- [${c.status}] ${c.campanha} / ${c.objetivo} → ${c.performance} | ${c.cpa} | ${c.conversoes} | ${c.utilizacao_budget}`).join("\n")}

Interprete o portfólio de campanhas desta conta e escreva 3 insights para o gestor decidir onde agir agora.`;
  }, [campaigns, insightsMap]);

  const exportData = campaigns.map((c) => {
    const ins = insightsMap.get(c.id);
    return {
      ...c,
      spend: ins?.spend || "",
      roas: ins ? computeRoas(ins).toFixed(2) : "",
      cpa: ins ? computeCpa(ins).toFixed(2) : "",
      conversions: ins ? String(computeConversions(ins)) : "",
    };
  });

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between flex-wrap gap-4">
        <div>
          <h1 className="page-title">Campanhas</h1>
          <p className="page-subtitle">Gerencie suas campanhas de anúncios</p>
        </div>
        <div className="flex gap-2 items-center">
          <ExportButton data={exportData} columns={EXPORT_COLUMNS} filename="campanhas" />
          <Button onClick={() => navigate("/campaigns/new")}><Plus className="mr-2 h-4 w-4" /> Nova Campanha</Button>
        </div>
      </div>

      <AIInsightsPanel prompt={insightPrompt} context="Campanhas" />

      <div className="flex flex-wrap items-center gap-2">
        {STATUS_OPTIONS.map((s) => (
          <Button key={s} variant={filter === s ? "default" : "outline"} size="sm" onClick={() => handleFilterChange(s)}>
            {s === "ALL" ? "Todas" : s === "ACTIVE" ? "Ativas" : s === "PAUSED" ? "Pausadas" : "Arquivadas"}
          </Button>
        ))}
        <span className="text-muted-foreground">|</span>
        <Button variant={labelFilter === "ALL" ? "default" : "outline"} size="sm" onClick={() => setLabelFilter("ALL")}>
          Todas Labels
        </Button>
        {labels?.map((l) => (
          <Button key={l.id} variant={labelFilter === l.id ? "default" : "outline"} size="sm" onClick={() => setLabelFilter(l.id)} style={labelFilter === l.id ? { backgroundColor: l.color } : {}}>
            {l.name}
          </Button>
        ))}
        <Button variant="ghost" size="sm" onClick={() => setShowLabelManager(true)}>
          <Tags className="mr-1 h-4 w-4" />Labels
        </Button>
      </div>

      <Card>
        <CardContent className="pt-6">
          {isLoading ? (
            <div className="space-y-2">{[...Array(5)].map((_, i) => <Skeleton key={i} className="h-10 w-full" />)}</div>
          ) : campaigns.length > 0 ? (
            <>
              <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-10">
                      <Checkbox
                        checked={allIds.length > 0 && allIds.every((id) => isSelected(id))}
                        onCheckedChange={() => toggleAll(allIds)}
                      />
                    </TableHead>
                    <SortableHead label="Nome" sortKey="name" currentKey={sortKey} dir={sortDir} onSort={handleSort} />
                    <TableHead>Status</TableHead>
                    <TableHead>Objetivo</TableHead>
                    <TableHead>Orçamento</TableHead>
                    <SortableHead label="Gasto" sortKey="spend" currentKey={sortKey} dir={sortDir} onSort={handleSort} className="text-right" />
                    <SortableHead label="ROAS" sortKey="roas" currentKey={sortKey} dir={sortDir} onSort={handleSort} className="text-right" />
                    <SortableHead label="CPA" sortKey="cpa" currentKey={sortKey} dir={sortDir} onSort={handleSort} className="text-right" />
                    <SortableHead label="Conv." sortKey="conversions" currentKey={sortKey} dir={sortDir} onSort={handleSort} className="text-right" />
                    <TableHead className="w-10"></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {campaigns.map((c) => {
                    const ins = insightsMap.get(c.id);
                    const roas = ins ? computeRoas(ins) : 0;
                    const cpa = ins ? computeCpa(ins) : 0;
                    const conv = ins ? computeConversions(ins) : 0;
                    return (
                    <TableRow key={c.id} className="cursor-pointer" onClick={() => navigate(`/campaigns/${c.id}`)}>
                      <TableCell onClick={(e) => e.stopPropagation()}>
                        <Checkbox checked={isSelected(c.id)} onCheckedChange={() => toggleOne(c.id)} />
                      </TableCell>
                      <TableCell className="font-medium">
                        <div className="flex items-center gap-2">
                          {c.name}
                          {getLabelsForCampaign(c.id).map((l) => (
                            <LabelBadge key={l.id} name={l.name} color={l.color} onRemove={() => unassignLabel.mutate({ campaignId: c.id, labelId: l.id })} />
                          ))}
                        </div>
                      </TableCell>
                      <TableCell><StatusBadge status={c.effective_status} /></TableCell>
                      <TableCell className="text-muted-foreground text-sm">{c.objective}</TableCell>
                      <TableCell className="text-sm">
                        {c.daily_budget ? `${formatBudget(c.daily_budget)}/dia` : c.lifetime_budget ? `${formatBudget(c.lifetime_budget)} total` : "—"}
                      </TableCell>
                      <TableCell className="text-right text-sm">{ins ? formatCurrency(ins.spend) : "—"}</TableCell>
                      <TableCell className="text-right text-sm font-medium">
                        {roas > 0 ? <span className={`font-mono tabular-nums ${roas >= 2 ? "text-success" : roas >= 1 ? "text-foreground" : "text-destructive"}`}>{roas.toFixed(2)}x</span> : "—"}
                      </TableCell>
                      <TableCell className="text-right text-sm">{cpa > 0 ? formatCurrency(cpa) : "—"}</TableCell>
                      <TableCell className="text-right text-sm">{conv > 0 ? formatNumber(conv) : "—"}</TableCell>
                      <TableCell>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
                            <Button variant="ghost" size="icon" className="h-8 w-8"><MoreHorizontal className="h-4 w-4" /></Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end" onClick={(e) => e.stopPropagation()}>
                            {c.effective_status === "PAUSED" && (
                              <DropdownMenuItem onClick={() => openAction("activate", c)}>
                                <Play className="mr-2 h-4 w-4" /> Ativar campanha
                              </DropdownMenuItem>
                            )}
                            {c.effective_status === "ACTIVE" && (
                              <DropdownMenuItem onClick={() => openAction("pause", c)}>
                                <Pause className="mr-2 h-4 w-4" /> Pausar campanha
                              </DropdownMenuItem>
                            )}
                            <DropdownMenuItem onClick={() => navigate(`/campaigns/${c.id}/edit`)}>
                              <Pencil className="mr-2 h-4 w-4" /> Editar configurações
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => navigate(`/campaigns/new?duplicate=${c.id}`)}>
                              <Copy className="mr-2 h-4 w-4" /> Duplicar campanha
                            </DropdownMenuItem>
                            <DropdownMenuItem className="text-destructive" onClick={() => openAction("archive", c)}>
                              <Archive className="mr-2 h-4 w-4" /> Arquivar
                            </DropdownMenuItem>
                            {labels && labels.length > 0 && (
                              <>
                                <div className="px-2 py-1.5 text-xs text-muted-foreground font-medium">Labels</div>
                                {labels.map((l) => {
                                  const has = getLabelsForCampaign(c.id).some((cl) => cl.id === l.id);
                                  return (
                                    <DropdownMenuItem key={l.id} onClick={() => has ? unassignLabel.mutate({ campaignId: c.id, labelId: l.id }) : assignLabel.mutate({ campaignId: c.id, labelId: l.id })}>
                                      <span className="w-3 h-3 rounded-full mr-2" style={{ backgroundColor: l.color }} />
                                      {l.name} {has ? "✓" : ""}
                                    </DropdownMenuItem>
                                  );
                                })}
                              </>
                            )}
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
            <p className="text-center text-muted-foreground py-8">Nenhuma campanha encontrada.</p>
          )}
        </CardContent>
      </Card>

      <BulkActionBar selectedIds={selectedIds} onClear={clearSelection} />

      <CrudConfirmDialog
        open={!!pendingAction}
        onOpenChange={(o) => { if (!o) setPendingAction(null); }}
        action={pendingAction?.type ?? "pause"}
        entityType="campanha"
        entityName={pendingAction?.name ?? ""}
        budget={pendingAction?.budget}
        spend={pendingAction?.spend}
        onConfirm={handleCrudConfirm}
      />

      <LabelManager open={showLabelManager} onOpenChange={setShowLabelManager} labels={labels || []} />
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  switch (status) {
    case "ACTIVE": return <Badge className="bg-[hsl(var(--success))] text-[hsl(var(--success-foreground))]">Ativa</Badge>;
    case "PAUSED": return <Badge variant="secondary">Pausada</Badge>;
    case "ARCHIVED": return <Badge variant="outline">Arquivada</Badge>;
    default: return <Badge variant="outline">{status}</Badge>;
  }
}

function SortableHead({ label, sortKey: sk, currentKey, dir, onSort, className = "" }: {
  label: string; sortKey: SortKey; currentKey: SortKey; dir: SortDir; onSort: (k: SortKey) => void; className?: string;
}) {
  const active = sk === currentKey;
  return (
    <TableHead className={`cursor-pointer select-none ${className}`} onClick={() => onSort(sk)}>
      <span className="inline-flex items-center gap-1">
        {label}
        {active && (dir === "asc" ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />)}
      </span>
    </TableHead>
  );
}
