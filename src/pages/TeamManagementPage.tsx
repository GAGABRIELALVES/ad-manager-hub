import { useMemo, useState } from "react";
import { Loader2, MoreVertical, ShieldCheck, UserCheck, UserX, Users } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useTeamManagement } from "@/hooks/useTeamManagement";
import { useAuth } from "@/contexts/AuthContext";
import type { AppRole } from "@/types/auth";
import { toast } from "sonner";

const ROLE_LABEL: Record<AppRole, string> = {
  admin: "Administrador",
  supervisor: "Supervisor",
  agent: "Agente",
};

const ROLE_COLOR: Record<AppRole, string> = {
  admin: "bg-purple-500/15 text-purple-600 dark:text-purple-400 border-purple-500/30",
  supervisor: "bg-blue-500/15 text-blue-600 dark:text-blue-400 border-blue-500/30",
  agent: "bg-slate-500/15 text-slate-600 dark:text-slate-400 border-slate-500/30",
};

export default function TeamManagementPage() {
  const { user } = useAuth();
  const {
    members,
    isLoading,
    approveMember,
    changeRole,
    deactivateMember,
    reactivateMember,
  } = useTeamManagement();
  const [filter, setFilter] = useState<"all" | "pending" | "active" | "inactive">("all");

  const filtered = useMemo(() => {
    return members.filter((m) => {
      if (filter === "pending") return !m.is_approved;
      if (filter === "active") return m.is_active && m.is_approved;
      if (filter === "inactive") return !m.is_active;
      return true;
    });
  }, [members, filter]);

  const wrap = async (fn: () => Promise<void>, success: string) => {
    try {
      await fn();
      toast.success(success);
    } catch (err: any) {
      toast.error(err?.message || "Erro na operação");
    }
  };

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      <div className="flex items-center gap-3">
        <Users className="h-6 w-6 text-primary" />
        <div>
          <h1 className="text-2xl font-bold">Gerenciar equipe</h1>
          <p className="text-sm text-muted-foreground">
            Aprove novos membros, altere papéis e desative contas.
          </p>
        </div>
      </div>

      <Tabs value={filter} onValueChange={(v) => setFilter(v as any)}>
        <TabsList>
          <TabsTrigger value="all">Todos ({members.length})</TabsTrigger>
          <TabsTrigger value="pending">
            Pendentes ({members.filter((m) => !m.is_approved).length})
          </TabsTrigger>
          <TabsTrigger value="active">
            Ativos ({members.filter((m) => m.is_active && m.is_approved).length})
          </TabsTrigger>
          <TabsTrigger value="inactive">
            Inativos ({members.filter((m) => !m.is_active).length})
          </TabsTrigger>
        </TabsList>
      </Tabs>

      <Card>
        <CardHeader>
          <CardTitle>Membros</CardTitle>
          <CardDescription>{filtered.length} membro(s) encontrado(s)</CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="flex justify-center py-10">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : filtered.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-10">
              Nenhum membro encontrado.
            </p>
          ) : (
            <div className="divide-y">
              {filtered.map((m) => {
                const isSelf = m.id === user?.id;
                return (
                  <div key={m.id} className="flex items-center gap-4 py-3">
                    <Avatar>
                      <AvatarImage src={m.avatar_url ?? undefined} />
                      <AvatarFallback>
                        {(m.full_name || m.email || "?").slice(0, 2).toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="font-medium truncate">{m.full_name || "Sem nome"}</p>
                        {isSelf && (
                          <Badge variant="outline" className="text-xs">Você</Badge>
                        )}
                        {!m.is_approved && (
                          <Badge className="bg-amber-500/15 text-amber-600 border-amber-500/30 text-xs">
                            Pendente
                          </Badge>
                        )}
                        {!m.is_active && (
                          <Badge variant="destructive" className="text-xs">Inativo</Badge>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground truncate">{m.email}</p>
                    </div>
                    <Badge variant="outline" className={ROLE_COLOR[m.role]}>
                      {ROLE_LABEL[m.role]}
                    </Badge>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon" className="h-8 w-8">
                          <MoreVertical className="h-4 w-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuLabel>Ações</DropdownMenuLabel>
                        {!m.is_approved && (
                          <DropdownMenuItem
                            onClick={() =>
                              wrap(() => approveMember.mutateAsync(m.id), "Membro aprovado.")
                            }
                          >
                            <UserCheck className="h-4 w-4 mr-2" />
                            Aprovar
                          </DropdownMenuItem>
                        )}
                        <DropdownMenuSeparator />
                        <DropdownMenuLabel className="text-xs">Alterar papel</DropdownMenuLabel>
                        {(["admin", "supervisor", "agent"] as AppRole[]).map((r) => (
                          <DropdownMenuItem
                            key={r}
                            disabled={m.role === r}
                            onClick={() =>
                              wrap(
                                () =>
                                  changeRole.mutateAsync({ userId: m.id, newRole: r }),
                                `Papel alterado para ${ROLE_LABEL[r]}.`,
                              )
                            }
                          >
                            <ShieldCheck className="h-4 w-4 mr-2" />
                            {ROLE_LABEL[r]}
                          </DropdownMenuItem>
                        ))}
                        <DropdownMenuSeparator />
                        {m.is_active ? (
                          <DropdownMenuItem
                            disabled={isSelf}
                            onClick={() =>
                              wrap(() => deactivateMember.mutateAsync(m.id), "Membro desativado.")
                            }
                          >
                            <UserX className="h-4 w-4 mr-2" />
                            Desativar
                          </DropdownMenuItem>
                        ) : (
                          <DropdownMenuItem
                            onClick={() =>
                              wrap(() => reactivateMember.mutateAsync(m.id), "Membro reativado.")
                            }
                          >
                            <UserCheck className="h-4 w-4 mr-2" />
                            Reativar
                          </DropdownMenuItem>
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
