import { useState, useMemo } from "react";
import { useNavigate, Link } from "react-router-dom";
import { useAuthStore } from "@/store/useAuthStore";
import { useAds } from "@/hooks/useAds";
import { useAccountInsights } from "@/hooks/useAccountInsights";
import { useUpdateAd } from "@/hooks/useAdMutations";
import { useDeleteObject } from "@/hooks/useCampaignMutations";
import { useBulkSelection } from "@/hooks/useBulkSelection";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ConnectionBanner } from "@/components/ConnectionBanner";
import { BulkActionBar } from "@/components/BulkActionBar";
import { ExportButton } from "@/components/ExportButton";
import { AdPreviewPanel } from "@/components/AdPreviewPanel";
import { MoreHorizontal, Plus, Play, Pause, Pencil, Archive, Copy, Eye, Search } from "lucide-react";
import { AdReviewBadge } from "@/components/AdReviewBadge";
import { computeRoas, computeConversions, parseNumeric, type ExtendedInsightsRow } from "@/lib/facebook-api/types";
import { AIInsightsPanel } from "@/components/AIInsightsPanel";
import { CrudConfirmDialog } from "@/components/CrudConfirmDialog";

const AD_FIELDS = [
  "name", "adset_id", "campaign_id", "effective_status",
  "creative", "created_time", "updated_time", "ad_review_feedback",
];

const INSIGHT_FIELDS = [
  "impressions", "clicks", "spend", "ctr", "cpc", "cpm",
  "reach", "frequency", "actions", "cost_per_action_type",
  "action_values", "purchase_roas", "ad_id", "ad_name",
];

const EXPORT_COLUMNS = [
  { key: "name", label: "Nome" },
  { key: "effective_status", label: "Status" },
  { key: "spend", label: "Gasto" },
  { key: "impressions", label: "Impressões" },
  { key: "clicks", label: "Cliques" },
  { key: "ctr", label: "CTR" },
  { key: "cpc", label: "CPC" },
  { key: "roas", label: "ROAS" },
  { key: "conversions", label: "Conversões" },
  { key: "frequency", label: "Frequência" },
];

type StatusFilter = "ALL" | "ACTIVE" | "PAUSED" | "ARCHIVED";
const STATUS_OPTIONS: StatusFilter[] = ["ALL", "ACTIVE", "PAUSED", "ARCHIVED"];
const STATUS_MAP: Record<StatusFilter, string[] | undefined> = {
  ALL: undefined, ACTIVE: ["ACTIVE"], PAUSED: ["PAUSED"], ARCHIVED: ["ARCHIVED"],
};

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

export default function AdsPage() {
  const navigate = useNavigate();
  const { selectedAccount } = useAuthStore();
  const accountId = selectedAccount?.id;
  const isConnected = !!accountId;
  const [filter, setFilter] = useState<StatusFilter>("ALL");
  const [cursor, setCursor] = useState<string | undefined>();
  const [search, setSearch] = useState("");
  const [previewAdId, setPreviewAdId] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<{
    type: "pause" | "activate" | "archive";
    id: string; name: string; budget?: string; spend?: string;
  } | null>(null);

  const updateAd = useUpdateAd();
  const deleteObject = useDeleteObject();
  const { selectedIds, isSelected, toggleOne, toggleAll, clearSelection } = useBulkSelection();

  const { data, isLoading } = useAds(accountId ?? undefined, {
    fields: AD_FIELDS,
    effective_status: STATUS_MAP[filter],
    limit: 25,
    after: cursor,
  });

  const { data: insightsData } = useAccountInsights(accountId ?? undefined, {
    fields: INSIGHT_FIELDS,
    date_preset: "last_30d",
    level: "ad",
    limit: 200,
  });

  const insightsMap = new Map<string, any>();
  insightsData?.data?.forEach((row: any) => {
    if (row.ad_id) insightsMap.set(row.ad_id, row);
  });

  const ads = useMemo(() => {
    const raw = data?.data || [];
    return raw
      .filter((a) => !search || a.name?.toLowerCase().includes(search.toLowerCase()))
      .sort((a, b) => {
        const ta = a.created_time ? new Date(a.created_time).getTime() : 0;
        const tb = b.created_time ? new Date(b.created_time).getTime() : 0;
        return tb - ta;
      });
  }, [data, search]);

  const insightPrompt = useMemo(() => {
    if (ads.length === 0) return null;

    const ativos = ads.filter((a) => a.effective_status === "ACTIVE").length;

    const adsSummary = ads.slice(0, 12).map((a) => {
      const ins = insightsMap.get(a.id);
      const roas = ins ? computeRoas(ins as ExtendedInsightsRow) : 0;
      const conv = ins ? computeConversions(ins as ExtendedInsightsRow) : 0;
      const freq = ins ? parseNumeric(ins.frequency) : 0;
      const ctr = ins ? parseNumeric(ins.ctr) : 0;

      const sinalCriativo = !ins ? "sem dados"
        : freq > 4 ? "fadiga (freq alta)"
        : ctr < 0.5 ? "baixo engajamento"
        : ctr > 2 ? "criativo forte"
        : roas >= 2 ? "convertendo bem"
        : "performance mediana";

      return `[${a.effective_status === "ACTIVE" ? "ativo" : "pausado"}] ${a.name} → ${sinalCriativo}${conv > 0 ? `, ${conv} conv` : ""}${freq > 0 ? `, freq ${freq.toFixed(1)}` : ""}`;
    });

    const comFadiga = ads.filter((a) => {
      const ins = insightsMap.get(a.id);
      return ins && parseNumeric(ins.frequency) > 4;
    }).length;

    const semConversao = ads.filter((a) => {
      const ins = insightsMap.get(a.id);
      return ins && computeConversions(ins as ExtendedInsightsRow) === 0 && parseNumeric(ins.spend) > 50;
    }).length;

    return `Conta com ${ads.length} anúncios (${ativos} ativos). Dados dos últimos 30 dias.

SITUAÇÃO DOS CRIATIVOS:
${adsSummary.join("\n")}

${comFadiga > 0 ? `⚠ ${comFadiga} anúncio(s) com frequência acima de 4 — sinal de fadiga criativa.` : ""}
${semConversao > 0 ? `⚠ ${semConversao} anúncio(s) com gasto relevante e zero conversão.` : ""}

Interprete a saúde do mix criativo desta conta e escreva 3 insights sobre o que precisa de atenção.`;
  }, [ads, insightsMap]);

  const handleFilterChange = (s: StatusFilter) => { setFilter(s); setCursor(undefined); clearSelection(); };

  const handleCrudConfirm = () => {
    if (!pendingAction) return;
    if (pendingAction.type === "pause") updateAd.mutate({ adId: pendingAction.id, data: { status: "PAUSED" } });
    else if (pendingAction.type === "activate") updateAd.mutate({ adId: pendingAction.id, data: { status: "ACTIVE" } });
    else if (pendingAction.type === "archive") deleteObject.mutate(pendingAction.id);
    setPendingAction(null);
  };

  const openAction = (type: "pause" | "activate" | "archive", a: { id: string; name: string }) => {
    const ins = insightsMap.get(a.id);
    const spend = ins?.spend
      ? parseFloat(ins.spend).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })
      : undefined;
    setPendingAction({ type, id: a.id, name: a.name, spend });
  };

  if (!isConnected) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Anúncios</h1>
          <p className="text-muted-foreground">Gerencie seus anúncios</p>
        </div>
        <ConnectionBanner />
      </div>
    );
  }

  const hasNext = !!data?.paging?.next;
  const nextCursor = data?.paging?.cursors?.after;
  const allIds = ads.map((a) => a.id);

  const exportData = ads.map((a) => {
    const ins = insightsMap.get(a.id);
    return { ...a, spend: ins?.spend || "", impressions: ins?.impressions || "", clicks: ins?.clicks || "", ctr: ins?.ctr || "", cpc: ins?.cpc || "" };
  });

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between flex-wrap gap-4">
        <div>
          <h1 className="page-title">Anúncios</h1>
          <p className="page-subtitle">Gerencie seus anúncios</p>
        </div>
        <div className="flex gap-2 items-center">
          <ExportButton data={exportData} columns={EXPORT_COLUMNS} filename="anuncios" />
          <Button asChild><Link to="/ads/new"><Plus className="mr-2 h-4 w-4" />Novo Anúncio</Link></Button>
        </div>
      </div>

      <AIInsightsPanel prompt={insightPrompt} context="Anúncios" />

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input placeholder="Buscar por nome..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9" />
        </div>
        <div className="flex gap-2">
          {STATUS_OPTIONS.map((s) => (
            <Button key={s} variant={filter === s ? "default" : "outline"} size="sm" onClick={() => handleFilterChange(s)}>
              {s === "ALL" ? "Todos" : s === "ACTIVE" ? "Ativos" : s === "PAUSED" ? "Pausados" : "Arquivados"}
            </Button>
          ))}
        </div>
      </div>

      <Card>
        <CardContent className="pt-6">
          {isLoading ? (
            <div className="space-y-2">{[...Array(5)].map((_, i) => <Skeleton key={i} className="h-10 w-full" />)}</div>
          ) : ads.length > 0 ? (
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
                      <TableHead>Nome</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Gasto</TableHead>
                      <TableHead className="text-right">Impressões</TableHead>
                      <TableHead className="text-right">Cliques</TableHead>
                      <TableHead className="text-right">CTR</TableHead>
                      <TableHead className="text-right">CPC</TableHead>
                      <TableHead className="text-right">ROAS</TableHead>
                      <TableHead className="text-right">Conv.</TableHead>
                      <TableHead className="text-right">Freq.</TableHead>
                      <TableHead>Revisão</TableHead>
                      <TableHead className="w-10">Preview</TableHead>
                      <TableHead className="w-10"></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {ads.map((a) => {
                      const ins = insightsMap.get(a.id);
                      return (
                        <TableRow key={a.id} className="cursor-pointer" onClick={() => navigate(`/ads/${a.id}`)}>
                          <TableCell onClick={(e) => e.stopPropagation()}>
                            <Checkbox checked={isSelected(a.id)} onCheckedChange={() => toggleOne(a.id)} />
                          </TableCell>
                          <TableCell className="font-medium">{a.name}</TableCell>
                          <TableCell><StatusBadge status={a.effective_status} /></TableCell>
                          <TableCell className="text-right text-sm">{ins ? formatCurrency(ins.spend) : "—"}</TableCell>
                          <TableCell className="text-right text-sm">{ins ? formatNumber(ins.impressions) : "—"}</TableCell>
                          <TableCell className="text-right text-sm">{ins ? formatNumber(ins.clicks) : "—"}</TableCell>
                          <TableCell className="text-right text-sm">{ins ? formatPercent(ins.ctr) : "—"}</TableCell>
                          <TableCell className="text-right text-sm">{ins ? formatCurrency(ins.cpc) : "—"}</TableCell>
                          <TableCell className="text-right text-sm font-medium">
                            {ins ? (() => { const r = computeRoas(ins as ExtendedInsightsRow); return r > 0 ? <span className={r >= 2 ? "text-green-600" : r >= 1 ? "text-foreground" : "text-red-600"}>{r.toFixed(2)}x</span> : "—"; })() : "—"}
                          </TableCell>
                          <TableCell className="text-right text-sm">
                            {ins ? (() => { const c = computeConversions(ins as ExtendedInsightsRow); return c > 0 ? formatNumber(c) : "—"; })() : "—"}
                          </TableCell>
                          <TableCell className="text-right text-sm">
                            {ins ? (() => { const f = parseNumeric(ins.frequency); return f > 0 ? <span className={f > 3.5 ? "text-red-600" : ""}>{f.toFixed(1)}</span> : "—"; })() : "—"}
                          </TableCell>
                          <TableCell>{(a as any).ad_review_feedback ? <AdReviewBadge reviewFeedback={(a as any).ad_review_feedback} /> : "—"}</TableCell>
                          <TableCell onClick={(e) => e.stopPropagation()}>
                            <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setPreviewAdId(a.id)}>
                              <Eye className="h-4 w-4" />
                            </Button>
                          </TableCell>
                          <TableCell onClick={(e) => e.stopPropagation()}>
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild><Button variant="ghost" size="icon"><MoreHorizontal className="h-4 w-4" /></Button></DropdownMenuTrigger>
                              <DropdownMenuContent align="end">
                                {a.effective_status === "ACTIVE" ? (
                                  <DropdownMenuItem onClick={() => openAction("pause", a)}><Pause className="mr-2 h-4 w-4" />Pausar anúncio</DropdownMenuItem>
                                ) : a.effective_status === "PAUSED" ? (
                                  <DropdownMenuItem onClick={() => openAction("activate", a)}><Play className="mr-2 h-4 w-4" />Ativar anúncio</DropdownMenuItem>
                                ) : null}
                                <DropdownMenuItem onClick={() => navigate(`/ads/${a.id}/edit`)}><Pencil className="mr-2 h-4 w-4" />Editar criativo</DropdownMenuItem>
                                <DropdownMenuItem onClick={() => navigate(`/ads/new?duplicate=${a.id}`)}><Copy className="mr-2 h-4 w-4" />Duplicar anúncio</DropdownMenuItem>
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
            <p className="text-center text-muted-foreground py-8">Nenhum anúncio encontrado.</p>
          )}
        </CardContent>
      </Card>

      <BulkActionBar selectedIds={selectedIds} onClear={clearSelection} />

      {/* Ad Preview Dialog */}
      <Dialog open={!!previewAdId} onOpenChange={() => setPreviewAdId(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader><DialogTitle>Preview do Anúncio</DialogTitle></DialogHeader>
          {previewAdId && <AdPreviewPanel adId={previewAdId} title="Preview" />}
        </DialogContent>
      </Dialog>

      <CrudConfirmDialog
        open={!!pendingAction}
        onOpenChange={(o) => { if (!o) setPendingAction(null); }}
        action={pendingAction?.type ?? "pause"}
        entityType="anúncio"
        entityName={pendingAction?.name ?? ""}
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
    case "ADSET_PAUSED": return <Badge className="bg-[hsl(var(--warning))] text-[hsl(var(--warning-foreground))]">Ad Set Pausado</Badge>;
    case "ARCHIVED": return <Badge variant="outline">Arquivado</Badge>;
    default: return <Badge variant="outline">{status}</Badge>;
  }
}
