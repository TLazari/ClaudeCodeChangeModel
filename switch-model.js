#!/usr/bin/env node

const fs = require('fs');
const path = require('path');
const os = require('os');
const readline = require('readline');

const SETTINGS_PATH = path.join(os.homedir(), '.claude', 'settings.json');
const CONFIG_PATH = path.join(__dirname, 'openrouter-config.json');

function loadSettings() {
  const claudeDir = path.dirname(SETTINGS_PATH);
  if (!fs.existsSync(claudeDir)) {
    fs.mkdirSync(claudeDir, { recursive: true });
  }
  if (!fs.existsSync(SETTINGS_PATH)) {
    return { env: {} };
  }
  return JSON.parse(fs.readFileSync(SETTINGS_PATH, 'utf-8'));
}

function saveSettings(settings) {
  fs.writeFileSync(SETTINGS_PATH, JSON.stringify(settings, null, 4), 'utf-8');
}

function loadConfig() {
  if (!fs.existsSync(CONFIG_PATH)) {
    return { token: '', model: 'openrouter/free' };
  }
  return JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf-8'));
}

function saveConfig(config) {
  fs.writeFileSync(CONFIG_PATH, JSON.stringify(config, null, 2), 'utf-8');
}

function isOpenRouterEnabled(settings) {
  return settings.env &&
    settings.env.ANTHROPIC_BASE_URL === 'https://openrouter.ai/api';
}

function enableOpenRouter(settings, config) {
  if (!config.token) {
    console.error('ERRO: Token do OpenRouter nao configurado.');
    console.error('Use: node switch-model.js token <SEU_TOKEN>');
    process.exit(1);
  }

  settings.env = settings.env || {};
  settings.env.ANTHROPIC_BASE_URL = 'https://openrouter.ai/api';
  settings.env.ANTHROPIC_AUTH_TOKEN = config.token;
  settings.env.ANTHROPIC_API_KEY = '';
  settings.env.ANTHROPIC_MODEL = config.model || 'openrouter/free';
  settings.model = 'sonnet[1m]';

  saveSettings(settings);
  console.log('OpenRouter HABILITADO');
  console.log('Modelo:', config.model || 'openrouter/free');
  console.log('');
  console.log('ATENCAO: Feche o terminal atual e abra um novo. Depois rode: claude');
}

function disableOpenRouter(settings) {
  if (settings.env) {
    delete settings.env.ANTHROPIC_BASE_URL;
    delete settings.env.ANTHROPIC_AUTH_TOKEN;
    delete settings.env.ANTHROPIC_API_KEY;
    delete settings.env.ANTHROPIC_MODEL;

    if (Object.keys(settings.env).length === 0) {
      delete settings.env;
    }
  }

  if (settings.model === 'sonnet[1m]') {
    delete settings.model;
  }

  saveSettings(settings);
  console.log('OpenRouter DESABILITADO');
  console.log('Claude Code voltou a usar a Anthropic diretamente.');
  console.log('');
  console.log('ATENCAO: Feche o terminal atual e abra um novo. Depois rode: claude');
}

function showStatus(settings, config) {
  const enabled = isOpenRouterEnabled(settings);
  console.log('=== Status ===');
  console.log('OpenRouter:', enabled ? 'HABILITADO' : 'DESABILITADO');
  if (enabled) {
    console.log('Modelo atual:', settings.env.ANTHROPIC_MODEL);
  }
  console.log('');
  console.log('=== Config OpenRouter ===');
  console.log('Token salvo:', config.token ? config.token.substring(0, 12) + '...' : '(nao configurado)');
  console.log('Modelo salvo:', config.model || 'openrouter/free');
}

function showHelp() {
  console.log('Uso: node switch-model.js <comando> [argumento]');
  console.log('');
  console.log('Comandos:');
  console.log('  status          - Mostra o status atual');
  console.log('  on              - Habilita o OpenRouter');
  console.log('  off             - Desabilita o OpenRouter (volta para Anthropic)');
  console.log('  token <TOKEN>   - Salva o token do OpenRouter');
  console.log('  model <MODEL>   - Altera o modelo do OpenRouter');
  console.log('  switch          - Alterna entre OpenRouter e Anthropic');
  console.log('');
  console.log('Exemplos:');
  console.log('  node switch-model.js token sk-or-v1-abc123');
  console.log('  node switch-model.js model tencent/hy3-preview:free');
  console.log('  node switch-model.js on');
  console.log('  node switch-model.js off');
  console.log('  node switch-model.js switch');
  console.log('');
  console.log('Modelos gratuitos populares no OpenRouter:');
  console.log('  openrouter/free');
  console.log('  google/gemini-2.5-pro-preview:free');
  console.log('  deepseek/deepseek-chat-v3-0324:free');
  console.log('  meta-llama/llama-3.3-70b-instruct:free');
}

async function startInteractiveMenu() {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
  });

  const question = (query) => new Promise(resolve => rl.question(query, resolve));

  while (true) {
    const settings = loadSettings();
    const config = loadConfig();
    console.log('\n================================');
    console.log('      Claude Model Switcher     ');
    console.log('================================');
    showStatus(settings, config);
    console.log('================================');
    console.log('O que você gostaria de fazer?');
    console.log('1. Ativar OpenRouter / Modelos customizados');
    console.log('2. Desativar OpenRouter (voltar para Anthropic)');
    console.log('3. Configurar Token do OpenRouter');
    console.log('4. Configurar Modelo do OpenRouter');
    console.log('0. Sair');
    
    const choice = await question('Escolha uma opção: ');

    switch (choice.trim()) {
      case '1':
        enableOpenRouter(settings, config);
        break;
      case '2':
        disableOpenRouter(settings);
        break;
      case '3':
        const newToken = await question('Digite o novo token (sk-or-...): ');
        if (newToken.trim()) {
          config.token = newToken.trim();
          saveConfig(config);
          console.log('Token salvo com sucesso.');
          if (isOpenRouterEnabled(settings)) {
            enableOpenRouter(settings, config);
          }
        }
        break;
      case '4':
        const newModel = await question('Digite o novo modelo (ex: google/gemini-2.5-pro-preview:free): ');
        if (newModel.trim()) {
          config.model = newModel.trim();
          saveConfig(config);
          console.log('Modelo salvo com sucesso.');
          if (isOpenRouterEnabled(settings)) {
            enableOpenRouter(settings, config);
          }
        }
        break;
      case '0':
        console.log('Saindo...');
        rl.close();
        return;
      default:
        console.log('Opção inválida.');
    }
  }
}

async function main() {
  const args = process.argv.slice(2);
  const command = args[0];

  if (args.length === 0) {
    await startInteractiveMenu();
    return;
  }

  if (command === 'help' || command === '--help' || command === '-h') {
    showHelp();
    return;
  }

  const settings = loadSettings();
  const config = loadConfig();

  switch (command) {
    case 'status':
      showStatus(settings, config);
      break;

    case 'on':
      enableOpenRouter(settings, config);
      break;

    case 'off':
      disableOpenRouter(settings);
      break;

    case 'switch':
      if (isOpenRouterEnabled(settings)) {
        disableOpenRouter(settings);
      } else {
        enableOpenRouter(settings, config);
      }
      break;

    case 'token':
      if (!args[1]) {
        console.error('ERRO: Forneca o token. Ex: node switch-model.js token sk-or-v1-abc123');
        process.exit(1);
      }
      config.token = args[1];
      saveConfig(config);
      console.log('Token salvo com sucesso.');
      console.log('Token:', config.token.substring(0, 12) + '...');

      if (isOpenRouterEnabled(settings)) {
        console.log('');
        console.log('Reativando OpenRouter com o novo token...');
        enableOpenRouter(settings, config);
      }
      break;

    case 'model':
      if (!args[1]) {
        console.error('ERRO: Forneca o modelo. Ex: node switch-model.js model google/gemini-2.5-pro-preview:free');
        process.exit(1);
      }
      config.model = args[1];
      saveConfig(config);
      console.log('Modelo salvo:', config.model);

      if (isOpenRouterEnabled(settings)) {
        console.log('');
        console.log('Reativando OpenRouter com o novo modelo...');
        enableOpenRouter(settings, config);
      }
      break;

    default:
      console.error('Comando desconhecido:', command);
      showHelp();
      process.exit(1);
  }
}

main();
