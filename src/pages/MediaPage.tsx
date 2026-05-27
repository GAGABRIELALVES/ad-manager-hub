import { useState, useCallback, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuthStore } from "@/store/useAuthStore";
import { listImages, uploadImage, uploadImageFile, listVideos, uploadVideo, uploadVideoFile } from "@/lib/facebook-api/media";
import type { AdImage, AdVideo } from "@/lib/facebook-api/media";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter, DialogClose } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { ConnectionBanner } from "@/components/ConnectionBanner";
import { useToast } from "@/hooks/use-toast";
import { Upload, Image as ImageIcon, Video, Loader2, Copy, Link as LinkIcon, HardDrive, Play, Search } from "lucide-react";

function formatDuration(seconds?: number): string {
  if (!seconds) return "—";
  const m = Math.floor(seconds / 60);
  const s = Math.round(seconds % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

function DropZone({ accept, onFile, file }: { accept: string; onFile: (f: File) => void; file: File | null }) {
  const [dragOver, setDragOver] = useState(false);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const f = e.dataTransfer.files[0];
    if (f) onFile(f);
  }, [onFile]);

  return (
    <div
      className={`border-2 border-dashed rounded-lg p-6 text-center transition-colors cursor-pointer ${
        dragOver ? "border-primary bg-primary/5" : "border-muted-foreground/20 hover:border-primary/50"
      }`}
      onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
      onDragLeave={() => setDragOver(false)}
      onDrop={handleDrop}
      onClick={() => {
        const input = document.createElement("input");
        input.type = "file";
        input.accept = accept;
        input.onchange = (e) => {
          const f = (e.target as HTMLInputElement).files?.[0];
          if (f) onFile(f);
        };
        input.click();
      }}
    >
      <Upload className="h-8 w-8 mx-auto text-muted-foreground mb-2" />
      {file ? (
        <p className="text-sm font-medium">{file.name} ({(file.size / 1024 / 1024).toFixed(1)} MB)</p>
      ) : (
        <>
          <p className="text-sm font-medium">Arraste um arquivo ou clique para selecionar</p>
          <p className="text-xs text-muted-foreground mt-1">{accept}</p>
        </>
      )}
    </div>
  );
}

export default function MediaPage() {
  const { selectedAccount } = useAuthStore();
  const accountId = selectedAccount?.id;
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const [imgCursor, setImgCursor] = useState<string | undefined>();
  const [vidCursor, setVidCursor] = useState<string | undefined>();
  const [previewImage, setPreviewImage] = useState<AdImage | null>(null);
  const [previewVideo, setPreviewVideo] = useState<AdVideo | null>(null);
  const [imgSearch, setImgSearch] = useState("");
  const [vidSearch, setVidSearch] = useState("");

  // Upload state
  const [imgUploadMode, setImgUploadMode] = useState<"url" | "file">("file");
  const [vidUploadMode, setVidUploadMode] = useState<"url" | "file">("file");
  const [imgUrl, setImgUrl] = useState("");
  const [imgName, setImgName] = useState("");
  const [imgFile, setImgFile] = useState<File | null>(null);
  const [vidUrl, setVidUrl] = useState("");
  const [vidName, setVidName] = useState("");
  const [vidTitle, setVidTitle] = useState("");
  const [vidFile, setVidFile] = useState<File | null>(null);

  const { data: imagesData, isLoading: imagesLoading } = useQuery({
    queryKey: ["media-images", accountId, imgCursor],
    queryFn: () => listImages(accountId!, { after: imgCursor }),
    enabled: !!accountId,
  });

  const { data: videosData, isLoading: videosLoading } = useQuery({
    queryKey: ["media-videos", accountId, vidCursor],
    queryFn: () => listVideos(accountId!, { after: vidCursor }),
    enabled: !!accountId,
  });

  const uploadImgMutation = useMutation({
    mutationFn: () => {
      if (imgUploadMode === "file" && imgFile) {
        return uploadImageFile(accountId!, imgFile, imgName || undefined);
      }
      return uploadImage(accountId!, imgUrl, imgName || undefined);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["media-images"] });
      toast({ title: "Imagem enviada com sucesso" });
      setImgUrl(""); setImgName(""); setImgFile(null);
    },
    onError: (err: Error) => toast({ title: "Erro no upload", description: err.message, variant: "destructive" }),
  });

  const uploadVidMutation = useMutation({
    mutationFn: () => {
      if (vidUploadMode === "file" && vidFile) {
        return uploadVideoFile(accountId!, vidFile, vidName || undefined, vidTitle || undefined);
      }
      return uploadVideo(accountId!, vidUrl, vidName || undefined, vidTitle || undefined);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["media-videos"] });
      toast({ title: "Vídeo enviado com sucesso" });
      setVidUrl(""); setVidName(""); setVidTitle(""); setVidFile(null);
    },
    onError: (err: Error) => toast({ title: "Erro no upload", description: err.message, variant: "destructive" }),
  });

  const images = useMemo(() => {
    const raw = imagesData?.data || [];
    return raw
      .filter((img) => !imgSearch || (img.name || "").toLowerCase().includes(imgSearch.toLowerCase()))
      .sort((a, b) => new Date(b.created_time).getTime() - new Date(a.created_time).getTime());
  }, [imagesData, imgSearch]);

  const videos = useMemo(() => {
    const raw = videosData?.data || [];
    return raw
      .filter((vid) => !vidSearch || (vid.title || "").toLowerCase().includes(vidSearch.toLowerCase()))
      .sort((a, b) => new Date(b.created_time).getTime() - new Date(a.created_time).getTime());
  }, [videosData, vidSearch]);

  if (!accountId) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-bold tracking-tight">Mídias</h1>
        <ConnectionBanner />
      </div>
    );
  }

  const imgHasNext = !!imagesData?.paging?.next;
  const vidHasNext = !!videosData?.paging?.next;
  const canUploadImg = imgUploadMode === "file" ? !!imgFile : !!imgUrl;
  const canUploadVid = vidUploadMode === "file" ? !!vidFile : !!vidUrl;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold tracking-tight">Mídias</h1>

      <Tabs defaultValue="videos">
        <TabsList>
          <TabsTrigger value="videos"><Video className="mr-2 h-4 w-4" />Vídeos</TabsTrigger>
          <TabsTrigger value="images"><ImageIcon className="mr-2 h-4 w-4" />Imagens</TabsTrigger>
        </TabsList>

        {/* Images Tab */}
        <TabsContent value="images" className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-3 justify-between">
            <div className="relative flex-1 max-w-sm">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input placeholder="Buscar imagens..." value={imgSearch} onChange={(e) => setImgSearch(e.target.value)} className="pl-9" />
            </div>
            <Dialog>
              <DialogTrigger asChild>
                <Button><Upload className="mr-2 h-4 w-4" />Upload Imagem</Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader><DialogTitle>Upload de Imagem</DialogTitle></DialogHeader>
                <Tabs value={imgUploadMode} onValueChange={(v) => setImgUploadMode(v as any)}>
                  <TabsList className="w-full">
                    <TabsTrigger value="file" className="flex-1"><HardDrive className="mr-1 h-3 w-3" />Arquivo</TabsTrigger>
                    <TabsTrigger value="url" className="flex-1"><LinkIcon className="mr-1 h-3 w-3" />URL</TabsTrigger>
                  </TabsList>
                  <TabsContent value="file" className="space-y-4 mt-4">
                    <DropZone accept="image/*" onFile={setImgFile} file={imgFile} />
                    <div className="space-y-2">
                      <Label>Nome (opcional)</Label>
                      <Input placeholder="Minha imagem" value={imgName} onChange={(e) => setImgName(e.target.value)} />
                    </div>
                  </TabsContent>
                  <TabsContent value="url" className="space-y-4 mt-4">
                    <div className="space-y-2">
                      <Label>URL da Imagem *</Label>
                      <Input placeholder="https://..." value={imgUrl} onChange={(e) => setImgUrl(e.target.value)} />
                    </div>
                    <div className="space-y-2">
                      <Label>Nome (opcional)</Label>
                      <Input placeholder="Minha imagem" value={imgName} onChange={(e) => setImgName(e.target.value)} />
                    </div>
                  </TabsContent>
                </Tabs>
                <DialogFooter>
                  <DialogClose asChild><Button variant="outline">Cancelar</Button></DialogClose>
                  <Button onClick={() => uploadImgMutation.mutate()} disabled={!canUploadImg || uploadImgMutation.isPending}>
                    {uploadImgMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                    Fazer Upload
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </div>

          {imagesLoading ? (
            <div className="grid gap-4 grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
              {[...Array(8)].map((_, i) => <Skeleton key={i} className="aspect-square rounded-lg" />)}
            </div>
          ) : images.length > 0 ? (
            <>
              <div className="grid gap-4 grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
                {images.map((img) => (
                  <Card key={img.hash || img.id} className="overflow-hidden cursor-pointer hover:ring-2 hover:ring-primary transition-all" onClick={() => setPreviewImage(img)}>
                    <div className="aspect-square bg-muted flex items-center justify-center">
                      <img src={img.url} alt={img.name} className="w-full h-full object-cover" onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }} />
                    </div>
                    <CardContent className="p-3">
                      <p className="text-sm font-medium truncate">{img.name || "Sem nome"}</p>
                      <p className="text-xs text-muted-foreground">{img.width}×{img.height}</p>
                    </CardContent>
                  </Card>
                ))}
              </div>
              {imgHasNext && (
                <div className="flex justify-center">
                  <Button variant="outline" onClick={() => setImgCursor(imagesData?.paging?.cursors?.after)}>Carregar mais</Button>
                </div>
              )}
            </>
          ) : (
            <p className="text-center text-muted-foreground py-12">Nenhuma imagem encontrada.</p>
          )}
        </TabsContent>

        {/* Videos Tab */}
        <TabsContent value="videos" className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-3 justify-between">
            <div className="relative flex-1 max-w-sm">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input placeholder="Buscar vídeos..." value={vidSearch} onChange={(e) => setVidSearch(e.target.value)} className="pl-9" />
            </div>
            <Dialog>
              <DialogTrigger asChild>
                <Button><Upload className="mr-2 h-4 w-4" />Upload Vídeo</Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader><DialogTitle>Upload de Vídeo</DialogTitle></DialogHeader>
                <Tabs value={vidUploadMode} onValueChange={(v) => setVidUploadMode(v as any)}>
                  <TabsList className="w-full">
                    <TabsTrigger value="file" className="flex-1"><HardDrive className="mr-1 h-3 w-3" />Arquivo</TabsTrigger>
                    <TabsTrigger value="url" className="flex-1"><LinkIcon className="mr-1 h-3 w-3" />URL</TabsTrigger>
                  </TabsList>
                  <TabsContent value="file" className="space-y-4 mt-4">
                    <DropZone accept="video/*" onFile={setVidFile} file={vidFile} />
                    <div className="space-y-2">
                      <Label>Nome (opcional)</Label>
                      <Input placeholder="Nome do vídeo" value={vidName} onChange={(e) => setVidName(e.target.value)} />
                    </div>
                    <div className="space-y-2">
                      <Label>Título (opcional)</Label>
                      <Input placeholder="Título do vídeo" value={vidTitle} onChange={(e) => setVidTitle(e.target.value)} />
                    </div>
                  </TabsContent>
                  <TabsContent value="url" className="space-y-4 mt-4">
                    <div className="space-y-2">
                      <Label>URL do Vídeo *</Label>
                      <Input placeholder="https://..." value={vidUrl} onChange={(e) => setVidUrl(e.target.value)} />
                    </div>
                    <div className="space-y-2">
                      <Label>Nome (opcional)</Label>
                      <Input placeholder="Nome do vídeo" value={vidName} onChange={(e) => setVidName(e.target.value)} />
                    </div>
                    <div className="space-y-2">
                      <Label>Título (opcional)</Label>
                      <Input placeholder="Título do vídeo" value={vidTitle} onChange={(e) => setVidTitle(e.target.value)} />
                    </div>
                  </TabsContent>
                </Tabs>
                <DialogFooter>
                  <DialogClose asChild><Button variant="outline">Cancelar</Button></DialogClose>
                  <Button onClick={() => uploadVidMutation.mutate()} disabled={!canUploadVid || uploadVidMutation.isPending}>
                    {uploadVidMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                    Fazer Upload
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </div>

          {videosLoading ? (
            <div className="grid gap-4 grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
              {[...Array(8)].map((_, i) => <Skeleton key={i} className="aspect-video rounded-lg" />)}
            </div>
          ) : videos.length > 0 ? (
            <>
              <div className="grid gap-4 grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
                {videos.map((vid) => (
                  <Card key={vid.id} className="overflow-hidden cursor-pointer hover:ring-2 hover:ring-primary transition-all" onClick={() => setPreviewVideo(vid)}>
                    <div className="aspect-video bg-muted flex items-center justify-center relative">
                      {vid.picture ? (
                        <img src={vid.picture} alt={vid.title} className="w-full h-full object-cover" />
                      ) : (
                        <Video className="h-8 w-8 text-muted-foreground" />
                      )}
                      <div className="absolute inset-0 flex items-center justify-center bg-black/20">
                        <div className="rounded-full bg-black/60 p-2">
                          <Play className="h-6 w-6 text-white fill-white" />
                        </div>
                      </div>
                    </div>
                    <CardContent className="p-3">
                      <p className="text-sm font-medium truncate">{vid.title || "Sem título"}</p>
                      <p className="text-xs text-muted-foreground">{formatDuration(vid.length)}</p>
                    </CardContent>
                  </Card>
                ))}
              </div>
              {vidHasNext && (
                <div className="flex justify-center">
                  <Button variant="outline" onClick={() => setVidCursor(videosData?.paging?.cursors?.after)}>Carregar mais</Button>
                </div>
              )}
            </>
          ) : (
            <p className="text-center text-muted-foreground py-12">Nenhum vídeo encontrado.</p>
          )}
        </TabsContent>
      </Tabs>

      {/* Image Preview Dialog */}
      <Dialog open={!!previewImage} onOpenChange={() => setPreviewImage(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader><DialogTitle>{previewImage?.name || "Imagem"}</DialogTitle></DialogHeader>
          {previewImage && (
            <div className="space-y-4">
              <img src={previewImage.url} alt={previewImage.name} className="w-full rounded-lg" />
              <div className="grid grid-cols-2 gap-2 text-sm">
                <div><span className="text-muted-foreground">Dimensões:</span> {previewImage.width}×{previewImage.height}</div>
                <div><span className="text-muted-foreground">Hash:</span> <code className="text-xs bg-muted px-1 rounded">{previewImage.hash}</code></div>
                <div><span className="text-muted-foreground">Criado:</span> {new Date(previewImage.created_time).toLocaleDateString("pt-BR")}</div>
              </div>
              <Button variant="outline" size="sm" onClick={() => { navigator.clipboard.writeText(previewImage.hash); toast({ title: "Hash copiado!" }); }}>
                <Copy className="mr-2 h-4 w-4" />Copiar Hash
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Video Preview Dialog */}
      <Dialog open={!!previewVideo} onOpenChange={() => setPreviewVideo(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader><DialogTitle>{previewVideo?.title || "Vídeo"}</DialogTitle></DialogHeader>
          {previewVideo && (
            <div className="space-y-4">
              {previewVideo.source ? (
                <div className="rounded-lg overflow-hidden bg-black">
                  <video src={previewVideo.source} controls autoPlay className="w-full max-h-96 object-contain" poster={previewVideo.picture} />
                </div>
              ) : previewVideo.picture ? (
                <div className="rounded-lg overflow-hidden bg-muted">
                  <img src={previewVideo.picture} alt={previewVideo.title} className="w-full rounded-lg" />
                  <p className="text-sm text-muted-foreground text-center py-2">Vídeo sem URL de reprodução disponível</p>
                </div>
              ) : null}
              <div className="grid grid-cols-2 gap-2 text-sm">
                {previewVideo.length && <div><span className="text-muted-foreground">Duração:</span> {formatDuration(previewVideo.length)}</div>}
                <div><span className="text-muted-foreground">Criado:</span> {new Date(previewVideo.created_time).toLocaleDateString("pt-BR")}</div>
              </div>
              <Button variant="outline" size="sm" onClick={() => { navigator.clipboard.writeText(previewVideo.id); toast({ title: "ID copiado!" }); }}>
                <Copy className="mr-2 h-4 w-4" />Copiar ID
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
