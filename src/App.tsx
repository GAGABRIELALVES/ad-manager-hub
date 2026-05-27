// Ad Manager Hub - Main App
import { Suspense } from "react";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { ThemeProvider } from "@/components/ThemeProvider";
import { AppLayout } from "./components/AppLayout";
import { ProtectedRoute } from "./components/ProtectedRoute";
import { OnboardingGuard } from "./components/OnboardingGuard";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { AuthProvider } from "./contexts/AuthContext";
import { Loader2 } from "lucide-react";
import { lazyWithRetry } from "./lib/lazyWithRetry";

const DashboardPage = lazyWithRetry(() => import("./pages/DashboardPage"));
const CampaignsPage = lazyWithRetry(() => import("./pages/CampaignsPage"));
const CampaignDetailPage = lazyWithRetry(() => import("./pages/CampaignDetailPage"));
const CampaignCreatePage = lazyWithRetry(() => import("./pages/CampaignCreatePage"));
const CampaignEditPage = lazyWithRetry(() => import("./pages/CampaignEditPage"));
const AdSetsPage = lazyWithRetry(() => import("./pages/AdSetsPage"));
const AdSetDetailPage = lazyWithRetry(() => import("./pages/AdSetDetailPage"));
const AdSetCreatePage = lazyWithRetry(() => import("./pages/AdSetCreatePage"));
const AdSetEditPage = lazyWithRetry(() => import("./pages/AdSetEditPage"));
const AdsPage = lazyWithRetry(() => import("./pages/AdsPage"));
const AdDetailPage = lazyWithRetry(() => import("./pages/AdDetailPage"));
const AdCreatePage = lazyWithRetry(() => import("./pages/AdCreatePage"));
const AdEditPage = lazyWithRetry(() => import("./pages/AdEditPage"));
const SettingsPage = lazyWithRetry(() => import("./pages/SettingsPage"));
const MediaPage = lazyWithRetry(() => import("./pages/MediaPage"));
const AudiencesPage = lazyWithRetry(() => import("./pages/AudiencesPage"));
const TargetingExplorerPage = lazyWithRetry(() => import("./pages/TargetingExplorerPage"));
const CreativesPage = lazyWithRetry(() => import("./pages/CreativesPage"));
const CreativeCreatePage = lazyWithRetry(() => import("./pages/CreativeCreatePage"));
const CreativeEditPage = lazyWithRetry(() => import("./pages/CreativeEditPage"));
const ScaleCalculatorPage = lazyWithRetry(() => import("./pages/ScaleCalculatorPage"));
const OptimizerPage = lazyWithRetry(() => import("./pages/OptimizerPage"));
const DiagnosticPage = lazyWithRetry(() => import("./pages/DiagnosticPage"));
const AICopyGeneratorPage = lazyWithRetry(() => import("./pages/AICopyGeneratorPage"));
const ActivityLogPage = lazyWithRetry(() => import("./pages/ActivityLogPage"));
const AutomatedRulesPage = lazyWithRetry(() => import("./pages/AutomatedRulesPage"));
const BusinessContextPage = lazyWithRetry(() => import("./pages/BusinessContextPage"));
const ABTestPage = lazyWithRetry(() => import("./pages/ABTestPage"));
const AgentPage = lazyWithRetry(() => import("./pages/AgentPage"));
const PixelsPage = lazyWithRetry(() => import("./pages/PixelsPage"));
const NotificationsPage = lazyWithRetry(() => import("./pages/NotificationsPage"));
const ReportsPage = lazyWithRetry(() => import("./pages/ReportsPage"));
const IntegrationsPage = lazyWithRetry(() => import("./pages/IntegrationsPage"));
const CRMPage = lazyWithRetry(() => import("./pages/CRMPage"));
const AuthPage = lazyWithRetry(() => import("./pages/AuthPage"));
const OnboardingPage = lazyWithRetry(() => import("./pages/OnboardingPage"));
const PendingApprovalPage = lazyWithRetry(() => import("./pages/PendingApprovalPage"));
const SecuritySettingsPage = lazyWithRetry(() => import("./pages/SecuritySettingsPage"));
const TeamManagementPage = lazyWithRetry(() => import("./pages/TeamManagementPage"));
const NotFound = lazyWithRetry(() => import("./pages/NotFound"));

const PageLoader = () => (
  <div className="min-h-screen flex items-center justify-center">
    <Loader2 className="h-8 w-8 animate-spin text-primary" />
  </div>
);

const RootRedirect = () => {
  return <Navigate to="/auth" replace />;
};

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
      refetchOnMount: false,
      refetchOnReconnect: false,
      staleTime: 5 * 60 * 1000, // 5min — dados ficam "frescos"
      gcTime: 30 * 60 * 1000, // 30min — mantém em cache para navegação rápida
    },
  },
});

const App = () => (
  <ErrorBoundary>
    <QueryClientProvider client={queryClient}>
      <ThemeProvider attribute="class" defaultTheme="light" enableSystem disableTransitionOnChange>
        <TooltipProvider>
          <Toaster />
          <Sonner />
          <BrowserRouter>
            <AuthProvider>
              <Suspense fallback={<PageLoader />}>
                <Routes>
                  <Route path="/auth" element={<AuthPage />} />
                  <Route path="/login" element={<Navigate to="/auth" replace />} />
                  <Route path="/pending-approval" element={<PendingApprovalPage />} />
                  <Route path="/onboarding" element={<ProtectedRoute><OnboardingPage /></ProtectedRoute>} />
                  <Route path="/" element={<RootRedirect />} />
                  <Route element={<ProtectedRoute><OnboardingGuard><AppLayout /></OnboardingGuard></ProtectedRoute>}>
                    <Route path="/dashboard" element={<DashboardPage />} />
                    <Route path="/campaigns" element={<CampaignsPage />} />
                    <Route path="/campaigns/new" element={<CampaignCreatePage />} />
                    <Route path="/campaigns/:id" element={<CampaignDetailPage />} />
                    <Route path="/campaigns/:id/edit" element={<CampaignEditPage />} />
                    <Route path="/adsets" element={<AdSetsPage />} />
                    <Route path="/adsets/new" element={<AdSetCreatePage />} />
                    <Route path="/adsets/:id" element={<AdSetDetailPage />} />
                    <Route path="/adsets/:id/edit" element={<AdSetEditPage />} />
                    <Route path="/ads" element={<AdsPage />} />
                    <Route path="/ads/new" element={<AdCreatePage />} />
                    <Route path="/ads/:id" element={<AdDetailPage />} />
                    <Route path="/ads/:id/edit" element={<AdEditPage />} />
                    <Route path="/creatives" element={<CreativesPage />} />
                    <Route path="/creatives/new" element={<CreativeCreatePage />} />
                    <Route path="/creatives/:id/edit" element={<CreativeEditPage />} />
                    <Route path="/media" element={<MediaPage />} />
                    <Route path="/audiences" element={<AudiencesPage />} />
                    <Route path="/targeting" element={<TargetingExplorerPage />} />
                    <Route path="/activity" element={<ActivityLogPage />} />
                    <Route path="/ai/optimizer" element={<OptimizerPage />} />
                    <Route path="/ai/diagnostic" element={<DiagnosticPage />} />
                    <Route path="/ai/scale-calculator" element={<ScaleCalculatorPage />} />
                    <Route path="/ai/copy-generator" element={<AICopyGeneratorPage />} />
                    <Route path="/ai/rules" element={<AutomatedRulesPage />} />
                    <Route path="/ai/strategy" element={<BusinessContextPage />} />
                    <Route path="/ai/ab-test" element={<ABTestPage />} />
                    <Route path="/ai/agent" element={<AgentPage />} />
                    <Route path="/pixels" element={<PixelsPage />} />
                    <Route path="/notifications" element={<NotificationsPage />} />
                    <Route path="/reports" element={<ReportsPage />} />
                    <Route path="/integrations" element={<IntegrationsPage />} />
                    <Route path="/crm" element={<CRMPage />} />
                    <Route path="/settings" element={<SettingsPage />} />
                    <Route
                      path="/settings/security"
                      element={
                        <ProtectedRoute allowedRoles={["admin"]}>
                          <SecuritySettingsPage />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/settings/team"
                      element={
                        <ProtectedRoute allowedRoles={["admin"]}>
                          <TeamManagementPage />
                        </ProtectedRoute>
                      }
                    />
                  </Route>
                  <Route path="*" element={<NotFound />} />
                </Routes>
              </Suspense>
            </AuthProvider>
          </BrowserRouter>
        </TooltipProvider>
      </ThemeProvider>
    </QueryClientProvider>
  </ErrorBoundary>
);

export default App;
