import { Outlet, useLocation } from "react-router-dom";
import { AnimatePresence, motion } from "motion/react";
import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/AppSidebar";

import { ThemeToggle } from "@/components/ThemeToggle";
import { Button } from "@/components/ui/button";
import { LogOut } from "lucide-react";
import { useAuthStore } from "@/store/useAuthStore";
import { AccountSelector } from "@/components/AccountSelector";
import { useProfile } from "@/hooks/useProfile";
import { useIntegrationsSync } from "@/hooks/useIntegrationsSync";
import { useAuth } from "@/contexts/AuthContext";

export function AppLayout() {
  const { clearFacebookConnection } = useAuthStore();
  const { user, signOut } = useAuth();
  useProfile();           // syncs Meta + Anthropic keys from vault
  useIntegrationsSync();  // syncs Pipedrive + Shopify + HubSpot from vault
  const userEmail = user?.email ?? null;

  const handleLogout = async () => {
    clearFacebookConnection();
    await signOut();
  };

  const location = useLocation();

  return (
    <SidebarProvider>
      
      <div className="min-h-screen flex w-full">
        <AppSidebar />
        <div className="flex-1 flex flex-col min-w-0">
          <header className="h-14 flex items-center justify-between border-b border-border/60 px-4 glass sticky top-0 z-30">
            <div className="flex items-center gap-3">
              <SidebarTrigger className="text-muted-foreground hover:text-foreground transition-colors" />
              <AccountSelector />
            </div>
            <div className="flex items-center gap-1">
              {userEmail && (
                <span className="text-xs text-muted-foreground hidden md:inline px-2 py-1 rounded-lg border border-transparent hover:border-border hover:bg-muted/50 transition-colors cursor-default">
                  {userEmail}
                </span>
              )}
              <ThemeToggle />
              <Button variant="ghost" size="icon" onClick={handleLogout} title="Sair" className="h-8 w-8 text-muted-foreground hover:text-destructive hover:bg-destructive/10">
                <LogOut className="h-4 w-4" />
              </Button>
            </div>
          </header>
          <main className="flex-1 overflow-auto p-4 md:p-6">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={location.pathname}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.22, ease: [0.4, 0, 0.2, 1] }}
              >
                <Outlet />
              </motion.div>
            </AnimatePresence>
          </main>
        </div>
      </div>
    </SidebarProvider>
  );
}
