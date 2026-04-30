const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { exec } = require('child_process');

const PORT = 3456;
const SETTINGS_PATH = path.join(os.homedir(), '.claude', 'settings.json');
const CONFIG_PATH = path.join(__dirname, 'openrouter-config.json');

// --- Helper Functions Reused from switch-model.js ---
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

// --- Server Setup ---
const server = http.createServer((req, res) => {
  // Parsing Body JSON
  let body = '';
  req.on('data', chunk => {
    body += chunk.toString();
  });

  req.on('end', () => {
    let payload = {};
    if (body) {
      try { payload = JSON.parse(body); } catch (e) {}
    }

    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }

    const setJSONResponse = (status, data) => {
      res.writeHead(status, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(data));
    };

    // Routing
    if (req.method === 'GET' && (req.url === '/' || req.url === '/index.html')) {
      const htmlPath = path.join(__dirname, 'public', 'index.html');
      if (fs.existsSync(htmlPath)) {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(fs.readFileSync(htmlPath));
      } else {
        res.writeHead(404);
        res.end('UI não encontrada.');
      }
    } 
    // API: GET /api/status
    else if (req.method === 'GET' && req.url === '/api/status') {
      const settings = loadSettings();
      const config = loadConfig();
      setJSONResponse(200, {
        enabled: isOpenRouterEnabled(settings),
        currentModel: (settings.env && settings.env.ANTHROPIC_MODEL) ? settings.env.ANTHROPIC_MODEL : null,
        config: config
      });
    }
    // API: POST /api/enable
    else if (req.method === 'POST' && req.url === '/api/enable') {
      try {
        enableOpenRouter();
        setJSONResponse(200, { message: 'OpenRouter habilitado com sucesso. Reinicie o Claude.' });
      } catch (error) {
        setJSONResponse(400, { error: error.message });
      }
    }
    // API: POST /api/disable
    else if (req.method === 'POST' && req.url === '/api/disable') {
      try {
        disableOpenRouter();
        setJSONResponse(200, { message: 'OpenRouter desabilitado. Reinicie o Claude.' });
      } catch (error) {
        setJSONResponse(500, { error: error.message });
      }
    }
    // API: POST /api/token
    else if (req.method === 'POST' && req.url === '/api/token') {
      if (!payload.token) return setJSONResponse(400, { error: 'Token inválido' });
      const config = loadConfig();
      config.token = payload.token.trim();
      saveConfig(config);
      
      const settings = loadSettings();
      if (isOpenRouterEnabled(settings)) enableOpenRouter(); // apply automatically
      
      setJSONResponse(200, { message: 'Token salvo com sucesso!' });
    }
    // API: POST /api/model
    else if (req.method === 'POST' && req.url === '/api/model') {
      if (!payload.model) return setJSONResponse(400, { error: 'Modelo inválido' });
      const config = loadConfig();
      config.model = payload.model.trim();
      saveConfig(config);
      
      const settings = loadSettings();
      if (isOpenRouterEnabled(settings)) enableOpenRouter(); // apply automatically
      
      setJSONResponse(200, { message: 'Modelo salvo com sucesso!' });
    }
    else {
      res.writeHead(404);
      res.end('Not found');
    }
  });
});

server.listen(PORT, () => {
  console.log(`🚀 App web rodando! Abrindo navegador...`);
  console.log(`Caso não abra automaticamente, acesse: http://localhost:${PORT}`);
  
  // Abre o navegador padrão dependendo do SO (estamos focados no Windows do usuário)
  if (process.platform === 'win32') {
    exec(`start http://localhost:${PORT}`);
  } else if (process.platform === 'darwin') {
    exec(`open http://localhost:${PORT}`);
  } else {
    exec(`xdg-open http://localhost:${PORT}`);
  }
});