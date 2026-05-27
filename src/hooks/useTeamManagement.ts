import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { AppRole, TeamMember } from "@/types/auth";
import { useAuth } from "@/contexts/AuthContext";

export function useTeamManagement() {
  const queryClient = useQueryClient();
  const { user } = useAuth();

  const membersQuery = useQuery<TeamMember[]>({
    queryKey: ["team-members"],
    queryFn: async () => {
      const [{ data: profiles, error: pErr }, { data: roles, error: rErr }] = await Promise.all([
        supabase
          .from("profiles")
          .select("id, full_name, email, avatar_url, status, is_active, is_approved, created_at"),
        supabase.from("user_roles").select("user_id, role"),
      ]);
      if (pErr) throw pErr;
      if (rErr) throw rErr;

      const roleMap = new Map<string, AppRole>();
      (roles ?? []).forEach((r: any) => {
        const cur = roleMap.get(r.user_id);
        if (!cur || r.role === "admin" || (r.role === "supervisor" && cur === "agent")) {
          roleMap.set(r.user_id, r.role);
        }
      });

      return (profiles ?? []).map((p: any) => ({
        ...p,
        role: roleMap.get(p.id) ?? ("agent" as AppRole),
      }));
    },
    staleTime: 60_000,
  });

  const adminCount = (membersQuery.data ?? []).filter((m) => m.role === "admin").length;

  const approveMember = useMutation({
    mutationFn: async (userId: string) => {
      const { error } = await supabase
        .from("profiles")
        .update({ is_approved: true })
        .eq("id", userId);
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["team-members"] }),
  });

  const rejectMember = useMutation({
    mutationFn: async (userId: string) => {
      // Apenas marca como inativo + não aprovado (deletar requer service role)
      const { error } = await supabase
        .from("profiles")
        .update({ is_active: false, is_approved: false })
        .eq("id", userId);
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["team-members"] }),
  });

  const changeRole = useMutation({
    mutationFn: async ({ userId, newRole }: { userId: string; newRole: AppRole }) => {
      // Proteção: impedir remover último admin
      const target = (membersQuery.data ?? []).find((m) => m.id === userId);
      if (target?.role === "admin" && newRole !== "admin" && adminCount <= 1) {
        throw new Error("Não é possível remover o último administrador.");
      }
      // Remove roles anteriores e insere o novo
      const { error: delErr } = await supabase.from("user_roles").delete().eq("user_id", userId);
      if (delErr) throw delErr;
      const { error: insErr } = await supabase
        .from("user_roles")
        .insert({ user_id: userId, role: newRole });
      if (insErr) throw insErr;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["team-members"] }),
  });

  const deactivateMember = useMutation({
    mutationFn: async (userId: string) => {
      if (userId === user?.id) {
        throw new Error("Você não pode desativar a si mesmo.");
      }
      const target = (membersQuery.data ?? []).find((m) => m.id === userId);
      if (target?.role === "admin" && adminCount <= 1) {
        throw new Error("Não é possível desativar o último administrador.");
      }
      const { error } = await supabase
        .from("profiles")
        .update({ is_active: false })
        .eq("id", userId);
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["team-members"] }),
  });

  const reactivateMember = useMutation({
    mutationFn: async (userId: string) => {
      const { error } = await supabase
        .from("profiles")
        .update({ is_active: true })
        .eq("id", userId);
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["team-members"] }),
  });

  return {
    members: membersQuery.data ?? [],
    isLoading: membersQuery.isLoading,
    error: membersQuery.error,
    approveMember,
    rejectMember,
    changeRole,
    deactivateMember,
    reactivateMember,
    adminCount,
  };
}
