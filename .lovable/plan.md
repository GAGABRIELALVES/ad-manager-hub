
## Objetivo
Adicionar um seletor de contas de anúncios no topo do Dashboard, ao lado esquerdo dos filtros de período. A seleção será global (Zustand), refletindo em todas as outras telas que já leem `selectedAccount`. Suporta busca, opção "Todas as contas" (dados agregados) e estado vazio quando não há contas conectadas.

## Mudanças

### 1. Estado global (`src/store/useAuthStore.ts`)
- Manter `selectedAccount` (compatível com telas existentes).
- Adicionar `accounts: AdAccount[]` (lista carregada da API) com `setAccounts(list)`.
- Adicionar `isAllAccounts: boolean` + `setAllAccounts()` para representar a opção "Todas as contas".
- Quando `isAllAccounts = true`, `selectedAccount` permanece como referência sentinel (`{ id: "all", name: "Todas as contas", account_id: "all", ... }`) para que telas existentes que dependem de `accountId` consigam detectar o modo agregado (ou ignorá-lo, exibindo banner "selecione uma conta única").
- Persistência via `localStorage` (já existente).

### 2. Novo componente `src/components/AccountSelector.tsx`
- Usa `useQuery(["ad-accounts"], listAdAccounts)` para buscar todas as contas (já vem com paginação completa de `accounts.ts`).
- UI baseada em `Popover` + `Command` (shadcn/ui, padrão de combobox com busca) — evita o bug de TabsContent/Select com strings longas mencionado nas memórias.
- Trigger: botão com largura ~280px, fundo `bg-card`/`glass`, borda `border-border`, ícone Meta (SVG inline ou `lucide` `Facebook`) + nome da conta + ID `act_xxx` truncado.
- Conteúdo do popover:
  - Campo `<CommandInput placeholder="Buscar conta..." />`.
  - Item fixo no topo: "Todas as contas" (com ícone agregador, ex: `Layers`).
  - Lista: `name + account_id` (ex.: "Cbb Express Anúncios — act_123456789"), com check no item ativo.
  - Estado de loading: skeleton de 4 linhas.
  - Estado vazio (nenhuma conta retornada): texto + botão "Conectar conta da Meta" que navega para `/settings`.
- Ao selecionar, chama `setSelectedAccount(acc)` ou `setAllAccounts()` no Zustand e fecha popover. Sincroniza `accounts` no store após o fetch.

### 3. Dashboard (`src/pages/DashboardPage.tsx`)
- Inserir `<AccountSelector />` no header (linha 321), antes do botão "Comparar".
- Ler `isAllAccounts` do store.
- Quando `isAllAccounts`, executar fetch agregado:
  - Buscar `useAccountInsights` para cada conta em paralelo via `useQueries` (novo helper `useAggregatedAccountInsights(accountIds, params)` em `src/hooks/useAccountInsights.ts`).
  - Somar: `spend`, `impressions`, `clicks`, `reach`, `conversions`, `revenue`, `action_values`, `purchase_roas` (recalcular ROAS = soma(receita)/soma(gasto)).
  - Recalcular médias ponderadas: `ctr = clicks/impressions*100`, `cpc = spend/clicks`, `cpm = spend/impressions*1000`.
  - Daily trend agregado: mesclar por `date_start` e somar.
  - Top campanhas agregadas: concatenar resultados e ordenar por `spend` desc, slice(50).
- Enquanto qualquer query do conjunto está em loading, exibir skeletons (já existe `Skeleton`/`KpiCardWithDelta` com `isLoading`) — passar `isLoading` agregado para todos os cards.
- Esconder/desabilitar `useAccountBilling` e `Shopify revenue` no modo "Todas as contas" (não fazem sentido por agregação).

### 4. Compatibilidade com outras telas
- Telas existentes (`Campaigns`, `AdSets`, `Ads`, etc.) leem `selectedAccount.id`. No modo "all":
  - O sentinel `id = "all"` faria as APIs falharem.
  - Solução mínima e segura: adicionar guard nos hooks `useCampaigns/useAdSets/useAds` para tratar `accountId === "all"` como "não selecionado" e exibir um banner discreto: "Selecione uma única conta para gerenciar campanhas." (sem alterar lógica de fetch).
- O Dashboard é o único consumidor que sabe agregar; isso casa com o requisito ("outras telas usam o mesmo filtro" — vão ver a conta única selecionada; quando "Todas", mostram o banner).

### 5. Cache & invalidação
- React Query key da lista: `["ad-accounts"]`, `staleTime: 5 min`.
- Refetch ao trocar de conta nos hooks de insights acontece naturalmente via mudança da query key (que já inclui `accountId` + `dateParams`).

## Detalhes técnicos
- Componentes shadcn usados: `Popover`, `Command`, `CommandInput`, `CommandList`, `CommandItem`, `CommandEmpty`, `Button`, `Skeleton`.
- Tipos: estender `AdAccount` no store para incluir `account_id` (já está).
- A função `listAdAccounts()` em `src/lib/facebook-api/accounts.ts` já retorna todas as contas (paginação + Business Manager fallback) — reutilizar sem mudanças.
- Não tocar em `src/lib/facebook-api.ts` (legado).

## Fora de escopo
- Refatorar páginas de gestão para também agregar "Todas as contas" (apenas Dashboard agrega nesta entrega).
- Persistir ordem/favoritos de contas.
