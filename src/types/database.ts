export interface Profile {
  id: string;
  email: string | null;
  full_name: string | null;
  avatar_url: string | null;
  status: "online" | "offline" | "away" | "busy" | null;
  is_active: boolean;
  is_approved: boolean;
  fb_access_token: string | null;
  fb_account_id: string | null;
  fb_account_json: Record<string, any> | null;
  anthropic_api_key: string | null;
  onboarding_completed: boolean;
  created_at: string;
  updated_at: string;
}

export interface CopyHistoryRow {
  id: string;
  user_id: string;
  product_description: string;
  target_audience: string;
  tone: string;
  objective: string;
  framework: string;
  variations: { primaryText: string; headline: string; description: string }[];
  variation_count: number;
  created_at: string;
}
