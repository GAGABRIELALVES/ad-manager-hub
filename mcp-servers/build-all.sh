#!/bin/bash
# ============================================================
# Build de todos os MCP Servers do Ad Manager Hub
# Execute: bash mcp-servers/build-all.sh
# ============================================================

set -e  # Para imediatamente se qualquer comando falhar

echo ""
echo "========================================"
echo "  Build dos MCP Servers — Ad Manager Hub"
echo "========================================"
echo ""

# ─── Pipedrive MCP ───────────────────────────────────────────
echo "📦 [1/2] Buildando Pipedrive MCP Server..."
cd "$(dirname "$0")/pipedrive"
npm install --silent
npx tsc --noEmit false
echo "✅ Pipedrive MCP: dist/index.js gerado"
echo ""

# ─── Shopify MCP ─────────────────────────────────────────────
echo "📦 [2/2] Buildando Shopify MCP Server..."
cd "../shopify"
npm install --silent
npx tsc --noEmit false
echo "✅ Shopify MCP: dist/index.js gerado"
echo ""

echo "========================================"
echo "  Todos os MCP Servers buildados! ✅"
echo "========================================"
echo ""
echo "Próximo passo: configure o ~/.claude/settings.json"
echo "Veja o SETUP_INDEPENDENTE.md para detalhes."
echo ""
