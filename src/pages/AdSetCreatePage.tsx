import { useState, useEffect, useCallback } from "react";
import { useNavigate, Link, useSearchParams } from "react-router-dom";
import { useAuthStore } from "@/store/useAuthStore";
import { useCampaigns } from "@/hooks/useCampaigns";
import { useCreateAdSet } from "@/hooks/useAdSetMutations";
import { useAdSetDetail } from "@/hooks/useAdSetDetail";
import { searchInterests, searchGeolocations, getReachEstimate } from "@/lib/facebook-api/targeting";
import type { InterestResult, GeoLocationResult } from "@/lib/facebook-api/targeting";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "@/components/ui/breadcrumb";
import { ConnectionBanner } from "@/components/ConnectionBanner";
import { CalendarIcon, Loader2, X, Users, Search } from "lucide-react";
import { format } from "date-fns";
import { cn } from "@/lib/utils";
import { PlacementSelector, DEFAULT_PLACEMENTS, type PlacementConfig } from "@/components/PlacementSelector";
import { DaypartingGrid, toAdSchedule } from "@/components/DaypartingGrid";
import { BudgetScheduler, DEFAULT_MULTIPLIERS } from "@/components/BudgetScheduler";
import { AudienceSelector } from "@/components/AudienceSelector";
import { AttributionSelector, parseAttributionWindows } from "@/components/AttributionSelector";
import { useTargetingTemplates, useIncrementTemplateUsage } from "@/hooks/useTargetingTemplates";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { FolderOpen } from "lucide-react";

const OPTIMIZATION_GOALS = [
  { value: "LINK_CLICKS", label: "Cliques no Link" },
  { value: "LANDING_PAGE_VIEWS", label: "Visualizações da LP" },
  { value: "IMPRESSIONS", label: "Impressões" },
  { value: "REACH", label: "Alcance" },
  { value: "OFFSITE_CONVERSIONS", label: "Conversões" },
  { value: "LEAD_GENERATION", label: "Geração de Leads" },
];

const BILLING_EVENTS = [
  { value: "IMPRESSIONS", label: "Impressões" },
  { value: "LINK_CLICKS", label: "Cliques" },
];

const BID_STRATEGIES = [
  { value: "LOWEST_COST_WITHOUT_CAP", label: "Menor Custo" },
  { value: "LOWEST_COST_WITH_BID_CAP", label: "Menor Custo com Limite" },
  { value: "COST_CAP", label: "Limite de Custo" },
  { value: "MINIMUM_ROAS", label: "ROAS Mínimo" },
];

function formatNumber(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(0)}K`;
  return n.toLocaleString("pt-BR");
}

export default function AdSetCreatePage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const duplicateId = searchParams.get("duplicate");
  const { selectedAccount } = useAuthStore();
  const accountId = selectedAccount?.id;
  const createAdSet = useCreateAdSet();
  const { data: sourceAdSet } = useAdSetDetail(duplicateId || undefined);

  const [step, setStep] = useState(1);

  // Step 1
  const [campaignId, setCampaignId] = useState("");
  const { data: campaignsData } = useCampaigns(accountId ?? undefined, {
    fields: ["name", "objective", "effective_status"],
    effective_status: ["ACTIVE", "PAUSED"],
    limit: 100,
  });
  const campaigns = campaignsData?.data || [];
  const selectedCampaign = campaigns.find((c) => c.id === campaignId);

  // Step 2 - Targeting
  const [geoQuery, setGeoQuery] = useState("");
  const [geoResults, setGeoResults] = useState<GeoLocationResult[]>([]);
  const [selectedGeos, setSelectedGeos] = useState<GeoLocationResult[]>([]);
  const [ageRange, setAgeRange] = useState([18, 65]);
  const [gender, setGender] = useState<"all" | "male" | "female">("all");
  const [interestQuery, setInterestQuery] = useState("");
  const [interestResults, setInterestResults] = useState<InterestResult[]>([]);
  const [selectedInterests, setSelectedInterests] = useState<InterestResult[]>([]);
  const [reachEstimate, setReachEstimate] = useState<{ lower: number; upper: number } | null>(null);
  const [reachLoading, setReachLoading] = useState(false);

  // Step 3 - Budget
  const [optimizationGoal, setOptimizationGoal] = useState("LINK_CLICKS");
  const [billingEvent, setBillingEvent] = useState("IMPRESSIONS");
  const [budgetType, setBudgetType] = useState<"daily" | "lifetime">("daily");
  const [budgetValue, setBudgetValue] = useState("");
  const [bidStrategy, setBidStrategy] = useState("");
  const [bidCapValue, setBidCapValue] = useState("");
  const [roasGoal, setRoasGoal] = useState("");

  // Placements
  const [isAutoPlacement, setIsAutoPlacement] = useState(true);
  const [placements, setPlacements] = useState<PlacementConfig>(DEFAULT_PLACEMENTS);

  // Dayparting
  const [daypartingEnabled, setDaypartingEnabled] = useState(false);
  const [daypartingSchedule, setDaypartingSchedule] = useState<boolean[][]>(
    Array.from({ length: 7 }, () => Array(24).fill(false))
  );

  // Negative Targeting
  const [excludedInterests, setExcludedInterests] = useState<InterestResult[]>([]);
  const [excludeInterestQuery, setExcludeInterestQuery] = useState("");
  const [excludeInterestResults, setExcludeInterestResults] = useState<InterestResult[]>([]);

  // Custom Audiences
  const [includeAudiences, setIncludeAudiences] = useState<string[]>([]);
  const [excludeAudiences, setExcludeAudiences] = useState<string[]>([]);

  // Attribution Window
  const [attributionSetting, setAttributionSetting] = useState("7d_click,1d_view");

  // Budget Scheduler
  const [budgetSchedulerEnabled, setBudgetSchedulerEnabled] = useState(false);
  const [budgetMultipliers, setBudgetMultipliers] = useState(DEFAULT_MULTIPLIERS);

  // Frequency Capping
  const [frequencyCapEnabled, setFrequencyCapEnabled] = useState(false);
  const [frequencyCapValue, setFrequencyCapValue] = useState(3);
  const [frequencyCapInterval, setFrequencyCapInterval] = useState(7);

  // Templates
  const [templateUserId, setTemplateUserId] = useState<string>();
  const [showTemplates, setShowTemplates] = useState(false);
  const { data: templates } = useTargetingTemplates(templateUserId);
  const incrementUsage = useIncrementTemplateUsage();

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => { if (data.user) setTemplateUserId(data.user.id); });
  }, []);

  const loadTemplate = (spec: Record<string, any>) => {
    if (spec.geo_locations) {
      const geos: GeoLocationResult[] = [];
      if (spec.geo_locations.countries) {
        for (const c of spec.geo_locations.countries) {
          geos.push({ key: c, name: c, type: "country", country_code: c, country_name: "" });
        }
      }
      if (spec.geo_locations.regions) {
        for (const r of spec.geo_locations.regions) {
          geos.push({ key: r.key, name: r.key, type: "region", country_code: "", country_name: "" });
        }
      }
      if (spec.geo_locations.cities) {
        for (const c of spec.geo_locations.cities) {
          geos.push({ key: c.key, name: c.key, type: "city", country_code: "", country_name: "" });
        }
      }
      setSelectedGeos(geos);
    }
    if (spec.interests) {
      setSelectedInterests(spec.interests.map((i: any) => ({ id: i.id, name: i.name, audience_size: i.audience_size || 0, path: [], topic: "" })));
    }
    if (spec.behaviors) {
      // behaviors aren't directly in state, but interests cover most use cases
    }
    if (spec.custom_audiences) {
      setIncludeAudiences(spec.custom_audiences.map((a: any) => a.id));
    }
    if (spec.excluded_custom_audiences) {
      setExcludeAudiences(spec.excluded_custom_audiences.map((a: any) => a.id));
    }
    if (spec.age_min) setAgeRange([spec.age_min, spec.age_max || 65]);
    if (spec.genders) {
      if (spec.genders.includes(1) && !spec.genders.includes(2)) setGender("male");
      else if (spec.genders.includes(2) && !spec.genders.includes(1)) setGender("female");
    }
    setShowTemplates(false);
  };

  // Step 4 - Schedule
  const [startDate, setStartDate] = useState<Date | undefined>();
  const [endDate, setEndDate] = useState<Date | undefined>();
  const [promotedObject, setPromotedObject] = useState("");

  // Pre-fill from duplicate source
  useEffect(() => {
    if (sourceAdSet && duplicateId) {
      if (sourceAdSet.campaign_id) setCampaignId(sourceAdSet.campaign_id);
      if (sourceAdSet.optimization_goal) setOptimizationGoal(sourceAdSet.optimization_goal);
      if (sourceAdSet.billing_event) setBillingEvent(sourceAdSet.billing_event);
      const budgetType = sourceAdSet.lifetime_budget ? "lifetime" : "daily";
      setBudgetType(budgetType);
      const cents = parseInt(sourceAdSet.daily_budget || sourceAdSet.lifetime_budget || "0", 10);
      if (cents > 0) setBudgetValue((cents / 100).toString());
    }
  }, [sourceAdSet, duplicateId]);

  // Debounced geo search
  useEffect(() => {
    if (!geoQuery || geoQuery.length < 2) { setGeoResults([]); return; }
    const t = setTimeout(async () => {
      try {
        const res = await searchGeolocations(geoQuery);
        setGeoResults(res.data || []);
      } catch { setGeoResults([]); }
    }, 300);
    return () => clearTimeout(t);
  }, [geoQuery]);

  // Debounced interest search
  useEffect(() => {
    if (!interestQuery || interestQuery.length < 2) { setInterestResults([]); return; }
    const t = setTimeout(async () => {
      try {
        const res = await searchInterests(interestQuery);
        setInterestResults(res.data || []);
      } catch { setInterestResults([]); }
    }, 300);
    return () => clearTimeout(t);
  }, [interestQuery]);

  // Debounced excluded interest search
  useEffect(() => {
    if (!excludeInterestQuery || excludeInterestQuery.length < 2) { setExcludeInterestResults([]); return; }
    const t = setTimeout(async () => {
      try {
        const res = await searchInterests(excludeInterestQuery);
        setExcludeInterestResults(res.data || []);
      } catch { setExcludeInterestResults([]); }
    }, 300);
    return () => clearTimeout(t);
  }, [excludeInterestQuery]);

  // Build targeting spec
  const buildTargetingSpec = useCallback(() => {
    const spec: Record<string, any> = {
      age_min: ageRange[0],
      age_max: ageRange[1],
    };
    if (gender === "male") spec.genders = [1];
    else if (gender === "female") spec.genders = [2];

    if (selectedGeos.length > 0) {
      const countries = selectedGeos.filter((g) => g.type === "country").map((g) => g.country_code || g.key);
      const regions = selectedGeos.filter((g) => g.type === "region").map((g) => ({ key: g.key }));
      const cities = selectedGeos.filter((g) => g.type === "city").map((g) => ({ key: g.key }));
      spec.geo_locations = {};
      if (countries.length) spec.geo_locations.countries = countries;
      if (regions.length) spec.geo_locations.regions = regions;
      if (cities.length) spec.geo_locations.cities = cities;
    }

    if (selectedInterests.length > 0) {
      spec.interests = selectedInterests.map((i) => ({ id: i.id, name: i.name }));
    }

    if (includeAudiences.length > 0) {
      spec.custom_audiences = includeAudiences.map((id) => ({ id }));
    }
    if (excludeAudiences.length > 0) {
      spec.excluded_custom_audiences = excludeAudiences.map((id) => ({ id }));
    }

    if (excludedInterests.length > 0) {
      spec.exclusions = {
        interests: excludedInterests.map((i) => ({ id: i.id, name: i.name })),
      };
    }

    if (!isAutoPlacement) {
      if (placements.publisher_platforms.length) spec.publisher_platforms = placements.publisher_platforms;
      if (placements.facebook_positions.length) spec.facebook_positions = placements.facebook_positions;
      if (placements.instagram_positions.length) spec.instagram_positions = placements.instagram_positions;
      if (placements.audience_network_positions.length) spec.audience_network_positions = placements.audience_network_positions;
      if (placements.messenger_positions.length) spec.messenger_positions = placements.messenger_positions;
    }

    return spec;
  }, [ageRange, gender, selectedGeos, selectedInterests, excludedInterests, includeAudiences, excludeAudiences, isAutoPlacement, placements]);

  // Debounced reach estimate
  useEffect(() => {
    if (!accountId) return;
    const spec = buildTargetingSpec();
    if (!spec.geo_locations && !spec.interests?.length) { setReachEstimate(null); return; }
    setReachLoading(true);
    const t = setTimeout(async () => {
      try {
        const res = await getReachEstimate(accountId, spec);
        const d = res.data?.[0];
        if (d) setReachEstimate({ lower: d.users_lower_bound, upper: d.users_upper_bound });
      } catch { setReachEstimate(null); }
      setReachLoading(false);
    }, 500);
    return () => clearTimeout(t);
  }, [accountId, buildTargetingSpec]);

  if (!accountId) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-bold tracking-tight">Novo Ad Set</h1>
        <ConnectionBanner />
      </div>
    );
  }

  const handleCreate = async () => {
    const budgetCents = Math.round(parseFloat(budgetValue) * 100);
    const targeting = buildTargetingSpec();

    const payload: any = {
      name: `${selectedCampaign?.name || "Campaign"} - Ad Set`,
      campaign_id: campaignId,
      optimization_goal: optimizationGoal,
      billing_event: billingEvent,
      targeting,
      ...(budgetType === "daily" ? { daily_budget: budgetCents } : { lifetime_budget: budgetCents }),
    };

    if (bidStrategy) payload.bid_strategy = bidStrategy;
    if ((bidStrategy === "LOWEST_COST_WITH_BID_CAP" || bidStrategy === "COST_CAP") && bidCapValue) {
      payload.bid_amount = Math.round(parseFloat(bidCapValue) * 100);
    }
    if (bidStrategy === "MINIMUM_ROAS" && roasGoal) {
      payload.bid_constraints = { roas_average_floor: parseFloat(roasGoal) };
    }
    if (startDate) payload.start_time = startDate.toISOString();
    if (endDate) payload.end_time = endDate.toISOString();
    if (promotedObject) payload.promoted_object = { page_id: promotedObject };
    if (daypartingEnabled) {
      const schedule = toAdSchedule(daypartingSchedule);
      if (schedule.length > 0) payload.ad_schedule = schedule;
    }

    // Attribution spec
    const windows = parseAttributionWindows(attributionSetting);
    if (windows.length > 0) {
      payload.attribution_spec = windows.map((w) => {
        const [days, type] = w.split("_");
        return { event_type: type.toUpperCase(), window_days: parseInt(days.replace("d", ""), 10) };
      });
    }

    // Frequency capping
    if (frequencyCapEnabled) {
      payload.frequency_control_specs = [{
        event: "IMPRESSIONS",
        interval_days: frequencyCapInterval,
        max_frequency: frequencyCapValue,
      }];
    }

    const result = await createAdSet.mutateAsync({ actId: accountId, data: payload });
    navigate(`/adsets/${result.id}`);
  };

  const canProceedStep1 = !!campaignId;
  const canProceedStep3 = !!optimizationGoal && !!billingEvent && parseFloat(budgetValue) >= 1;
  const canProceedStep4 = budgetType !== "lifetime" || !!endDate;

  return (
    <div className="space-y-6 max-w-3xl">
      <Breadcrumb>
        <BreadcrumbList>
          <BreadcrumbItem><BreadcrumbLink asChild><Link to="/adsets">Ad Sets</Link></BreadcrumbLink></BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem><BreadcrumbPage>Novo Ad Set</BreadcrumbPage></BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>

      <h1 className="text-2xl font-bold tracking-tight">Novo Ad Set</h1>

      {/* Step indicators */}
      <div className="flex gap-2">
        {[1, 2, 3, 4, 5].map((s) => (
          <div key={s} className={cn("h-2 flex-1 rounded-full", s <= step ? "bg-primary" : "bg-muted")} />
        ))}
      </div>

      {/* Step 1: Campaign */}
      {step === 1 && (
        <Card>
          <CardHeader><CardTitle>1. Selecione a Campanha</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label>Campanha</Label>
              <Select value={campaignId} onValueChange={setCampaignId}>
                <SelectTrigger><SelectValue placeholder="Selecione uma campanha" /></SelectTrigger>
                <SelectContent>
                  {campaigns.map((c) => (
                    <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {selectedCampaign && (
              <div className="text-sm text-muted-foreground">
                Objetivo: <span className="font-medium">{selectedCampaign.objective}</span> · Status: <span className="font-medium">{selectedCampaign.effective_status}</span>
              </div>
            )}
            <div className="flex justify-end">
              <Button onClick={() => setStep(2)} disabled={!canProceedStep1}>Próximo</Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Step 2: Targeting */}
      {step === 2 && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>2. Targeting</CardTitle>
            <Button variant="outline" size="sm" onClick={() => setShowTemplates(true)}>
              <FolderOpen className="mr-2 h-4 w-4" />Carregar Template
            </Button>
          </CardHeader>
          <CardContent className="space-y-6">
            {/* Geo */}
            <div className="space-y-2">
              <Label>Localização</Label>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input className="pl-9" placeholder="Buscar país, estado ou cidade..." value={geoQuery} onChange={(e) => setGeoQuery(e.target.value)} />
              </div>
              {geoResults.length > 0 && (
                <div className="border rounded-md max-h-40 overflow-y-auto">
                  {geoResults.map((g) => (
                    <button key={g.key} className="w-full text-left px-3 py-2 hover:bg-muted text-sm" onClick={() => {
                      if (!selectedGeos.find((s) => s.key === g.key)) setSelectedGeos([...selectedGeos, g]);
                      setGeoQuery(""); setGeoResults([]);
                    }}>
                      {g.name}{g.country_name ? ` · ${g.country_name}` : ""} <span className="text-muted-foreground">({g.type})</span>
                    </button>
                  ))}
                </div>
              )}
              <div className="flex flex-wrap gap-2">
                {selectedGeos.map((g) => (
                  <Badge key={g.key} variant="secondary" className="gap-1">
                    {g.name} <X className="h-3 w-3 cursor-pointer" onClick={() => setSelectedGeos(selectedGeos.filter((s) => s.key !== g.key))} />
                  </Badge>
                ))}
              </div>
            </div>

            {/* Age */}
            <div className="space-y-2">
              <Label>Idade: {ageRange[0]} - {ageRange[1] === 65 ? "65+" : ageRange[1]}</Label>
              <Slider min={18} max={65} step={1} value={ageRange} onValueChange={setAgeRange} />
            </div>

            {/* Gender */}
            <div className="space-y-2">
              <Label>Gênero</Label>
              <RadioGroup value={gender} onValueChange={(v) => setGender(v as any)} className="flex gap-4">
                <div className="flex items-center gap-2"><RadioGroupItem value="all" id="g-all" /><Label htmlFor="g-all">Todos</Label></div>
                <div className="flex items-center gap-2"><RadioGroupItem value="male" id="g-m" /><Label htmlFor="g-m">Masculino</Label></div>
                <div className="flex items-center gap-2"><RadioGroupItem value="female" id="g-f" /><Label htmlFor="g-f">Feminino</Label></div>
              </RadioGroup>
            </div>

            {/* Interests */}
            <div className="space-y-2">
              <Label>Interesses</Label>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input className="pl-9" placeholder="Buscar interesses..." value={interestQuery} onChange={(e) => setInterestQuery(e.target.value)} />
              </div>
              {interestResults.length > 0 && (
                <div className="border rounded-md max-h-40 overflow-y-auto">
                  {interestResults.map((i) => (
                    <button key={i.id} className="w-full text-left px-3 py-2 hover:bg-muted text-sm" onClick={() => {
                      if (!selectedInterests.find((s) => s.id === i.id)) setSelectedInterests([...selectedInterests, i]);
                      setInterestQuery(""); setInterestResults([]);
                    }}>
                      {i.name} <span className="text-muted-foreground">({formatNumber(i.audience_size)})</span>
                    </button>
                  ))}
                </div>
              )}
              <div className="flex flex-wrap gap-2">
                {selectedInterests.map((i) => (
                  <Badge key={i.id} variant="secondary" className="gap-1">
                    {i.name} ({formatNumber(i.audience_size)}) <X className="h-3 w-3 cursor-pointer" onClick={() => setSelectedInterests(selectedInterests.filter((s) => s.id !== i.id))} />
                  </Badge>
                ))}
              </div>
            </div>

            {/* Excluded Interests (Negative Targeting) */}
            <div className="space-y-2">
              <Label>Excluir Interesses</Label>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input className="pl-9" placeholder="Buscar interesses para excluir..." value={excludeInterestQuery} onChange={(e) => setExcludeInterestQuery(e.target.value)} />
              </div>
              {excludeInterestResults.length > 0 && (
                <div className="border rounded-md max-h-40 overflow-y-auto">
                  {excludeInterestResults.map((i) => (
                    <button key={i.id} className="w-full text-left px-3 py-2 hover:bg-muted text-sm" onClick={() => {
                      if (!excludedInterests.find((s) => s.id === i.id)) setExcludedInterests([...excludedInterests, i]);
                      setExcludeInterestQuery(""); setExcludeInterestResults([]);
                    }}>
                      {i.name} <span className="text-muted-foreground">({formatNumber(i.audience_size)})</span>
                    </button>
                  ))}
                </div>
              )}
              <div className="flex flex-wrap gap-2">
                {excludedInterests.map((i) => (
                  <Badge key={i.id} variant="destructive" className="gap-1">
                    {i.name} ({formatNumber(i.audience_size)}) <X className="h-3 w-3 cursor-pointer" onClick={() => setExcludedInterests(excludedInterests.filter((s) => s.id !== i.id))} />
                  </Badge>
                ))}
              </div>
            </div>

            {/* Custom Audiences */}
            <AudienceSelector
              accountId={accountId}
              selectedInclude={includeAudiences}
              selectedExclude={excludeAudiences}
              onIncludeChange={setIncludeAudiences}
              onExcludeChange={setExcludeAudiences}
            />

            {/* Placements */}
            <PlacementSelector
              isAutomatic={isAutoPlacement}
              onAutomaticChange={setIsAutoPlacement}
              placements={placements}
              onPlacementsChange={setPlacements}
            />

            {/* Reach estimate */}
            <div className="rounded-lg border p-4 flex items-center gap-3">
              <Users className="h-5 w-5 text-muted-foreground" />
              {reachLoading ? (
                <span className="text-sm text-muted-foreground">Calculando alcance...</span>
              ) : reachEstimate ? (
                <span className="text-sm">Alcance estimado: <strong>{formatNumber(reachEstimate.lower)} - {formatNumber(reachEstimate.upper)}</strong> pessoas</span>
              ) : (
                <span className="text-sm text-muted-foreground">Adicione localização ou interesses para ver a estimativa</span>
              )}
            </div>

            {selectedGeos.length === 0 && (
              <Alert variant="destructive">
                <AlertDescription>Selecione pelo menos uma localização. O Facebook requer geolocalização para segmentação.</AlertDescription>
              </Alert>
            )}

            <div className="flex justify-between">
              <Button variant="outline" onClick={() => setStep(1)}>Voltar</Button>
              <Button onClick={() => setStep(3)} disabled={selectedGeos.length === 0}>Próximo</Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Step 3: Budget */}
      {step === 3 && (
        <Card>
          <CardHeader><CardTitle>3. Orçamento</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label>Meta de Otimização</Label>
              <Select value={optimizationGoal} onValueChange={setOptimizationGoal}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {OPTIMIZATION_GOALS.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Evento de Cobrança</Label>
              <Select value={billingEvent} onValueChange={setBillingEvent}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {BILLING_EVENTS.map((b) => <SelectItem key={b.value} value={b.value}>{b.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Tipo de Orçamento</Label>
              <RadioGroup value={budgetType} onValueChange={(v) => setBudgetType(v as any)} className="flex gap-4">
                <div className="flex items-center gap-2"><RadioGroupItem value="daily" id="bd" /><Label htmlFor="bd">Diário</Label></div>
                <div className="flex items-center gap-2"><RadioGroupItem value="lifetime" id="bl" /><Label htmlFor="bl">Vitalício</Label></div>
              </RadioGroup>
            </div>
            <div className="space-y-2">
              <Label>Valor (R$)</Label>
              <Input type="number" min="1" step="0.01" placeholder="50.00" value={budgetValue} onChange={(e) => setBudgetValue(e.target.value)} />
              <p className="text-xs text-muted-foreground">Mínimo R$ 1,00</p>
            </div>
            <div className="space-y-2">
              <Label>Estratégia de Lance (opcional)</Label>
              <Select value={bidStrategy} onValueChange={(v) => { setBidStrategy(v); setBidCapValue(""); setRoasGoal(""); }}>
                <SelectTrigger><SelectValue placeholder="Automático" /></SelectTrigger>
                <SelectContent>
                  {BID_STRATEGIES.map((b) => <SelectItem key={b.value} value={b.value}>{b.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            {bidStrategy === "LOWEST_COST_WITH_BID_CAP" && (
              <div className="space-y-2">
                <Label>Limite de Lance (R$)</Label>
                <Input type="number" min="0.01" step="0.01" placeholder="5.00" value={bidCapValue} onChange={(e) => setBidCapValue(e.target.value)} />
                <p className="text-xs text-muted-foreground">Valor máximo por evento de otimização</p>
              </div>
            )}
            {bidStrategy === "COST_CAP" && (
              <div className="space-y-2">
                <Label>Limite de Custo (R$)</Label>
                <Input type="number" min="0.01" step="0.01" placeholder="10.00" value={bidCapValue} onChange={(e) => setBidCapValue(e.target.value)} />
                <p className="text-xs text-muted-foreground">Custo médio máximo por conversão</p>
              </div>
            )}
            {bidStrategy === "MINIMUM_ROAS" && (
              <div className="space-y-2">
                <Label>ROAS Mínimo</Label>
                <Input type="number" min="0.01" step="0.01" placeholder="2.00" value={roasGoal} onChange={(e) => setRoasGoal(e.target.value)} />
                <p className="text-xs text-muted-foreground">Retorno mínimo sobre gasto (ex: 2.0 = R$2 receita por R$1 gasto)</p>
              </div>
            )}

            {/* Attribution Window */}
            <div className="space-y-2">
              <Label>Janela de Atribuição</Label>
              <AttributionSelector value={attributionSetting} onChange={setAttributionSetting} />
              <p className="text-xs text-muted-foreground">Define como conversões são atribuídas aos anúncios</p>
            </div>

            {/* Frequency Capping */}
            <div className="space-y-3">
              <div className="flex items-center gap-3">
                <Switch checked={frequencyCapEnabled} onCheckedChange={setFrequencyCapEnabled} />
                <Label>Limite de Frequência</Label>
              </div>
              {frequencyCapEnabled && (
                <div className="flex items-center gap-2 pl-1">
                  <span className="text-sm">Máximo</span>
                  <Input
                    type="number"
                    min={1}
                    max={20}
                    className="w-20"
                    value={frequencyCapValue}
                    onChange={(e) => setFrequencyCapValue(parseInt(e.target.value, 10) || 1)}
                  />
                  <span className="text-sm">impressões a cada</span>
                  <Input
                    type="number"
                    min={1}
                    max={30}
                    className="w-20"
                    value={frequencyCapInterval}
                    onChange={(e) => setFrequencyCapInterval(parseInt(e.target.value, 10) || 1)}
                  />
                  <span className="text-sm">dias</span>
                </div>
              )}
            </div>

            {/* Budget Scheduler */}
            <BudgetScheduler
              enabled={budgetSchedulerEnabled}
              onEnabledChange={setBudgetSchedulerEnabled}
              multipliers={budgetMultipliers}
              onMultipliersChange={setBudgetMultipliers}
            />

            <div className="flex justify-between">
              <Button variant="outline" onClick={() => setStep(2)}>Voltar</Button>
              <Button onClick={() => setStep(4)} disabled={!canProceedStep3}>Próximo</Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Step 4: Schedule */}
      {step === 4 && (
        <Card>
          <CardHeader><CardTitle>4. Agenda</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label>Data de Início (opcional)</Label>
              <Popover>
                <PopoverTrigger asChild>
                  <Button variant="outline" className={cn("w-full justify-start text-left font-normal", !startDate && "text-muted-foreground")}>
                    <CalendarIcon className="mr-2 h-4 w-4" />
                    {startDate ? format(startDate, "dd/MM/yyyy") : "Imediatamente"}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0"><Calendar mode="single" selected={startDate} onSelect={setStartDate} className="p-3 pointer-events-auto" /></PopoverContent>
              </Popover>
            </div>
            <div className="space-y-2">
              <Label>Data de Fim {budgetType === "lifetime" ? "(obrigatório)" : "(opcional)"}</Label>
              <Popover>
                <PopoverTrigger asChild>
                  <Button variant="outline" className={cn("w-full justify-start text-left font-normal", !endDate && "text-muted-foreground")}>
                    <CalendarIcon className="mr-2 h-4 w-4" />
                    {endDate ? format(endDate, "dd/MM/yyyy") : "Sem data de fim"}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0"><Calendar mode="single" selected={endDate} onSelect={setEndDate} className="p-3 pointer-events-auto" /></PopoverContent>
              </Popover>
            </div>
            <div className="space-y-2">
              <Label>Page ID (opcional)</Label>
              <Input placeholder="ID da página do Facebook" value={promotedObject} onChange={(e) => setPromotedObject(e.target.value)} />
            </div>

            {/* Dayparting */}
            <div className="space-y-3">
              <div className="flex items-center gap-3">
                <Switch checked={daypartingEnabled} onCheckedChange={setDaypartingEnabled} />
                <Label>Dayparting (Agendamento por Horário)</Label>
              </div>
              {daypartingEnabled && (
                <DaypartingGrid schedule={daypartingSchedule} onChange={setDaypartingSchedule} />
              )}
            </div>

            <div className="flex justify-between">
              <Button variant="outline" onClick={() => setStep(3)}>Voltar</Button>
              <Button onClick={() => setStep(5)} disabled={!canProceedStep4}>Próximo</Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Step 5: Review */}
      {step === 5 && (
        <Card>
          <CardHeader><CardTitle>5. Revisão</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-3 text-sm">
              <div><span className="text-muted-foreground">Campanha:</span> <strong>{selectedCampaign?.name}</strong> ({selectedCampaign?.objective})</div>
              <div><span className="text-muted-foreground">Localização:</span> {selectedGeos.map((g) => g.name).join(", ") || "Broad"}</div>
              <div><span className="text-muted-foreground">Idade:</span> {ageRange[0]} - {ageRange[1] === 65 ? "65+" : ageRange[1]}</div>
              <div><span className="text-muted-foreground">Gênero:</span> {gender === "all" ? "Todos" : gender === "male" ? "Masculino" : "Feminino"}</div>
              <div><span className="text-muted-foreground">Interesses:</span> {selectedInterests.map((i) => i.name).join(", ") || "Nenhum"}</div>
              <div><span className="text-muted-foreground">Otimização:</span> {OPTIMIZATION_GOALS.find((o) => o.value === optimizationGoal)?.label}</div>
              <div><span className="text-muted-foreground">Orçamento:</span> R$ {budgetValue} ({budgetType === "daily" ? "diário" : "vitalício"})</div>
              {bidStrategy && <div><span className="text-muted-foreground">Lance:</span> {BID_STRATEGIES.find((b) => b.value === bidStrategy)?.label}{bidCapValue ? ` — R$ ${bidCapValue}` : ""}{roasGoal ? ` — ${roasGoal}x` : ""}</div>}
              <div><span className="text-muted-foreground">Atribuição:</span> {attributionSetting}</div>
              {frequencyCapEnabled && <div><span className="text-muted-foreground">Freq. Cap:</span> {frequencyCapValue} impressões / {frequencyCapInterval} dias</div>}
              {budgetSchedulerEnabled && <div><span className="text-muted-foreground">Budget Scheduler:</span> Ativado — multiplicadores por dia</div>}
              {excludedInterests.length > 0 && <div><span className="text-muted-foreground">Interesses excluídos:</span> {excludedInterests.map((i) => i.name).join(", ")}</div>}
              {includeAudiences.length > 0 && <div><span className="text-muted-foreground">Públicos incluídos:</span> {includeAudiences.length} público(s)</div>}
              {excludeAudiences.length > 0 && <div><span className="text-muted-foreground">Públicos excluídos:</span> {excludeAudiences.length} público(s)</div>}
              {startDate && <div><span className="text-muted-foreground">Início:</span> {format(startDate, "dd/MM/yyyy")}</div>}
              {endDate && <div><span className="text-muted-foreground">Fim:</span> {format(endDate, "dd/MM/yyyy")}</div>}
            </div>
            <Alert>
              <AlertDescription>O Ad Set será criado com status <strong>PAUSADO</strong> por segurança.</AlertDescription>
            </Alert>
            <div className="flex justify-between">
              <Button variant="outline" onClick={() => setStep(4)}>Voltar</Button>
              <Button onClick={handleCreate} disabled={createAdSet.isPending}>
                {createAdSet.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Criar Ad Set
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Template Picker Dialog */}
      <Dialog open={showTemplates} onOpenChange={setShowTemplates}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Carregar Template de Targeting</DialogTitle>
          </DialogHeader>
          <div className="space-y-2 max-h-64 overflow-y-auto">
            {templates && templates.length > 0 ? templates.map((t) => (
              <button
                key={t.id}
                className="w-full text-left border rounded-md p-3 hover:bg-muted text-sm"
                onClick={() => { loadTemplate(t.targeting_spec); incrementUsage.mutate(t.id); }}
              >
                <div className="font-medium">{t.name}</div>
                {t.description && <div className="text-xs text-muted-foreground">{t.description}</div>}
                <div className="text-xs text-muted-foreground mt-1">Usado {t.usage_count}x</div>
              </button>
            )) : (
              <p className="text-center text-muted-foreground py-4 text-sm">
                Nenhum template salvo. Use o Targeting Explorer para salvar templates.
              </p>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
