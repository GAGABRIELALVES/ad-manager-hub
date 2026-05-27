export type AppRole = "admin" | "supervisor" | "agent";

export interface AuthProfile {
  id: string;
  email: string | null;
  full_name: string | null;
  avatar_url: string | null;
  status: "online" | "offline" | "away" | "busy" | null;
  is_active: boolean;
  is_approved: boolean;
  onboarding_completed: boolean;
  fb_access_token: string | null;
  fb_account_json: Record<string, any> | null;
  fb_account_id: string | null;
  anthropic_api_key: string | null;
  created_at: string;
  updated_at: string;
}

export interface TeamMember {
  id: string;
  full_name: string | null;
  email: string | null;
  avatar_url: string | null;
  status: string | null;
  is_active: boolean;
  is_approved: boolean;
  role: AppRole;
  created_at: string;
}
