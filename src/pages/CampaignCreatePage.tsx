import { useState, useEffect } from "react";
import { useNavigate, Link, useSearchParams } from "react-router-dom";
import { useAuthStore } from "@/store/useAuthStore";
import { useCreateCampaign } from "@/hooks/useCampaignMutations";
import { useCampaignDetail } from "@/hooks/useCampaignDetail";
import { ConnectionBanner } from "@/components/ConnectionBanner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Checkbox } from "@/components/ui/checkbox";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "@/components/ui/breadcrumb";
import { AlertTriangle, ArrowLeft, ArrowRight, Check, Loader2 } from "lucide-react";

const OBJECTIVES = [
  { value: "OUTCOME_AWARENESS", label: "Reconhecimento" },
  { value: "OUTCOME_ENGAGEMENT", label: "Engajamento" },
  { value: "OUTCOME_LEADS", label: "Leads" },
  { value: "OUTCOME_SALES", label: "Vendas" },
  { value: "OUTCOME_TRAFFIC", label: "Tráfego" },
  { value: "OUTCOME_APP_PROMOTION", label: "Promoção de App" },
] as const;

const SPECIAL_CATEGORIES = [
  { value: "NONE", label: "Nenhuma" },
  { value: "EMPLOYMENT", label: "Emprego" },
  { value: "HOUSING", label: "Moradia" },
  { value: "CREDIT", label: "Crédito" },
  { value: "ISSUES_ELECTIONS_POLITICS", label: "Política" },
] as const;

const BID_STRATEGIES = [
  { value: "LOWEST_COST_WITHOUT_CAP", label: "Menor Custo" },
  { value: "LOWEST_COST_WITH_BID_CAP", label: "Menor Custo com Limite" },
  { value: "COST_CAP", label: "Limite de Custo" },
] as const;

interface FormState {
  name: string;
  objective: string;
  special_ad_categories: string[];
  budget_type: "daily" | "lifetime";
  budget_value: string;
  bid_strategy: string;
  start_time: string;
  stop_time: string;
  spend_cap: string;
}

const initialState: FormState = {
  name: "",
  objective: "",
  special_ad_categories: ["NONE"],
  budget_type: "daily",
  budget_value: "",
  bid_strategy: "",
  start_time: "",
  stop_time: "",
  spend_cap: "",
};

function validate(form: FormState, step: number): string | null {
  if (step >= 0) {
    if (!form.name.trim() || form.name.length > 100) return "Nome é obrigatório (1-100 caracteres).";
    if (!form.objective) return "Selecione um objetivo.";
    if (form.special_ad_categories.length === 0) return "Selecione ao menos uma categoria especial.";
  }
  if (step >= 1) {
    const val = parseFloat(form.budget_value);
    if (isNaN(val) || val < 1) return "Orçamento mínimo é R$ 1,00.";
    if (form.budget_type === "lifetime") {
      if (!form.start_time) return "Data de início é obrigatória para orçamento vitalício.";
      if (!form.stop_time) return "Data de fim é obrigatória para orçamento vitalício.";
      if (form.stop_time <= form.start_time) return "Data de fim deve ser posterior à data de início.";
    }
    if (form.spend_cap && parseFloat(form.spend_cap) < 1) return "Spend cap mínimo é R$ 1,00.";
  }
  return null;
}

export default function CampaignCreatePage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const duplicateId = searchParams.get("duplicate");
  const { selectedAccount } = useAuthStore();
  const accountId = selectedAccount?.id;
  const [step, setStep] = useState(0);
  const [form, setForm] = useState<FormState>(initialState);
  const [error, setError] = useState<string | null>(null);
  const createMutation = useCreateCampaign();
  const { data: sourceData } = useCampaignDetail(duplicateId || undefined);

  useEffect(() => {
    if (sourceData && duplicateId) {
      setForm({
        name: `${sourceData.name} (cópia)`,
        objective: sourceData.objective || "",
        special_ad_categories: sourceData.special_ad_categories?.length ? sourceData.special_ad_categories : ["NONE"],
        budget_type: sourceData.daily_budget ? "daily" : "lifetime",
        budget_value: sourceData.daily_budget
          ? (parseInt(sourceData.daily_budget, 10) / 100).toString()
          : sourceData.lifetime_budget
          ? (parseInt(sourceData.lifetime_budget, 10) / 100).toString()
          : "",
        bid_strategy: sourceData.bid_strategy || "",
        start_time: "",
        stop_time: "",
        spend_cap: sourceData.spend_cap ? (parseInt(sourceData.spend_cap, 10) / 100).toString() : "",
      });
    }
  }, [sourceData, duplicateId]);

  if (!accountId) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-bold tracking-tight">Nova Campanha</h1>
        <ConnectionBanner />
      </div>
    );
  }

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setForm((p) => ({ ...p, [key]: value }));

  const next = () => {
    const err = validate(form, step);
    if (err) { setError(err); return; }
    setError(null);
    setStep((s) => s + 1);
  };

  const toggleCategory = (val: string) => {
    setForm((p) => {
      let cats = [...p.special_ad_categories];
      if (val === "NONE") return { ...p, special_ad_categories: ["NONE"] };
      cats = cats.filter((c) => c !== "NONE");
      if (cats.includes(val)) cats = cats.filter((c) => c !== val);
      else cats.push(val);
      if (cats.length === 0) cats = ["NONE"];
      return { ...p, special_ad_categories: cats };
    });
  };

  const handleSubmit = () => {
    const err = validate(form, 1);
    if (err) { setError(err); return; }
    setError(null);
    const budgetCents = Math.round(parseFloat(form.budget_value) * 100);
    const payload: any = {
      name: form.name.trim(),
      objective: form.objective,
      special_ad_categories: form.special_ad_categories,
      status: "PAUSED",
    };
    if (form.budget_type === "daily") payload.daily_budget = budgetCents;
    else payload.lifetime_budget = budgetCents;
    if (form.bid_strategy) payload.bid_strategy = form.bid_strategy;
    if (form.budget_type === "lifetime") {
      payload.start_time = new Date(form.start_time).toISOString();
      payload.stop_time = new Date(form.stop_time).toISOString();
    }
    if (form.spend_cap) payload.spend_cap = Math.round(parseFloat(form.spend_cap) * 100);

    createMutation.mutate(
      { actId: accountId, data: payload },
      { onSuccess: (res) => navigate(`/campaigns/${res.id}`) }
    );
  };

  const objLabel = OBJECTIVES.find((o) => o.value === form.objective)?.label || "—";
  const catLabels = form.special_ad_categories.map((c) => SPECIAL_CATEGORIES.find((s) => s.value === c)?.label || c).join(", ");
  const bidLabel = BID_STRATEGIES.find((b) => b.value === form.bid_strategy)?.label || "Automática";

  return (
    <div className="space-y-6 max-w-2xl mx-auto">
      <Breadcrumb>
        <BreadcrumbList>
          <BreadcrumbItem><BreadcrumbLink asChild><Link to="/dashboard">Dashboard</Link></BreadcrumbLink></BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem><BreadcrumbLink asChild><Link to="/campaigns">Campanhas</Link></BreadcrumbLink></BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem><BreadcrumbPage>Nova Campanha</BreadcrumbPage></BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>

      <h1 className="text-2xl font-bold tracking-tight">Nova Campanha</h1>

      <div className="flex gap-2 mb-4">
        {["Info Básica", "Orçamento", "Revisão"].map((label, i) => (
          <div key={label} className={`flex-1 text-center text-sm py-2 rounded-md font-medium ${i === step ? "bg-primary text-primary-foreground" : i < step ? "bg-muted text-foreground" : "bg-muted/50 text-muted-foreground"}`}>
            {label}
          </div>
        ))}
      </div>

      {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}

      {step === 0 && (
        <Card>
          <CardHeader><CardTitle>Informações Básicas</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="name">Nome da campanha</Label>
              <Input id="name" value={form.name} onChange={(e) => set("name", e.target.value)} placeholder="Ex: Vendas Black Friday 2025" maxLength={100} />
            </div>
            <div className="space-y-2">
              <Label>Objetivo</Label>
              <Select value={form.objective} onValueChange={(v) => set("objective", v)}>
                <SelectTrigger><SelectValue placeholder="Selecione o objetivo" /></SelectTrigger>
                <SelectContent>
                  {OBJECTIVES.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Categorias Especiais</Label>
              <div className="grid grid-cols-2 gap-2">
                {SPECIAL_CATEGORIES.map((c) => (
                  <label key={c.value} className="flex items-center gap-2 cursor-pointer">
                    <Checkbox checked={form.special_ad_categories.includes(c.value)} onCheckedChange={() => toggleCategory(c.value)} />
                    <span className="text-sm">{c.label}</span>
                  </label>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {step === 1 && (
        <Card>
          <CardHeader><CardTitle>Orçamento</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label>Tipo de orçamento</Label>
              <RadioGroup value={form.budget_type} onValueChange={(v) => set("budget_type", v as "daily" | "lifetime")} className="flex gap-4">
                <label className="flex items-center gap-2 cursor-pointer"><RadioGroupItem value="daily" /> Diário</label>
                <label className="flex items-center gap-2 cursor-pointer"><RadioGroupItem value="lifetime" /> Vitalício</label>
              </RadioGroup>
            </div>
            <div className="space-y-2">
              <Label htmlFor="budget">Valor (R$)</Label>
              <Input id="budget" type="number" min="1" step="0.01" value={form.budget_value} onChange={(e) => set("budget_value", e.target.value)} placeholder="50.00" />
            </div>
            <div className="space-y-2">
              <Label>Estratégia de lance</Label>
              <Select value={form.bid_strategy} onValueChange={(v) => set("bid_strategy", v)}>
                <SelectTrigger><SelectValue placeholder="Automática (padrão)" /></SelectTrigger>
                <SelectContent>
                  {BID_STRATEGIES.map((b) => <SelectItem key={b.value} value={b.value}>{b.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            {form.budget_type === "lifetime" && (
              <>
                <div className="space-y-2">
                  <Label htmlFor="start">Data de início</Label>
                  <Input id="start" type="datetime-local" value={form.start_time} onChange={(e) => set("start_time", e.target.value)} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="stop">Data de fim</Label>
                  <Input id="stop" type="datetime-local" value={form.stop_time} onChange={(e) => set("stop_time", e.target.value)} />
                </div>
              </>
            )}
            <div className="space-y-2">
              <Label htmlFor="cap">Spend cap (R$, opcional)</Label>
              <Input id="cap" type="number" min="1" step="0.01" value={form.spend_cap} onChange={(e) => set("spend_cap", e.target.value)} placeholder="Sem limite" />
            </div>
          </CardContent>
        </Card>
      )}

      {step === 2 && (
        <Card>
          <CardHeader><CardTitle>Revisão</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm">
              <span className="text-muted-foreground">Nome</span><span className="font-medium">{form.name}</span>
              <span className="text-muted-foreground">Objetivo</span><span className="font-medium">{objLabel}</span>
              <span className="text-muted-foreground">Categorias</span><span className="font-medium">{catLabels}</span>
              <span className="text-muted-foreground">Orçamento</span><span className="font-medium">R$ {form.budget_value} / {form.budget_type === "daily" ? "dia" : "vitalício"}</span>
              <span className="text-muted-foreground">Estratégia</span><span className="font-medium">{bidLabel}</span>
              {form.spend_cap && <><span className="text-muted-foreground">Spend cap</span><span className="font-medium">R$ {form.spend_cap}</span></>}
              {form.budget_type === "lifetime" && (
                <>
                  <span className="text-muted-foreground">Início</span><span className="font-medium">{form.start_time ? new Date(form.start_time).toLocaleString("pt-BR") : "—"}</span>
                  <span className="text-muted-foreground">Fim</span><span className="font-medium">{form.stop_time ? new Date(form.stop_time).toLocaleString("pt-BR") : "—"}</span>
                </>
              )}
            </div>
            <Alert>
              <AlertTriangle className="h-4 w-4" />
              <AlertDescription>A campanha será criada <strong>PAUSADA</strong> por segurança.</AlertDescription>
            </Alert>
          </CardContent>
        </Card>
      )}

      <div className="flex justify-between">
        <Button variant="outline" onClick={() => step === 0 ? navigate("/campaigns") : setStep((s) => s - 1)}>
          <ArrowLeft className="mr-2 h-4 w-4" /> {step === 0 ? "Voltar" : "Anterior"}
        </Button>
        {step < 2 ? (
          <Button onClick={next}>Próximo <ArrowRight className="ml-2 h-4 w-4" /></Button>
        ) : (
          <Button onClick={handleSubmit} disabled={createMutation.isPending}>
            {createMutation.isPending ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Criando...</> : <><Check className="mr-2 h-4 w-4" /> Criar Campanha</>}
          </Button>
        )}
      </div>
    </div>
  );
}
