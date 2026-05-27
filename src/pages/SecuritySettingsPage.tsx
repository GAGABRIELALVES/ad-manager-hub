import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import { AlertCircle, Loader2, Plus, Shield, X } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

const DOMAIN_REGEX = /^([a-zA-Z0-9-]+\.)+[a-zA-Z]{2,}$/;

interface ConfigRow {
  key: string;
  value: string;
}

export default function SecuritySettingsPage() {
  const queryClient = useQueryClient();
  const [domainInput, setDomainInput] = useState("");

  const configQuery = useQuery<ConfigRow[]>({
    queryKey: ["project-config"],
    queryFn: async () => {
      const { data, error } = await supabase.from("project_config").select("key,value");
      if (error) throw error;
      return data ?? [];
    },
  });

  const map = useMemo(() => {
    const m = new Map<string, string>();
    (configQuery.data ?? []).forEach((r) => m.set(r.key, r.value));
    return m;
  }, [configQuery.data]);

  const requireApproval = map.get("require_account_approval") === "true";
  const restrictDomain = map.get("restrict_signup_by_domain") === "true";
  const domains = useMemo(
    () =>
      (map.get("allowed_email_domains") ?? "")
        .split(",")
        .map((d) => d.trim())
        .filter(Boolean),
    [map],
  );

  const updateConfig = useMutation({
    mutationFn: async ({ key, value }: { key: string; value: string }) => {
      const { error } = await supabase
        .from("project_config")
        .update({ value, updated_at: new Date().toISOString() })
        .eq("key", key);
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["project-config"] }),
    onError: (err: any) => toast.error(err?.message || "Erro ao salvar"),
  });

  useEffect(() => {
    document.title = "Segurança | Ad Manager Hub";
  }, []);

  const handleAddDomain = async () => {
    const d = domainInput.trim().toLowerCase();
    if (!DOMAIN_REGEX.test(d)) {
      toast.error("Domínio inválido. Ex: empresa.com");
      return;
    }
    if (domains.includes(d)) {
      toast.error("Domínio já adicionado.");
      return;
    }
    const next = [...domains, d].join(",");
    await updateConfig.mutateAsync({ key: "allowed_email_domains", value: next });
    setDomainInput("");
    toast.success("Domínio adicionado.");
  };

  const handleRemoveDomain = async (d: string) => {
    const next = domains.filter((x) => x !== d).join(",");
    await updateConfig.mutateAsync({ key: "allowed_email_domains", value: next });
    toast.success("Domínio removido.");
  };

  if (configQuery.isLoading) {
    return (
      <div className="flex justify-center py-10">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-3xl mx-auto">
      <div className="flex items-center gap-3">
        <Shield className="h-6 w-6 text-primary" />
        <div>
          <h1 className="text-2xl font-bold">Segurança</h1>
          <p className="text-sm text-muted-foreground">
            Controle quem pode se cadastrar e como novas contas são liberadas.
          </p>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Aprovação de contas</CardTitle>
          <CardDescription>
            Quando ativo, novos usuários precisarão ser aprovados por um administrador
            antes de acessar a plataforma.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between gap-4">
            <Label htmlFor="require-approval" className="flex-1">
              Exigir aprovação para novas contas
            </Label>
            <Switch
              id="require-approval"
              checked={requireApproval}
              onCheckedChange={(v) =>
                updateConfig.mutate({
                  key: "require_account_approval",
                  value: v ? "true" : "false",
                })
              }
            />
          </div>
          <Alert>
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>
              O primeiro usuário cadastrado (administrador) é sempre aprovado automaticamente.
            </AlertDescription>
          </Alert>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Restrição por domínio</CardTitle>
          <CardDescription>
            Quando ativo, apenas emails dos domínios listados poderão se cadastrar.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between gap-4">
            <Label htmlFor="restrict-domain" className="flex-1">
              Restringir cadastro por domínio de email
            </Label>
            <Switch
              id="restrict-domain"
              checked={restrictDomain}
              onCheckedChange={(v) =>
                updateConfig.mutate({
                  key: "restrict_signup_by_domain",
                  value: v ? "true" : "false",
                })
              }
            />
          </div>

          {restrictDomain && (
            <>
              <div className="flex gap-2">
                <Input
                  placeholder="empresa.com"
                  value={domainInput}
                  onChange={(e) => setDomainInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleAddDomain();
                    }
                  }}
                />
                <Button onClick={handleAddDomain} type="button">
                  <Plus className="h-4 w-4 mr-1" />
                  Adicionar
                </Button>
              </div>

              {domains.length === 0 ? (
                <Alert variant="destructive">
                  <AlertCircle className="h-4 w-4" />
                  <AlertDescription>
                    Atenção: nenhum domínio configurado. Nenhum novo cadastro será permitido.
                  </AlertDescription>
                </Alert>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {domains.map((d) => (
                    <Badge key={d} variant="secondary" className="pl-2 pr-1 py-1 gap-1">
                      {d}
                      <button
                        onClick={() => handleRemoveDomain(d)}
                        className="ml-1 rounded hover:bg-destructive/20 p-0.5"
                        aria-label={`Remover ${d}`}
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </Badge>
                  ))}
                </div>
              )}

              <Alert>
                <AlertCircle className="h-4 w-4" />
                <AlertDescription>
                  O primeiro usuário (administrador) sempre pode se cadastrar
                  independente do domínio.
                </AlertDescription>
              </Alert>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
