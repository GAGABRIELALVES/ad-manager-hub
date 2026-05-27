import { useNavigate } from "react-router-dom";
import { useAuthStore } from "@/store/useAuthStore";
import { useAds } from "@/hooks/useAds";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ConnectionBanner } from "@/components/ConnectionBanner";
import { AdReviewBadge } from "@/components/AdReviewBadge";
import { Bell, ExternalLink } from "lucide-react";

const AD_FIELDS = ["name", "effective_status", "ad_review_feedback", "created_time"];

export default function NotificationsPage() {
  const navigate = useNavigate();
  const { selectedAccount } = useAuthStore();
  const accountId = selectedAccount?.id;

  const { data, isLoading } = useAds(accountId ?? undefined, {
    fields: AD_FIELDS,
    limit: 200,
  });

  if (!accountId) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-bold tracking-tight">Notificações</h1>
        <ConnectionBanner />
      </div>
    );
  }

  const ads = data?.data || [];

  // Filter ads with review issues
  const adsWithIssues = ads.filter((ad: any) => {
    if (!ad.ad_review_feedback) return false;
    const global = ad.ad_review_feedback.global;
    if (!global) return false;
    const status = global.status || "";
    return status.toLowerCase().includes("reject") || status.toLowerCase().includes("limit");
  });

  const adsWithoutFeedback = ads.filter((ad: any) => {
    if (!ad.ad_review_feedback) return true;
    const global = ad.ad_review_feedback.global;
    return !global || !global.status;
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
          <Bell className="h-6 w-6" />Notificações
        </h1>
        <p className="text-muted-foreground">Status de revisão dos seus anúncios</p>
      </div>

      {/* Rejected / Limited ads */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base text-destructive">Anúncios com Problemas ({adsWithIssues.length})</CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="space-y-2">{[...Array(3)].map((_, i) => <Skeleton key={i} className="h-10 w-full" />)}</div>
          ) : adsWithIssues.length > 0 ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nome</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Revisão</TableHead>
                  <TableHead className="w-10"></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {adsWithIssues.map((ad: any) => (
                  <TableRow key={ad.id}>
                    <TableCell className="font-medium">{ad.name}</TableCell>
                    <TableCell className="text-sm">{ad.effective_status}</TableCell>
                    <TableCell><AdReviewBadge reviewFeedback={ad.ad_review_feedback} /></TableCell>
                    <TableCell>
                      <Button variant="ghost" size="icon" onClick={() => navigate(`/ads/${ad.id}`)}>
                        <ExternalLink className="h-4 w-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <p className="text-center text-muted-foreground py-6">Nenhum anúncio com problemas de revisão.</p>
          )}
        </CardContent>
      </Card>

      {/* Pending review */}
      {adsWithoutFeedback.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Em Revisão ({adsWithoutFeedback.length})</CardTitle>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nome</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="w-10"></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {adsWithoutFeedback.slice(0, 20).map((ad: any) => (
                  <TableRow key={ad.id}>
                    <TableCell className="font-medium">{ad.name}</TableCell>
                    <TableCell className="text-sm">{ad.effective_status}</TableCell>
                    <TableCell>
                      <Button variant="ghost" size="icon" onClick={() => navigate(`/ads/${ad.id}`)}>
                        <ExternalLink className="h-4 w-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
