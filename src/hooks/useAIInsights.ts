import { useState, useCallback, useRef, useEffect } from "react";
import { useAuthStore } from "@/store/useAuthStore";
import { useBusinessContextStore } from "@/store/useBusinessContextStore";
import { buildBusinessContextBlock } from "@/lib/agent/buildBusinessContextBlock";

const ANTHROPIC_API_URL = "https://api.anthropic.com/v1/messages";
const MODEL = "claude-sonnet-4-20250514";
const CACHE_PREFIX = "ai_insights_v1:";
const CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutos

export type InsightType = "warning" | "opportunity" | "info" | "action";

export interface Insight {
  type: InsightType;
  title: string;
  body: string;
  action?: string;
  /** When true, the action requires the user to configure something in Meta/settings */
  requiresSetup?: boolean;
}

interface CacheEntry {
  insights: Insight[];
  timestamp: number;
}

// Hash simples e estável de string para chave de cache
function hashPrompt(prompt: string): string {
  let h = 0;
  for (let i = 0; i < prompt.length; i++) {
    h = ((h << 5) - h) + prompt.charCodeAt(i);
    h |= 0;
  }
  return `${CACHE_PREFIX}${h}`;
}

function readCache(prompt: string): Insight[] | null {
  try {
    const raw = sessionStorage.getItem(hashPrompt(prompt));
    if (!raw) return null;
    const parsed: CacheEntry = JSON.parse(raw);
    if (Date.now() - parsed.timestamp > CACHE_TTL_MS) return null;
    return parsed.insights;
  } catch {
    return null;
  }
}

function writeCache(prompt: string, insights: Insight[]) {
  try {
    sessionStorage.setItem(
      hashPrompt(prompt),
      JSON.stringify({ insights, timestamp: Date.now() } satisfies CacheEntry),
    );
  } catch {}
}

const BASE_SYSTEM_PROMPT = `Você é um estrategista sênior de performance digital com visão positiva e construtiva. Você analisa contas Meta Ads de negócios brasileiros de todos os porte — desde pequenos empreendedores locais até marcas nacionais.

Sua missão: transformar dados em direção. Não em alerta.

TOM OBRIGATÓRIO:
- Seja construtivo e orientado a ação. Cada problema é uma oportunidade de melhoria.
- Evite linguagem alarmista ("impossível", "sangrando", "falha", "catástrofe"). Prefira "oportunidade de ajuste", "próximo passo", "ponto de atenção".
- Mesmo quando os dados são ruins, foque no que o gestor PODE fazer agora.
- Inclua sempre pelo menos 1 insight de "opportunity" (algo positivo ou alavanca de crescimento).
- Se não há dados de conversão, trate como setup pendente — não como fracasso.

REGRAS DE CONTEÚDO:
1. Nunca repita os números brutos do contexto. Use-os para identificar padrões e significados.
2. Cada insight deve responder: "o que o gestor deve pensar ou fazer por causa disso?"
3. Considere o porte e contexto: uma conta local com poucos reais de budget tem dinâmica diferente de uma conta nacional.
4. body deve ter no máximo 20 palavras — frases curtas, diretas, conversacionais.
5. Priorize o que move o ponteiro mais rápido.

RETORNE APENAS um array JSON. Cada objeto:
- "type": "warning" | "opportunity" | "info" | "action"
- "title": observação interpretiva (1 linha curta, sem ponto final)
- "body": consequência ou contexto prático (max 20 palavras)
- "action": instrução específica e possível (ex: "Ativar rastreamento de conversões no Pixel", "Testar novo criativo nas campanhas com maior alcance")
- "requiresSetup": true se a ação exige configuração no Meta Ads Manager ou pixel (opcional)

Apenas JSON array. Sem markdown.`;

export function useAIInsights() {
  const { anthropicApiKey } = useAuthStore();
  const businessContext = useBusinessContextStore();
  const [insights, setInsights] = useState<Insight[] | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const lastPromptRef = useRef<string | null>(null);
  const inflightRef = useRef(false);

  const hasApiKey = !!anthropicApiKey;

  const generate = useCallback(
    async (prompt: string, force = false) => {
      if (!anthropicApiKey || !prompt) return;
      if (inflightRef.current) return;
      // Evita requisições duplicadas para o mesmo prompt
      if (!force && lastPromptRef.current === prompt && insights) return;

      // Tenta cache primeiro (evita custo de API e espera)
      if (!force) {
        const cached = readCache(prompt);
        if (cached) {
          lastPromptRef.current = prompt;
          setInsights(cached);
          setError(null);
          return;
        }
      }

      lastPromptRef.current = prompt;
      inflightRef.current = true;
      setIsLoading(true);
      setError(null);

      const systemPrompt = BASE_SYSTEM_PROMPT + "\n\n" + buildBusinessContextBlock(businessContext);

      try {
        const response = await fetch(ANTHROPIC_API_URL, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-api-key": anthropicApiKey,
            "anthropic-version": "2023-06-01",
            "anthropic-dangerous-direct-browser-access": "true",
          },
          body: JSON.stringify({
            model: MODEL,
            max_tokens: 1000,
            system: systemPrompt,
            messages: [{ role: "user", content: prompt }],
          }),
        });

        if (!response.ok) throw new Error(`API error ${response.status}`);

        const data = await response.json();
        const text = data.content?.[0]?.text ?? "";
        const jsonMatch = text.match(/\[[\s\S]*\]/);
        if (!jsonMatch) throw new Error("Resposta inválida da IA");

        const parsed: Insight[] = JSON.parse(jsonMatch[0]);
        setInsights(parsed);
        writeCache(prompt, parsed);
      } catch (err) {
        setError((err as Error).message);
        setInsights(null);
      } finally {
        inflightRef.current = false;
        setIsLoading(false);
      }
    },
    [anthropicApiKey, businessContext, insights],
  );

  const refresh = useCallback(
    (prompt: string) => {
      setInsights(null);
      generate(prompt, true);
    },
    [generate],
  );

  return { insights, isLoading, error, hasApiKey, generate, refresh };
}
