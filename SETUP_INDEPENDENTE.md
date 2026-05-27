# Guia Completo — Saindo do Lovable para Infraestrutura Própria
## Ad Manager Hub — Deploy Independente com CI/CD Automático

> **O que você vai ter no final:** Seu app rodando 24/7 no Vercel, com deploy automático toda vez que você ou um agente de IA fizer uma mudança no código. Custo: R$ 0.

---

## Visão Geral do que vamos fazer

```
Seu código (local)
    ↓  git push
GitHub (repositório)
    ↓  GitHub Actions dispara automaticamente
CI/CD (lint → testes → build)
    ↓  se tudo passar
Vercel (seu app no ar em ~30s)
    ↓  lê os dados de
Supabase (banco de dados — já funcionando)
```

---

## PARTE 1 — GitHub (Repositório do Código)

### Passo 1.1 — Criar conta no GitHub (se ainda não tiver)
Acesse https://github.com e crie sua conta gratuita.

### Passo 1.2 — Criar um novo repositório
1. Em https://github.com/new, preencha:
   - **Repository name:** `ad-manager-hub` (ou o nome que preferir)
   - **Visibility:** Private (recomendado, pois o código tem suas credenciais no histórico)
   - **NÃO** marque "Initialize this repository"
2. Clique em **Create repository**
3. Guarde a URL do repositório. Será algo como: `https://github.com/SEU_USUARIO/ad-manager-hub.git`

### Passo 1.3 — Conectar seu código local ao GitHub
Abra o terminal na pasta do projeto (`token-tribe-ads-main`) e execute:

```bash
# Inicializar git (se ainda não estiver inicializado)
git init

# Adicionar o repositório remoto
git remote add origin https://github.com/SEU_USUARIO/ad-manager-hub.git

# Verificar que está tudo ok
git remote -v
# Deve mostrar:
# origin  https://github.com/SEU_USUARIO/ad-manager-hub.git (fetch)
# origin  https://github.com/SEU_USUARIO/ad-manager-hub.git (push)

# Adicionar todos os arquivos
git add .

# Primeiro commit
git commit -m "initial commit: ad manager hub"

# Enviar para o GitHub
git push -u origin main
```

> ⚠️ Se o git pedir autenticação, use seu nome de usuário do GitHub e um **Personal Access Token** (não sua senha). Crie em: https://github.com/settings/tokens/new → marque "repo" → Generate.

---

## PARTE 2 — Vercel (Hospedagem do Frontend)

### Passo 2.1 — Criar conta no Vercel
Acesse https://vercel.com e clique em **Sign Up with GitHub**. Isso já vincula sua conta do GitHub automaticamente.

### Passo 2.2 — Importar o projeto
1. No painel do Vercel, clique em **Add New → Project**
2. Encontre seu repositório `ad-manager-hub` na lista e clique em **Import**
3. Vercel vai detectar automaticamente que é um projeto Vite. Confirme as configurações:
   - **Framework Preset:** Vite
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
   - **Install Command:** `npm ci`
4. **NÃO clique em Deploy ainda** — precisamos configurar as variáveis de ambiente primeiro.

### Passo 2.3 — Configurar variáveis de ambiente no Vercel
Ainda na tela de import, clique em **Environment Variables** e adicione:

| Nome | Valor |
|------|-------|
| `VITE_SUPABASE_URL` | `https://ztyzcnneiscdidxsciup.supabase.co` |
| `VITE_SUPABASE_ANON_KEY` | (sua chave anon do Supabase) |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | (sua publishable key do Supabase) |
| `VITE_SUPABASE_PROJECT_ID` | `ztyzcnneiscdidxsciup` |

> Os valores estão no seu arquivo `.env` local. Encontre também em: https://supabase.com/dashboard → seu projeto → Settings → API.

### Passo 2.4 — Fazer o primeiro deploy
Clique em **Deploy**. O Vercel vai buildar e publicar seu app. Em ~2 minutos você terá uma URL como `https://ad-manager-hub-xyz.vercel.app`.

### Passo 2.5 — Pegar o VERCEL_PROJECT_ID e VERCEL_ORG_ID
Esses IDs são necessários para o GitHub Actions deployar automaticamente.

1. No painel do Vercel, vá em seu projeto → **Settings → General**
2. Role até **Project ID** — copie esse valor (será seu `VERCEL_PROJECT_ID`)
3. Clique no seu avatar no canto superior direito → **Account Settings → General**
4. Role até **Your ID** — copie esse valor (será seu `VERCEL_ORG_ID`)

### Passo 2.6 — Criar o token de acesso do Vercel
1. No Vercel: **Account Settings → Tokens → Create**
2. Nome: `github-actions-deploy`
3. Scope: **Full Account**
4. Expiration: **No Expiration** (ou 1 ano, como preferir)
5. Clique em **Create Token** e **copie o token imediatamente** — ele só aparece uma vez.

---

## PARTE 3 — GitHub Actions (CI/CD Automático)

### Passo 3.1 — Configurar os Secrets no GitHub
No seu repositório GitHub, vá em **Settings → Secrets and variables → Actions → New repository secret** e adicione:

| Secret | Valor |
|--------|-------|
| `VERCEL_TOKEN` | O token que você acabou de criar no Vercel |
| `VERCEL_ORG_ID` | O ID da sua conta Vercel |
| `VERCEL_PROJECT_ID` | O ID do projeto no Vercel |
| `VITE_SUPABASE_URL` | `https://ztyzcnneiscdidxsciup.supabase.co` |
| `VITE_SUPABASE_ANON_KEY` | Sua chave anon do Supabase |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Sua publishable key do Supabase |
| `VITE_SUPABASE_PROJECT_ID` | `ztyzcnneiscdidxsciup` |

> ✅ O arquivo `.github/workflows/ci-cd.yml` já está criado no projeto. A partir de agora, **todo `git push` para o branch `main` vai disparar o pipeline automaticamente**.

### Passo 3.2 — Testar o pipeline
Faça uma pequena mudança qualquer (ex: adicione um espaço em branco em algum arquivo), commite e dê push:

```bash
git add .
git commit -m "test: verificar pipeline CI/CD"
git push
```

Vá em **GitHub → seu repo → Actions** e veja o pipeline rodando em tempo real. Se tudo passar, o deploy acontece automaticamente.

---

## PARTE 4 — Supabase (Banco de Dados — Já Funcionando)

O Supabase já está configurado e independente. Você não precisa mudar nada. Mas vale garantir:

### Passo 4.1 — Adicionar o domínio do Vercel no Supabase
1. Acesse https://supabase.com/dashboard → seu projeto → **Authentication → URL Configuration**
2. Em **Site URL**, coloque sua URL do Vercel: `https://ad-manager-hub-xyz.vercel.app`
3. Em **Redirect URLs**, adicione também: `https://ad-manager-hub-xyz.vercel.app/**`
4. Clique em **Save**

> Isso é necessário para o login por email funcionar corretamente.

### Passo 4.2 — (Opcional) Rodar as migrations se o banco estiver vazio
Se você criou um projeto Supabase novo, execute o SQL completo que está em `POST_REMIX_SETUP.md` (Seção 1) no **SQL Editor** do Supabase.

---

## PARTE 5 — MCP Servers para Claude Code (Opcional)

Os MCP Servers (Pipedrive e Shopify) permitem que o Claude Code acesse seus dados de CRM e e-commerce enquanto trabalha no projeto.

### Passo 5.1 — Buildar os servidores
No terminal, na pasta do projeto:

```bash
bash mcp-servers/build-all.sh
```

Isso vai gerar `mcp-servers/pipedrive/dist/index.js` e `mcp-servers/shopify/dist/index.js`.

### Passo 5.2 — Configurar o Claude Code
Edite (ou crie) o arquivo `~/.claude/settings.json`:

```json
{
  "mcpServers": {
    "pipedrive": {
      "command": "node",
      "args": ["/Users/SEU_USUARIO/Downloads/token-tribe-ads-main/mcp-servers/pipedrive/dist/index.js"],
      "env": {
        "PIPEDRIVE_API_TOKEN": "SEU_TOKEN_PIPEDRIVE"
      }
    },
    "shopify": {
      "command": "node",
      "args": ["/Users/SEU_USUARIO/Downloads/token-tribe-ads-main/mcp-servers/shopify/dist/index.js"],
      "env": {
        "SHOPIFY_STORE": "sua-loja.myshopify.com",
        "SHOPIFY_ACCESS_TOKEN": "shpat_SEU_TOKEN"
      }
    }
  }
}
```

> Substitua `/Users/SEU_USUARIO/Downloads/` pelo caminho real da pasta no seu Mac.

---

## PARTE 6 — Domínio Próprio (Opcional, mas recomendado)

### Passo 6.1 — Comprar um domínio
Sugestões: Registro.br (domínios .com.br), Cloudflare Registrar (domínios .com — mais barato), Namecheap.

### Passo 6.2 — Conectar ao Vercel
1. No Vercel: seu projeto → **Settings → Domains → Add**
2. Digite seu domínio (ex: `ads.minhaempresa.com.br`)
3. O Vercel vai mostrar os registros DNS que você precisa configurar no seu registrador
4. Configure os registros e aguarde a propagação (~5 minutos no Cloudflare, até 48h em outros)

### Passo 6.3 — Atualizar o Supabase
Repita o Passo 4.1 adicionando também seu domínio próprio na lista de URLs autorizadas.

---

## PARTE 7 — Fluxo de Trabalho com Claude Code (O Loop Principal)

Com tudo configurado, seu fluxo diário fica assim:

```
1. Você abre o terminal na pasta do projeto
2. Abre o Claude Code: claude
3. Pede uma mudança: "Claude, leia o ROADMAP.md e implemente a próxima tarefa [CC]"
4. Claude Code edita os arquivos, roda npm run build para verificar
5. Você revisa a mudança
6. git add . && git commit -m "feat: descrição da mudança" && git push
7. GitHub Actions detecta o push → lint → testes → build → deploy
8. Em ~1 minuto, a mudança está no ar
```

### Comandos úteis do dia a dia

```bash
# Rodar localmente para testar antes de commitar
npm run dev

# Verificar se o build está sem erros (obrigatório antes de qualquer commit)
npm run build

# Lint
npm run lint

# Testes
npm run test

# Ver status do deploy no terminal
npx vercel logs --prod
```

---

## PARTE 8 — Protocolo Multi-Agente (Claude Code + Antigravity)

O projeto já tem o `AI_COLLABORATION_PROTOCOL.md` e o `ROADMAP.md` configurados. Para usar com múltiplos agentes:

- **No Claude Code:** `claude` (no terminal, dentro da pasta do projeto)
  - Lê automaticamente o `CLAUDE.md` e o `ROADMAP.md`
  - Pega as tarefas marcadas como `[CC]`

- **No Antigravity:**
  - Diga: "Leia o ROADMAP.md e execute a próxima tarefa `[AG]`"
  - Ele cuida de Supabase, migrations, configurações de infraestrutura

- **Regra de ouro:** Nunca dois agentes editando o mesmo arquivo ao mesmo tempo. O `ROADMAP.md` é o coordenador.

---

## Checklist Final

- [ ] Repositório criado no GitHub e código enviado
- [ ] Projeto criado no Vercel e primeiro deploy feito
- [ ] Variáveis de ambiente configuradas no Vercel
- [ ] Secrets configurados no GitHub Actions
- [ ] Pipeline CI/CD testado (push → deploy automático)
- [ ] URL do Vercel adicionada no Supabase (Site URL + Redirect URLs)
- [ ] (Opcional) MCP Servers buildados e configurados no `~/.claude/settings.json`
- [ ] (Opcional) Domínio próprio conectado

---

## Solução de Problemas Comuns

**Build falha no GitHub Actions com erro de TypeScript**
→ Rode `npm run build` localmente primeiro e corrija os erros antes de commitar.

**Login não funciona no Vercel mas funciona local**
→ Verifique se adicionou a URL do Vercel no Supabase (Passo 4.1).

**Vercel não encontra as variáveis de ambiente**
→ Confirme que os Secrets estão configurados em GitHub → Settings → Secrets → Actions (não em Environments).

**MCP Server não conecta**
→ Verifique se o path no `~/.claude/settings.json` aponta para o arquivo `dist/index.js` gerado após o build.

**`git push` pede senha**
→ Use Personal Access Token do GitHub (não a senha da conta). Crie em: https://github.com/settings/tokens

---

> Dúvidas? Peça ao Claude Code: "leia o SETUP_INDEPENDENTE.md e me ajude com o passo X"
