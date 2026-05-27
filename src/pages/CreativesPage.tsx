import { useState, useMemo } from "react";
import { Link } from "react-router-dom";
import { useAuthStore } from "@/store/useAuthStore";
import { useCreatives } from "@/hooks/useCreatives";
import type { AdCreative } from "@/lib/facebook-api/creatives";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ConnectionBanner } from "@/components/ConnectionBanner";
import { AdPreviewPanel } from "@/components/AdPreviewPanel";
import { AIInsightsPanel } from "@/components/AIInsightsPanel";
import { useToast } from "@/hooks/use-toast";
import { Plus, Image as ImageIcon, Copy, ExternalLink, Pencil, Play, Film, Search } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { graphGet } from "@/lib/facebook-api/graphClient";

function extractCreativeText(creative: AdCreative) {
  if (creative.body || creative.title) {
    return { body: creative.body, title: creative.title };
  }
  const spec = creative.object_story_spec;
  if (!spec) return { body: undefined, title: undefined };
  const linkData = spec.link_data || spec.video_data;
  return {
    body: linkData?.message || linkData?.description,
    title: linkData?.name || linkData?.title,
  };
}

function extractImageUrl(creative: AdCreative): string | undefined {
  if (creative.thumbnail_url) return creative.thumbnail_url;
  if (creative.image_url) return creative.image_url;
  const spec = creative.object_story_spec;
  if (!spec) return undefined;
  return spec.link_data?.image_url || spec.link_data?.picture || spec.video_data?.image_url;
}

function getVideoId(creative: AdCreative): string | undefined {
  return creative.object_story_spec?.video_data?.video_id;
}

type MediaFilter = "ALL" | "IMAGE" | "VIDEO";

export default function CreativesPage() {
  const { selectedAccount } = useAuthStore();
  const accountId = selectedAccount?.id;
  const { toast } = useToast();
  const [cursor, setCursor] = useState<string | undefined>();
  const [preview, setPreview] = useState<AdCreative | null>(null);
  const [search, setSearch] = useState("");
  const [mediaFilter, setMediaFilter] = useState<MediaFilter>("ALL");

  const { data, isLoading } = useCreatives(accountId ?? undefined, { after: cursor });

  const allCreatives = useMemo(() => data?.data || [], [data]);

  const insightPrompt = useMemo(() => {
    if (!allCreatives.length) return null;
    const videos = allCreatives.filter((c) => !!c.object_story_spec?.video_data?.video_id).length;
    const images = allCreatives.length - videos;
    const comCta = allCreatives.filter((c) => !!c.call_to_action_type).length;
    const lines = allCreatives.slice(0, 15).map((c) => {
      const tipo = c.object_story_spec?.video_data?.video_id ? "vídeo" : "imagem";
      const { body, title } = extractCreativeText(c);
      const cta = c.call_to_action_type || "sem CTA";
      const headline = title ? title.substring(0, 40) : "sem headline";
      return `- [${tipo}] ${c.name} | headline: "${headline}" | CTA: ${cta}${body ? ` | texto: "${body.substring(0, 50)}..."` : ""}`;
    });
    return `Biblioteca de criativos da conta Meta Ads.
Total: ${allCreatives.length} criativos — ${videos} vídeos, ${images} imagens. ${comCta} com CTA definido.
Amostra dos criativos mais recentes:
${lines.join("\n")}
Analise a diversidade de formatos, qualidade de headlines, uso de CTAs e oportunidades para novos ângulos criativos. Considere contexto de negócios locais e e-commerce.`;
  }, [allCreatives]);

  const creatives = useMemo(() => {
    const raw = data?.data || [];
    return raw
      .filter((c) => {
        if (search && !c.name?.toLowerCase().includes(search.toLowerCase())) return false;
        if (mediaFilter === "VIDEO" && !getVideoId(c)) return false;
        if (mediaFilter === "IMAGE" && getVideoId(c)) return false;
        return true;
      })
      .sort((a, b) => {
        const ta = a.created_time ? new Date(a.created_time).getTime() : 0;
        const tb = b.created_time ? new Date(b.created_time).getTime() : 0;
        return tb - ta;
      });
  }, [data, search, mediaFilter]);

  if (!accountId) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-bold tracking-tight">Criativos</h1>
        <p className="text-muted-foreground">Gerencie seus criativos de anúncios</p>
        <ConnectionBanner />
      </div>
    );
  }

  const hasNext = !!data?.paging?.next;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Criativos</h1>
          <p className="text-muted-foreground">Gerencie seus criativos de anúncios</p>
        </div>
        <Button asChild>
          <Link to="/creatives/new"><Plus className="mr-2 h-4 w-4" />Novo Criativo</Link>
        </Button>
      </div>

      <AIInsightsPanel prompt={insightPrompt} context="Criativos" />

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input placeholder="Buscar por nome..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9" />
        </div>
        <div className="flex gap-2">
          {(["ALL", "IMAGE", "VIDEO"] as MediaFilter[]).map((f) => (
            <Button key={f} variant={mediaFilter === f ? "default" : "outline"} size="sm" onClick={() => setMediaFilter(f)}>
              {f === "ALL" ? "Todos" : f === "IMAGE" ? "Imagens" : "Vídeos"}
            </Button>
          ))}
        </div>
      </div>

      {isLoading ? (
        <div className="grid gap-4 grid-cols-1 md:grid-cols-2 lg:grid-cols-3">
          {[...Array(6)].map((_, i) => <Skeleton key={i} className="h-72 rounded-lg" />)}
        </div>
      ) : creatives.length > 0 ? (
        <>
          <div className="grid gap-4 grid-cols-1 md:grid-cols-2 lg:grid-cols-3">
            {creatives.map((creative) => {
              const imageUrl = extractImageUrl(creative);
              const { body, title } = extractCreativeText(creative);
              return (
                <Card
                  key={creative.id}
                  className="overflow-hidden cursor-pointer hover:ring-2 hover:ring-primary transition-all"
                  onClick={() => setPreview(creative)}
                >
                  <div className="aspect-video bg-muted flex items-center justify-center relative">
                    {imageUrl ? (
                      <img src={imageUrl} alt={creative.name} className="w-full h-full object-cover" onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }} />
                    ) : (
                      <ImageIcon className="h-8 w-8 text-muted-foreground" />
                    )}
                    {getVideoId(creative) && (
                      <div className="absolute inset-0 flex items-center justify-center bg-black/20">
                        <div className="rounded-full bg-black/60 p-2">
                          <Play className="h-6 w-6 text-white fill-white" />
                        </div>
                      </div>
                    )}
                  </div>
                  <CardContent className="p-4 space-y-2">
                    <p className="font-medium text-sm truncate">{creative.name}</p>
                    {title && <p className="text-sm font-semibold truncate">{title}</p>}
                    {body && <p className="text-xs text-muted-foreground line-clamp-2">{body}</p>}
                    <div className="flex items-center gap-2">
                      {creative.call_to_action_type && (
                        <Badge variant="outline" className="text-xs">{creative.call_to_action_type}</Badge>
                      )}
                      <Button variant="ghost" size="sm" className="h-6 px-2 ml-auto" asChild onClick={(e) => e.stopPropagation()}>
                        <Link to={`/creatives/${creative.id}/edit`}><Pencil className="h-3 w-3" /></Link>
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
          {hasNext && (
            <div className="flex justify-center">
              <Button variant="outline" onClick={() => setCursor(data?.paging?.cursors?.after)}>Carregar mais</Button>
            </div>
          )}
        </>
      ) : (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-16">
            <ImageIcon className="h-12 w-12 text-muted-foreground mb-4" />
            <p className="text-lg font-medium text-muted-foreground">Nenhum criativo encontrado</p>
            <p className="text-sm text-muted-foreground mt-1">Crie seu primeiro criativo para começar.</p>
            <Button className="mt-4" asChild>
              <Link to="/creatives/new"><Plus className="mr-2 h-4 w-4" />Novo Criativo</Link>
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Preview Dialog */}
      <Dialog open={!!preview} onOpenChange={() => setPreview(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{preview?.name || "Criativo"}</DialogTitle>
          </DialogHeader>
          {preview && <CreativePreviewContent creative={preview} toast={toast} />}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function CreativePreviewContent({ creative, toast }: { creative: AdCreative; toast: ReturnType<typeof useToast>["toast"] }) {
  const imageUrl = extractImageUrl(creative);
  const { body, title } = extractCreativeText(creative);
  const linkUrl = creative.link_url || creative.object_story_spec?.link_data?.link;
  const videoId = getVideoId(creative);

  const { data: videoData } = useQuery({
    queryKey: ["video-source", videoId],
    queryFn: () => graphGet<{ source?: string; title?: string }>(videoId!, { fields: ["source", "title"] }),
    enabled: !!videoId,
    staleTime: 1000 * 60 * 30,
  });

  return (
    <div className="space-y-4">
      {videoData?.source ? (
        <div className="rounded-lg overflow-hidden bg-black">
          <video src={videoData.source} controls className="w-full max-h-80 object-contain" poster={imageUrl} />
        </div>
      ) : imageUrl ? (
        <div className="rounded-lg overflow-hidden bg-muted">
          <img src={imageUrl} alt={creative.name} className="w-full max-h-80 object-contain" />
        </div>
      ) : null}

      {videoId && !videoData?.source && (
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Film className="h-4 w-4" />
          <span>Carregando vídeo...</span>
        </div>
      )}

      <div className="space-y-3">
        {title && (
          <div>
            <span className="text-xs text-muted-foreground">Headline</span>
            <p className="font-semibold">{title}</p>
          </div>
        )}
        {body && (
          <div>
            <span className="text-xs text-muted-foreground">Texto</span>
            <p className="text-sm whitespace-pre-wrap">{body}</p>
          </div>
        )}
        {creative.call_to_action_type && (
          <div>
            <span className="text-xs text-muted-foreground">CTA</span>
            <div><Badge variant="outline">{creative.call_to_action_type}</Badge></div>
          </div>
        )}
        {linkUrl && (
          <div className="flex items-center gap-2">
            <ExternalLink className="h-3 w-3 text-muted-foreground" />
            <p className="text-xs text-muted-foreground truncate">{linkUrl}</p>
          </div>
        )}
        <div className="flex items-center gap-2 pt-2 border-t">
          <span className="text-xs text-muted-foreground">ID:</span>
          <code className="text-xs bg-muted px-1.5 py-0.5 rounded">{creative.id}</code>
          <Button variant="ghost" size="sm" className="h-6 px-2" onClick={() => { navigator.clipboard.writeText(creative.id); toast({ title: "ID copiado!" }); }}>
            <Copy className="h-3 w-3" />
          </Button>
        </div>
        {creative.created_time && (
          <p className="text-xs text-muted-foreground">Criado em: {new Date(creative.created_time).toLocaleDateString("pt-BR")}</p>
        )}
      </div>
      <AdPreviewPanel adId={creative.id} title="Preview do Criativo" />
    </div>
  );
}
