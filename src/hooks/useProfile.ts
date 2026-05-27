import { useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Profile } from "@/types/database";
import { useAuthStore } from "@/store/useAuthStore";
import { useAuth } from "@/contexts/AuthContext";

interface ProfileUpdate {
  fb_access_token?: string | null;
  fb_account_json?: Record<string, any> | null;
  fb_account_id?: string | null;
  anthropic_api_key?: string | null;
  onboarding_completed?: boolean;
}

async function fetchProfile(userId: string): Promise<Profile | null> {

  const { data, error } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", userId)
    .single();

  // PGRST116 = no rows — auto-create the profile
  if (error && error.code === "PGRST116") {
    const { data: created, error: insertErr } = await supabase
      .from("profiles")
      .upsert({ id: userId }, { onConflict: "id" })
      .select("*")
      .single();
    if (insertErr) throw insertErr;
    return created as unknown as Profile;
  }

  // PGRST205 = table not found
  if (error && error.code === "PGRST205") return null;
  if (error) throw error;
  return data as unknown as Profile | null;
}

async function upsertProfile(updates: ProfileUpdate): Promise<void> {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session?.user.id) throw new Error("Não autenticado");

  const { error } = await supabase
    .from("profiles")
    .upsert({ id: session.user.id, ...updates })
    .eq("id", session.user.id);

  if (error) throw error;
}

export function useProfile() {
  const queryClient = useQueryClient();
  const { setToken, setSelectedAccount, setAnthropicApiKey } = useAuthStore();
  const { user, isLoading: authLoading } = useAuth();

  const profileQuery = useQuery({
    queryKey: ["profile", user?.id],
    queryFn: () => fetchProfile(user!.id),
    staleTime: Infinity,
    gcTime: Infinity,
    retry: 1,
    enabled: !authLoading && !!user,
  });

  // Sync profile data to sessionStorage + Zustand when loaded
  useEffect(() => {
    const profile = profileQuery.data;
    if (!profile) return;

    if (profile.fb_access_token) {
      localStorage.setItem("fb_access_token", profile.fb_access_token);
      setToken(profile.fb_access_token);
    }

    if (profile.fb_account_json) {
      localStorage.setItem("fb_account", JSON.stringify(profile.fb_account_json));
      setSelectedAccount(profile.fb_account_json as any);
    }

    if (profile.anthropic_api_key) {
      localStorage.setItem("anthropic_api_key", profile.anthropic_api_key);
      setAnthropicApiKey(profile.anthropic_api_key);
    }
  }, [profileQuery.data, setToken, setSelectedAccount, setAnthropicApiKey]);

  const saveProfileMutation = useMutation({
    mutationFn: upsertProfile,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["profile"] });
    },
  });

  return {
    profile: profileQuery.data,
    isLoading: profileQuery.isLoading,
    saveProfile: saveProfileMutation.mutateAsync,
    isSaving: saveProfileMutation.isPending,
  };
}
