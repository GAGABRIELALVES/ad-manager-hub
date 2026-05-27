# Ad Manager Hub

Plataforma completa de gestão de anúncios Facebook/Meta Ads, substituindo o Meta Ads Manager nativo.

## Comandos

```bash
npm run dev          # Dev server na porta 8080
npm run build        # Build de produção (SEMPRE rodar após mudanças para verificar)
npm run lint         # ESLint
npm run test         # Vitest (run once)
npm run test:watch   # Vitest (watch mode)
```

## Stack

- **Frontend**: React 18 + TypeScript 5.8 + Vite + TailwindCSS + shadcn/ui (Radix)
- **API**: Facebook Graph API v22.0 (chamadas client-side via `graphClient.ts`)
- **Data Fetching**: TanStack React Query 5
- **State**: Zustand (auth) com localStorage
- **Backend**: Supabase (auth + profiles + rules + user_tokens + saved_reports)
- **Charts**: Recharts (LineChart, BarChart, PieChart)
- **Icons**: Lucide React
- **AI**: Anthropic API (geração de copy, otimizações)
- **Idioma UI**: Português (pt-BR) — todo texto visível ao usuário deve ser em português

## Estrutura do Projeto

```
src/
├── App.tsx                      # Rotas (React Router 6, lazy-loaded)
├── components/                  # Componentes reutilizáveis (shadcn/ui + custom)
├── pages/                       # 34 páginas (CRUD, analytics, AI, settings)
├── hooks/                       # 30 hooks (um por domínio)
├── lib/facebook-api/            # 17 módulos da Graph API v22.0
├── store/useAuthStore.ts        # Zustand: token, selectedAccount, anthropicApiKey
├── integrations/supabase/       # Client Supabase + types gerados
└── config.ts                    # Configuração geral
```

## REGRA CRÍTICA: Imports da Facebook API

```typescript
// ❌ ERRADO — resolve para o arquivo LEGADO facebook-api.ts (v21.0)
import { listAdAccounts } from "@/lib/facebook-api";

// ✅ CORRETO — importar do submodulo específico
import { listAdAccounts } from "@/lib/facebook-api/index";
import { getAdsByAccount } from "@/lib/facebook-api/ads";
import { createCampaign } from "@/lib/facebook-api/mutations";
import { getAccountInsights } from "@/lib/facebook-api/insights";
```

O arquivo `src/lib/facebook-api.ts` (sem barra) é legado e NÃO deve ser usado.
O diretório `src/lib/facebook-api/` contém a API modular atual.

## Módulos da API (`src/lib/facebook-api/`)

| Arquivo | Responsabilidade |
|---------|------------------|
| `graphClient.ts` | HTTP client base (fetch, auth headers, v22.0) |
| `accounts.ts` | listAdAccounts, getAdAccountDetails, getAccountBilling |
| `campaigns.ts` | CRUD de campanhas |
| `adsets.ts` | CRUD de ad sets |
| `ads.ts` | CRUD de anúncios + preview |
| `insights.ts` | Métricas de performance (account/campaign/adset/ad level) |
| `mutations.ts` | Criação de criativos, bulk update, delete |
| `targeting.ts` | Interesses, geo, comportamentos, reach estimate |
| `audiences.ts` | Custom + Lookalike audiences |
| `media.ts` | Upload de imagens e vídeos |
| `activities.ts` | Log de atividades da conta |
| `comments.ts` | Comentários de anúncios |
| `pixels.ts` | Pixels + conversões customizadas |
| `catalogs.ts` | Catálogos de produtos |
| `creatives.ts` | Criativos de anúncios |
| `index.ts` | Barrel exports (re-exporta tudo) |
| `types.ts` | Tipos TypeScript compartilhados |

## Rotas

### Core
- `/dashboard` — KPIs, gráfico diário, top 5 campanhas
- `/campaigns` `/campaigns/:id` `/campaigns/new` `/campaigns/:id/edit`
- `/adsets` `/adsets/:id` `/adsets/new` `/adsets/:id/edit`
- `/ads` `/ads/:id` `/ads/new` `/ads/:id/edit`
- `/creatives` `/creatives/new` `/creatives/:id/edit`

### Ferramentas
- `/media` — Upload de imagens/vídeos
- `/audiences` — Públicos custom e lookalike
- `/targeting` — Explorador de targeting
- `/pixels` — Pixels e conversões customizadas
- `/catalogs` — Catálogos de produtos
- `/reports` — Relatórios salvos (requer migration Supabase)
- `/notifications` — Alertas de revisão/rejeição de anúncios
- `/activity` — Log de atividades
- `/settings` — Integrações (Meta API, Anthropic) + billing

### IA & Automação
- `/ai/optimizer` — Otimizador de campanhas
- `/ai/diagnostic` — Diagnóstico de conta
- `/ai/scale-calculator` — Calculadora de escala
- `/ai/copy-generator` — Gerador de copy com Claude
- `/ai/rules` — Regras automatizadas
- `/ai/ab-test` — Testes A/B

## Padrões de Código

### Hooks
- Um hook por domínio: `useAds.ts`, `useCampaigns.ts`, `useAdMutations.ts`, etc.
- Query keys seguem padrão: `["entity", accountId]` ou `["entity-detail", entityId]`
- Mutations invalidam queries relacionadas via `queryClient.invalidateQueries`

### Valores monetários
- API Facebook usa **centavos**: `daily_budget: 5000` = R$ 50,00
- Sempre multiplicar input do usuário por 100 antes de enviar
- Sempre dividir por 100 ao exibir

### Supabase — tabelas fora dos types gerados
```typescript
// Workaround para tabelas não presentes nos types gerados
await (supabase as any).from("user_tokens").upsert({...});
await (supabase as any).from("saved_reports").select("*");
```

### Componentes importantes
- `AdReviewBadge` — prop é `reviewFeedback` (NÃO `feedback`)
- `DaypartingGrid` — Facebook usa 0=Sunday, grid usa 0=Monday (mapeado via DAY_MAP)
- `PlacementSelector` — exporta `PlacementConfig` e `DEFAULT_PLACEMENTS`
- `AttributionSelector` — retorna string comma-separated, splittar para array
- `BreakdownCharts` — requer `entityId`, `entityType`, `datePreset`

### Pages
- Todas lazy-loaded via `React.lazy` em App.tsx
- Padrão de ConnectionBanner quando não conectado
- Formatação: `formatCurrency()`, `formatNumber()`, `formatPercent()` definidas localmente em cada page

## Variáveis de Ambiente

```
VITE_SUPABASE_URL=https://...supabase.co
VITE_SUPABASE_ANON_KEY=...
VITE_SUPABASE_PUBLISHABLE_KEY=...
```

Token Facebook e API key Anthropic são armazenados no Zustand (sessionStorage/localStorage) e no Supabase (profiles + user_tokens).

## Pendências Conhecidas

1. **Migration Supabase `saved_reports`** — tabela necessária para a página de Relatórios:
```sql
CREATE TABLE saved_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  config JSONB NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);
ALTER TABLE saved_reports ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage own reports" ON saved_reports
  FOR ALL USING (auth.uid() = user_id);
```

## Git

- Branch principal: `main`
- Deploy via Lovable (auto-deploy on push)
- Sempre rodar `npm run build` antes de commitar para garantir 0 erros
- Commit messages em inglês
