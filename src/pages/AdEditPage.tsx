import { useState, useEffect } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { useAdDetail } from "@/hooks/useAdDetail";
import { useUpdateAd } from "@/hooks/useAdMutations";
import { useCreativeDetail } from "@/hooks/useCreativeDetail";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "@/components/ui/breadcrumb";
import { Loader2, Image as ImageIcon, ExternalLink } from "lucide-react";

export default function AdEditPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { data: ad, isLoading } = useAdDetail(id);
  const updateAd = useUpdateAd();

  const [name, setName] = useState("");
  const [isActive, setIsActive] = useState(false);
  const [creativeAction, setCreativeAction] = useState<"keep" | "swap">("keep");
  const [newCreativeId, setNewCreativeId] = useState("");

  const { data: creative, isLoading: creativeLoading } = useCreativeDetail(ad?.creative?.id);

  useEffect(() => {
    if (ad) {
      setName(ad.name || "");
      setIsActive(ad.effective_status === "ACTIVE");
    }
  }, [ad]);

  if (isLoading) return <div className="flex items-center justify-center h-64"><Loader2 className="h-8 w-8 animate-spin text-muted-foreground" /></div>;
  if (!ad) return <p className="text-center text-muted-foreground py-12">Anúncio não encontrado.</p>;

  const handleSave = async () => {
    const data: Record<string, any> = { name, status: isActive ? "ACTIVE" : "PAUSED" };
    if (creativeAction === "swap" && newCreativeId.trim()) {
      data.creative = { creative_id: newCreativeId.trim() };
    }
    await updateAd.mutateAsync({ adId: id!, data });
    navigate(`/ads/${id}`);
  };

  return (
    <div className="space-y-6 max-w-2xl">
      <Breadcrumb>
        <BreadcrumbList>
          <BreadcrumbItem><BreadcrumbLink asChild><Link to="/ads">Anúncios</Link></BreadcrumbLink></BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem><BreadcrumbLink asChild><Link to={`/ads/${id}`}>{ad.name}</Link></BreadcrumbLink></BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem><BreadcrumbPage>Editar</BreadcrumbPage></BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>

      <h1 className="text-2xl font-bold tracking-tight">Editar Anúncio</h1>

      <Card>
        <CardContent className="space-y-4 pt-6">
          <div className="space-y-2">
            <Label>Nome</Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="flex items-center gap-3">
            <Label>Status</Label>
            <Switch checked={isActive} onCheckedChange={setIsActive} />
            <span className="text-sm text-muted-foreground">{isActive ? "Ativo" : "Pausado"}</span>
          </div>
        </CardContent>
      </Card>

      {/* Creative Section */}
      {ad.creative?.id && (
        <Card>
          <CardHeader><CardTitle className="text-sm">Criativo</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            {/* Current creative preview */}
            {creativeLoading ? (
              <div className="flex gap-4">
                <Skeleton className="w-32 h-32 rounded-lg shrink-0" />
                <div className="space-y-2 flex-1">
                  <Skeleton className="h-4 w-40" />
                  <Skeleton className="h-4 w-full" />
                </div>
              </div>
            ) : creative ? (
              <div className="flex gap-4 rounded-lg border p-3">
                {(creative.thumbnail_url || creative.image_url) ? (
                  <div className="w-24 h-24 shrink-0 rounded overflow-hidden bg-muted">
                    <img src={creative.thumbnail_url || creative.image_url} alt={creative.name} className="w-full h-full object-cover" onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }} />
                  </div>
                ) : (
                  <div className="w-24 h-24 shrink-0 rounded bg-muted flex items-center justify-center">
                    <ImageIcon className="h-6 w-6 text-muted-foreground" />
                  </div>
                )}
                <div className="space-y-1 flex-1 min-w-0">
                  <p className="font-medium text-sm">{creative.name}</p>
                  {creative.title && <p className="text-xs font-semibold">{creative.title}</p>}
                  {creative.body && <p className="text-xs text-muted-foreground truncate">{creative.body}</p>}
                  {creative.call_to_action_type && <Badge variant="outline" className="text-xs">{creative.call_to_action_type}</Badge>}
                  <p className="text-xs text-muted-foreground">ID: {creative.id}</p>
                </div>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">Criativo atual: {ad.creative.id}</p>
            )}

            {/* Swap option */}
            <RadioGroup value={creativeAction} onValueChange={(v) => setCreativeAction(v as any)} className="space-y-2">
              <div className="flex items-center gap-2">
                <RadioGroupItem value="keep" id="cr-keep" />
                <Label htmlFor="cr-keep" className="text-sm">Manter criativo atual</Label>
              </div>
              <div className="flex items-center gap-2">
                <RadioGroupItem value="swap" id="cr-swap" />
                <Label htmlFor="cr-swap" className="text-sm">Trocar criativo</Label>
              </div>
            </RadioGroup>

            {creativeAction === "swap" && (
              <div className="space-y-2 pl-6">
                <Label className="text-sm">ID do novo criativo</Label>
                <Input placeholder="Ex: 123456789" value={newCreativeId} onChange={(e) => setNewCreativeId(e.target.value)} />
                <p className="text-xs text-muted-foreground">Encontre o ID na página de <Link to="/creatives" className="underline">Criativos</Link></p>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      <div className="flex justify-end gap-3">
        <Button variant="outline" onClick={() => navigate(`/ads/${id}`)}>Cancelar</Button>
        <Button onClick={handleSave} disabled={updateAd.isPending}>
          {updateAd.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          Salvar Alterações
        </Button>
      </div>
    </div>
  );
}
