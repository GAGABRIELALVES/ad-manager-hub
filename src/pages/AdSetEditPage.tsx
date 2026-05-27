import { useState, useEffect } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { useAdSetDetail } from "@/hooks/useAdSetDetail";
import { useUpdateAdSet } from "@/hooks/useAdSetMutations";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "@/components/ui/breadcrumb";
import { CalendarIcon, Loader2 } from "lucide-react";
import { format } from "date-fns";
import { cn } from "@/lib/utils";
import { PlacementSelector, DEFAULT_PLACEMENTS, type PlacementConfig } from "@/components/PlacementSelector";
import { DaypartingGrid, toAdSchedule, fromAdSchedule } from "@/components/DaypartingGrid";

const OPTIMIZATION_GOALS = [
  { value: "LINK_CLICKS", label: "Cliques no Link" },
  { value: "LANDING_PAGE_VIEWS", label: "Visualizações da LP" },
  { value: "IMPRESSIONS", label: "Impressões" },
  { value: "REACH", label: "Alcance" },
  { value: "OFFSITE_CONVERSIONS", label: "Conversões" },
  { value: "LEAD_GENERATION", label: "Geração de Leads" },
];

const BID_STRATEGIES = [
  { value: "LOWEST_COST_WITHOUT_CAP", label: "Menor Custo" },
  { value: "LOWEST_COST_WITH_BID_CAP", label: "Menor Custo com Limite" },
  { value: "COST_CAP", label: "Limite de Custo" },
  { value: "MINIMUM_ROAS", label: "ROAS Mínimo" },
];

export default function AdSetEditPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { data: adset, isLoading } = useAdSetDetail(id);
  const updateAdSet = useUpdateAdSet();

  const [name, setName] = useState("");
  const [isActive, setIsActive] = useState(false);
  const [optimizationGoal, setOptimizationGoal] = useState("");
  const [bidStrategy, setBidStrategy] = useState("");
  const [budgetType, setBudgetType] = useState<"daily" | "lifetime">("daily");
  const [budgetValue, setBudgetValue] = useState("");
  const [startDate, setStartDate] = useState<Date | undefined>();
  const [endDate, setEndDate] = useState<Date | undefined>();
  const [bidCapValue, setBidCapValue] = useState("");
  const [roasGoal, setRoasGoal] = useState("");
  const [isAutoPlacement, setIsAutoPlacement] = useState(true);
  const [placements, setPlacements] = useState<PlacementConfig>(DEFAULT_PLACEMENTS);
  const [daypartingEnabled, setDaypartingEnabled] = useState(false);
  const [daypartingSchedule, setDaypartingSchedule] = useState<boolean[][]>(
    Array.from({ length: 7 }, () => Array(24).fill(false))
  );

  useEffect(() => {
    if (adset) {
      setName(adset.name || "");
      setIsActive(adset.effective_status === "ACTIVE");
      setOptimizationGoal(adset.optimization_goal || "LINK_CLICKS");
      setBidStrategy(adset.bid_strategy || "");
      setBudgetType(adset.lifetime_budget ? "lifetime" : "daily");
      const cents = parseInt(adset.daily_budget || adset.lifetime_budget || "0", 10);
      setBudgetValue((cents / 100).toString());
      if (adset.bid_amount) setBidCapValue((parseInt(adset.bid_amount, 10) / 100).toString());
      if (adset.start_time) setStartDate(new Date(adset.start_time));
      if (adset.end_time) setEndDate(new Date(adset.end_time));
      // Load placements
      const t = adset.targeting;
      if (t?.publisher_platforms) {
        setIsAutoPlacement(false);
      }
      // Load dayparting
      if (t?.ad_schedule && t.ad_schedule.length > 0) {
        setDaypartingEnabled(true);
        setDaypartingSchedule(fromAdSchedule(t.ad_schedule));
      }
    }
  }, [adset]);

  if (isLoading) return <div className="flex items-center justify-center h-64"><Loader2 className="h-8 w-8 animate-spin text-muted-foreground" /></div>;
  if (!adset) return <p className="text-center text-muted-foreground py-12">Ad Set não encontrado.</p>;

  const handleSave = async () => {
    const budgetCents = Math.round(parseFloat(budgetValue) * 100);
    const data: any = {
      name,
      status: isActive ? "ACTIVE" : "PAUSED",
      optimization_goal: optimizationGoal,
      ...(budgetType === "daily" ? { daily_budget: budgetCents } : { lifetime_budget: budgetCents }),
    };
    if (bidStrategy) data.bid_strategy = bidStrategy;
    if ((bidStrategy === "LOWEST_COST_WITH_BID_CAP" || bidStrategy === "COST_CAP") && bidCapValue) {
      data.bid_amount = Math.round(parseFloat(bidCapValue) * 100);
    }
    if (bidStrategy === "MINIMUM_ROAS" && roasGoal) {
      data.bid_constraints = { roas_average_floor: parseFloat(roasGoal) };
    }
    if (startDate) data.start_time = startDate.toISOString();
    if (endDate) data.end_time = endDate.toISOString();
    if (daypartingEnabled) {
      const schedule = toAdSchedule(daypartingSchedule);
      if (schedule.length > 0) data.ad_schedule = schedule;
    }

    await updateAdSet.mutateAsync({ adsetId: id!, data });
    navigate(`/adsets/${id}`);
  };

  return (
    <div className="space-y-6 max-w-2xl">
      <Breadcrumb>
        <BreadcrumbList>
          <BreadcrumbItem><BreadcrumbLink asChild><Link to="/adsets">Ad Sets</Link></BreadcrumbLink></BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem><BreadcrumbLink asChild><Link to={`/adsets/${id}`}>{adset.name}</Link></BreadcrumbLink></BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem><BreadcrumbPage>Editar</BreadcrumbPage></BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>

      <h1 className="text-2xl font-bold tracking-tight">Editar Ad Set</h1>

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
            <Label>Estratégia de Lance</Label>
            <Select value={bidStrategy} onValueChange={(v) => { setBidStrategy(v); setBidCapValue(""); setRoasGoal(""); }}>
              <SelectTrigger><SelectValue placeholder="Automático" /></SelectTrigger>
              <SelectContent>
                {BID_STRATEGIES.map((b) => <SelectItem key={b.value} value={b.value}>{b.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          {(bidStrategy === "LOWEST_COST_WITH_BID_CAP" || bidStrategy === "COST_CAP") && (
            <div className="space-y-2">
              <Label>{bidStrategy === "COST_CAP" ? "Limite de Custo (R$)" : "Limite de Lance (R$)"}</Label>
              <Input type="number" min="0.01" step="0.01" placeholder="5.00" value={bidCapValue} onChange={(e) => setBidCapValue(e.target.value)} />
            </div>
          )}
          {bidStrategy === "MINIMUM_ROAS" && (
            <div className="space-y-2">
              <Label>ROAS Mínimo</Label>
              <Input type="number" min="0.01" step="0.01" placeholder="2.00" value={roasGoal} onChange={(e) => setRoasGoal(e.target.value)} />
            </div>
          )}
          <div className="space-y-2">
            <Label>Tipo de Orçamento</Label>
            <RadioGroup value={budgetType} onValueChange={(v) => setBudgetType(v as any)} className="flex gap-4">
              <div className="flex items-center gap-2"><RadioGroupItem value="daily" id="ebd" /><Label htmlFor="ebd">Diário</Label></div>
              <div className="flex items-center gap-2"><RadioGroupItem value="lifetime" id="ebl" /><Label htmlFor="ebl">Vitalício</Label></div>
            </RadioGroup>
          </div>
          <div className="space-y-2">
            <Label>Valor (R$)</Label>
            <Input type="number" min="1" step="0.01" value={budgetValue} onChange={(e) => setBudgetValue(e.target.value)} />
          </div>
          {/* Placements */}
          <PlacementSelector
            isAutomatic={isAutoPlacement}
            onAutomaticChange={setIsAutoPlacement}
            placements={placements}
            onPlacementsChange={setPlacements}
          />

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

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Data de Início</Label>
              <Popover>
                <PopoverTrigger asChild>
                  <Button variant="outline" className={cn("w-full justify-start text-left font-normal", !startDate && "text-muted-foreground")}>
                    <CalendarIcon className="mr-2 h-4 w-4" />
                    {startDate ? format(startDate, "dd/MM/yyyy") : "—"}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0"><Calendar mode="single" selected={startDate} onSelect={setStartDate} className="p-3 pointer-events-auto" /></PopoverContent>
              </Popover>
            </div>
            <div className="space-y-2">
              <Label>Data de Fim</Label>
              <Popover>
                <PopoverTrigger asChild>
                  <Button variant="outline" className={cn("w-full justify-start text-left font-normal", !endDate && "text-muted-foreground")}>
                    <CalendarIcon className="mr-2 h-4 w-4" />
                    {endDate ? format(endDate, "dd/MM/yyyy") : "—"}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0"><Calendar mode="single" selected={endDate} onSelect={setEndDate} className="p-3 pointer-events-auto" /></PopoverContent>
              </Popover>
            </div>
          </div>
          <div className="flex justify-end gap-3 pt-4">
            <Button variant="outline" onClick={() => navigate(`/adsets/${id}`)}>Cancelar</Button>
            <Button onClick={handleSave} disabled={updateAdSet.isPending}>
              {updateAdSet.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Salvar Alterações
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
