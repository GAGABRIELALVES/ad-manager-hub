import { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "motion/react";
import NumberFlow from "@number-flow/react";
import { useAutoAnimate } from "@formkit/auto-animate/react";
import { useAuthStore } from "@/store/useAuthStore";
import {
  searchInterests, searchInterestSuggestions, searchGeolocations,
  searchBehaviors, getReachEstimate, validateTargeting,
} from "@/lib/facebook-api/targeting";
import type { InterestResult, GeoLocationResult, BehaviorResult } from "@/lib/facebook-api/targeting";

const ANTHROPIC_API_URL = "https://api.anthropic.com/v1/messages";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { ConnectionBanner } from "@/components/ConnectionBanner";
import { useToast } from "@/hooks/use-toast";
import { useTargetingTemplates, useSaveTargetingTemplate, useDeleteTargetingTemplate, useIncrementTemplateUsage } from "@/hooks/useTargetingTemplates";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import {
  Search, X, Loader2, CheckCircle, XCircle, Copy, Users,
  Zap, MapPin, BarChart3, Plus, Save, Trash2, FolderOpen,
  Target, Globe, UserCheck, Smartphone, Monitor, ChevronRight,
} from "lucide-react";

function fmt(n: number | undefined | null): string {
  if (n == null || isNaN(n)) return "—";
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(0)}K`;
  return n.toLocaleString("pt-BR");
}

interface CartItem {
  type: "interest" | "behavior" | "geo";
  id: string;
  name: string;
  audience_size?: number;
  geoKey?: string;
  geoType?: string;
  countryCode?: string;
}

// Only country-level quick picks — ISO-2 codes are reliable with Facebook API
const QUICK_COUNTRIES: CartItem[] = [
  { type: "geo", id: "BR", name: "🇧🇷 Brasil", geoKey: "BR", geoType: "country", countryCode: "BR" },
  { type: "geo", id: "US", name: "🇺🇸 EUA", geoKey: "US", geoType: "country", countryCode: "US" },
  { type: "geo", id: "PT", name: "🇵🇹 Portugal", geoKey: "PT", geoType: "country", countryCode: "PT" },
  { type: "geo", id: "AR", name: "🇦🇷 Argentina", geoKey: "AR", geoType: "country", countryCode: "AR" },
  { type: "geo", id: "MX", name: "🇲🇽 México", geoKey: "MX", geoType: "country", countryCode: "MX" },
  { type: "geo", id: "CO", name: "🇨🇴 Colômbia", geoKey: "CO", geoType: "country", countryCode: "CO" },
  { type: "geo", id: "CL", name: "🇨🇱 Chile", geoKey: "CL", geoType: "country", countryCode: "CL" },
  { type: "geo", id: "ES", name: "🇪🇸 Espanha", geoKey: "ES", geoType: "country", countryCode: "ES" },
];

// Age options
const AGES = Array.from({ length: 53 }, (_, i) => i + 13); // 13–65

// Floating dropdown (search results)
function SearchDropdown({
  query, setQuery, placeholder, loading, results, onAdd, renderRow,
}: {
  query: string;
  setQuery: (v: string) => void;
  placeholder: string;
  loading: boolean;
  results: any[];
  onAdd: (item: any) => void;
  renderRow: (item: any) => React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  // Close on outside click
  useEffect(() => {
    function onMouseDown(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", onMouseDown);
    return () => document.removeEventListener("mousedown", onMouseDown);
  }, []);

  // Open when results arrive; close when results clear
  useEffect(() => {
    if (results.length > 0) {
      setOpen(true);
    } else {
      setOpen(false);
    }
  // We deliberately use results.length as the stable signal
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [results.length]);

  return (
    <div ref={containerRef} className="relative">
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
        <Input
          className="pl-9 pr-9"
          placeholder={placeholder}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onFocus={() => { if (results.length > 0) setOpen(true); }}
        />
        {loading && (
          <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 animate-spin text-muted-foreground" />
        )}
        {query && !loading && (
          <button
            className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
            onMouseDown={(e) => { e.preventDefault(); setQuery(""); setOpen(false); }}
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {open && results.length > 0 && (
        <div className="absolute z-50 top-full left-0 right-0 mt-1 bg-popover border border-border rounded-lg shadow-lg overflow-hidden">
          <div className="max-h-56 overflow-y-auto">
            {results.map((item, idx) => (
              <button
                key={item.id ?? item.key ?? idx}
                className="w-full text-left px-3 py-2 hover:bg-accent flex items-center justify-between gap-2 text-sm transition-colors"
                onMouseDown={(e) => {
                  e.preventDefault(); // prevent input blur before onClick fires
                  onAdd(item);
                  setQuery("");
                  setOpen(false);
                }}
              >
                {renderRow(item)}
                <Plus className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// Chip toggle button
function Chip({ label, active, onClick, disabled }: { label: React.ReactNode; active: boolean; onClick: () => void; disabled?: boolean }) {
  return (
    <button
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs transition-colors",
        active
          ? "border-primary bg-primary/10 text-primary cursor-default"
          : "border-border hover:border-primary/50 hover:bg-muted cursor-pointer",
        disabled && "opacity-40 cursor-not-allowed",
      )}
    >
      {active ? <CheckCircle className="h-3 w-3 shrink-0" /> : <Plus className="h-3 w-3 shrink-0" />}
      {label}
    </button>
  );
}

export default function TargetingExplorerPage() {
  const { selectedAccount, anthropicApiKey } = useAuthStore();
  const accountId = selectedAccount?.id;
  const { toast } = useToast();

  // Cart
  const [cart, setCart] = useState<CartItem[]>([]);

  // Demographics (not in cart — separate state)
  const [ageMin, setAgeMin] = useState<number>(18);
  const [ageMax, setAgeMax] = useState<number>(65);
  const [gender, setGender] = useState<"all" | "male" | "female">("all");
  const [devices, setDevices] = useState<string[]>([]);

  // Platforms
  const [publisherPlatforms, setPublisherPlatforms] = useState<string[]>([]);
  const [facebookPositions, setFacebookPositions] = useState<string[]>([]);
  const [instagramPositions, setInstagramPositions] = useState<string[]>([]);

  // Interest search
  const [interestQuery, setInterestQuery] = useState("");
  const [interestResults, setInterestResults] = useState<InterestResult[]>([]);
  const [interestLoading, setInterestLoading] = useState(false);
  const [suggestions, setSuggestions] = useState<InterestResult[]>([]);
  const [suggestionsLoading, setSuggestionsLoading] = useState(false);

  // Geo search
  const [geoQuery, setGeoQuery] = useState("");
  const [geoResults, setGeoResults] = useState<GeoLocationResult[]>([]);
  const [geoLoading, setGeoLoading] = useState(false);

  // Behaviors
  const [behaviorQuery, setBehaviorQuery] = useState("");
  const [behaviors, setBehaviors] = useState<BehaviorResult[]>([]);
  const [behaviorsLoading, setBehaviorsLoading] = useState(false);

  // Brazilian regions lazy-load
  const [brRegions, setBrRegions] = useState<GeoLocationResult[]>([]);
  const [brRegionsLoading, setBrRegionsLoading] = useState(false);

  // Estimation results
  const [validationResult, setValidationResult] = useState<{ valid: boolean; message: string } | null>(null);
  const [validating, setValidating] = useState(false);
  const [reachResult, setReachResult] = useState<{ lower: number; upper: number } | null>(null);
  const [reachLoading, setReachLoading] = useState(false);

  // Templates
  const [userId, setUserId] = useState<string>();
  const [showSaveDialog, setShowSaveDialog] = useState(false);
  const [templateName, setTemplateName] = useState("");
  const [templateDesc, setTemplateDesc] = useState("");
  const { data: templates } = useTargetingTemplates(userId);
  const saveTemplate = useSaveTargetingTemplate();
  const deleteTemplate = useDeleteTargetingTemplate();
  const incrementUsage = useIncrementTemplateUsage();

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => { if (data.user) setUserId(data.user.id); });
  }, []);

  // Debounced interest search
  useEffect(() => {
    if (!interestQuery || interestQuery.length < 2) { setInterestResults([]); return; }
    setInterestLoading(true);
    const t = setTimeout(async () => {
      try {
        const res = await searchInterests(interestQuery);
        setInterestResults(res.data || []);
      } catch {
        setInterestResults([]);
      } finally {
        setInterestLoading(false);
      }
    }, 350);
    return () => clearTimeout(t);
  }, [interestQuery]);

  // Debounced geo search
  useEffect(() => {
    if (!geoQuery || geoQuery.length < 2) { setGeoResults([]); return; }
    setGeoLoading(true);
    const t = setTimeout(async () => {
      try {
        const res = await searchGeolocations(geoQuery);
        setGeoResults(res.data || []);
      } catch {
        setGeoResults([]);
      } finally {
        setGeoLoading(false);
      }
    }, 350);
    return () => clearTimeout(t);
  }, [geoQuery]);

  // Interest suggestions when cart interests change
  const cartInterestIds = cart.filter((c) => c.type === "interest").map((i) => i.id).join(",");
  useEffect(() => {
    if (!cartInterestIds) { setSuggestions([]); return; }
    setSuggestionsLoading(true);
    const t = setTimeout(async () => {
      try {
        const res = await searchInterestSuggestions(cartInterestIds.split(","));
        setSuggestions(res.data || []);
      } catch {
        setSuggestions([]);
      } finally {
        setSuggestionsLoading(false);
      }
    }, 500);
    return () => clearTimeout(t);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cartInterestIds]);

  const addToCart = (item: CartItem) => {
    setCart((prev) => prev.find((c) => c.id === item.id && c.type === item.type) ? prev : [...prev, item]);
  };

  const removeFromCart = (id: string, type: string) => {
    setCart((prev) => prev.filter((c) => !(c.id === id && c.type === type)));
  };

  const toggleDevice = (d: string) =>
    setDevices((prev) => prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d]);

  const togglePlatform = (p: string) =>
    setPublisherPlatforms((prev) => {
      const next = prev.includes(p) ? prev.filter((x) => x !== p) : [...prev, p];
      // Remove positions for deselected platform
      if (!next.includes("facebook")) setFacebookPositions([]);
      if (!next.includes("instagram")) setInstagramPositions([]);
      return next;
    });

  const toggleFbPos = (p: string) =>
    setFacebookPositions((prev) => prev.includes(p) ? prev.filter((x) => x !== p) : [...prev, p]);

  const toggleIgPos = (p: string) =>
    setInstagramPositions((prev) => prev.includes(p) ? prev.filter((x) => x !== p) : [...prev, p]);

  const buildSpec = () => {
    const spec: Record<string, any> = {};
    const interests = cart.filter((c) => c.type === "interest");
    const behaviorItems = cart.filter((c) => c.type === "behavior");
    const geos = cart.filter((c) => c.type === "geo");

    if (interests.length) spec.interests = interests.map((i) => ({ id: i.id, name: i.name }));
    if (behaviorItems.length) spec.behaviors = behaviorItems.map((b) => ({ id: b.id, name: b.name }));

    if (geos.length) {
      spec.geo_locations = {};
      const countries = geos.filter((g) => g.geoType === "country").map((g) => g.countryCode!);
      const regions = geos.filter((g) => g.geoType === "region").map((g) => ({ key: g.geoKey! }));
      const cities = geos.filter((g) => g.geoType === "city").map((g) => ({ key: g.geoKey! }));
      if (countries.length) spec.geo_locations.countries = countries;
      if (regions.length) spec.geo_locations.regions = regions;
      if (cities.length) spec.geo_locations.cities = cities;
    }

    if (ageMin !== 18) spec.age_min = ageMin;
    if (ageMax !== 65) spec.age_max = ageMax;
    if (gender !== "all") spec.genders = [gender === "male" ? 1 : 2];
    if (devices.length) spec.device_platforms = devices;
    if (publisherPlatforms.length) spec.publisher_platforms = publisherPlatforms;
    if (facebookPositions.length) spec.facebook_positions = facebookPositions;
    if (instagramPositions.length) spec.instagram_positions = instagramPositions;

    return spec;
  };

  const handleValidate = async () => {
    if (!accountId) return;
    const spec = buildSpec();
    if (!spec.geo_locations) {
      setValidationResult({ valid: false, message: "Localização obrigatória — adicione pelo menos um país." });
      return;
    }
    setValidating(true);
    try {
      await validateTargeting(accountId, spec);
      setValidationResult({ valid: true, message: "Targeting válido e pronto para uso!" });
    } catch (err: any) {
      setValidationResult({ valid: false, message: err.message || "Targeting inválido" });
    }
    setValidating(false);
  };

  const estimateReachWithAI = async (spec: Record<string, any>): Promise<{ lower: number; upper: number } | null> => {
    if (!anthropicApiKey) return null;
    const geos = cart.filter((c) => c.type === "geo").map((g) => g.name).join(", ") || "Brasil";
    const interests = cart.filter((c) => c.type === "interest").map((i) => i.name).join(", ") || "nenhum";
    const behaviors = cart.filter((c) => c.type === "behavior").map((b) => b.name).join(", ") || "nenhum";
    const prompt = `Você é especialista em Meta Ads. Estime o alcance mensal de uma campanha com:
- Localização: ${geos}
- Faixa etária: ${ageMin}–${ageMax === 65 ? "65+" : ageMax} anos
- Gênero: ${gender === "all" ? "todos" : gender === "male" ? "homens" : "mulheres"}
- Interesses: ${interests}
- Comportamentos: ${behaviors}
Responda APENAS com JSON: {"lower": <inteiro>, "upper": <inteiro>}
Os números são o alcance potencial em pessoas por mês. Seja realista baseado nos mercados selecionados.`;
    try {
      const response = await fetch(ANTHROPIC_API_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": anthropicApiKey,
          "anthropic-version": "2023-06-01",
          "anthropic-dangerous-direct-browser-access": "true",
        },
        body: JSON.stringify({
          model: "claude-haiku-4-5-20251001",
          max_tokens: 100,
          messages: [{ role: "user", content: prompt }],
        }),
      });
      if (!response.ok) return null;
      const data = await response.json();
      const text = data.content?.[0]?.text ?? "";
      const match = text.match(/\{[\s\S]*\}/);
      if (!match) return null;
      const parsed = JSON.parse(match[0]);
      if (typeof parsed.lower === "number" && typeof parsed.upper === "number") {
        return { lower: parsed.lower, upper: parsed.upper };
      }
    } catch {
      // silent
    }
    return null;
  };

  const handleReachEstimate = async () => {
    if (!accountId) return;
    setReachLoading(true);
    const spec = buildSpec();
    let result: { lower: number; upper: number } | null = null;
    // Try Facebook API first
    try {
      const res = await getReachEstimate(accountId, spec);
      const d = res.data?.[0];
      if (d?.users_lower_bound && d.users_lower_bound > 0) {
        result = { lower: d.users_lower_bound, upper: d.users_upper_bound };
      }
    } catch {
      // silent — fall through to AI
    }
    // Fallback to AI estimation (silent)
    if (!result) {
      result = await estimateReachWithAI(spec);
    }
    if (result) {
      setReachResult(result);
    }
    setReachLoading(false);
  };

  const handleCopySpec = () => {
    navigator.clipboard.writeText(JSON.stringify(buildSpec(), null, 2));
    toast({ title: "Targeting Spec copiado!" });
  };

  const handleSaveTemplate = () => {
    if (!templateName) return;
    saveTemplate.mutate({ name: templateName, description: templateDesc || undefined, targeting_spec: buildSpec() });
    setTemplateName(""); setTemplateDesc(""); setShowSaveDialog(false);
  };

  const handleLoadTemplate = (spec: Record<string, any>) => {
    const newCart: CartItem[] = [];
    if (spec.interests) spec.interests.forEach((i: any) => newCart.push({ type: "interest", id: i.id, name: i.name, audience_size: i.audience_size }));
    if (spec.behaviors) spec.behaviors.forEach((b: any) => newCart.push({ type: "behavior", id: b.id, name: b.name, audience_size: b.audience_size }));
    if (spec.geo_locations) {
      const { countries, regions, cities } = spec.geo_locations;
      if (countries) countries.forEach((c: string) => newCart.push({ type: "geo", id: c, name: c, geoKey: c, geoType: "country", countryCode: c }));
      if (regions) regions.forEach((r: any) => newCart.push({ type: "geo", id: r.key, name: r.key, geoKey: r.key, geoType: "region" }));
      if (cities) cities.forEach((c: any) => newCart.push({ type: "geo", id: c.key, name: c.key, geoKey: c.key, geoType: "city" }));
    }
    if (spec.age_min) setAgeMin(spec.age_min);
    if (spec.age_max) setAgeMax(spec.age_max);
    if (spec.genders) setGender(spec.genders[0] === 1 ? "male" : "female");
    setCart(newCart);
    toast({ title: "Template carregado" });
  };

  const handleLoadBehaviors = async () => {
    if (behaviors.length > 0) return;
    setBehaviorsLoading(true);
    try {
      const res = await searchBehaviors("pt_BR");
      setBehaviors(res.data || []);
    } catch {
      setBehaviors([]);
    } finally {
      setBehaviorsLoading(false);
    }
  };

  const handleLoadBrRegions = async () => {
    if (brRegions.length > 0) return;
    setBrRegionsLoading(true);
    try {
      // Parallel searches covering all first letters of Brazilian state names
      const letters = ["a", "b", "c", "d", "e", "g", "m", "p", "r", "s", "t"];
      const results = await Promise.all(
        letters.map((l) => searchGeolocations(l, ["region"], "BR").catch(() => ({ data: [] })))
      );
      const seen = new Set<string>();
      const allRegions: GeoLocationResult[] = [];
      results.forEach(({ data }) => {
        data.forEach((r) => {
          if (!seen.has(r.key) && r.country_code === "BR") {
            seen.add(r.key);
            allRegions.push(r);
          }
        });
      });
      allRegions.sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
      setBrRegions(allRegions);
    } catch {
      setBrRegions([]);
    } finally {
      setBrRegionsLoading(false);
    }
  };

  const filteredBehaviors = behaviorQuery
    ? behaviors.filter((b) => b.name.toLowerCase().includes(behaviorQuery.toLowerCase()))
    : behaviors;

  const behaviorGroups: Record<string, BehaviorResult[]> = {};
  filteredBehaviors.forEach((b) => {
    const cat = b.path?.[0] || "Outros";
    if (!behaviorGroups[cat]) behaviorGroups[cat] = [];
    behaviorGroups[cat].push(b);
  });

  // Auto-animate refs for list containers
  const [suggestionsRef] = useAutoAnimate<HTMLDivElement>();
  const [geoCartRef] = useAutoAnimate<HTMLDivElement>();
  const [interestCartRef] = useAutoAnimate<HTMLDivElement>();
  const [behaviorCartRef] = useAutoAnimate<HTMLDivElement>();

  const cartInterests = cart.filter((c) => c.type === "interest");
  const cartBehaviors = cart.filter((c) => c.type === "behavior");
  const cartGeos = cart.filter((c) => c.type === "geo");
  const hasDemographics = ageMin !== 18 || ageMax !== 65 || gender !== "all" || devices.length > 0 || publisherPlatforms.length > 0;
  const totalItems = cart.length;
  const isEmpty = totalItems === 0 && !hasDemographics;

  if (!accountId) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-bold tracking-tight">Targeting Explorer</h1>
        <ConnectionBanner />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <motion.div
        className="flex items-start justify-between"
        initial={{ opacity: 0, y: -8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
      >
        <div>
          <h1 className="page-title">Targeting Explorer</h1>
          <p className="page-subtitle">Monte e valide sua segmentação de público</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={handleCopySpec} disabled={isEmpty}>
            <Copy className="mr-1.5 h-3.5 w-3.5" />JSON
          </Button>
          <Button variant="outline" size="sm" onClick={() => setShowSaveDialog(true)} disabled={isEmpty}>
            <Save className="mr-1.5 h-3.5 w-3.5" />Salvar template
          </Button>
        </div>
      </motion.div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* ── Builder ── */}
        <motion.div
          className="lg:col-span-2 space-y-4"
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.05 }}
        >
          <Tabs defaultValue="interests">
            <TabsList className="grid grid-cols-4 w-full">
              <TabsTrigger value="interests" className="gap-1.5 text-xs">
                <Target className="h-3.5 w-3.5 shrink-0" />
                Interesses
                {cartInterests.length > 0 && <Badge variant="default" className="h-4 px-1 text-[10px]">{cartInterests.length}</Badge>}
              </TabsTrigger>
              <TabsTrigger value="geo" className="gap-1.5 text-xs">
                <MapPin className="h-3.5 w-3.5 shrink-0" />
                Localização
                {cartGeos.length > 0 && <Badge variant="default" className="h-4 px-1 text-[10px]">{cartGeos.length}</Badge>}
              </TabsTrigger>
              <TabsTrigger value="behaviors" className="gap-1.5 text-xs">
                <Zap className="h-3.5 w-3.5 shrink-0" />
                Comportamentos
                {cartBehaviors.length > 0 && <Badge variant="default" className="h-4 px-1 text-[10px]">{cartBehaviors.length}</Badge>}
              </TabsTrigger>
              <TabsTrigger value="demographics" className="gap-1.5 text-xs">
                <UserCheck className="h-3.5 w-3.5 shrink-0" />
                Dados
                {hasDemographics && <span className="h-1.5 w-1.5 rounded-full bg-primary shrink-0" />}
              </TabsTrigger>
            </TabsList>

            {/* ── Interesses ── */}
            <TabsContent value="interests" className="space-y-4 mt-4">
              <SearchDropdown
                query={interestQuery}
                setQuery={setInterestQuery}
                placeholder="Buscar interesses (ex: Futebol, Moda, E-commerce...)"
                loading={interestLoading}
                results={interestResults}
                onAdd={(i: InterestResult) => addToCart({ type: "interest", id: i.id, name: i.name, audience_size: i.audience_size })}
                renderRow={(i: InterestResult) => (
                  <span className="flex items-center justify-between flex-1 gap-2 min-w-0">
                    <span className="font-medium truncate">{i.name}</span>
                    <span className="text-xs text-muted-foreground shrink-0">{fmt(i.audience_size)}</span>
                  </span>
                )}
              />

              {(suggestionsLoading || suggestions.length > 0) && (
                <div>
                  <p className="text-xs font-medium text-muted-foreground mb-2 flex items-center gap-1.5">
                    Sugestões relacionadas
                    {suggestionsLoading && <Loader2 className="h-3 w-3 animate-spin" />}
                  </p>
                  <div ref={suggestionsRef} className="flex flex-wrap gap-1.5">
                    {suggestions.slice(0, 12).map((s) => (
                      <Chip
                        key={s.id}
                        active={!!cart.find((c) => c.id === s.id)}
                        onClick={() => addToCart({ type: "interest", id: s.id, name: s.name, audience_size: s.audience_size })}
                        label={<>{s.name} <span className="text-muted-foreground">{fmt(s.audience_size)}</span></>}
                      />
                    ))}
                  </div>
                </div>
              )}

              {cartInterests.length === 0 && !interestQuery && (
                <p className="text-sm text-muted-foreground text-center py-8">
                  Digite para buscar interesses e clique para adicionar
                </p>
              )}
            </TabsContent>

            {/* ── Localização ── */}
            <TabsContent value="geo" className="space-y-4 mt-4">
              <SearchDropdown
                query={geoQuery}
                setQuery={setGeoQuery}
                placeholder="Buscar país, estado ou cidade..."
                loading={geoLoading}
                results={geoResults}
                onAdd={(g: GeoLocationResult) => addToCart({
                  type: "geo",
                  id: g.key,
                  name: g.name,
                  geoKey: g.key,
                  geoType: g.type,
                  countryCode: g.country_code,
                })}
                renderRow={(g: GeoLocationResult) => (
                  <span className="flex items-center justify-between flex-1 gap-2 min-w-0">
                    <span className="font-medium truncate">
                      {g.name}{g.country_name ? ` · ${g.country_name}` : ""}
                    </span>
                    <Badge variant="outline" className="text-[10px] px-1.5 py-0 shrink-0">{g.type}</Badge>
                  </span>
                )}
              />

              <div>
                <p className="text-xs font-medium text-muted-foreground mb-2">Países — adição rápida</p>
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_COUNTRIES.map((g) => (
                    <Chip
                      key={g.id}
                      active={!!cart.find((c) => c.id === g.id && c.type === "geo")}
                      onClick={() => addToCart(g)}
                      label={g.name}
                    />
                  ))}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-2">
                  <p className="text-xs font-medium text-muted-foreground">Estados do Brasil</p>
                  {brRegions.length === 0 && (
                    <Button variant="ghost" size="sm" className="h-6 text-xs px-2" onClick={handleLoadBrRegions} disabled={brRegionsLoading}>
                      {brRegionsLoading ? <Loader2 className="h-3 w-3 animate-spin mr-1" /> : <MapPin className="h-3 w-3 mr-1" />}
                      Carregar
                    </Button>
                  )}
                </div>
                {brRegions.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto">
                    {brRegions.map((g) => (
                      <Chip
                        key={g.key}
                        active={!!cart.find((c) => c.id === g.key && c.type === "geo")}
                        onClick={() => addToCart({ type: "geo", id: g.key, name: g.name, geoKey: g.key, geoType: "region", countryCode: "BR" })}
                        label={g.name}
                      />
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-muted-foreground">Clique em "Carregar" para ver todos os estados</p>
                )}
              </div>
            </TabsContent>

            {/* ── Comportamentos ── */}
            <TabsContent value="behaviors" className="space-y-4 mt-4">
              {behaviors.length === 0 ? (
                <Button onClick={handleLoadBehaviors} disabled={behaviorsLoading} variant="outline" className="w-full">
                  {behaviorsLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Zap className="mr-2 h-4 w-4" />}
                  Carregar comportamentos da API
                </Button>
              ) : (
                <>
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input
                      className="pl-9"
                      placeholder="Filtrar comportamentos..."
                      value={behaviorQuery}
                      onChange={(e) => setBehaviorQuery(e.target.value)}
                    />
                  </div>
                  <div className="border rounded-lg max-h-72 overflow-y-auto">
                    <Accordion type="multiple">
                      {Object.entries(behaviorGroups).map(([category, items]) => (
                        <AccordionItem key={category} value={category} className="border-b last:border-0">
                          <AccordionTrigger className="text-sm py-2.5 px-3 hover:no-underline">
                            <span className="flex items-center gap-2">
                              {category}
                              <Badge variant="secondary" className="text-[10px] h-4 px-1">{items.length}</Badge>
                            </span>
                          </AccordionTrigger>
                          <AccordionContent className="pb-1">
                            {items.map((b) => {
                              const inCart = !!cart.find((c) => c.id === b.id);
                              return (
                                <button
                                  key={b.id}
                                  disabled={inCart}
                                  className={cn(
                                    "w-full text-left text-sm px-3 py-2 flex items-center justify-between transition-colors",
                                    inCart ? "text-primary bg-primary/5" : "hover:bg-muted"
                                  )}
                                  onClick={() => addToCart({ type: "behavior", id: b.id, name: b.name, audience_size: b.audience_size })}
                                >
                                  <span className="truncate">{b.name}</span>
                                  <span className="flex items-center gap-2 text-xs text-muted-foreground shrink-0 ml-2">
                                    {fmt(b.audience_size)}
                                    {inCart ? <CheckCircle className="h-3.5 w-3.5 text-primary" /> : <Plus className="h-3.5 w-3.5" />}
                                  </span>
                                </button>
                              );
                            })}
                          </AccordionContent>
                        </AccordionItem>
                      ))}
                    </Accordion>
                  </div>
                </>
              )}
            </TabsContent>

            {/* ── Demográficos ── */}
            <TabsContent value="demographics" className="space-y-6 mt-4">
              {/* Age — two separate selects, avoids range slider crash */}
              <div className="space-y-3">
                <Label className="text-sm font-medium">Faixa etária</Label>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <p className="text-xs text-muted-foreground">Mínimo</p>
                    <Select value={String(ageMin)} onValueChange={(v) => setAgeMin(Number(v))}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className="max-h-48">
                        {AGES.filter((a) => a <= ageMax).map((a) => (
                          <SelectItem key={a} value={String(a)}>{a} anos</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <p className="text-xs text-muted-foreground">Máximo</p>
                    <Select value={String(ageMax)} onValueChange={(v) => setAgeMax(Number(v))}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className="max-h-48">
                        {AGES.filter((a) => a >= ageMin).map((a) => (
                          <SelectItem key={a} value={String(a)}>{a === 65 ? "65+" : `${a} anos`}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                {/* Age presets */}
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { label: "18–24", min: 18, max: 24 },
                    { label: "25–34", min: 25, max: 34 },
                    { label: "35–44", min: 35, max: 44 },
                    { label: "45–54", min: 45, max: 54 },
                    { label: "25–54", min: 25, max: 54 },
                    { label: "Todos", min: 18, max: 65 },
                  ].map((p) => (
                    <button
                      key={p.label}
                      onClick={() => { setAgeMin(p.min); setAgeMax(p.max); }}
                      className={cn(
                        "text-xs rounded-full border px-2.5 py-0.5 transition-colors",
                        ageMin === p.min && ageMax === p.max
                          ? "border-primary bg-primary/10 text-primary"
                          : "border-border hover:border-primary/50 hover:bg-muted"
                      )}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Gender */}
              <div className="space-y-3">
                <Label className="text-sm font-medium">Gênero</Label>
                <div className="grid grid-cols-3 gap-2">
                  {(["all", "male", "female"] as const).map((g) => (
                    <button
                      key={g}
                      onClick={() => setGender(g)}
                      className={cn(
                        "rounded-lg border p-2.5 text-sm font-medium transition-colors",
                        gender === g
                          ? "border-primary bg-primary/10 text-primary"
                          : "border-border hover:border-primary/30 hover:bg-muted"
                      )}
                    >
                      {g === "all" ? "Todos" : g === "male" ? "Homens" : "Mulheres"}
                    </button>
                  ))}
                </div>
              </div>

              {/* Devices */}
              <div className="space-y-3">
                <Label className="text-sm font-medium">Dispositivos</Label>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { value: "mobile", label: "Mobile", icon: Smartphone },
                    { value: "desktop", label: "Desktop", icon: Monitor },
                  ].map(({ value, label, icon: Icon }) => (
                    <button
                      key={value}
                      onClick={() => toggleDevice(value)}
                      className={cn(
                        "rounded-lg border p-3 flex items-center gap-2 text-sm font-medium transition-colors",
                        devices.includes(value)
                          ? "border-primary bg-primary/10 text-primary"
                          : "border-border hover:border-primary/30 hover:bg-muted"
                      )}
                    >
                      <Icon className="h-4 w-4" />
                      {label}
                      {devices.includes(value) && <CheckCircle className="h-3.5 w-3.5 ml-auto" />}
                    </button>
                  ))}
                </div>
                {devices.length === 0 && (
                  <p className="text-xs text-muted-foreground">Sem filtro — todos os dispositivos</p>
                )}
              </div>

              {/* Platforms */}
              <div className="space-y-3">
                <Label className="text-sm font-medium">Plataformas</Label>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { value: "facebook", label: "Facebook" },
                    { value: "instagram", label: "Instagram" },
                    { value: "audience_network", label: "Audience Network" },
                    { value: "messenger", label: "Messenger" },
                  ].map(({ value, label }) => (
                    <button
                      key={value}
                      onClick={() => togglePlatform(value)}
                      className={cn(
                        "rounded-lg border p-2.5 text-sm font-medium transition-colors text-left",
                        publisherPlatforms.includes(value)
                          ? "border-primary bg-primary/10 text-primary"
                          : "border-border hover:border-primary/30 hover:bg-muted"
                      )}
                    >
                      <span className="flex items-center justify-between">
                        {label}
                        {publisherPlatforms.includes(value) && <CheckCircle className="h-3.5 w-3.5 shrink-0" />}
                      </span>
                    </button>
                  ))}
                </div>
                {publisherPlatforms.length === 0 && (
                  <p className="text-xs text-muted-foreground">Sem filtro — todas as plataformas</p>
                )}

                <AnimatePresence>
                  {/* Facebook positions */}
                  {publisherPlatforms.includes("facebook") && (
                    <motion.div
                      key="fb-positions"
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: "auto" }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: 0.2 }}
                      className="overflow-hidden space-y-1.5"
                    >
                      <p className="text-xs font-medium text-muted-foreground">Posicionamentos Facebook</p>
                      <div className="flex flex-wrap gap-1.5">
                        {[
                          { value: "feed", label: "Feed" },
                          { value: "reels", label: "Reels" },
                          { value: "story", label: "Stories" },
                          { value: "marketplace", label: "Marketplace" },
                          { value: "video_feeds", label: "Vídeos" },
                          { value: "search", label: "Pesquisa" },
                          { value: "right_hand_column", label: "Coluna lateral" },
                        ].map(({ value, label }) => (
                          <Chip
                            key={value}
                            active={facebookPositions.includes(value)}
                            onClick={() => toggleFbPos(value)}
                            label={label}
                          />
                        ))}
                      </div>
                      {facebookPositions.length === 0 && (
                        <p className="text-xs text-muted-foreground">Sem filtro — todos os posicionamentos</p>
                      )}
                    </motion.div>
                  )}

                  {/* Instagram positions */}
                  {publisherPlatforms.includes("instagram") && (
                    <motion.div
                      key="ig-positions"
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: "auto" }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: 0.2 }}
                      className="overflow-hidden space-y-1.5"
                    >
                      <p className="text-xs font-medium text-muted-foreground">Posicionamentos Instagram</p>
                      <div className="flex flex-wrap gap-1.5">
                        {[
                          { value: "stream", label: "Feed" },
                          { value: "reels", label: "Reels" },
                          { value: "story", label: "Stories" },
                          { value: "explore", label: "Explorar" },
                          { value: "shop", label: "Loja" },
                        ].map(({ value, label }) => (
                          <Chip
                            key={value}
                            active={instagramPositions.includes(value)}
                            onClick={() => toggleIgPos(value)}
                            label={label}
                          />
                        ))}
                      </div>
                      {instagramPositions.length === 0 && (
                        <p className="text-xs text-muted-foreground">Sem filtro — todos os posicionamentos</p>
                      )}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </TabsContent>
          </Tabs>

          {/* Templates */}
          {templates && templates.length > 0 && (
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-sm">
                  <FolderOpen className="h-4 w-4" />Templates Salvos
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid gap-2 sm:grid-cols-2">
                  {templates.map((t) => (
                    <div key={t.id} className="flex items-center justify-between border rounded-lg p-2.5 text-sm hover:bg-muted/50 transition-colors">
                      <button className="flex-1 text-left min-w-0 mr-2" onClick={() => { handleLoadTemplate(t.targeting_spec); incrementUsage.mutate(t.id); }}>
                        <p className="font-medium truncate">{t.name}</p>
                        {t.description && <p className="text-xs text-muted-foreground truncate">{t.description}</p>}
                        <p className="text-xs text-muted-foreground">usado {t.usage_count}x</p>
                      </button>
                      <Button variant="ghost" size="icon" className="h-7 w-7 shrink-0" onClick={() => deleteTemplate.mutate(t.id)}>
                        <Trash2 className="h-3 w-3 text-destructive" />
                      </Button>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}
        </motion.div>

        {/* ── Sidebar: Resumo + Ações ── */}
        <motion.div
          className="space-y-4"
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.15 }}
        >
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm flex items-center gap-2">
                <Target className="h-4 w-4" />
                Segmentação montada
                {!isEmpty && (
                  <Badge variant="secondary" className="ml-auto">{totalItems} item{totalItems !== 1 ? "s" : ""}</Badge>
                )}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              {hasDemographics && (
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground mb-1.5">Demográficos</p>
                  <div className="flex flex-wrap gap-1">
                    {(ageMin !== 18 || ageMax !== 65) && (
                      <Badge variant="outline" className="text-xs gap-1">
                        <UserCheck className="h-2.5 w-2.5" />{ageMin}–{ageMax === 65 ? "65+" : ageMax}
                      </Badge>
                    )}
                    {gender !== "all" && <Badge variant="outline" className="text-xs">{gender === "male" ? "Homens" : "Mulheres"}</Badge>}
                    {devices.map((d) => <Badge key={d} variant="outline" className="text-xs capitalize">{d}</Badge>)}
                    {publisherPlatforms.map((p) => <Badge key={p} variant="outline" className="text-xs capitalize">{p === "audience_network" ? "Aud. Network" : p}</Badge>)}
                  </div>
                </div>
              )}

              {cartGeos.length > 0 && (
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground mb-1.5">Localização</p>
                  <div ref={geoCartRef} className="flex flex-wrap gap-1">
                    {cartGeos.map((item) => (
                      <Badge key={`geo-${item.id}`} variant="secondary" className="text-xs gap-1 pr-1">
                        <Globe className="h-2.5 w-2.5 shrink-0" />
                        <span className="truncate max-w-[120px]">{item.name}</span>
                        <button onClick={() => removeFromCart(item.id, "geo")} className="hover:text-destructive ml-0.5 shrink-0">
                          <X className="h-3 w-3" />
                        </button>
                      </Badge>
                    ))}
                  </div>
                </div>
              )}

              {cartInterests.length > 0 && (
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground mb-1.5">Interesses</p>
                  <div ref={interestCartRef} className="flex flex-wrap gap-1">
                    {cartInterests.map((item) => (
                      <Badge key={`int-${item.id}`} variant="secondary" className="text-xs gap-1 pr-1">
                        <Target className="h-2.5 w-2.5 shrink-0" />
                        <span className="truncate max-w-[120px]">{item.name}</span>
                        {item.audience_size != null && <span className="text-muted-foreground">({fmt(item.audience_size)})</span>}
                        <button onClick={() => removeFromCart(item.id, "interest")} className="hover:text-destructive ml-0.5 shrink-0">
                          <X className="h-3 w-3" />
                        </button>
                      </Badge>
                    ))}
                  </div>
                </div>
              )}

              {cartBehaviors.length > 0 && (
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground mb-1.5">Comportamentos</p>
                  <div ref={behaviorCartRef} className="flex flex-wrap gap-1">
                    {cartBehaviors.map((item) => (
                      <Badge key={`beh-${item.id}`} variant="secondary" className="text-xs gap-1 pr-1">
                        <Zap className="h-2.5 w-2.5 shrink-0" />
                        <span className="truncate max-w-[120px]">{item.name}</span>
                        <button onClick={() => removeFromCart(item.id, "behavior")} className="hover:text-destructive ml-0.5 shrink-0">
                          <X className="h-3 w-3" />
                        </button>
                      </Badge>
                    ))}
                  </div>
                </div>
              )}

              {isEmpty && (
                <p className="text-xs text-muted-foreground text-center py-4">Nenhuma segmentação configurada</p>
              )}

              {!isEmpty && (
                <button
                  onClick={() => { setCart([]); setAgeMin(18); setAgeMax(65); setGender("all"); setDevices([]); setPublisherPlatforms([]); setFacebookPositions([]); setInstagramPositions([]); }}
                  className="text-xs text-muted-foreground hover:text-destructive transition-colors mt-1"
                >
                  Limpar tudo
                </button>
              )}
            </CardContent>
          </Card>

          {/* Actions */}
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm flex items-center gap-2">
                <BarChart3 className="h-4 w-4" />Estimativas
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <Button className="w-full" size="sm" onClick={handleReachEstimate} disabled={reachLoading || isEmpty}>
                {reachLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Users className="mr-2 h-4 w-4" />}
                Estimar alcance
              </Button>
              <Button variant="outline" className="w-full" size="sm" onClick={handleValidate} disabled={validating || isEmpty}>
                {validating ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <CheckCircle className="mr-2 h-4 w-4" />}
                Validar targeting
              </Button>

              <AnimatePresence>
                {reachResult && (
                  <motion.div
                    key="reach-result"
                    initial={{ opacity: 0, scale: 0.95, y: 6 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.95 }}
                    transition={{ type: "spring", stiffness: 300, damping: 25 }}
                    className="rounded-lg bg-primary/5 border border-primary/20 p-3 text-center"
                  >
                    <p className="text-xs text-muted-foreground mb-1">Alcance estimado</p>
                    <p className="text-xl font-bold font-mono text-primary tabular-nums">
                      <NumberFlow
                        value={reachResult.lower}
                        format={{ notation: "compact", maximumFractionDigits: 1 }}
                      />
                      {" – "}
                      <NumberFlow
                        value={reachResult.upper}
                        format={{ notation: "compact", maximumFractionDigits: 1 }}
                      />
                    </p>
                    <p className="text-xs text-muted-foreground">pessoas/mês</p>
                  </motion.div>
                )}
              </AnimatePresence>

              <AnimatePresence>
                {validationResult && (
                  <motion.div
                    key="validation"
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.2 }}
                    className={cn(
                      "flex items-start gap-2 text-xs p-3 rounded-lg border",
                      validationResult.valid
                        ? "bg-success/10 text-success border-success/20"
                        : "bg-destructive/10 text-destructive border-destructive/20"
                    )}
                  >
                    {validationResult.valid
                      ? <CheckCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                      : <XCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" />}
                    <span>{validationResult.message}</span>
                  </motion.div>
                )}
              </AnimatePresence>

              {!isEmpty && (
                <details className="group">
                  <summary className="text-xs text-muted-foreground cursor-pointer hover:text-foreground flex items-center gap-1 select-none">
                    <ChevronRight className="h-3 w-3 group-open:rotate-90 transition-transform" />
                    Ver JSON spec
                  </summary>
                  <pre className="mt-2 bg-muted rounded-md p-2 text-[10px] overflow-auto max-h-40 leading-relaxed">
                    {JSON.stringify(buildSpec(), null, 2)}
                  </pre>
                </details>
              )}
            </CardContent>
          </Card>
        </motion.div>
      </div>

      {/* Save Template Dialog */}
      <Dialog open={showSaveDialog} onOpenChange={setShowSaveDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Salvar Template de Targeting</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div className="space-y-1">
              <Label>Nome</Label>
              <Input placeholder="Ex: E-commerce BR 25–45" value={templateName} onChange={(e) => setTemplateName(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label>Descrição (opcional)</Label>
              <Input placeholder="Descrição curta" value={templateDesc} onChange={(e) => setTemplateDesc(e.target.value)} />
            </div>
            <p className="text-xs text-muted-foreground">{totalItems} item(ns) serão salvos.</p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowSaveDialog(false)}>Cancelar</Button>
            <Button onClick={handleSaveTemplate} disabled={!templateName || saveTemplate.isPending}>
              {saveTemplate.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
              Salvar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
