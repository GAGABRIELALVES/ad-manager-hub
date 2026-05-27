import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuthStore } from "@/store/useAuthStore";
import { listCustomAudiences, createCustomAudience, createLookalikeAudience, deleteAudience } from "@/lib/facebook-api/audiences";
import type { CustomAudience } from "@/lib/facebook-api/audiences";
import { STALE_TIMES } from "@/lib/queryKeys";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter, DialogClose } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { ConnectionBanner } from "@/components/ConnectionBanner";
import { useToast } from "@/hooks/use-toast";
import { Checkbox } from "@/components/ui/checkbox";
import { AudienceOverlapChart } from "@/components/AudienceOverlapChart";
import { Plus, Loader2, Trash2, Users, UserPlus, GitCompare, RefreshCw, AlertTriangle } from "lucide-react";

function formatCount(n?: number): string {
  if (n === undefined || n === null || n < 0) return "—";
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(0)}K`;
  return n.toLocaleString("pt-BR");
}

type AudienceFilter = "ALL" | "CUSTOM" | "LOOKALIKE";

export default function AudiencesPage() {
  const { selectedAccount } = useAuthStore();
  const accountId = selectedAccount?.id;
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const [filter, setFilter] = useState<AudienceFilter>("ALL");
  const [deleteId, setDeleteId] = useState<string | null>(null);

  // Custom audience dialog
  const [customName, setCustomName] = useState("");
  const [customDesc, setCustomDesc] = useState("");
  const [customSource, setCustomSource] = useState("CUSTOMER_FILE_FOR_ADS");
  const [customOpen, setCustomOpen] = useState(false);

  // Audience overlap
  const [overlapA1, setOverlapA1] = useState<{ id: string; name: string } | null>(null);
  const [overlapA2, setOverlapA2] = useState<{ id: string; name: string } | null>(null);
  const [showOverlap, setShowOverlap] = useState(false);

  // Lookalike dialog
  const [lookName, setLookName] = useState("");
  const [lookOriginId, setLookOriginId] = useState("");
  const [lookCountry, setLookCountry] = useState("BR");
  const [lookRatio, setLookRatio] = useState([1]);
  const [lookOpen, setLookOpen] = useState(false);

  const { data, isLoading, error, refetch, isFetching } = useQuery({
    queryKey: ["audiences", accountId],
    queryFn: () => listCustomAudiences(accountId!),
    enabled: !!accountId,
    staleTime: STALE_TIMES.SLOW_CHANGING,
  });

  const createCustomMutation = useMutation({
    mutationFn: () => createCustomAudience(accountId!, {
      name: customName,
      description: customDesc || undefined,
      customer_file_source: customSource,
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["audiences"] });
      toast({ title: "Público criado com sucesso" });
      setCustomName(""); setCustomDesc(""); setCustomOpen(false);
    },
    onError: (err: Error) => toast({ title: "Erro ao criar público", description: err.message, variant: "destructive" }),
  });

  const createLookMutation = useMutation({
    mutationFn: () => createLookalikeAudience(accountId!, {
      name: lookName,
      origin_audience_id: lookOriginId,
      lookalike_spec: { country: lookCountry, ratio: lookRatio[0] / 100, type: "similarity" },
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["audiences"] });
      toast({ title: "Público semelhante criado" });
      setLookName(""); setLookOriginId(""); setLookOpen(false);
    },
    onError: (err: Error) => toast({ title: "Erro ao criar lookalike", description: err.message, variant: "destructive" }),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteAudience(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["audiences"] });
      toast({ title: "Público deletado" });
    },
    onError: (err: Error) => toast({ title: "Erro ao deletar", description: err.message, variant: "destructive" }),
  });

  if (!accountId) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-bold tracking-tight">Públicos</h1>
        <ConnectionBanner />
      </div>
    );
  }

  const audiences = data?.data || [];
  const customAudiences = audiences.filter((a) => a.subtype === "CUSTOM" || a.subtype === "ENGAGEMENT");
  const filtered = filter === "ALL" ? audiences : filter === "CUSTOM" ? audiences.filter((a) => a.subtype !== "LOOKALIKE") : audiences.filter((a) => a.subtype === "LOOKALIKE");

  const errorMessage = error instanceof Error ? error.message : error ? String(error) : null;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Públicos</h1>
          <p className="text-muted-foreground">Gerencie seus públicos-alvo</p>
        </div>
        <div className="flex gap-2">
          <Button variant="ghost" size="icon" onClick={() => refetch()} disabled={isFetching}>
            <RefreshCw className={`h-4 w-4 ${isFetching ? "animate-spin" : ""}`} />
          </Button>

          <Dialog open={customOpen} onOpenChange={setCustomOpen}>
            <DialogTrigger asChild>
              <Button variant="outline"><UserPlus className="mr-2 h-4 w-4" />Personalizado</Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader><DialogTitle>Criar Público Personalizado</DialogTitle></DialogHeader>
              <div className="space-y-4">
                <div className="space-y-2">
                  <Label>Nome *</Label>
                  <Input placeholder="Meu público" value={customName} onChange={(e) => setCustomName(e.target.value)} />
                </div>
                <div className="space-y-2">
                  <Label>Descrição</Label>
                  <Textarea placeholder="Descrição opcional" value={customDesc} onChange={(e) => setCustomDesc(e.target.value)} />
                </div>
                <div className="space-y-2">
                  <Label>Fonte</Label>
                  <Select value={customSource} onValueChange={setCustomSource}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="CUSTOMER_FILE_FOR_ADS">Lista de Clientes</SelectItem>
                      <SelectItem value="PARTNER_PROVIDED_ONLY">Parceiros</SelectItem>
                      <SelectItem value="BOTH_USERS_AND_PARTNERS">Ambos</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <DialogFooter>
                <DialogClose asChild><Button variant="outline">Cancelar</Button></DialogClose>
                <Button onClick={() => createCustomMutation.mutate()} disabled={!customName || createCustomMutation.isPending}>
                  {createCustomMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  Criar
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>

          <Dialog open={lookOpen} onOpenChange={setLookOpen}>
            <DialogTrigger asChild>
              <Button><Users className="mr-2 h-4 w-4" />Semelhante</Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader><DialogTitle>Criar Público Semelhante</DialogTitle></DialogHeader>
              <div className="space-y-4">
                <div className="space-y-2">
                  <Label>Nome *</Label>
                  <Input placeholder="Lookalike 1% - BR" value={lookName} onChange={(e) => setLookName(e.target.value)} />
                </div>
                <div className="space-y-2">
                  <Label>Público de Origem *</Label>
                  <Select value={lookOriginId} onValueChange={setLookOriginId}>
                    <SelectTrigger><SelectValue placeholder="Selecione um público" /></SelectTrigger>
                    <SelectContent>
                      {customAudiences.map((a) => <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>País</Label>
                  <Input value={lookCountry} onChange={(e) => setLookCountry(e.target.value)} />
                </div>
                <div className="space-y-2">
                  <Label>Tamanho: {lookRatio[0]}%</Label>
                  <Slider min={1} max={10} step={1} value={lookRatio} onValueChange={setLookRatio} />
                  <p className="text-xs text-muted-foreground">1% = mais similar, 10% = maior alcance</p>
                </div>
              </div>
              <DialogFooter>
                <DialogClose asChild><Button variant="outline">Cancelar</Button></DialogClose>
                <Button onClick={() => createLookMutation.mutate()} disabled={!lookName || !lookOriginId || createLookMutation.isPending}>
                  {createLookMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  Criar
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {/* Error state */}
      {errorMessage && (
        <Alert variant="destructive">
          <AlertTriangle className="h-4 w-4" />
          <AlertTitle>Erro ao carregar públicos</AlertTitle>
          <AlertDescription className="space-y-2">
            <p>{errorMessage}</p>
            {errorMessage.includes("permission") || errorMessage.includes("Permission") ? (
              <p className="text-xs">Verifique se o seu token possui a permissão <strong>ads_management</strong> ou <strong>ads_read</strong>. Gere um novo token em Configurações.</p>
            ) : null}
            <Button variant="outline" size="sm" onClick={() => refetch()} className="mt-2">
              <RefreshCw className="mr-2 h-3 w-3" />Tentar novamente
            </Button>
          </AlertDescription>
        </Alert>
      )}

      <div className="flex gap-2 items-center">
        {(["ALL", "CUSTOM", "LOOKALIKE"] as AudienceFilter[]).map((f) => (
          <Button key={f} variant={filter === f ? "default" : "outline"} size="sm" onClick={() => setFilter(f)}>
            {f === "ALL" ? `Todos (${audiences.length})` : f === "CUSTOM" ? `Personalizados (${audiences.filter((a) => a.subtype !== "LOOKALIKE").length})` : `Semelhantes (${audiences.filter((a) => a.subtype === "LOOKALIKE").length})`}
          </Button>
        ))}
        <span className="text-muted-foreground">|</span>
        <Button
          variant="outline"
          size="sm"
          disabled={!overlapA1 || !overlapA2}
          onClick={() => setShowOverlap(true)}
        >
          <GitCompare className="mr-2 h-4 w-4" />
          Verificar Sobreposição
          {overlapA1 && overlapA2 ? "" : ` (${[overlapA1, overlapA2].filter(Boolean).length}/2)`}
        </Button>
        {(overlapA1 || overlapA2) && (
          <Button variant="ghost" size="sm" onClick={() => { setOverlapA1(null); setOverlapA2(null); setShowOverlap(false); }}>
            Limpar seleção
          </Button>
        )}
      </div>

      <Card>
        <CardContent className="pt-6">
          {isLoading ? (
            <div className="space-y-2">{[...Array(5)].map((_, i) => <Skeleton key={i} className="h-10 w-full" />)}</div>
          ) : filtered.length > 0 ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-10">Comparar</TableHead>
                  <TableHead>Nome</TableHead>
                  <TableHead>Tipo</TableHead>
                  <TableHead>Descrição</TableHead>
                  <TableHead className="text-right">Tamanho (mín.)</TableHead>
                  <TableHead>Criado em</TableHead>
                  <TableHead className="w-10"></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((a) => {
                  const isSelected = overlapA1?.id === a.id || overlapA2?.id === a.id;
                  const handleOverlapToggle = () => {
                    if (isSelected) {
                      if (overlapA1?.id === a.id) setOverlapA1(null);
                      else setOverlapA2(null);
                    } else {
                      if (!overlapA1) setOverlapA1({ id: a.id, name: a.name });
                      else if (!overlapA2) setOverlapA2({ id: a.id, name: a.name });
                    }
                  };
                  return (
                    <TableRow key={a.id}>
                      <TableCell>
                        <Checkbox
                          checked={isSelected}
                          onCheckedChange={handleOverlapToggle}
                          disabled={!isSelected && !!overlapA1 && !!overlapA2}
                        />
                      </TableCell>
                      <TableCell className="font-medium">{a.name}</TableCell>
                      <TableCell>
                        <Badge variant={a.subtype === "LOOKALIKE" ? "default" : "secondary"}>
                          {a.subtype === "LOOKALIKE" ? "Lookalike" : a.subtype === "ENGAGEMENT" ? "Engajamento" : "Custom"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-muted-foreground text-sm max-w-[200px] truncate">{a.description || "—"}</TableCell>
                      <TableCell className="text-right font-mono text-sm">{formatCount(a.approximate_count_lower_bound)}</TableCell>
                      <TableCell className="text-sm text-muted-foreground">{a.time_created ? new Date(a.time_created).toLocaleDateString("pt-BR") : "—"}</TableCell>
                      <TableCell>
                        <Button variant="ghost" size="icon" onClick={() => setDeleteId(a.id)}>
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          ) : !error ? (
            <div className="text-center py-8 space-y-3">
              <Users className="h-10 w-10 text-muted-foreground mx-auto" />
              <p className="text-muted-foreground">Nenhum público encontrado nesta conta.</p>
              <p className="text-xs text-muted-foreground">Crie um público personalizado ou semelhante usando os botões acima.</p>
            </div>
          ) : null}
        </CardContent>
      </Card>

      {showOverlap && overlapA1 && overlapA2 && (
        <AudienceOverlapChart
          accountId={accountId}
          audience1={overlapA1}
          audience2={overlapA2}
          onClose={() => { setOverlapA1(null); setOverlapA2(null); setShowOverlap(false); }}
        />
      )}

      <AlertDialog open={!!deleteId} onOpenChange={() => setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Deletar Público?</AlertDialogTitle>
            <AlertDialogDescription>Esta ação não pode ser desfeita. O público será removido permanentemente da sua conta Meta Ads.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={() => { if (deleteId) { deleteMutation.mutate(deleteId); setDeleteId(null); } }}>Deletar</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
