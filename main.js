const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');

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
  return settings.env && settings.env.ANTHROPIC_BASE_URL === 'https://openrouter.ai/api';
}

function enableOpenRouter() {
  const settings = loadSettings();
  const config = loadConfig();
  
  if (!config.token) {
    throw new Error('Token do OpenRouter não configurado. Salve-o primeiro!');
  }

  settings.env = settings.env || {};
  settings.env.ANTHROPIC_BASE_URL = 'https://openrouter.ai/api';
  settings.env.ANTHROPIC_AUTH_TOKEN = config.token;
  settings.env.ANTHROPIC_API_KEY = '';
  settings.env.ANTHROPIC_MODEL = config.model || 'openrouter/free';
  settings.model = 'sonnet[1m]';

  saveSettings(settings);
}

function disableOpenRouter() {
  const settings = loadSettings();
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
}

function createWindow() {
  const win = new BrowserWindow({
    width: 650,
    height: 600,
    webPreferences: {
      nodeIntegration: true,
      contextIsolation: false, // For a quick local tool, this is fastest
    },
    autoHideMenuBar: true,
    title: 'Claude Model Switcher'
  });

  win.loadFile(path.join(__dirname, 'public', 'index.html'));
}

app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

// IPC Handlers
ipcMain.handle('get-status', () => {
  const settings = loadSettings();
  const config = loadConfig();
  return {
    enabled: isOpenRouterEnabled(settings),
    currentModel: (settings.env && settings.env.ANTHROPIC_MODEL) ? settings.env.ANTHROPIC_MODEL : null,
    config: config
  };
});

ipcMain.handle('toggle-status', () => {
  const settings = loadSettings();
  if (isOpenRouterEnabled(settings)) {
    disableOpenRouter();
    return { success: true, message: 'OpenRouter desabilitado. Reinicie o Claude.' };
  } else {
    try {
      enableOpenRouter();
      return { success: true, message: 'OpenRouter habilitado com sucesso. Reinicie o Claude.' };
    } catch (e) {
      return { success: false, error: e.message };
    }
  }
});

ipcMain.handle('save-token', (event, token) => {
  if (!token) return { success: false, error: 'Token inválido' };
  const config = loadConfig();
  config.token = token.trim();
  saveConfig(config);
  
  const settings = loadSettings();
  if (isOpenRouterEnabled(settings)) enableOpenRouter();
  
  return { success: true, message: 'Token salvo com sucesso!' };
});

ipcMain.handle('save-model', (event, model) => {
  if (!model) return { success: false, error: 'Modelo inválido' };
  const config = loadConfig();
  config.model = model.trim();
  saveConfig(config);
  
  const settings = loadSettings();
  if (isOpenRouterEnabled(settings)) enableOpenRouter();
  
  return { success: true, message: 'Modelo salvo com sucesso!' };
});