import { useState } from "react";
import { useAdPreview } from "@/hooks/useAdPreview";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Loader2, Monitor, Smartphone, Instagram } from "lucide-react";
import type { AdFormat } from "@/lib/facebook-api/ads";

const PLACEMENTS: { label: string; format: AdFormat; icon: typeof Monitor }[] = [
  { label: "Feed Desktop", format: "DESKTOP_FEED_STANDARD", icon: Monitor },
  { label: "Feed Mobile", format: "MOBILE_FEED_STANDARD", icon: Smartphone },
  { label: "Instagram", format: "INSTAGRAM_STANDARD", icon: Instagram },
  { label: "Stories", format: "INSTAGRAM_STORY", icon: Instagram },
  { label: "Reels", format: "INSTAGRAM_REELS", icon: Instagram },
];

export function AdPreviewPanel({ adId, title = "Preview do Anúncio" }: { adId: string; title?: string }) {
  const [selectedFormat, setSelectedFormat] = useState<AdFormat>("MOBILE_FEED_STANDARD");
  const { data, isLoading, error } = useAdPreview(adId, selectedFormat);

  const previewHtml = data?.data?.[0]?.body;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-sm">{title}</CardTitle>
      </CardHeader>
      <CardContent>
        <Tabs value={selectedFormat} onValueChange={(v) => setSelectedFormat(v as AdFormat)}>
          <TabsList className="w-full">
            {PLACEMENTS.map((p) => (
              <TabsTrigger key={p.format} value={p.format} className="text-xs gap-1">
                <p.icon className="h-3 w-3" />
                {p.label}
              </TabsTrigger>
            ))}
          </TabsList>

          {PLACEMENTS.map((p) => (
            <TabsContent key={p.format} value={p.format}>
              {isLoading ? (
                <div className="flex items-center justify-center h-64">
                  <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                </div>
              ) : error ? (
                <p className="text-center text-sm text-destructive py-8">
                  Preview não disponível para este placement.
                </p>
              ) : previewHtml ? (
                <div
                  className="mt-2 flex justify-center overflow-auto max-h-[600px] rounded-lg border bg-white"
                  dangerouslySetInnerHTML={{ __html: previewHtml }}
                />
              ) : (
                <p className="text-center text-muted-foreground py-8 text-sm">
                  Nenhum preview disponível.
                </p>
              )}
            </TabsContent>
          ))}
        </Tabs>
      </CardContent>
    </Card>
  );
}
