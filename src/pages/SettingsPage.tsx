import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "motion/react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";
import { useAuthStore, type AdAccount } from "@/store/useAuthStore";
import { listAdAccounts } from "@/lib/facebook-api/index";
import { useProfile } from "@/hooks/useProfile";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Loader2, Plug, Settings2, Sparkles, Building2,
  Check, X, ExternalLink, ShieldCheck, Zap, ChevronRight,
  Sun, Moon, Monitor, Calendar, Globe, Hash,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { useAccountBilling } from "@/hooks/useAccountBilling";
import { Skeleton } from "@/components/ui/skeleton";
import { useTheme } from "next-themes";
import { usePreferencesStore, type DatePreset, type Currency, type NumberFormat } from "@/store/usePreferencesStore";

async function upsertUserToken(fbToken: string, accountId: string) {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return;
  const cleanId = accountId.replace(/^act_/, "");
  await (supabase as any).from("user_tokens").upsert(
    { user_id: user.id, fb_access_token: fbToken, fb_account_id: cleanId, updated_at: new Date().toISOString() },
    { onConflict: "user_id" }
  );
}

async function deleteUserToken() {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return;
  await (supabase as any).from("user_tokens").delete().eq("user_id", user.id);
}

const spring = { type: "spring" as const, stiffness: 300, damping: 24 };

export default function SettingsPage() {
  const [inputToken, setInputToken] = useState("");
  const [loading, setLoading] = useState(false);
  const [accounts, setAccounts] = useState<AdAccount[]>([]);
  const { token, selectedAccount, anthropicApiKey, setToken, setSelectedAccount, setAnthropicApiKey, clearAnthropicApiKey, clearFacebookConnection } = useAuthStore();
  const [anthropicInput, setAnthropicInput] = useState("");
  const { toast } = useToast();
  const { saveProfile } = useProfile();

  const isConnected = !!token && !!selectedAccount;
  const { data: billingData, isLoading: billingLoading } = useAccountBilling(isConnected ? selectedAccount?.id : undefined);

  useEffect(() => {
    if (token && accounts.length === 0) {
      loadAccounts();
    }
  }, []);

  useEffect(() => {
    console.log(`[Meta Ads Frontend] Configurações recebeu ${accounts.length} conta(s); renderizando ${accounts.length} opção(ões). Filtros: nenhum; slice/limite: nenhum.`);
  }, [accounts]);

  const loadAccounts = async () => {
    setLoading(true);
    try {
      const accs = await listAdAccounts();
      console.log(`[Meta Ads Frontend] Configurações recebeu ${accs.length} conta(s) da API antes de atualizar o estado.`);
      setAccounts(accs);
    } catch {
      toast({ title: "Erro ao carregar contas", variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  const handleConnect = async () => {
    if (!inputToken.trim()) return;
    setLoading(true);
    try {
      setToken(inputToken.trim());
      const accs = await listAdAccounts();
      console.log(`[Meta Ads Frontend] Configurações recebeu ${accs.length} conta(s) da API antes de atualizar o estado.`);
      setAccounts(accs);
      if (accs.length === 1) {
        setSelectedAccount(accs[0]);
        await saveProfile({ fb_access_token: inputToken.trim(), fb_account_json: accs[0], fb_account_id: accs[0].id }).catch(console.error);
        await upsertUserToken(inputToken.trim(), accs[0].account_id).catch(console.error);
        toast({ title: "Conectado com sucesso!" });
      } else if (accs.length > 1) {
        await saveProfile({ fb_access_token: inputToken.trim() }).catch(console.error);
        toast({ title: "Token validado! Selecione uma conta." });
      } else {
        toast({ title: "Nenhuma conta encontrada.", variant: "destructive" });
      }
    } catch {
      clearFacebookConnection();
      toast({ title: "Token inválido ou sem permissão", description: "Verifique o token e tente novamente.", variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  const handleDisconnect = () => {
    clearFacebookConnection();
    setAccounts([]);
    setInputToken("");
    saveProfile({ fb_access_token: null, fb_account_json: null, fb_account_id: null }).catch(console.error);
    deleteUserToken().catch(console.error);
    toast({ title: "Desconectado" });
  };

  const handleSelectAccount = (accountId: string) => {
    const acc = accounts.find((a) => a.id === accountId);
    if (acc) {
      setSelectedAccount(acc);
      saveProfile({ fb_account_json: acc, fb_account_id: acc.id }).catch(console.error);
      if (token) upsertUserToken(token, acc.account_id).catch(console.error);
    }
  };

  const handleAnthropicConnect = () => {
    if (!anthropicInput.trim()) return;
    setAnthropicApiKey(anthropicInput.trim());
    saveProfile({ anthropic_api_key: anthropicInput.trim() }).catch(console.error);
    setAnthropicInput("");
    toast({ title: "API Key Anthropic configurada!" });
  };

  const handleAnthropicDisconnect = () => {
    clearAnthropicApiKey();
    saveProfile({ anthropic_api_key: null }).catch(console.error);
    toast({ title: "API Key removida" });
  };

  return (
    <div className="space-y-6">
      <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} transition={spring}>
        <h1 className="font-display text-2xl font-bold tracking-tight">Configurações</h1>
        <p className="text-muted-foreground text-sm mt-0.5">Gerencie suas integrações e preferências</p>
      </motion.div>

      <Tabs defaultValue="integrations">
        <TabsList className="bg-muted/50 p-1">
          <TabsTrigger value="integrations" className="gap-2 data-[state=active]:shadow-sm">
            <Plug className="h-4 w-4" /> Integrações
          </TabsTrigger>
          <TabsTrigger value="preferences" className="gap-2 data-[state=active]:shadow-sm">
            <Settings2 className="h-4 w-4" /> Preferências
          </TabsTrigger>
        </TabsList>

        <TabsContent value="integrations" className="mt-6 space-y-4">
          {/* ── Billing Info ── */}
          <AnimatePresence>
            {isConnected && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                transition={spring}
              >
                <IntegrationCard
                  icon={Building2}
                  title="Informações da Conta"
                  subtitle="Dados de billing e limites"
                  status="connected"
                  index={0}
                >
                  {billingLoading ? (
                    <div className="grid grid-cols-2 gap-3">{[...Array(6)].map((_, i) => <Skeleton key={i} className="h-10 rounded-lg" />)}</div>
                  ) : billingData ? (
                    <div className="grid grid-cols-2 gap-2">
                      {[
                        ["Status", billingData.account_status === 1 ? "Ativa" : billingData.account_status === 2 ? "Desativada" : `Status ${billingData.account_status}`],
                        ["Moeda", billingData.currency || "—"],
                        ["Fuso", billingData.timezone_name || "—"],
                        ["Empresa", billingData.business_name || "—"],
                        ["Gasto Total", billingData.amount_spent ? (parseInt(billingData.amount_spent, 10) / 100).toLocaleString("pt-BR", { style: "currency", currency: billingData.currency || "BRL" }) : "—"],
                        ["Saldo", billingData.balance ? (parseInt(billingData.balance, 10) / 100).toLocaleString("pt-BR", { style: "currency", currency: billingData.currency || "BRL" }) : "—"],
                      ].map(([label, value]) => (
                        <div key={label} className="rounded-lg bg-muted/40 px-3 py-2.5">
                          <p className="text-[11px] uppercase tracking-wider text-muted-foreground font-medium">{label}</p>
                          <p className="text-sm font-semibold mt-0.5">{value}</p>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-sm text-muted-foreground">Não foi possível carregar informações da conta.</p>
                  )}
                </IntegrationCard>
              </motion.div>
            )}
          </AnimatePresence>

          {/* ── Meta Ads API ── */}
          <IntegrationCard
            icon={Zap}
            title="Meta Ads API"
            subtitle="Conecte sua conta do Facebook Ads"
            status={isConnected ? "connected" : "disconnected"}
            index={1}
          >
            <AnimatePresence mode="wait">
              {!isConnected ? (
                <motion.div key="disconnected" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
                  {token && accounts.length > 0 && !selectedAccount ? (
                    <div className="space-y-3">
                      <p className="text-sm text-muted-foreground font-medium">Selecione uma conta:</p>
                      <RadioGroup onValueChange={handleSelectAccount} className="space-y-2">
                        {accounts.map((acc) => (
                          <motion.div
                            key={acc.id}
                            whileHover={{ x: 4 }}
                            transition={spring}
                            className="flex items-center gap-3 rounded-xl border border-border/60 bg-card px-4 py-3 cursor-pointer hover:border-primary/30 hover:bg-primary/5 transition-colors"
                          >
                            <RadioGroupItem value={acc.id} id={acc.id} />
                            <Label htmlFor={acc.id} className="flex-1 cursor-pointer">
                              <span className="font-semibold text-sm">{acc.name}</span>
                              <span className="text-xs text-muted-foreground ml-2 font-mono">{acc.account_id}</span>
                            </Label>
                            <ChevronRight className="h-4 w-4 text-muted-foreground/40" />
                          </motion.div>
                        ))}
                      </RadioGroup>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      <div className="space-y-2">
                        <Label htmlFor="token" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Access Token</Label>
                        <Textarea
                          id="token"
                          placeholder="Cole seu Access Token do Facebook aqui..."
                          value={inputToken}
                          onChange={(e) => setInputToken(e.target.value)}
                          rows={3}
                          className="font-mono text-xs bg-muted/30 border-border/50 focus:border-primary/40 resize-none rounded-xl"
                        />
                      </div>
                      <Button onClick={handleConnect} disabled={loading || !inputToken.trim()} className="rounded-xl px-6">
                        {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Plug className="mr-2 h-4 w-4" />}
                        Conectar
                      </Button>
                    </div>
                  )}
                </motion.div>
              ) : (
                <motion.div key="connected" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }} className="space-y-4">
                  <div className="flex items-center gap-3 rounded-xl bg-primary/5 border border-primary/15 px-4 py-3">
                    <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10">
                      <Check className="h-4 w-4 text-primary" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold truncate">{selectedAccount.name}</p>
                      <p className="text-xs text-muted-foreground font-mono">{selectedAccount.account_id}</p>
                    </div>
                  </div>

                  {accounts.length > 1 && (
                    <div className="space-y-2">
                      <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Trocar conta</p>
                      <RadioGroup value={selectedAccount.id} onValueChange={handleSelectAccount} className="space-y-1.5">
                        {accounts.map((acc) => (
                          <motion.div
                            key={acc.id}
                            whileHover={{ x: 4 }}
                            transition={spring}
                            className="flex items-center gap-3 rounded-xl border border-border/60 bg-card px-4 py-2.5 cursor-pointer hover:border-primary/30 hover:bg-primary/5 transition-colors"
                          >
                            <RadioGroupItem value={acc.id} id={`sw-${acc.id}`} />
                            <Label htmlFor={`sw-${acc.id}`} className="flex-1 cursor-pointer text-sm">
                              <span className="font-medium">{acc.name}</span>
                              <span className="text-xs text-muted-foreground ml-2 font-mono">{acc.account_id}</span>
                            </Label>
                          </motion.div>
                        ))}
                      </RadioGroup>
                    </div>
                  )}

                  <Button variant="ghost" size="sm" onClick={handleDisconnect} className="text-destructive hover:text-destructive hover:bg-destructive/10 rounded-xl gap-2">
                    <X className="h-3.5 w-3.5" /> Desconectar
                  </Button>
                </motion.div>
              )}
            </AnimatePresence>
          </IntegrationCard>

          {/* ── Anthropic ── */}
          <IntegrationCard
            icon={Sparkles}
            title="Claude AI (Anthropic)"
            subtitle="Gerador de Copy com IA"
            status={anthropicApiKey ? "connected" : "disconnected"}
            index={2}
          >
            <AnimatePresence mode="wait">
              {!anthropicApiKey ? (
                <motion.div key="off" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="anthropic-key" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">API Key</Label>
                    <Input
                      id="anthropic-key"
                      type="password"
                      placeholder="sk-ant-..."
                      value={anthropicInput}
                      onChange={(e) => setAnthropicInput(e.target.value)}
                      className="font-mono text-xs bg-muted/30 border-border/50 focus:border-primary/40 rounded-xl"
                    />
                    <a
                      href="https://console.anthropic.com"
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-xs text-primary hover:underline"
                    >
                      Obter key em console.anthropic.com <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                  <Button onClick={handleAnthropicConnect} disabled={!anthropicInput.trim()} className="rounded-xl px-6">
                    <ShieldCheck className="mr-2 h-4 w-4" /> Conectar
                  </Button>
                </motion.div>
              ) : (
                <motion.div key="on" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="space-y-3">
                  <div className="flex items-center gap-3 rounded-xl bg-primary/5 border border-primary/15 px-4 py-3">
                    <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10">
                      <Check className="h-4 w-4 text-primary" />
                    </div>
                    <div>
                      <p className="text-sm font-semibold">API Key configurada</p>
                      <p className="font-mono text-xs text-muted-foreground">sk-ant-•••••{anthropicApiKey.slice(-6)}</p>
                    </div>
                  </div>
                  <Button variant="ghost" size="sm" onClick={handleAnthropicDisconnect} className="text-destructive hover:text-destructive hover:bg-destructive/10 rounded-xl gap-2">
                    <X className="h-3.5 w-3.5" /> Desconectar
                  </Button>
                </motion.div>
              )}
            </AnimatePresence>
          </IntegrationCard>
        </TabsContent>

        <TabsContent value="preferences" className="mt-6 space-y-4">
          <PreferencesSection />
        </TabsContent>
      </Tabs>
    </div>
  );
}

/* ── Reusable integration card ── */
function IntegrationCard({
  icon: Icon,
  title,
  subtitle,
  status,
  index,
  children,
}: {
  icon: React.ElementType;
  title: string;
  subtitle: string;
  status: "connected" | "disconnected" | "neutral";
  index: number;
  children: React.ReactNode;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ ...spring, delay: index * 0.08 }}
    >
      <Card className="overflow-hidden border-border/50 shadow-sm hover:shadow-md transition-shadow duration-300">
        <div className="flex items-center justify-between px-6 py-4 border-b border-border/30 bg-muted/20">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <Icon className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-display font-semibold text-[15px]">{title}</h3>
              <p className="text-xs text-muted-foreground">{subtitle}</p>
            </div>
          </div>
          {status !== "neutral" && (
            <Badge
              variant="outline"
              className={
                status === "connected"
                  ? "border-[hsl(var(--success))]/30 bg-[hsl(var(--success))]/10 text-[hsl(var(--success))] font-medium"
                  : "border-destructive/30 bg-destructive/10 text-destructive font-medium"
              }
            >
              <span className={`inline-block h-1.5 w-1.5 rounded-full mr-1.5 ${status === "connected" ? "bg-[hsl(var(--success))]" : "bg-destructive"}`} />
              {status === "connected" ? "Conectado" : "Desconectado"}
            </Badge>
          )}
        </div>
        <CardContent className="p-6">
          {children}
        </CardContent>
      </Card>
    </motion.div>
  );
}

/* ── Preferences Section ── */
const DATE_PRESET_OPTIONS: { value: DatePreset; label: string }[] = [
  { value: "today", label: "Hoje" },
  { value: "yesterday", label: "Ontem" },
  { value: "last_7d", label: "Últimos 7 dias" },
  { value: "last_14d", label: "Últimos 14 dias" },
  { value: "last_30d", label: "Últimos 30 dias" },
  { value: "last_90d", label: "Últimos 90 dias" },
  { value: "this_month", label: "Este mês" },
  { value: "last_month", label: "Mês passado" },
];

const CURRENCY_OPTIONS: { value: Currency; label: string }[] = [
  { value: "BRL", label: "R$ — Real Brasileiro" },
  { value: "USD", label: "$ — Dólar Americano" },
  { value: "EUR", label: "€ — Euro" },
];

const NUMBER_FORMAT_OPTIONS: { value: NumberFormat; label: string }[] = [
  { value: "pt-BR", label: "1.234,56 (Brasil)" },
  { value: "en-US", label: "1,234.56 (EUA)" },
];

function PreferencesSection() {
  const { theme, setTheme } = useTheme();
  const { defaultDatePreset, currency, numberFormat, compactNumbers, setDefaultDatePreset, setCurrency, setNumberFormat, setCompactNumbers } = usePreferencesStore();

  const themeOptions = [
    { value: "light", icon: Sun, label: "Claro" },
    { value: "dark", icon: Moon, label: "Escuro" },
    { value: "system", icon: Monitor, label: "Sistema" },
  ];

  return (
    <>
      {/* Theme */}
      <IntegrationCard icon={Sun} title="Aparência" subtitle="Tema visual do aplicativo" status="neutral" index={0}>
        <div className="flex gap-2">
          {themeOptions.map((opt) => {
            const isActive = theme === opt.value;
            return (
              <motion.button
                key={opt.value}
                whileHover={{ scale: 1.03 }}
                whileTap={{ scale: 0.97 }}
                onClick={() => setTheme(opt.value)}
                className={`flex-1 flex flex-col items-center gap-2 rounded-xl border px-4 py-4 transition-colors ${
                  isActive
                    ? "border-primary/40 bg-primary/8 text-primary"
                    : "border-border/50 bg-card text-muted-foreground hover:border-border hover:bg-muted/40"
                }`}
              >
                <opt.icon className="h-5 w-5" />
                <span className="text-xs font-semibold">{opt.label}</span>
                {isActive && (
                  <motion.div layoutId="theme-check" className="h-1.5 w-6 rounded-full bg-primary" transition={{ type: "spring" as const, stiffness: 350, damping: 30 }} />
                )}
              </motion.button>
            );
          })}
        </div>
      </IntegrationCard>

      {/* Date & Currency */}
      <IntegrationCard icon={Calendar} title="Dados & Métricas" subtitle="Período padrão e formatação de valores" status="neutral" index={1}>
        <div className="space-y-5">
          <PreferenceRow label="Período padrão" description="Usado como padrão nos relatórios e dashboards">
            <Select value={defaultDatePreset} onValueChange={(v) => setDefaultDatePreset(v as DatePreset)}>
              <SelectTrigger className="w-[200px] rounded-xl bg-muted/30 border-border/50">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {DATE_PRESET_OPTIONS.map((o) => (
                  <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </PreferenceRow>

          <PreferenceRow label="Moeda" description="Moeda exibida nos valores monetários">
            <Select value={currency} onValueChange={(v) => setCurrency(v as Currency)}>
              <SelectTrigger className="w-[200px] rounded-xl bg-muted/30 border-border/50">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {CURRENCY_OPTIONS.map((o) => (
                  <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </PreferenceRow>

          <PreferenceRow label="Formato numérico" description="Como números e decimais são exibidos">
            <Select value={numberFormat} onValueChange={(v) => setNumberFormat(v as NumberFormat)}>
              <SelectTrigger className="w-[200px] rounded-xl bg-muted/30 border-border/50">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {NUMBER_FORMAT_OPTIONS.map((o) => (
                  <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </PreferenceRow>

          <PreferenceRow label="Números compactos" description="Exibir valores grandes como 1.2K, 3.5M">
            <Switch checked={compactNumbers} onCheckedChange={setCompactNumbers} />
          </PreferenceRow>
        </div>
      </IntegrationCard>
    </>
  );
}

function PreferenceRow({ label, description, children }: { label: string; description: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <div>
        <p className="text-sm font-medium">{label}</p>
        <p className="text-xs text-muted-foreground">{description}</p>
      </div>
      {children}
    </div>
  );
}
