import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { useAuthStore } from "@/store/useAuthStore";
import { useCreateAdCreative } from "@/hooks/useAdMutations";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "@/components/ui/breadcrumb";
import { ConnectionBanner } from "@/components/ConnectionBanner";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

const CTA_OPTIONS = [
  { value: "LEARN_MORE", label: "Saiba Mais" },
  { value: "SHOP_NOW", label: "Comprar" },
  { value: "SIGN_UP", label: "Cadastrar" },
  { value: "DOWNLOAD", label: "Baixar" },
  { value: "CONTACT_US", label: "Contato" },
  { value: "SUBSCRIBE", label: "Assinar" },
  { value: "GET_OFFER", label: "Ver Oferta" },
  { value: "BOOK_TRAVEL", label: "Reservar" },
  { value: "APPLY_NOW", label: "Candidatar" },
];

export default function CreativeCreatePage() {
  const navigate = useNavigate();
  const { selectedAccount } = useAuthStore();
  const accountId = selectedAccount?.id;
  const createCreative = useCreateAdCreative();

  const [name, setName] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [linkUrl, setLinkUrl] = useState("");
  const [primaryText, setPrimaryText] = useState("");
  const [headline, setHeadline] = useState("");
  const [description, setDescription] = useState("");
  const [cta, setCta] = useState("LEARN_MORE");

  if (!accountId) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-bold tracking-tight">Novo Criativo</h1>
        <ConnectionBanner />
      </div>
    );
  }

  const handleCreate = async () => {
    const result = await createCreative.mutateAsync({
      actId: accountId,
      data: {
        name: name || "Criativo",
        image_url: imageUrl || undefined,
        link_url: linkUrl || undefined,
        title: headline || undefined,
        body: primaryText || undefined,
        call_to_action_type: cta,
      },
    });
    navigate(`/creatives`);
  };

  const canCreate = !!name;

  return (
    <div className="space-y-6 max-w-3xl">
      <Breadcrumb>
        <BreadcrumbList>
          <BreadcrumbItem><BreadcrumbLink asChild><Link to="/creatives">Criativos</Link></BreadcrumbLink></BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem><BreadcrumbPage>Novo Criativo</BreadcrumbPage></BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>

      <h1 className="text-2xl font-bold tracking-tight">Novo Criativo</h1>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Form */}
        <Card>
          <CardHeader><CardTitle>Detalhes do Criativo</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label>Nome *</Label>
              <Input placeholder="Nome do criativo" value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>URL da Imagem</Label>
              <Input placeholder="https://..." value={imageUrl} onChange={(e) => setImageUrl(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>Link de Destino</Label>
              <Input placeholder="https://seusite.com" value={linkUrl} onChange={(e) => setLinkUrl(e.target.value)} />
            </div>
            <div className="space-y-2">
              <div className="flex justify-between">
                <Label>Texto Principal</Label>
                <span className={cn("text-xs", primaryText.length > 125 ? "text-yellow-600" : "text-muted-foreground")}>{primaryText.length}/2200</span>
              </div>
              <Textarea maxLength={2200} placeholder="Texto principal do anúncio..." value={primaryText} onChange={(e) => setPrimaryText(e.target.value)} rows={4} />
              {primaryText.length > 0 && primaryText.length <= 125 && <p className="text-xs text-muted-foreground">Primeiros 125 caracteres = gancho do anúncio</p>}
              {primaryText.length > 125 && <p className="text-xs text-yellow-600">Gancho recomendado nos primeiros 125 caracteres</p>}
            </div>
            <div className="space-y-2">
              <div className="flex justify-between">
                <Label>Headline</Label>
                <span className="text-xs text-muted-foreground">{headline.length}/40</span>
              </div>
              <Input maxLength={40} placeholder="Título do anúncio" value={headline} onChange={(e) => setHeadline(e.target.value)} />
            </div>
            <div className="space-y-2">
              <div className="flex justify-between">
                <Label>Descrição</Label>
                <span className="text-xs text-muted-foreground">{description.length}/30</span>
              </div>
              <Input maxLength={30} placeholder="Descrição curta" value={description} onChange={(e) => setDescription(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>Call to Action</Label>
              <Select value={cta} onValueChange={setCta}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {CTA_OPTIONS.map((c) => <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>

            <div className="flex justify-between pt-4">
              <Button variant="outline" onClick={() => navigate("/creatives")}>Cancelar</Button>
              <Button onClick={handleCreate} disabled={!canCreate || createCreative.isPending}>
                {createCreative.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Criar Criativo
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Preview */}
        <div className="space-y-4">
          <h3 className="text-sm font-medium text-muted-foreground">Preview</h3>
          <div className="border rounded-lg overflow-hidden sticky top-6">
            <div className="p-3 text-sm border-b bg-muted/50 font-medium">Preview do Anúncio</div>
            {imageUrl && (
              <div className="aspect-video bg-muted flex items-center justify-center">
                <img src={imageUrl} alt="Preview" className="max-h-full max-w-full object-cover" onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }} />
              </div>
            )}
            <div className="p-4 space-y-2">
              {primaryText && <p className="text-sm">{primaryText.length > 125 ? primaryText.slice(0, 125) + "..." : primaryText}</p>}
              {headline && <p className="font-semibold text-sm">{headline}</p>}
              {description && <p className="text-xs text-muted-foreground">{description}</p>}
              {linkUrl && <p className="text-xs text-muted-foreground truncate">{linkUrl}</p>}
              <Button size="sm" variant="outline" className="mt-2">{CTA_OPTIONS.find((c) => c.value === cta)?.label || "Saiba Mais"}</Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
