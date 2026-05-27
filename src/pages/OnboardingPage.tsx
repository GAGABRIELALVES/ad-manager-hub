import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "motion/react";
import {
  CheckCircle2, Loader2, ChevronRight, SkipForward,
  Users, ShoppingBag, Sparkles, Target, Rocket,
  Eye, EyeOff, Link2, BarChart3, Brain,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { useAuthStore, type AdAccount } from "@/store/useAuthStore";
import { useIntegrationsStore } from "@/store/useIntegrationsStore";
import { useBusinessContextStore, type BusinessObjective } from "@/store/useBusinessContextStore";
import { useProfile } from "@/hooks/useProfile";
import { listAdAccounts } from "@/lib/facebook-api/index";
import { cn } from "@/lib/utils";

// ─── Helpers ──────────────────────────────────────────────────────────────────

async function upsertUserToken(fbToken: string, accountId: string) {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return;
  const cleanId = accountId.replace(/^act_/, "");
  await (supabase as any).from("user_tokens").upsert(
    { user_id: user.id, fb_access_token: fbToken, fb_account_id: cleanId, updated_at: new Date().toISOString() },
    { onConflict: "user_id" }
  );
}

// Integration and business context data is persisted via Zustand stores (localStorage).
// No separate DB tables needed.

// ─── SecretInput ──────────────────────────────────────────────────────────────

function SecretInput({ value, onChange, placeholder, disabled }: {
  value: string; onChange: (v: string) => void; placeholder?: string; disabled?: boolean;
}) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <Input
        type={show ? "text" : "password"}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        disabled={disabled}
        className="pr-9 font-mono text-sm"
      />
      <button
        type="button"
        onClick={() => setShow((v) => !v)}
        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
      >
        {show ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
      </button>
    </div>
  );
}

// ─── Step definitions ─────────────────────────────────────────────────────────

const STEPS = [
  { id: "meta",      icon: BarChart3,   label: "Meta Ads",        required: true },
  { id: "ai",        icon: Brain,       label: "Claude AI",       required: false },
  { id: "pipedrive", icon: Users,       label: "Pipedrive",       required: false },
  { id: "shopify",   icon: ShoppingBag, label: "Shopify",         required: false },
  { id: "hubspot",   icon: Link2,       label: "HubSpot",         required: false },
  { id: "context",   icon: Target,      label: "Contexto",        required: false },
] as const;

type StepId = typeof STEPS[number]["id"];

// ─── Progress bar ─────────────────────────────────────────────────────────────

function StepProgress({ current, completed }: { current: number; completed: Set<number> }) {
  return (
    <div className="flex items-center gap-2 mb-8">
      {STEPS.map((step, i) => {
        const Icon = step.icon;
        const done = completed.has(i);
        const active = i === current;
        return (
          <div key={step.id} className="flex items-center gap-2">
            <div className={cn(
              "flex h-8 w-8 items-center justify-center rounded-full text-xs font-medium transition-colors",
              done ? "bg-primary text-primary-foreground" :
              active ? "bg-primary/15 text-primary border-2 border-primary" :
              "bg-muted text-muted-foreground"
            )}>
              {done ? <CheckCircle2 className="h-4 w-4" /> : <Icon className="h-3.5 w-3.5" />}
            </div>
            {i < STEPS.length - 1 && (
              <div className={cn("h-0.5 w-6 transition-colors", done ? "bg-primary" : "bg-muted")} />
            )}
          </div>
        );
      })}
    </div>
  );
}

// ─── Step: Meta Ads ───────────────────────────────────────────────────────────

function StepMeta({ onNext }: { onNext: () => void }) {
  const [token, setToken] = useState("");
  const [loading, setLoading] = useState(false);
  const [accounts, setAccounts] = useState<AdAccount[]>([]);
  const { setToken: storeSetToken, setSelectedAccount } = useAuthStore();
  const { saveProfile } = useProfile();
  const { toast } = useToast();

  useEffect(() => {
    console.log(`[Meta Ads Frontend] Onboarding recebeu ${accounts.length} conta(s); renderizando ${accounts.length} opção(ões). Filtros: nenhum; slice/limite: nenhum.`);
  }, [accounts]);

  const handleConnect = async () => {
    if (!token.trim()) return;
    setLoading(true);
    try {
      storeSetToken(token.trim());
      const accs = await listAdAccounts();
      console.log(`[Meta Ads Frontend] Onboarding recebeu ${accs.length} conta(s) da API antes de atualizar o estado.`);
      setAccounts(accs);
      if (accs.length >= 1) {
        await saveProfile({ fb_access_token: token.trim() });
        toast({ description: `Token validado! ${accs.length} conta(s) encontrada(s). Selecione uma.` });
      } else {
        toast({ description: "Nenhuma conta encontrada.", variant: "destructive" });
      }
    } catch {
      toast({ description: "Token inválido. Verifique e tente novamente.", variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  const handleSelectAccount = async (accountId: string) => {
    const acc = accounts.find((a) => a.id === accountId);
    if (!acc) return;
    setSelectedAccount(acc);
    await saveProfile({ fb_account_json: acc, fb_account_id: acc.id }).catch(console.error);
    if (token) await upsertUserToken(token, acc.account_id).catch(console.error);
    onNext();
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold">Conecte o Meta Ads</h2>
        <p className="text-sm text-muted-foreground mt-1">
          Gere um token em{" "}
          <span className="font-mono text-xs bg-muted px-1 py-0.5 rounded">developers.facebook.com</span>{" "}
          com permissões <code>ads_read</code> e <code>ads_management</code>.
        </p>
      </div>

      <div className="space-y-1.5">
        <Label>Access Token</Label>
        <div className="flex gap-2">
          <div className="flex-1">
            <SecretInput
              value={token}
              onChange={setToken}
              placeholder="EAAxxxxx..."
              disabled={loading}
            />
          </div>
          <Button onClick={handleConnect} disabled={!token.trim() || loading} className="gap-1.5 shrink-0">
            {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Link2 className="h-3.5 w-3.5" />}
            Conectar
          </Button>
        </div>
      </div>

      {accounts.length >= 1 && (
        <div className="space-y-1.5">
          <Label>Selecione a conta de anúncios</Label>
          <Select onValueChange={handleSelectAccount}>
            <SelectTrigger>
              <SelectValue placeholder="Escolha uma conta..." />
            </SelectTrigger>
            <SelectContent>
              {accounts.map((acc) => (
                <SelectItem key={acc.id} value={acc.id}>
                  {acc.name} ({acc.account_id})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}
    </div>
  );
}

// ─── Step: Claude AI ──────────────────────────────────────────────────────────

function StepAI({ onNext, onSkip }: { onNext: () => void; onSkip: () => void }) {
  const [key, setKey] = useState("");
  const [saving, setSaving] = useState(false);
  const { setAnthropicApiKey } = useAuthStore();
  const { saveProfile } = useProfile();
  const { toast } = useToast();

  const handleSave = async () => {
    if (!key.trim()) return;
    setSaving(true);
    try {
      setAnthropicApiKey(key.trim());
      await saveProfile({ anthropic_api_key: key.trim() });
      toast({ description: "API Key Claude configurada!" });
      onNext();
    } catch {
      toast({ description: "Erro ao salvar. Tente novamente.", variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <div className="flex items-center gap-2 mb-1">
          <h2 className="text-xl font-bold">Claude AI</h2>
          <Badge variant="outline" className="text-xs">Recomendado</Badge>
        </div>
        <p className="text-sm text-muted-foreground">
          Habilita o Agente de Gestão, diagnósticos e geração de copy com IA.
          Obtenha sua chave em{" "}
          <span className="font-mono text-xs bg-muted px-1 py-0.5 rounded">console.anthropic.com</span>.
        </p>
      </div>

      <div className="space-y-1.5">
        <Label>API Key Anthropic</Label>
        <SecretInput value={key} onChange={setKey} placeholder="sk-ant-..." />
      </div>

      <div className="flex gap-2">
        <Button onClick={handleSave} disabled={!key.trim() || saving} className="gap-1.5">
          {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
          Salvar e continuar
        </Button>
        <Button variant="ghost" onClick={onSkip} className="gap-1.5 text-muted-foreground">
          <SkipForward className="h-3.5 w-3.5" /> Pular
        </Button>
      </div>
    </div>
  );
}

// ─── Step: Pipedrive ──────────────────────────────────────────────────────────

function StepPipedrive({ onNext, onSkip }: { onNext: () => void; onSkip: () => void }) {
  const [apiToken, setApiToken] = useState("");
  const [loading, setLoading] = useState(false);
  const store = useIntegrationsStore();
  const { toast } = useToast();

  const handleConnect = async () => {
    if (!apiToken.trim()) return;
    setLoading(true);
    store.setPipedriveApiToken(apiToken.trim());
    try {
      const url = new URL("https://api.pipedrive.com/v1/pipelines");
      url.searchParams.set("api_token", apiToken.trim());
      const res = await fetch(url.toString());
      const data = await res.json() as { success: boolean };
      if (data.success) {
        store.setPipedriveConnected(true);
        // Data persisted via Zustand store
        toast({ description: "Pipedrive conectado!" });
        onNext();
      } else {
        store.setPipedriveConnected(false);
        toast({ description: "Token inválido. Verifique o API Token.", variant: "destructive" });
      }
    } catch {
      toast({ description: "Erro ao conectar. Verifique o token.", variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <div className="flex items-center gap-2 mb-1">
          <h2 className="text-xl font-bold">Pipedrive CRM</h2>
          <Badge variant="outline" className="text-xs">Opcional</Badge>
        </div>
        <p className="text-sm text-muted-foreground">
          Correlacione deals e leads com campanhas Meta Ads.
          Encontre o token em: <span className="text-xs font-mono">Menu → Personal preferences → API</span>.
        </p>
      </div>

      <div className="space-y-1.5">
        <Label>API Token</Label>
        <div className="flex gap-2">
          <div className="flex-1">
            <SecretInput value={apiToken} onChange={setApiToken} placeholder="Cole o API Token..." disabled={loading} />
          </div>
          <Button onClick={handleConnect} disabled={!apiToken.trim() || loading} className="gap-1.5 shrink-0">
            {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Link2 className="h-3.5 w-3.5" />}
            Conectar
          </Button>
        </div>
      </div>

      <Button variant="ghost" onClick={onSkip} className="gap-1.5 text-muted-foreground">
        <SkipForward className="h-3.5 w-3.5" /> Pular
      </Button>
    </div>
  );
}

// ─── Step: Shopify ────────────────────────────────────────────────────────────

function StepShopify({ onNext, onSkip }: { onNext: () => void; onSkip: () => void }) {
  const [storeUrl, setStoreUrl] = useState("");
  const [accessToken, setAccessToken] = useState("");
  const [loading, setLoading] = useState(false);
  const [shopName, setShopName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const store = useIntegrationsStore();
  const { toast } = useToast();

  const PROXY_URL = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/shopify-proxy`;

  const handleConnect = async () => {
    if (!storeUrl.trim() || !accessToken.trim()) return;
    setLoading(true);
    setError(null);
    setShopName(null);

    const cleanUrl = storeUrl.trim().replace(/^https?:\/\//, "").replace(/\/$/, "");

    try {
      // Validate via edge function proxy (bypasses CORS)
      const res = await fetch(PROXY_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          store: cleanUrl,
          token: accessToken.trim(),
          path: "/shop.json",
        }),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData?.error || `Erro ${res.status}`);
      }

      const data = await res.json() as { shop?: { name?: string } };

      if (!data.shop?.name) {
        throw new Error("Token inválido ou sem permissão de leitura.");
      }

      // Connection validated — persist
      store.setShopifyStoreUrl(cleanUrl);
      store.setShopifyAccessToken(accessToken.trim());
      store.setShopifyConnected(true);
      setShopName(data.shop.name);
      toast({ description: `Shopify conectado: ${data.shop.name}` });
      onNext();
    } catch (err: any) {
      setError(err.message || "Erro ao conectar. Verifique as credenciais.");
      store.setShopifyConnected(false);
      toast({ description: "Falha ao validar Shopify. Verifique URL e token.", variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <div className="flex items-center gap-2 mb-1">
          <h2 className="text-xl font-bold">Shopify</h2>
          <Badge variant="outline" className="text-xs">Opcional</Badge>
        </div>
        <p className="text-sm text-muted-foreground">
          Receita real, ROAS verdadeiro e pedidos por campanha.
          Gere um <strong>Custom App Access Token</strong> em:{" "}
          <span className="text-xs font-mono bg-muted px-1 py-0.5 rounded">Admin → Settings → Apps and sales channels → Develop apps</span>.
        </p>
        <p className="text-xs text-muted-foreground mt-1">
          Permissões necessárias: <code className="bg-muted px-1 py-0.5 rounded">read_orders</code>, <code className="bg-muted px-1 py-0.5 rounded">read_products</code>.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label>URL da loja</Label>
          <Input
            value={storeUrl}
            onChange={(e) => { setStoreUrl(e.target.value); setError(null); }}
            placeholder="minhaloja.myshopify.com"
            className="font-mono text-sm"
            disabled={loading}
          />
        </div>
        <div className="space-y-1.5">
          <Label>Admin Access Token</Label>
          <SecretInput
            value={accessToken}
            onChange={(v) => { setAccessToken(v); setError(null); }}
            placeholder="shpat_..."
            disabled={loading}
          />
        </div>
      </div>

      {error && (
        <p className="text-sm text-destructive flex items-center gap-1.5">
          <span className="inline-block h-1.5 w-1.5 rounded-full bg-destructive" />
          {error}
        </p>
      )}

      {shopName && (
        <p className="text-sm text-primary flex items-center gap-1.5">
          <CheckCircle2 className="h-3.5 w-3.5" />
          Conectado: <strong>{shopName}</strong>
        </p>
      )}

      <div className="flex gap-2">
        <Button
          onClick={handleConnect}
          disabled={!storeUrl.trim() || !accessToken.trim() || loading}
          className="gap-1.5"
        >
          {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Link2 className="h-3.5 w-3.5" />}
          Validar e conectar
        </Button>
        <Button variant="ghost" onClick={onSkip} className="gap-1.5 text-muted-foreground">
          <SkipForward className="h-3.5 w-3.5" /> Pular
        </Button>
      </div>
    </div>
  );
}

// ─── Step: HubSpot ────────────────────────────────────────────────────────────

function StepHubSpot({ onNext, onSkip }: { onNext: () => void; onSkip: () => void }) {
  const [accessToken, setAccessToken] = useState("");
  const [loading, setLoading] = useState(false);
  const store = useIntegrationsStore();
  const { toast } = useToast();

  const handleConnect = async () => {
    if (!accessToken.trim()) return;
    setLoading(true);
    try {
      const res = await fetch("https://api.hubapi.com/crm/v3/objects/contacts?limit=1", {
        headers: { Authorization: `Bearer ${accessToken.trim()}`, "Content-Type": "application/json" },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      store.setHubSpotAccessToken(accessToken.trim());
      store.setHubSpotConnected(true);
      toast({ description: "HubSpot conectado!" });
      onNext();
    } catch {
      store.setHubSpotConnected(false);
      toast({ description: "Token inválido ou sem permissão. Verifique o Access Token.", variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <div className="flex items-center gap-2 mb-1">
          <h2 className="text-xl font-bold">HubSpot CRM</h2>
          <Badge variant="outline" className="text-xs">Opcional</Badge>
        </div>
        <p className="text-sm text-muted-foreground">
          Correlacione deals e contatos com campanhas Meta Ads.
          Crie um <strong>Private App</strong> em:{" "}
          <span className="text-xs font-mono bg-muted px-1 py-0.5 rounded">Settings → Integrations → Private Apps</span>.
        </p>
        <p className="text-xs text-muted-foreground mt-1">
          Escopos necessários: <code className="bg-muted px-1 py-0.5 rounded">crm.objects.deals.read</code>, <code className="bg-muted px-1 py-0.5 rounded">crm.objects.contacts.read</code>.
        </p>
      </div>

      <div className="space-y-1.5">
        <Label>Access Token</Label>
        <div className="flex gap-2">
          <div className="flex-1">
            <SecretInput value={accessToken} onChange={setAccessToken} placeholder="pat-na1-..." disabled={loading} />
          </div>
          <Button onClick={handleConnect} disabled={!accessToken.trim() || loading} className="gap-1.5 shrink-0">
            {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Link2 className="h-3.5 w-3.5" />}
            Conectar
          </Button>
        </div>
      </div>

      <Button variant="ghost" onClick={onSkip} className="gap-1.5 text-muted-foreground">
        <SkipForward className="h-3.5 w-3.5" /> Pular
      </Button>
    </div>
  );
}

// ─── Step: Business context ───────────────────────────────────────────────────

const OBJECTIVES: { value: BusinessObjective; label: string }[] = [
  { value: "conversions", label: "Conversões" },
  { value: "leads",       label: "Geração de leads" },
  { value: "traffic",     label: "Tráfego" },
  { value: "awareness",   label: "Reconhecimento de marca" },
];

function StepContext({ onNext }: { onNext: () => void }) {
  const ctx = useBusinessContextStore();
  const [objective, setObjective] = useState<BusinessObjective>(ctx.businessObjective);
  const [segment, setSegment] = useState(ctx.businessSegment);
  const [targetRoas, setTargetRoas] = useState(ctx.targetRoas?.toString() ?? "");
  const [maxCpa, setMaxCpa] = useState(ctx.maxCpa?.toString() ?? "");
  const [saving, setSaving] = useState(false);
  const { toast } = useToast();

  const handleSave = async () => {
    setSaving(true);
    ctx.setBusinessObjective(objective);
    ctx.setBusinessSegment(segment);
    ctx.setTargetRoas(targetRoas ? parseFloat(targetRoas) : null);
    ctx.setMaxCpa(maxCpa ? parseFloat(maxCpa) : null);
    // Data persisted via Zustand store
    toast({ description: "Contexto salvo!" });
    setSaving(false);
    onNext();
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold">Contexto do negócio</h2>
        <p className="text-sm text-muted-foreground mt-1">
          Personaliza as recomendações do Agente de Gestão e diagnósticos de IA.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="space-y-1.5">
          <Label>Objetivo principal</Label>
          <Select value={objective} onValueChange={(v) => setObjective(v as BusinessObjective)}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {OBJECTIVES.map((o) => (
                <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label>Segmento / nicho</Label>
          <Input
            value={segment}
            onChange={(e) => setSegment(e.target.value)}
            placeholder="ex: e-commerce moda feminina"
          />
        </div>

        <div className="space-y-1.5">
          <Label>ROAS mínimo alvo</Label>
          <Input
            type="number"
            step="0.1"
            min="0"
            value={targetRoas}
            onChange={(e) => setTargetRoas(e.target.value)}
            placeholder="ex: 3.0"
          />
        </div>

        <div className="space-y-1.5">
          <Label>CPA máximo (R$)</Label>
          <Input
            type="number"
            step="1"
            min="0"
            value={maxCpa}
            onChange={(e) => setMaxCpa(e.target.value)}
            placeholder="ex: 80"
          />
        </div>
      </div>

      <Button onClick={handleSave} disabled={saving} className="gap-1.5">
        {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
        Salvar e continuar
      </Button>
    </div>
  );
}

// ─── Step: Done ───────────────────────────────────────────────────────────────

function StepDone({ onFinish }: { onFinish: () => void }) {
  return (
    <div className="space-y-6 text-center py-4">
      <div className="flex justify-center">
        <div className="flex h-20 w-20 items-center justify-center rounded-full bg-primary/10">
          <Rocket className="h-10 w-10 text-primary" />
        </div>
      </div>
      <div>
        <h2 className="text-2xl font-bold">Tudo pronto!</h2>
        <p className="text-muted-foreground mt-2 text-sm max-w-sm mx-auto">
          Sua plataforma está configurada. Você pode ajustar qualquer configuração a qualquer momento em
          Configurações e Integrações.
        </p>
      </div>
      <Button onClick={onFinish} size="lg" className="gap-2">
        Ir para o Dashboard <ChevronRight className="h-4 w-4" />
      </Button>
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

const STEP_COUNT = STEPS.length; // 5 steps before done

export default function OnboardingPage() {
  const navigate = useNavigate();
  const [currentStep, setCurrentStep] = useState(0);
  const [completed, setCompleted] = useState<Set<number>>(new Set());
  const [done, setDone] = useState(false);
  const { saveProfile } = useProfile();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const markCompleted = (idx: number) =>
    setCompleted((prev) => new Set([...prev, idx]));

  const goNext = () => {
    markCompleted(currentStep);
    if (currentStep < STEP_COUNT - 1) {
      setCurrentStep((s) => s + 1);
    } else {
      handleFinish();
    }
  };

  const handleFinish = async () => {
    try {
      await saveProfile({ onboarding_completed: true });
      queryClient.invalidateQueries({ queryKey: ["profile"] });
    } catch {
      toast({ description: "Erro ao finalizar. Tente novamente.", variant: "destructive" });
      return;
    }
    setDone(true);
  };

  const navigateToDashboard = () => navigate("/dashboard", { replace: true });

  const spring = { type: "spring" as const, stiffness: 320, damping: 28 };

  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-4">
      <div className="w-full max-w-xl">
        {/* Header */}
        <div className="mb-8 text-center">
          <div className="flex items-center justify-center gap-2 mb-2">
            <Sparkles className="h-5 w-5 text-primary" />
            <span className="text-sm font-semibold text-primary tracking-wide uppercase">
              Configuração inicial
            </span>
          </div>
          <h1 className="font-display text-3xl font-bold tracking-tight">Ad Manager Hub</h1>
          <p className="text-muted-foreground text-sm mt-1">
            Vamos configurar sua plataforma em poucos minutos
          </p>
        </div>

        {/* Progress */}
        {!done && (
          <div className="flex justify-center mb-8">
            <StepProgress current={currentStep} completed={completed} />
          </div>
        )}

        {/* Card */}
        <div className="rounded-2xl border bg-card shadow-sm p-8">
          <AnimatePresence mode="wait">
            {done ? (
              <motion.div key="done" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={spring}>
                <StepDone onFinish={navigateToDashboard} />
              </motion.div>
            ) : (
              <motion.div
                key={currentStep}
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                transition={spring}
              >
                {currentStep === 0 && <StepMeta onNext={goNext} />}
                {currentStep === 1 && <StepAI onNext={goNext} onSkip={goNext} />}
                {currentStep === 2 && <StepPipedrive onNext={goNext} onSkip={goNext} />}
                {currentStep === 3 && <StepShopify onNext={goNext} onSkip={goNext} />}
                {currentStep === 4 && <StepHubSpot onNext={goNext} onSkip={goNext} />}
                {currentStep === 5 && <StepContext onNext={goNext} />}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Step counter */}
        {!done && (
          <p className="text-center text-xs text-muted-foreground mt-4">
            Passo {currentStep + 1} de {STEP_COUNT}
          </p>
        )}
      </div>
    </div>
  );
}
