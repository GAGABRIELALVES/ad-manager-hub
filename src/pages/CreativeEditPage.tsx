import { useState, useEffect } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { useCreativeDetail } from "@/hooks/useCreativeDetail";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { updateAdCreative } from "@/lib/facebook-api/mutations";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "@/components/ui/breadcrumb";
import { useToast } from "@/hooks/use-toast";
import { Loader2 } from "lucide-react";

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

export default function CreativeEditPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { data: creative, isLoading } = useCreativeDetail(id);

  const [name, setName] = useState("");
  const [primaryText, setPrimaryText] = useState("");
  const [headline, setHeadline] = useState("");
  const [cta, setCta] = useState("LEARN_MORE");

  useEffect(() => {
    if (creative) {
      setName(creative.name || "");
      setPrimaryText(creative.body || "");
      setHeadline(creative.title || "");
      setCta(creative.call_to_action_type || "LEARN_MORE");
    }
  }, [creative]);

  const mutation = useMutation({
    mutationFn: () =>
      updateAdCreative(id!, {
        name: name || undefined,
        body: primaryText || undefined,
        title: headline || undefined,
        call_to_action_type: cta,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["creative", id] });
      queryClient.invalidateQueries({ queryKey: ["creatives"] });
      toast({ title: "Criativo atualizado" });
      navigate("/creatives");
    },
    onError: (err: Error) => {
      toast({ title: "Erro ao atualizar", description: err.message, variant: "destructive" });
    },
  });

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-2xl">
      <Breadcrumb>
        <BreadcrumbList>
          <BreadcrumbItem><BreadcrumbLink asChild><Link to="/creatives">Criativos</Link></BreadcrumbLink></BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem><BreadcrumbPage>Editar Criativo</BreadcrumbPage></BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>

      <h1 className="text-2xl font-bold tracking-tight">Editar Criativo</h1>

      <Card>
        <CardHeader><CardTitle>Detalhes</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label>Nome</Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label>Texto Principal</Label>
            <Textarea value={primaryText} onChange={(e) => setPrimaryText(e.target.value)} rows={4} />
          </div>
          <div className="space-y-2">
            <Label>Headline</Label>
            <Input value={headline} onChange={(e) => setHeadline(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label>Call to Action</Label>
            <Select value={cta} onValueChange={setCta}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {CTA_OPTIONS.map((c) => (
                  <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex justify-between pt-4">
            <Button variant="outline" onClick={() => navigate("/creatives")}>Cancelar</Button>
            <Button onClick={() => mutation.mutate()} disabled={mutation.isPending}>
              {mutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Salvar Alterações
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
