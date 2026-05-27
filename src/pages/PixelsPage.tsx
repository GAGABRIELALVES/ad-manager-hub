import { useState } from "react";
import { useAuthStore } from "@/store/useAuthStore";
import { usePixels, useCustomConversions, useCreateCustomConversion, useDeleteCustomConversion } from "@/hooks/usePixels";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { ConnectionBanner } from "@/components/ConnectionBanner";
import { PixelDebugger } from "@/components/PixelDebugger";
import { Plus, Trash2, ScanLine, Activity, AlertTriangle, RefreshCw } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { format } from "date-fns";

export default function PixelsPage() {
  const { selectedAccount } = useAuthStore();
  const accountId = selectedAccount?.id;
  const { data: pixelsData, isLoading: pixelsLoading, error: pixelsError, refetch: refetchPixels } = usePixels(accountId ?? undefined);
  const { data: ccData, isLoading: ccLoading, error: ccError, refetch: refetchCC } = useCustomConversions(accountId ?? undefined);
  const createCC = useCreateCustomConversion();
  const deleteCC = useDeleteCustomConversion();

  const [dialogOpen, setDialogOpen] = useState(false);
  const [ccName, setCcName] = useState("");
  const [ccRule, setCcRule] = useState('{"url":{"i_contains":"obrigado"}}');
  const [ccEventType, setCcEventType] = useState("PURCHASE");
  const [ccValue, setCcValue] = useState("");
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [debugPixelId, setDebugPixelId] = useState<string | null>(null);

  if (!accountId) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-bold tracking-tight">Pixels & Conversões</h1>
        <ConnectionBanner />
      </div>
    );
  }

  const handleCreate = async () => {
    await createCC.mutateAsync({
      actId: accountId,
      data: {
        name: ccName,
        rule: ccRule,
        custom_event_type: ccEventType || undefined,
        default_conversion_value: ccValue ? parseFloat(ccValue) : undefined,
      },
    });
    setDialogOpen(false);
    setCcName("");
    setCcRule('{"url":{"i_contains":"obrigado"}}');
    setCcEventType("PURCHASE");
    setCcValue("");
  };

  const pixels = pixelsData?.data || [];
  const conversions = ccData?.data || [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Pixels & Conversões</h1>
        <p className="text-muted-foreground">Monitore seus pixels e gerencie conversões customizadas</p>
      </div>

      {/* Pixels error */}
      {pixelsError && (
        <Alert variant="destructive">
          <AlertTriangle className="h-4 w-4" />
          <AlertTitle>Erro ao carregar pixels</AlertTitle>
          <AlertDescription className="space-y-2">
            <p>{pixelsError instanceof Error ? pixelsError.message : "Falha ao buscar pixels desta conta."}</p>
            <p className="text-xs">Verifique se o token possui a permissão <strong>ads_management</strong> e acesso ao Business Manager.</p>
            <Button variant="outline" size="sm" onClick={() => refetchPixels()}><RefreshCw className="mr-2 h-3 w-3" />Tentar novamente</Button>
          </AlertDescription>
        </Alert>
      )}

      {/* Pixels */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ScanLine className="h-5 w-5" />Pixels
          </CardTitle>
        </CardHeader>
        <CardContent>
          {pixelsLoading ? (
            <div className="space-y-2">{[...Array(3)].map((_, i) => <Skeleton key={i} className="h-10 w-full" />)}</div>
          ) : pixels.length > 0 ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nome</TableHead>
                  <TableHead>ID</TableHead>
                  <TableHead>Último Disparo</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="w-10"></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {pixels.map((p) => (
                  <TableRow key={p.id}>
                    <TableCell className="font-medium">{p.name}</TableCell>
                    <TableCell className="text-muted-foreground text-sm font-mono">{p.id}</TableCell>
                    <TableCell className="text-sm">
                      {p.last_fired_time ? format(new Date(p.last_fired_time), "dd/MM/yyyy HH:mm") : "Nunca"}
                    </TableCell>
                    <TableCell>
                      {p.is_unavailable ? (
                        <Badge variant="destructive">Indisponível</Badge>
                      ) : (
                        <Badge className="bg-[hsl(var(--success))] text-[hsl(var(--success-foreground))]">Ativo</Badge>
                      )}
                    </TableCell>
                    <TableCell>
                      <Button variant="ghost" size="icon" onClick={() => setDebugPixelId(p.id)}>
                        <Activity className="h-4 w-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <p className="text-center text-muted-foreground py-6">Nenhum pixel encontrado nesta conta.</p>
          )}
        </CardContent>
      </Card>

      {/* Pixel Debugger */}
      {debugPixelId && (
        <PixelDebugger pixelId={debugPixelId} onClose={() => setDebugPixelId(null)} />
      )}

      {/* Custom Conversions */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>Conversões Customizadas</CardTitle>
          <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
            <DialogTrigger asChild>
              <Button size="sm"><Plus className="mr-2 h-4 w-4" />Nova Conversão</Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Nova Conversão Customizada</DialogTitle>
              </DialogHeader>
              <div className="space-y-4">
                <div className="space-y-2">
                  <Label>Nome</Label>
                  <Input placeholder="Ex: Compra - Página Obrigado" value={ccName} onChange={(e) => setCcName(e.target.value)} />
                </div>
                <div className="space-y-2">
                  <Label>Regra (JSON)</Label>
                  <Textarea rows={3} value={ccRule} onChange={(e) => setCcRule(e.target.value)} className="font-mono text-xs" />
                  <p className="text-xs text-muted-foreground">Ex: {`{"url":{"i_contains":"obrigado"}}`}</p>
                </div>
                <div className="space-y-2">
                  <Label>Tipo de Evento</Label>
                  <Input placeholder="PURCHASE" value={ccEventType} onChange={(e) => setCcEventType(e.target.value)} />
                </div>
                <div className="space-y-2">
                  <Label>Valor Padrão (R$)</Label>
                  <Input type="number" step="0.01" placeholder="0.00" value={ccValue} onChange={(e) => setCcValue(e.target.value)} />
                </div>
                <Button onClick={handleCreate} disabled={!ccName || !ccRule || createCC.isPending} className="w-full">
                  Criar Conversão
                </Button>
              </div>
            </DialogContent>
          </Dialog>
        </CardHeader>
        <CardContent>
          {ccLoading ? (
            <div className="space-y-2">{[...Array(3)].map((_, i) => <Skeleton key={i} className="h-10 w-full" />)}</div>
          ) : conversions.length > 0 ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nome</TableHead>
                  <TableHead>Tipo</TableHead>
                  <TableHead>Valor Padrão</TableHead>
                  <TableHead>Criado em</TableHead>
                  <TableHead className="w-10"></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {conversions.map((c) => (
                  <TableRow key={c.id}>
                    <TableCell className="font-medium">{c.name}</TableCell>
                    <TableCell className="text-sm">{c.custom_event_type || "—"}</TableCell>
                    <TableCell className="text-sm">
                      {c.default_conversion_value ? `R$ ${Number(c.default_conversion_value).toFixed(2)}` : "—"}
                    </TableCell>
                    <TableCell className="text-sm">{format(new Date(c.creation_time), "dd/MM/yyyy")}</TableCell>
                    <TableCell>
                      <Button variant="ghost" size="icon" onClick={() => setDeleteId(c.id)}>
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <p className="text-center text-muted-foreground py-6">Nenhuma conversão customizada.</p>
          )}
        </CardContent>
      </Card>

      <AlertDialog open={!!deleteId} onOpenChange={() => setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir Conversão?</AlertDialogTitle>
            <AlertDialogDescription>Esta ação não pode ser desfeita.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={() => { if (deleteId) { deleteCC.mutate(deleteId); setDeleteId(null); } }}>Excluir</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
