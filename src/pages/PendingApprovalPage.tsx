import { useState } from "react";
import { Navigate } from "react-router-dom";
import { Clock, Loader2, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";

export default function PendingApprovalPage() {
  const { user, profile, isApproved, refreshProfile, signOut } = useAuth();
  const [refreshing, setRefreshing] = useState(false);

  if (!user) return <Navigate to="/auth" replace />;
  if (isApproved) return <Navigate to="/dashboard" replace />;

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await refreshProfile();
      toast.info("Status atualizado.");
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-gradient-to-br from-background to-muted/30">
      <Card className="w-full max-w-md shadow-xl">
        <CardContent className="pt-8 pb-8 text-center space-y-4">
          <div className="mx-auto h-16 w-16 rounded-full bg-amber-500/10 flex items-center justify-center">
            <Clock className="h-8 w-8 text-amber-500" />
          </div>
          <h1 className="text-2xl font-bold">Aguardando Aprovação</h1>
          <p className="text-muted-foreground">
            Olá, <span className="font-medium text-foreground">{profile?.full_name || "Usuário"}</span>! Sua
            conta foi criada com sucesso, mas ainda precisa ser aprovada por um administrador.
          </p>
          <p className="text-sm text-muted-foreground">
            Você receberá acesso assim que um administrador aprovar sua conta.
          </p>
          <div className="flex flex-col gap-2 pt-2">
            <Button onClick={handleRefresh} disabled={refreshing}>
              {refreshing ? (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              ) : (
                <RefreshCw className="h-4 w-4 mr-2" />
              )}
              Verificar novamente
            </Button>
            <Button variant="outline" onClick={signOut}>
              Fazer logout
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
