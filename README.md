# Claude Code Change Model

Uma ferramenta para redirecionar o **Claude Code** (CLI da Anthropic) para usar o **OpenRouter** como gateway de API, dando acesso a modelos gratuitos como Google Gemini, DeepSeek, Meta Llama e outros — sem sair do terminal.

## Como funciona

O Claude Code permite configurar variáveis de ambiente via `~/.claude/settings.json`. Esta ferramenta modifica esse arquivo para apontar a URL base da API para o OpenRouter, usando seu token de acesso no lugar da chave da Anthropic.

## Pré-requisitos

- [Node.js](https://nodejs.org/) instalado
- [Claude Code](https://claude.ai/code) instalado
- Chave de API do OpenRouter (gratuita em [openrouter.ai/keys](https://openrouter.ai/keys))

## Instalação

```bash
git clone <repo-url>
cd ClaudeCodeChangeModel
npm install
```

## Formas de uso

### App Desktop (Electron) — Recomendado

```bash
npm start
```

Abre uma janela nativa com:
- Atalho global `Ctrl+Shift+M` para ativar/desativar
- Ícone na bandeja do sistema (verde = OpenRouter ativo, cinza = Anthropic)
- Notificações ao trocar de modo
- Tema claro/escuro

### Interface Web

```bash
node app.js
```

Inicia um servidor HTTP em `http://localhost:3456` com a mesma interface do app desktop.

**Endpoints disponíveis:**
| Método | Rota | Descrição |
|--------|------|-----------|
| GET | `/api/status` | Status atual (ativo/inativo, token, modelo) |
| POST | `/api/enable` | Ativa o OpenRouter |
| POST | `/api/disable` | Desativa (volta para Anthropic) |
| POST | `/api/token` | Salva o token do OpenRouter |
| POST | `/api/model` | Define o modelo a usar |

### Linha de Comando

```bash
# Menu interativo
node switch-model.js

# Comandos diretos
node switch-model.js status                        # Status atual
node switch-model.js token sk-or-v1-SEU_TOKEN     # Salva o token
node switch-model.js model openrouter/free         # Define o modelo
node switch-model.js on                            # Ativa OpenRouter
node switch-model.js off                           # Desativa (volta para Anthropic)
node switch-model.js switch                        # Alterna entre os modos
node switch-model.js help                          # Exibe ajuda
```

## Configuração

### 1. Obter o token do OpenRouter

Acesse [openrouter.ai/keys](https://openrouter.ai/keys) e gere uma chave de API (começa com `sk-or-`).

### 2. Inserir o token e escolher o modelo

Use qualquer uma das interfaces para salvar o token e definir o modelo. Exemplos de modelos gratuitos:

```
openrouter/free
google/gemini-2.5-pro-preview:free
deepseek/deepseek-chat-v3-0324:free
meta-llama/llama-4-maverick:free
```

### 3. Ativar

Clique em **Ativar** (ou rode `node switch-model.js on`) e **feche e reabra o terminal** para as mudanças entrarem em vigor.

## O que a ferramenta modifica

Ao ativar, o arquivo `~/.claude/settings.json` é atualizado com:

```json
{
  "env": {
    "ANTHROPIC_BASE_URL": "https://openrouter.ai/api",
    "ANTHROPIC_AUTH_TOKEN": "sk-or-v1-SEU_TOKEN",
    "ANTHROPIC_API_KEY": "",
    "ANTHROPIC_MODEL": "modelo-escolhido"
  }
}
```

Ao desativar, essas chaves são removidas e o Claude Code volta a usar a Anthropic normalmente.

> **Importante:** A URL base deve ser exatamente `https://openrouter.ai/api` (sem `/v1`). O token vai em `ANTHROPIC_AUTH_TOKEN`, não em `ANTHROPIC_API_KEY`. A chave `ANTHROPIC_API_KEY` deve ser string vazia para evitar prompts de login da Anthropic.

## Estrutura do projeto

```
ClaudeCodeChangeModel/
├── main.js                      # App Electron (entrada principal)
├── app.js                       # Servidor HTTP (interface web)
├── switch-model.js              # CLI
├── public/
│   └── index.html               # Frontend compartilhado
├── Instructions/
│   ├── OpenRouter_Claude.md     # Guia de configuração
│   └── Revert_Claude.md        # Como reverter manualmente
├── openrouter-config.example.json
└── package.json
```

## Reverter manualmente

Caso precise desfazer sem usar a ferramenta, edite `~/.claude/settings.json` e remova o bloco `env` com as chaves do OpenRouter, ou delete o arquivo por completo.

## Licença

ISC — Thiago Lazari
