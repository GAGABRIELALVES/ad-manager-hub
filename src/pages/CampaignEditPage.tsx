import { useState, useEffect } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { useCampaignDetail } from "@/hooks/useCampaignDetail";
import { useUpdateCampaign } from "@/hooks/useCampaignMutations";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "@/components/ui/breadcrumb";
import { Skeleton } from "@/components/ui/skeleton";
import { Loader2, Save } from "lucide-react";

const BID_STRATEGIES = [
  { value: "LOWEST_COST_WITHOUT_CAP", label: "Menor Custo" },
  { value: "LOWEST_COST_WITH_BID_CAP", label: "Menor Custo com Limite" },
  { value: "COST_CAP", label: "Limite de Custo" },
];

export default function CampaignEditPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { data: campaign, isLoading } = useCampaignDetail(id);
  const updateMutation = useUpdateCampaign();

  const [name, setName] = useState("");
  const [isActive, setIsActive] = useState(false);
  const [dailyBudget, setDailyBudget] = useState("");
  const [lifetimeBudget, setLifetimeBudget] = useState("");
  const [bidStrategy, setBidStrategy] = useState("");
  const [spendCap, setSpendCap] = useState("");
  const [stopTime, setStopTime] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!campaign) return;
    setName(campaign.name || "");
    setIsActive(campaign.effective_status === "ACTIVE");
    setDailyBudget(campaign.daily_budget ? (parseInt(campaign.daily_budget, 10) / 100).toString() : "");
    setLifetimeBudget(campaign.lifetime_budget ? (parseInt(campaign.lifetime_budget, 10) / 100).toString() : "");
    setBidStrategy(campaign.bid_strategy || "");
    setSpendCap(campaign.spend_cap ? (parseInt(campaign.spend_cap, 10) / 100).toString() : "");
    setStopTime(campaign.stop_time ? campaign.stop_time.slice(0, 16) : "");
  }, [campaign]);

  if (isLoading) return <div className="flex items-center justify-center h-64"><Skeleton className="h-8 w-64" /></div>;
  if (!campaign) return <p className="text-center text-muted-foreground py-12">Campanha não encontrada.</p>;

  const handleSave = () => {
    if (!name.trim()) { setError("Nome é obrigatório."); return; }
    setError(null);

    const data: Record<string, any> = { name: name.trim(), status: isActive ? "ACTIVE" : "PAUSED" };
    if (dailyBudget) data.daily_budget = Math.round(parseFloat(dailyBudget) * 100);
    if (lifetimeBudget) data.lifetime_budget = Math.round(parseFloat(lifetimeBudget) * 100);
    if (bidStrategy) data.bid_strategy = bidStrategy;
    if (spendCap) data.spend_cap = Math.round(parseFloat(spendCap) * 100);
    if (stopTime) data.stop_time = new Date(stopTime).toISOString();

    updateMutation.mutate(
      { campaignId: id!, data },
      { onSuccess: () => navigate(`/campaigns/${id}`) }
    );
  };

  return (
    <div className="space-y-6 max-w-2xl mx-auto">
      <Breadcrumb>
        <BreadcrumbList>
          <BreadcrumbItem><BreadcrumbLink asChild><Link to="/dashboard">Dashboard</Link></BreadcrumbLink></BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem><BreadcrumbLink asChild><Link to="/campaigns">Campanhas</Link></BreadcrumbLink></BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem><BreadcrumbLink asChild><Link to={`/campaigns/${id}`}>{campaign.name}</Link></BreadcrumbLink></BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem><BreadcrumbPage>Editar</BreadcrumbPage></BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>

      <h1 className="text-2xl font-bold tracking-tight">Editar Campanha</h1>

      {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}

      <Card>
        <CardHeader><CardTitle>Configurações</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="name">Nome</Label>
            <Input id="name" value={name} onChange={(e) => setName(e.target.value)} maxLength={100} />
          </div>

          <div className="flex items-center justify-between">
            <Label htmlFor="status">Status (Ativa)</Label>
            <Switch id="status" checked={isActive} onCheckedChange={setIsActive} />
          </div>

          {campaign.daily_budget && (
            <div className="space-y-2">
              <Label htmlFor="daily">Orçamento diário (R$)</Label>
              <Input id="daily" type="number" min="1" step="0.01" value={dailyBudget} onChange={(e) => setDailyBudget(e.target.value)} />
            </div>
          )}

          {campaign.lifetime_budget && (
            <>
              <div className="space-y-2">
                <Label htmlFor="lifetime">Orçamento vitalício (R$)</Label>
                <Input id="lifetime" type="number" min="1" step="0.01" value={lifetimeBudget} onChange={(e) => setLifetimeBudget(e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="stop">Data de fim</Label>
                <Input id="stop" type="datetime-local" value={stopTime} onChange={(e) => setStopTime(e.target.value)} />
              </div>
            </>
          )}

          <div className="space-y-2">
            <Label>Estratégia de lance</Label>
            <Select value={bidStrategy} onValueChange={setBidStrategy}>
              <SelectTrigger><SelectValue placeholder="Automática (padrão)" /></SelectTrigger>
              <SelectContent>
                {BID_STRATEGIES.map((b) => <SelectItem key={b.value} value={b.value}>{b.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label htmlFor="cap">Spend cap (R$, opcional)</Label>
            <Input id="cap" type="number" min="1" step="0.01" value={spendCap} onChange={(e) => setSpendCap(e.target.value)} placeholder="Sem limite" />
          </div>
        </CardContent>
      </Card>

      <div className="flex justify-between">
        <Button variant="outline" onClick={() => navigate(`/campaigns/${id}`)}>Cancelar</Button>
        <Button onClick={handleSave} disabled={updateMutation.isPending}>
          {updateMutation.isPending ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Salvando...</> : <><Save className="mr-2 h-4 w-4" /> Salvar Alterações</>}
        </Button>
      </div>
    </div>
  );
}
