import { create } from 'zustand';
import { supabase } from '@/integrations/supabase/client';

export interface AdAccount {
  id: string;
  name: string;
  account_id: string;
  currency: string;
  timezone_name: string;
  account_status: number;
}

interface AuthState {
  token: string | null;
  selectedAccount: AdAccount | null;
  accounts: AdAccount[];
  isAllAccounts: boolean;
  anthropicApiKey: string | null;
  setToken: (token: string) => void;
  setSelectedAccount: (account: AdAccount) => void;
  setAccounts: (accounts: AdAccount[]) => void;
  setAllAccounts: (value: boolean) => void;
  setAnthropicApiKey: (key: string) => void;
  clearAnthropicApiKey: () => void;
  clearFacebookConnection: () => void;
  logout: () => void;
}

const initialIsAll = localStorage.getItem('fb_all_accounts') === '1';

export const useAuthStore = create<AuthState>((set) => ({
  token: localStorage.getItem('fb_access_token'),
  selectedAccount: JSON.parse(localStorage.getItem('fb_account') || 'null'),
  accounts: [],
  isAllAccounts: initialIsAll,
  anthropicApiKey: localStorage.getItem('anthropic_api_key'),
  setToken: (token) => {
    localStorage.setItem('fb_access_token', token);
    set({ token });
  },
  setSelectedAccount: (account) => {
    localStorage.setItem('fb_account', JSON.stringify(account));
    localStorage.setItem('fb_all_accounts', '0');
    set({ selectedAccount: account, isAllAccounts: false });
  },
  setAccounts: (accounts) => set({ accounts }),
  setAllAccounts: (value) => {
    localStorage.setItem('fb_all_accounts', value ? '1' : '0');
    set({ isAllAccounts: value });
  },
  setAnthropicApiKey: (key) => {
    localStorage.setItem('anthropic_api_key', key);
    set({ anthropicApiKey: key });
  },
  clearAnthropicApiKey: () => {
    localStorage.removeItem('anthropic_api_key');
    set({ anthropicApiKey: null });
  },
  clearFacebookConnection: () => {
    localStorage.removeItem('fb_access_token');
    localStorage.removeItem('fb_account');
    localStorage.removeItem('fb_all_accounts');
    set({ token: null, selectedAccount: null, accounts: [], isAllAccounts: false });
  },
  logout: () => {
    localStorage.removeItem('fb_access_token');
    localStorage.removeItem('fb_account');
    localStorage.removeItem('anthropic_api_key');
    localStorage.removeItem('fb_all_accounts');
    set({ token: null, selectedAccount: null, accounts: [], isAllAccounts: false, anthropicApiKey: null });
    supabase.auth.signOut();
  },
}));
