import { useState, useEffect } from "react";
import { useNavigate, Link, useSearchParams } from "react-router-dom";
import { useAuthStore } from "@/store/useAuthStore";
import { useAdSets } from "@/hooks/useAdSets";
import { useCreateAd } from "@/hooks/useAdMutations";
import { useCreateAdCreative } from "@/hooks/useAdMutations";
import { useAdDetail } from "@/hooks/useAdDetail";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "@/components/ui/breadcrumb";
import { ConnectionBanner } from "@/components/ConnectionBanner";
import { CreativePicker } from "@/components/CreativePicker";
import { UTMBuilder } from "@/components/UTMBuilder";
import { DynamicCreativeForm, EMPTY_ASSETS, type DynamicCreativeAssets } from "@/components/DynamicCreativeForm";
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

export default function AdCreatePage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const duplicateId = searchParams.get("duplicate");
  const { selectedAccount } = useAuthStore();
  const accountId = selectedAccount?.id;
  const createAd = useCreateAd();
  const createCreative = useCreateAdCreative();
  const { data: sourceAd } = useAdDetail(duplicateId || undefined);

  const [step, setStep] = useState(1);

  // Step 1
  const [adsetId, setAdsetId] = useState("");
  const { data: adsetsData } = useAdSets(accountId ?? undefined, {
    fields: ["name", "campaign_id", "effective_status"],
    effective_status: ["ACTIVE", "PAUSED"],
    limit: 100,
  });
  const adsets = adsetsData?.data || [];
  const selectedAdset = adsets.find((a) => a.id === adsetId);

  // Step 2 - Creative
  const [creativeMode, setCreativeMode] = useState<"existing" | "new">("new");
  const [existingCreativeId, setExistingCreativeId] = useState("");
  const [creativeName, setCreativeName] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [linkUrl, setLinkUrl] = useState("");
  const [primaryText, setPrimaryText] = useState("");
  const [headline, setHeadline] = useState("");
  const [description, setDescription] = useState("");
  const [cta, setCta] = useState("LEARN_MORE");
  const [urlTags, setUrlTags] = useState("");
  const [adFormat, setAdFormat] = useState<"image" | "video" | "carousel">("image");
  const [videoId, setVideoId] = useState("");
  const [thumbnailUrl, setThumbnailUrl] = useState("");
  const [carouselCards, setCarouselCards] = useState<Array<{ image_url: string; link_url: string; headline: string; description: string }>>([
    { image_url: "", link_url: "", headline: "", description: "" },
    { image_url: "", link_url: "", headline: "", description: "" },
  ]);
  const [dcoEnabled, setDcoEnabled] = useState(false);
  const [dcoAssets, setDcoAssets] = useState<DynamicCreativeAssets>(EMPTY_ASSETS);

  const [isCreating, setIsCreating] = useState(false);

  // Pre-fill from duplicate source
  useEffect(() => {
    if (sourceAd && duplicateId) {
      if (sourceAd.adset_id) setAdsetId(sourceAd.adset_id);
      if (sourceAd.creative?.id) {
        setCreativeMode("existing");
        setExistingCreativeId(sourceAd.creative.id);
      }
      setCreativeName(`${sourceAd.name} (cópia)`);
    }
  }, [sourceAd, duplicateId]);

  if (!accountId) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-bold tracking-tight">Novo Anúncio</h1>
        <ConnectionBanner />
      </div>
    );
  }

  const handleCreate = async () => {
    setIsCreating(true);
    try {
      let creativeId = existingCreativeId;

      if (creativeMode === "new") {
        const creativeData: any = {
          name: creativeName || "Criativo",
          call_to_action_type: cta,
          url_tags: urlTags || undefined,
        };

        if (adFormat === "image") {
          creativeData.image_url = imageUrl || undefined;
          creativeData.link_url = linkUrl || undefined;
          creativeData.title = headline || undefined;
          creativeData.body = primaryText || undefined;
        } else if (adFormat === "video") {
          creativeData.object_story_spec = {
            video_data: {
              video_id: videoId,
              title: headline || undefined,
              message: primaryText || undefined,
              image_url: thumbnailUrl || undefined,
              call_to_action: { type: cta, value: { link: linkUrl || undefined } },
            },
          };
        } else if (adFormat === "carousel") {
          const validCards = carouselCards.filter((c) => c.image_url || c.link_url);
          creativeData.object_story_spec = {
            link_data: {
              message: primaryText || undefined,
              link: linkUrl || carouselCards[0]?.link_url || undefined,
              child_attachments: validCards.map((c) => ({
                picture: c.image_url || undefined,
                link: c.link_url || undefined,
                name: c.headline || undefined,
                description: c.description || undefined,
                call_to_action: { type: cta },
              })),
            },
          };
        }

        // Dynamic Creative Optimization
        if (dcoEnabled) {
          const assetFeed: any = {};
          if (dcoAssets.images.length) assetFeed.images = dcoAssets.images.map((url) => ({ hash: url }));
          if (dcoAssets.titles.length) assetFeed.titles = dcoAssets.titles.map((text) => ({ text }));
          if (dcoAssets.bodies.length) assetFeed.bodies = dcoAssets.bodies.map((text) => ({ text }));
          if (dcoAssets.descriptions.length) assetFeed.descriptions = dcoAssets.descriptions.map((text) => ({ text }));
          if (dcoAssets.ctas.length) assetFeed.call_to_action_types = dcoAssets.ctas;
          if (dcoAssets.link_urls.length) assetFeed.link_urls = dcoAssets.link_urls.map((url) => ({ website_url: url }));
          creativeData.asset_feed_spec = assetFeed;
        }

        const creativeResult = await createCreative.mutateAsync({
          actId: accountId,
          data: creativeData,
        });
        creativeId = creativeResult.id;
      }

      const result = await createAd.mutateAsync({
        actId: accountId,
        data: {
          name: `Ad - ${creativeName || "Anúncio"}`,
          adset_id: adsetId,
          creative: { creative_id: creativeId },
        },
      });
      navigate(`/ads/${result.id}`);
    } catch {
      // errors handled by mutation hooks
    } finally {
      setIsCreating(false);
    }
  };

  const canProceedStep1 = !!adsetId;
  const canProceedStep2 = creativeMode === "existing" ? !!existingCreativeId : !!creativeName;

  return (
    <div className="space-y-6 max-w-3xl">
      <Breadcrumb>
        <BreadcrumbList>
          <BreadcrumbItem><BreadcrumbLink asChild><Link to="/ads">Anúncios</Link></BreadcrumbLink></BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem><BreadcrumbPage>Novo Anúncio</BreadcrumbPage></BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>

      <h1 className="text-2xl font-bold tracking-tight">Novo Anúncio</h1>

      <div className="flex gap-2">
        {[1, 2, 3].map((s) => (
          <div key={s} className={cn("h-2 flex-1 rounded-full", s <= step ? "bg-primary" : "bg-muted")} />
        ))}
      </div>

      {/* Step 1: Ad Set */}
      {step === 1 && (
        <Card>
          <CardHeader><CardTitle>1. Selecione o Ad Set</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label>Ad Set</Label>
              <Select value={adsetId} onValueChange={setAdsetId}>
                <SelectTrigger><SelectValue placeholder="Selecione um ad set" /></SelectTrigger>
                <SelectContent>
                  {adsets.map((a) => <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            {selectedAdset && (
              <div className="text-sm text-muted-foreground">
                Status: <span className="font-medium">{selectedAdset.effective_status}</span>
              </div>
            )}
            <div className="flex justify-end">
              <Button onClick={() => setStep(2)} disabled={!canProceedStep1}>Próximo</Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Step 2: Creative */}
      {step === 2 && (
        <Card>
          <CardHeader><CardTitle>2. Criativo</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <RadioGroup value={creativeMode} onValueChange={(v) => setCreativeMode(v as any)} className="flex gap-4">
              <div className="flex items-center gap-2"><RadioGroupItem value="new" id="cm-new" /><Label htmlFor="cm-new">Criar novo</Label></div>
              <div className="flex items-center gap-2"><RadioGroupItem value="existing" id="cm-ex" /><Label htmlFor="cm-ex">Usar existente</Label></div>
            </RadioGroup>

            {creativeMode === "existing" ? (
              <CreativePicker
                accountId={accountId}
                value={existingCreativeId}
                onChange={setExistingCreativeId}
              />
            ) : (
              <div className="space-y-4">
                <div className="space-y-2">
                  <Label>Nome do Criativo</Label>
                  <Input placeholder="Nome do criativo" value={creativeName} onChange={(e) => setCreativeName(e.target.value)} />
                </div>

                {/* Format selector */}
                <div className="space-y-2">
                  <Label>Formato do Anúncio</Label>
                  <RadioGroup value={adFormat} onValueChange={(v) => setAdFormat(v as any)} className="flex gap-4">
                    <div className="flex items-center gap-2"><RadioGroupItem value="image" id="fmt-img" /><Label htmlFor="fmt-img">Imagem</Label></div>
                    <div className="flex items-center gap-2"><RadioGroupItem value="video" id="fmt-vid" /><Label htmlFor="fmt-vid">Vídeo</Label></div>
                    <div className="flex items-center gap-2"><RadioGroupItem value="carousel" id="fmt-car" /><Label htmlFor="fmt-car">Carrossel</Label></div>
                  </RadioGroup>
                </div>

                {/* Image format fields */}
                {adFormat === "image" && (
                  <>
                    <div className="space-y-2">
                      <Label>URL da Imagem</Label>
                      <Input placeholder="https://..." value={imageUrl} onChange={(e) => setImageUrl(e.target.value)} />
                    </div>
                    <div className="space-y-2">
                      <Label>Link de Destino</Label>
                      <Input placeholder="https://seusite.com" value={linkUrl} onChange={(e) => setLinkUrl(e.target.value)} />
                    </div>
                  </>
                )}

                {/* Video format fields */}
                {adFormat === "video" && (
                  <>
                    <div className="space-y-2">
                      <Label>Video ID (Facebook)</Label>
                      <Input placeholder="ID do vídeo no Facebook" value={videoId} onChange={(e) => setVideoId(e.target.value)} />
                    </div>
                    <div className="space-y-2">
                      <Label>URL da Thumbnail</Label>
                      <Input placeholder="https://..." value={thumbnailUrl} onChange={(e) => setThumbnailUrl(e.target.value)} />
                    </div>
                    <div className="space-y-2">
                      <Label>Link de Destino</Label>
                      <Input placeholder="https://seusite.com" value={linkUrl} onChange={(e) => setLinkUrl(e.target.value)} />
                    </div>
                  </>
                )}

                {/* Carousel format fields */}
                {adFormat === "carousel" && (
                  <>
                    <div className="space-y-2">
                      <Label>Link de Destino Principal</Label>
                      <Input placeholder="https://seusite.com" value={linkUrl} onChange={(e) => setLinkUrl(e.target.value)} />
                    </div>
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <Label>Cards do Carrossel ({carouselCards.length}/10)</Label>
                        {carouselCards.length < 10 && (
                          <Button type="button" variant="outline" size="sm" onClick={() => setCarouselCards([...carouselCards, { image_url: "", link_url: "", headline: "", description: "" }])}>
                            + Card
                          </Button>
                        )}
                      </div>
                      {carouselCards.map((card, idx) => (
                        <div key={idx} className="border rounded-lg p-3 space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-sm font-medium">Card {idx + 1}</span>
                            {carouselCards.length > 2 && (
                              <Button type="button" variant="ghost" size="sm" className="h-7 text-destructive" onClick={() => setCarouselCards(carouselCards.filter((_, i) => i !== idx))}>
                                Remover
                              </Button>
                            )}
                          </div>
                          <Input placeholder="URL da imagem" value={card.image_url} onChange={(e) => { const next = [...carouselCards]; next[idx] = { ...next[idx], image_url: e.target.value }; setCarouselCards(next); }} />
                          <Input placeholder="Link de destino" value={card.link_url} onChange={(e) => { const next = [...carouselCards]; next[idx] = { ...next[idx], link_url: e.target.value }; setCarouselCards(next); }} />
                          <Input placeholder="Título" maxLength={40} value={card.headline} onChange={(e) => { const next = [...carouselCards]; next[idx] = { ...next[idx], headline: e.target.value }; setCarouselCards(next); }} />
                          <Input placeholder="Descrição" maxLength={30} value={card.description} onChange={(e) => { const next = [...carouselCards]; next[idx] = { ...next[idx], description: e.target.value }; setCarouselCards(next); }} />
                        </div>
                      ))}
                    </div>
                  </>
                )}
                <div className="space-y-2">
                  <div className="flex justify-between">
                    <Label>Texto Principal</Label>
                    <span className={cn("text-xs", primaryText.length > 125 ? "text-warning" : "text-muted-foreground")}>{primaryText.length}/2200</span>
                  </div>
                  <Textarea maxLength={2200} placeholder="Texto principal do anúncio..." value={primaryText} onChange={(e) => setPrimaryText(e.target.value)} rows={4} />
                  {primaryText.length > 125 && <p className="text-xs text-muted-foreground">Gancho recomendado nos primeiros 125 caracteres</p>}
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

                {/* UTM Builder */}
                <UTMBuilder
                  value={urlTags}
                  onChange={setUrlTags}
                  campaignName={selectedAdset?.name}
                />

                {/* Dynamic Creative */}
                <DynamicCreativeForm
                  enabled={dcoEnabled}
                  onEnabledChange={setDcoEnabled}
                  assets={dcoAssets}
                  onAssetsChange={setDcoAssets}
                />

                {/* Preview */}
                {(imageUrl || primaryText || headline) && (
                  <div className="border rounded-lg overflow-hidden">
                    <div className="p-3 text-sm border-b bg-muted/50">Preview</div>
                    {imageUrl && (
                      <div className="aspect-video bg-muted flex items-center justify-center">
                        <img src={imageUrl} alt="Preview" className="max-h-full max-w-full object-cover" onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }} />
                      </div>
                    )}
                    <div className="p-3 space-y-1">
                      {primaryText && <p className="text-sm">{primaryText.length > 125 ? primaryText.slice(0, 125) + "..." : primaryText}</p>}
                      {headline && <p className="font-semibold text-sm">{headline}</p>}
                      {description && <p className="text-xs text-muted-foreground">{description}</p>}
                      <Button size="sm" variant="outline" className="mt-2">{CTA_OPTIONS.find((c) => c.value === cta)?.label || "Saiba Mais"}</Button>
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="flex justify-between">
              <Button variant="outline" onClick={() => setStep(1)}>Voltar</Button>
              <Button onClick={() => setStep(3)} disabled={!canProceedStep2}>Próximo</Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Step 3: Review */}
      {step === 3 && (
        <Card>
          <CardHeader><CardTitle>3. Revisão</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-3 text-sm">
              <div><span className="text-muted-foreground">Ad Set:</span> <strong>{selectedAdset?.name}</strong></div>
              <div><span className="text-muted-foreground">Criativo:</span> {creativeMode === "existing" ? `ID: ${existingCreativeId}` : creativeName}</div>
              {creativeMode === "new" && <div><span className="text-muted-foreground">Formato:</span> {adFormat === "image" ? "Imagem" : adFormat === "video" ? "Vídeo" : `Carrossel (${carouselCards.length} cards)`}</div>}
              {creativeMode === "new" && headline && <div><span className="text-muted-foreground">Headline:</span> {headline}</div>}
              {creativeMode === "new" && <div><span className="text-muted-foreground">CTA:</span> {CTA_OPTIONS.find((c) => c.value === cta)?.label}</div>}
              {urlTags && <div><span className="text-muted-foreground">UTM:</span> <code className="text-xs">{urlTags}</code></div>}
              {dcoEnabled && <div><span className="text-muted-foreground">DCO:</span> Ativado — {dcoAssets.images.length} imagens, {dcoAssets.titles.length} títulos, {dcoAssets.bodies.length} textos</div>}
            </div>
            <Alert>
              <AlertDescription>O anúncio será criado com status <strong>PAUSADO</strong> por segurança.</AlertDescription>
            </Alert>
            <div className="flex justify-between">
              <Button variant="outline" onClick={() => setStep(2)}>Voltar</Button>
              <Button onClick={handleCreate} disabled={isCreating}>
                {isCreating && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Criar Anúncio
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
