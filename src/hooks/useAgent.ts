import { useState, useCallback, useRef } from "react";
import { useAuthStore } from "@/store/useAuthStore";
import { AGENT_TOOLS } from "@/lib/agent/tools";
import { executeToolCall } from "@/lib/agent/executor";
import { buildAgentSystemPrompt } from "@/lib/agent/systemPrompt";
import { useBusinessContextStore } from "@/store/useBusinessContextStore";
import { useIntegrationsStore } from "@/store/useIntegrationsStore";

const ANTHROPIC_API_URL = "https://api.anthropic.com/v1/messages";
const MODEL = "claude-sonnet-4-20250514";

export interface ToolAction {
  toolName: string;
  input: Record<string, any>;
  result: string;
  status: "success" | "error";
}

export interface AgentMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  toolActions?: ToolAction[];
  timestamp: Date;
}

export function useAgent() {
  const { anthropicApiKey, selectedAccount } = useAuthStore();
  const [messages, setMessages] = useState<AgentMessage[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  // Maintains full Claude API conversation history (with tool_use/tool_result blocks)
  const apiHistoryRef = useRef<any[]>([]);

  const sendMessage = useCallback(
    async (userText: string) => {
      if (!anthropicApiKey || !selectedAccount) return;

      // Add user message to UI
      const userMsg: AgentMessage = {
        id: crypto.randomUUID(),
        role: "user",
        content: userText,
        timestamp: new Date(),
      };
      setMessages((prev) => [...prev, userMsg]);

      // Add to API history
      apiHistoryRef.current = [
        ...apiHistoryRef.current,
        { role: "user", content: userText },
      ];

      setIsLoading(true);
      const toolActions: ToolAction[] = [];

      try {
        let loopMessages = [...apiHistoryRef.current];

        // Agentic loop: keep calling until Claude stops using tools
        while (true) {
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
              max_tokens: 2048,
              system: buildAgentSystemPrompt(
                selectedAccount.name,
                useBusinessContextStore.getState(),
                {
                  pipedrive: useIntegrationsStore.getState().pipedrive.isConnected,
                  shopify:   useIntegrationsStore.getState().shopify.isConnected,
                  hubspot:   useIntegrationsStore.getState().hubspot.isConnected,
                },
              ),
              tools: AGENT_TOOLS,
              messages: loopMessages,
            }),
          });

          if (!response.ok) {
            const err = await response.json().catch(() => ({}));
            throw new Error(
              err.error?.message || `Erro na API Anthropic (${response.status})`
            );
          }

          const data = await response.json();

          // No more tool calls — final response
          if (data.stop_reason !== "tool_use") {
            const text =
              data.content?.find((c: any) => c.type === "text")?.text || "";

            // Update API history with final assistant response
            apiHistoryRef.current = [
              ...loopMessages,
              { role: "assistant", content: data.content },
            ];

            const assistantMsg: AgentMessage = {
              id: crypto.randomUUID(),
              role: "assistant",
              content: text,
              toolActions: toolActions.length > 0 ? [...toolActions] : undefined,
              timestamp: new Date(),
            };
            setMessages((prev) => [...prev, assistantMsg]);
            break;
          }

          // Has tool_use blocks — execute them
          const toolUseBlocks = data.content.filter(
            (c: any) => c.type === "tool_use"
          );

          // Add assistant message (with tool_use) to loop
          loopMessages = [
            ...loopMessages,
            { role: "assistant", content: data.content },
          ];

          // Execute all tool calls
          const toolResultBlocks: any[] = [];
          for (const block of toolUseBlocks) {
            try {
              const result = await executeToolCall(
                block.name,
                block.input,
                { accountId: selectedAccount.id }
              );
              toolActions.push({
                toolName: block.name,
                input: block.input,
                result,
                status: "success",
              });
              toolResultBlocks.push({
                type: "tool_result",
                tool_use_id: block.id,
                content: result,
              });
            } catch (err: any) {
              const errMsg = err.message || "Erro desconhecido";
              toolActions.push({
                toolName: block.name,
                input: block.input,
                result: errMsg,
                status: "error",
              });
              toolResultBlocks.push({
                type: "tool_result",
                tool_use_id: block.id,
                content: `Erro: ${errMsg}`,
                is_error: true,
              });
            }
          }

          // Add tool results and continue loop
          loopMessages = [
            ...loopMessages,
            { role: "user", content: toolResultBlocks },
          ];
        }
      } catch (err: any) {
        const errMsg: AgentMessage = {
          id: crypto.randomUUID(),
          role: "assistant",
          content: `Erro ao processar: ${err.message}`,
          timestamp: new Date(),
        };
        setMessages((prev) => [...prev, errMsg]);
      } finally {
        setIsLoading(false);
      }
    },
    [anthropicApiKey, selectedAccount]
  );

  const generateBriefing = useCallback(() => {
    sendMessage(
      "Gere um briefing matinal completo da conta: performance dos últimos 7 dias, campanhas críticas que precisam de atenção imediata, winners para escalar e bleeders para pausar. Seja direto com as recomendações de ação."
    );
  }, [sendMessage]);

  const clearHistory = useCallback(() => {
    setMessages([]);
    apiHistoryRef.current = [];
  }, []);

  const hasApiKey = !!anthropicApiKey;
  const isConnected = !!selectedAccount;

  return {
    messages,
    isLoading,
    hasApiKey,
    isConnected,
    sendMessage,
    generateBriefing,
    clearHistory,
  };
}
