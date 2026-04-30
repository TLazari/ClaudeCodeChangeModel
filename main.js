const { app, BrowserWindow, ipcMain, Tray, Menu, globalShortcut, nativeImage, Notification } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');

const SETTINGS_PATH = path.join(os.homedir(), '.claude', 'settings.json');
const CONFIG_PATH = path.join(__dirname, 'openrouter-config.json');

let win = null;
let tray = null;

// --- Settings helpers ---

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

// --- Tray ---

function makeTrayIcon(enabled) {
  const size = 16;
  const buf = Buffer.alloc(size * size * 4);
  const [r, g, b] = enabled ? [34, 197, 94] : [120, 120, 120];
  for (let i = 0; i < size * size; i++) {
    buf[i * 4]     = r;
    buf[i * 4 + 1] = g;
    buf[i * 4 + 2] = b;
    buf[i * 4 + 3] = 255;
  }
  return nativeImage.createFromBuffer(buf, { width: size, height: size });
}

function updateTray() {
  if (!tray) return;
  const enabled = isOpenRouterEnabled(loadSettings());
  tray.setImage(makeTrayIcon(enabled));
  tray.setToolTip(enabled ? 'Model Switcher — OpenRouter ativo' : 'Model Switcher — Anthropic');

  const menu = Menu.buildFromTemplate([
    { label: 'Abrir', click: showWindow },
    { label: enabled ? 'Desativar OpenRouter' : 'Ativar OpenRouter', click: performToggle },
    { type: 'separator' },
    { label: 'Sair', click: () => { app.isQuitting = true; app.quit(); } },
  ]);
  tray.setContextMenu(menu);
}

function createTray() {
  const enabled = isOpenRouterEnabled(loadSettings());
  tray = new Tray(makeTrayIcon(enabled));
  tray.on('double-click', showWindow);
  updateTray();
}

function showWindow() {
  if (!win) return;
  win.show();
  win.focus();
}

// --- Toggle (usado pelo atalho global e pelo menu da bandeja) ---

function performToggle() {
  const settings = loadSettings();
  let message;

  if (isOpenRouterEnabled(settings)) {
    disableOpenRouter();
    message = 'Voltou para Anthropic. Reinicie o Claude.';
  } else {
    try {
      enableOpenRouter();
      message = 'OpenRouter ativado. Reinicie o Claude.';
    } catch (e) {
      message = e.message;
    }
  }

  new Notification({ title: 'Model Switcher', body: message, silent: true }).show();
  updateTray();

  // Atualiza a UI se a janela estiver visível
  if (win && win.isVisible()) {
    win.webContents.send('status-changed');
  }
}

// --- Window ---

function createWindow() {
  win = new BrowserWindow({
    width: 520,
    height: 480,
    resizable: false,
    icon: nativeImage.createFromPath(path.join(__dirname, 'icon.svg')),
    webPreferences: {
      nodeIntegration: true,
      contextIsolation: false,
    },
    autoHideMenuBar: true,
    title: 'Claude Model Switcher',
  });

  win.loadFile(path.join(__dirname, 'public', 'index.html'));

  win.webContents.on('did-finish-load', () => {
    win.webContents.executeJavaScript('document.documentElement.scrollHeight')
      .then(h => win.setContentSize(520, h));
  });

  win.on('minimize', () => win.hide());

  win.on('close', (e) => {
    if (!app.isQuitting) {
      e.preventDefault();
      win.hide();
    }
  });
}

// --- App lifecycle ---

app.whenReady().then(() => {
  if (process.platform === 'win32') {
    app.setAppUserModelId('com.claudechangemodel.app');
  }

  createWindow();
  createTray();

  globalShortcut.register('Ctrl+Shift+M', performToggle);
});

app.on('before-quit', () => {
  app.isQuitting = true;
});

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
});

// --- IPC Handlers ---

ipcMain.handle('get-status', () => {
  const settings = loadSettings();
  const config = loadConfig();
  return {
    enabled: isOpenRouterEnabled(settings),
    currentModel: (settings.env && settings.env.ANTHROPIC_MODEL) ? settings.env.ANTHROPIC_MODEL : null,
    config,
  };
});

ipcMain.handle('toggle-status', () => {
  const settings = loadSettings();
  if (isOpenRouterEnabled(settings)) {
    disableOpenRouter();
    updateTray();
    return { success: true, message: 'OpenRouter desabilitado. Reinicie o Claude.' };
  } else {
    try {
      enableOpenRouter();
      updateTray();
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
