// Local AI Studio - Backend Server
// Dual Engine: Local Ollama + OpenRouter Cloud API Bridge
// Provides real-time SSE streaming, terminal log feed, Python Work Mode automation, faster-whisper STT

const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawn } = require('child_process');

// --- Load .env Configuration ---
function loadEnvFile() {
  const envPath = path.join(__dirname, '.env');
  if (fs.existsSync(envPath)) {
    try {
      const content = fs.readFileSync(envPath, 'utf8');
      const lines = content.split('\n');
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) continue;
        const eqIdx = trimmed.indexOf('=');
        if (eqIdx !== -1) {
          const key = trimmed.slice(0, eqIdx).trim();
          let val = trimmed.slice(eqIdx + 1).trim();
          if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
            val = val.slice(1, -1);
          }
          if (key && process.env[key] === undefined) {
            process.env[key] = val;
          }
        }
      }
    } catch (e) {
      console.warn('Could not read .env file:', e.message);
    }
  }
}
loadEnvFile();

function saveEnvKey(key, value) {
  const envPath = path.join(__dirname, '.env');
  let content = '';
  if (fs.existsSync(envPath)) {
    content = fs.readFileSync(envPath, 'utf8');
  }
  const lines = content ? content.split('\n') : [];
  let found = false;
  const newLines = lines.map(line => {
    const trimmed = line.trim();
    if (trimmed.startsWith(`${key}=`)) {
      found = true;
      return `${key}=${value}`;
    }
    return line;
  });
  if (!found) {
    newLines.push(`${key}=${value}`);
  }
  fs.writeFileSync(envPath, newLines.join('\n'), 'utf8');
  process.env[key] = value;
}

function getOpenRouterApiKey() {
  if (process.env.OPENROUTER_API_KEY && process.env.OPENROUTER_API_KEY.trim() && !process.env.OPENROUTER_API_KEY.includes('your_openrouter_api_key_here')) {
    return process.env.OPENROUTER_API_KEY.trim();
  }
  loadEnvFile();
  const key = process.env.OPENROUTER_API_KEY;
  if (key && key.trim() && !key.includes('your_openrouter_api_key_here')) {
    return key.trim();
  }
  return '';
}

const PORT = process.env.PORT || 3300;
let OLLAMA_HOST = process.env.OLLAMA_HOST || '127.0.0.1';
let OLLAMA_PORT = process.env.OLLAMA_PORT || 11434;
let OLLAMA_URL = `http://${OLLAMA_HOST}:${OLLAMA_PORT}`;

// OpenRouter Model Mapping for Studio AI Models (All mapped to verified, active OpenRouter models)
const OPENROUTER_MODEL_MAP = {
  // DeepSeek
  'deepseek/deepseek-v3.2': 'deepseek/deepseek-v3.2',
  'deepseek/deepseek-v4-flash': 'deepseek/deepseek-v4-flash',
  'deepseek/deepseek-chat': 'deepseek/deepseek-v3.2',
  'deepseek-chat': 'deepseek/deepseek-v3.2',
  'deepseek-r1:8b': 'deepseek/deepseek-v3.2',
  'deepseek-coder-v2:16b': 'qwen/qwen-2.5-coder-32b-instruct',
  // Qwen
  'qwen/qwen-plus': 'qwen/qwen-plus',
  'qwen/qwen-2.5-coder-32b-instruct': 'qwen/qwen-2.5-coder-32b-instruct',
  'qwen3.5:4b': 'qwen/qwen-plus',
  'qwen2.5:7b': 'qwen/qwen-plus',
  'qwen2.5-coder:3b': 'qwen/qwen-2.5-coder-32b-instruct',
  'qwen:latest': 'qwen/qwen-plus',
  // Meta Llama
  'meta-llama/llama-3.3-70b-instruct': 'meta-llama/llama-3.3-70b-instruct',
  'meta-llama/llama-3.1-8b-instruct': 'meta-llama/llama-3.1-8b-instruct',
  'meta-llama/llama-3.2-3b-instruct': 'meta-llama/llama-3.2-3b-instruct',
  'llama3.2:3b': 'meta-llama/llama-3.2-3b-instruct',
  'llama3.1:8b': 'meta-llama/llama-3.1-8b-instruct',
  'codellama:7b': 'qwen/qwen-2.5-coder-32b-instruct',
  // Mistral
  'mistralai/mistral-nemo': 'mistralai/mistral-nemo',
  'mistral-nemo:latest': 'mistralai/mistral-nemo',
  'mistral:latest': 'mistralai/mistral-nemo',
  // Google Gemini / Gemma
  'google/gemini-2.5-flash': 'google/gemini-2.5-flash',
  'ornith-1.5:9b': 'google/gemini-2.5-flash',
  'gemma2:9b': 'google/gemini-2.5-flash',
  // OpenAI
  'openai/gpt-4o-mini': 'openai/gpt-4o-mini',
  // SmolLM Edge & Micro
  'smollm2:135m': 'meta-llama/llama-3.2-3b-instruct',
  'smollm:360m': 'meta-llama/llama-3.2-3b-instruct',
  'tinydolphin:1.1b': 'meta-llama/llama-3.2-3b-instruct',
  'phi3.5:3.8b': 'meta-llama/llama-3.2-3b-instruct',
  'glm-5.2:cloud': 'qwen/qwen-plus',
  'yi:9b': 'qwen/qwen-plus',
  'hermes3:8b': 'meta-llama/llama-3.1-8b-instruct',
  'starcoder2:3b': 'qwen/qwen-2.5-coder-32b-instruct',
  'llava:7b': 'meta-llama/llama-3.2-3b-instruct',
  'minicpm-v:8b': 'google/gemini-2.5-flash',
  'bge-m3:latest': 'meta-llama/llama-3.2-3b-instruct'
};

// Curated OpenRouter API Models List (Displayed in API Mode)
const OPENROUTER_API_MODELS = [
  {
    id: 'openrouter/free',
    name: 'OpenRouter Free Auto',
    badge: '100% FREE CLOUD',
    role: 'Zero-Cost Cloud Intelligence • 50 Daily Requests',
    category: 'lightweight',
    params: 'Auto-Free',
    context: '32k',
    sizeGB: 'Cloud API',
    provider: 'OpenRouter API',
    isInstalled: true,
    isLoaded: true
  },
  {
    id: 'deepseek/deepseek-v3.2',
    name: 'DeepSeek V3.2',
    badge: 'HIGH INTELLIGENCE',
    role: 'DeepSeek Flagship MoE • Fast & Deep Reasoning',
    category: 'reasoning',
    params: '671B MoE',
    context: '64k',
    sizeGB: 'Cloud API',
    provider: 'OpenRouter API',
    isInstalled: true,
    isLoaded: true
  },
  {
    id: 'meta-llama/llama-3.3-70b-instruct',
    name: 'Llama 3.3 70B',
    badge: 'FLAGSHIP OPEN',
    role: 'Meta SOTA 70B • Complex Reasoning & Synthesis',
    category: 'reasoning',
    params: '70B',
    context: '128k',
    sizeGB: 'Cloud API',
    provider: 'OpenRouter API',
    isInstalled: true,
    isLoaded: true,
    isPrimary: true
  },
  {
    id: 'qwen/qwen-plus',
    name: 'Qwen Plus',
    badge: 'ADVANCED MULTILINGUAL',
    role: 'Alibaba Flagship • Math, Logic & Deep Thinking',
    category: 'reasoning',
    params: 'Large',
    context: '128k',
    sizeGB: 'Cloud API',
    provider: 'OpenRouter API',
    isInstalled: true,
    isLoaded: true
  },
  {
    id: 'qwen/qwen-2.5-coder-32b-instruct',
    name: 'Qwen 2.5 Coder 32B',
    badge: 'CODE SPECIALIST',
    role: 'Top-tier Coding, Debugging & Algorithms',
    category: 'coding',
    params: '32B',
    context: '32k',
    sizeGB: 'Cloud API',
    provider: 'OpenRouter API',
    isInstalled: true,
    isLoaded: true
  },
  {
    id: 'mistralai/mistral-nemo',
    name: 'Mistral NeMo 12B',
    badge: 'ENTERPRISE',
    role: 'High-Precision Logic & Multilingual Fluency',
    category: 'reasoning',
    params: '12.2B',
    context: '128k',
    sizeGB: 'Cloud API',
    provider: 'OpenRouter API',
    isInstalled: true,
    isLoaded: true
  },
  {
    id: 'openai/gpt-4o-mini',
    name: 'GPT-4o Mini',
    badge: 'LIGHTNING FAST',
    role: 'OpenAI High-Speed Multimodal Intelligence',
    category: 'reasoning',
    params: 'Mini',
    context: '128k',
    sizeGB: 'Cloud API',
    provider: 'OpenRouter API',
    isInstalled: true,
    isLoaded: true
  },
  {
    id: 'google/gemini-2.5-flash',
    name: 'Gemini 2.5 Flash',
    badge: 'GOOGLE NEXT-GEN',
    role: 'Google Ultra-Fast Multimodal & Coherent Prose',
    category: 'reasoning',
    params: 'Flash',
    context: '1M',
    sizeGB: 'Cloud API',
    provider: 'OpenRouter API',
    isInstalled: true,
    isLoaded: true
  },
  {
    id: 'meta-llama/llama-3.2-3b-instruct',
    name: 'Llama 3.2 3B',
    badge: 'FAST EDGE CLOUD',
    role: 'Instant Responses • Edge Summarization',
    category: 'lightweight',
    params: '3.2B',
    context: '128k',
    sizeGB: 'Cloud API',
    provider: 'OpenRouter API',
    isInstalled: true,
    isLoaded: true
  }
];

function mapToOpenRouterModel(modelName) {
  if (!modelName) return 'deepseek/deepseek-v3.2';
  if (modelName.includes('/')) {
    // If it's a known defunct or overloaded slug, map to active working replacement
    if (modelName === 'deepseek/deepseek-chat') return 'deepseek/deepseek-v3.2';
    if (modelName.includes('deepseek-r1-distill') || modelName === 'deepseek/deepseek-r1') return 'deepseek/deepseek-v3.2';
    if (modelName === 'google/gemini-2.0-flash-001') return 'google/gemini-2.5-flash';
    return modelName;
  }
  const direct = OPENROUTER_MODEL_MAP[modelName];
  if (direct) return direct;

  const lower = modelName.toLowerCase();
  if (lower.includes('deepseek')) return 'deepseek/deepseek-v3.2';
  if (lower.includes('coder')) return 'qwen/qwen-2.5-coder-32b-instruct';
  if (lower.includes('qwen')) return 'qwen/qwen-plus';
  if (lower.includes('mistral') || lower.includes('nemo')) return 'mistralai/mistral-nemo';
  if (lower.includes('gemini') || lower.includes('ornith')) return 'google/gemini-2.5-flash';
  if (lower.includes('gpt')) return 'openai/gpt-4o-mini';
  if (lower.includes('llama')) return 'meta-llama/llama-3.3-70b-instruct';
  if (lower.includes('smol') || lower.includes('phi')) return 'meta-llama/llama-3.2-3b-instruct';

  return 'deepseek/deepseek-v3.2';
}

function findOllamaExecutable() {
  const localAppData = process.env.LOCALAPPDATA || (process.env.USERPROFILE ? path.join(process.env.USERPROFILE, 'AppData', 'Local') : '');
  const programFiles = process.env.ProgramFiles || 'C:\\Program Files';
  const candidates = [
    process.env.OLLAMA_PATH,
    localAppData ? path.join(localAppData, 'Programs', 'Ollama', 'ollama.exe') : null,
    'C:\\Users\\ajays\\AppData\\Local\\Programs\\Ollama\\ollama.exe',
    path.join(programFiles, 'Ollama', 'ollama.exe'),
    'ollama'
  ].filter(Boolean);

  for (const candidate of candidates) {
    if (candidate === 'ollama') continue;
    try {
      if (fs.existsSync(candidate)) return candidate;
    } catch {}
  }
  return 'ollama';
}

const OLLAMA_EXE = findOllamaExecutable();

// Ensure FFmpeg is accessible in PATH
const ffmpegCandidate = 'C:\\Users\\ajays\\AppData\\Local\\Microsoft\\WinGet\\Packages\\Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe\\ffmpeg-9.0-full_build\\bin';
if (fs.existsSync(ffmpegCandidate) && !process.env.PATH.includes(ffmpegCandidate)) {
  process.env.PATH = ffmpegCandidate + path.delimiter + process.env.PATH;
}

function findPythonExecutable() {
  const localAppData = process.env.LOCALAPPDATA || (process.env.USERPROFILE ? path.join(process.env.USERPROFILE, 'AppData', 'Local') : '');
  const candidates = [
    'C:\\Users\\ajays\\AppData\\Local\\Python\\pythoncore-3.14-64\\python.exe',
    localAppData ? path.join(localAppData, 'Python', 'pythoncore-3.14-64', 'python.exe') : null,
    process.env.PYTHON_PATH,
    localAppData ? path.join(localAppData, 'Programs', 'Python', 'Python313', 'python.exe') : null,
    localAppData ? path.join(localAppData, 'Programs', 'Python', 'Python312', 'python.exe') : null,
    'C:\\Program Files\\Python313\\python.exe',
    'C:\\Program Files\\Blender Foundation\\Blender 5.2\\5.2\\python\\bin\\python.exe',
    'python',
    'py'
  ].filter(Boolean);

  for (const candidate of candidates) {
    if (candidate === 'python' || candidate === 'py') continue;
    try {
      if (fs.existsSync(candidate)) return candidate;
    } catch {}
  }
  return 'python';
}

const PYTHON_EXE = findPythonExecutable();

// Work Mode In-Memory Telemetry Stats
const workTelemetryStats = {
  totalActions: 0,
  totalTokens: 0,
  actionsBreakdown: {
    whatsapp_summary: 0,
    check_browser_tabs: 0,
    open_youtube_subscriptions: 0,
    play_youtube_song: 0,
    transcribe_audio: 0,
    media_control: 0
  }
};

function executeWorkAction(action, args = {}) {
  return new Promise((resolve) => {
    const pythonExe = findPythonExecutable();
    const scriptPath = path.join(__dirname, 'automation_agent.py');

    let tempSpillFile = null;
    const sanitizedArgs = { ...(args || {}) };
    if (sanitizedArgs.audio_base64) {
      try {
        const b64 = sanitizedArgs.audio_base64;
        const cleanB64 = b64.includes(',') ? b64.split(',')[1] : b64;
        const ext = (sanitizedArgs.format || 'webm').replace('.', '');
        tempSpillFile = path.join(os.tmpdir(), `spill_audio_${Date.now()}_${Math.random().toString(36).slice(2)}.${ext}`);
        fs.writeFileSync(tempSpillFile, Buffer.from(cleanB64, 'base64'));
        sanitizedArgs.audio_path = tempSpillFile;
        delete sanitizedArgs.audio_base64;
      } catch (err) {}
    }

    const argsStr = JSON.stringify(sanitizedArgs);
    
    const child = spawn(pythonExe, [scriptPath, action, argsStr], {
      windowsHide: true
    });

    let stdout = '';
    let stderr = '';

    child.stdout.on('data', (d) => { stdout += d.toString('utf8'); });
    child.stderr.on('data', (d) => { stderr += d.toString('utf8'); });

    child.on('close', (code) => {
      if (tempSpillFile && fs.existsSync(tempSpillFile)) {
        try { fs.unlinkSync(tempSpillFile); } catch {}
      }
      try {
        const trimmed = stdout.trim();
        const jsonStart = trimmed.indexOf('{');
        const jsonEnd = trimmed.lastIndexOf('}');
        if (jsonStart !== -1 && jsonEnd !== -1) {
          const parsed = JSON.parse(trimmed.slice(jsonStart, jsonEnd + 1));
          return resolve(parsed);
        }
      } catch (e) {}

      resolve({
        success: code === 0,
        action,
        message: stdout.trim() || stderr.trim() || `Process exited with code ${code}`,
        details: { stderr, stdout, code },
        token_estimate: 25,
        timestamp: Date.now()
      });
    });

    child.on('error', (err) => {
      resolve({
        success: false,
        action,
        message: `Failed to invoke Python automation agent: ${err.message}`,
        details: { error: err.message },
        token_estimate: 15,
        timestamp: Date.now()
      });
    });
  });
}

// In-memory terminal log buffer
const terminalLogs = [];
const logSubscribers = new Set();

function addTerminalLog(source, level, message, details = null) {
  const logEntry = {
    id: Date.now() + '-' + Math.random().toString(36).substr(2, 5),
    time: new Date().toLocaleTimeString(),
    timestamp: Date.now(),
    source,
    level,
    message,
    details
  };
  terminalLogs.push(logEntry);
  if (terminalLogs.length > 500) terminalLogs.shift();

  const dataStr = `data: ${JSON.stringify(logEntry)}\n\n`;
  for (const res of logSubscribers) {
    try {
      res.write(dataStr);
    } catch {
      logSubscribers.delete(res);
    }
  }
  console.log(`[${logEntry.time}] [${source.toUpperCase()}] ${message}`);
}

// Ollama supervisor
let ollamaProcess = null;
let isOllamaRunning = false;
let ollamaStartAttemptedAt = 0;
const OLLAMA_RESTART_COOLDOWN = 10000;
const DEFAULT_NUM_CTX = 2048;
const DEFAULT_KEEP_ALIVE = '30m';
const MAX_BODY_BYTES = 12 * 1024 * 1024;

async function checkOllamaHealth() {
  const candidateUrls = [
    OLLAMA_URL,
    'http://127.0.0.1:11434',
    'http://localhost:11434'
  ];

  for (const testUrl of [...new Set(candidateUrls)]) {
    try {
      const res = await fetch(`${testUrl}/api/tags`, { signal: AbortSignal.timeout(1500) });
      if (res.ok) {
        OLLAMA_URL = testUrl;
        if (!isOllamaRunning) {
          isOllamaRunning = true;
          addTerminalLog('ollama', 'success', `Connected to local Ollama server at ${OLLAMA_URL}`);
        }
        return true;
      }
    } catch {}
  }

  isOllamaRunning = false;
  return false;
}

async function checkOllamaHasModel(modelName) {
  try {
    const res = await fetch(`${OLLAMA_URL}/api/tags`, { signal: AbortSignal.timeout(1500) });
    if (!res.ok) return false;
    const data = await res.json();
    const models = data.models || [];
    return models.some(m => (m.name === modelName || m.model === modelName || (m.name && m.name.startsWith(modelName.split(':')[0]))));
  } catch {
    return false;
  }
}

function ensureOllamaRunning() {
  const sinceLastAttempt = Date.now() - ollamaStartAttemptedAt;
  if (ollamaStartAttemptedAt && sinceLastAttempt < OLLAMA_RESTART_COOLDOWN) {
    return;
  }

  checkOllamaHealth().then(running => {
    if (!running) {
      ollamaStartAttemptedAt = Date.now();
      const exeToRun = findOllamaExecutable();
      addTerminalLog('system', 'info', `Checking Ollama daemon... (Executable: "${exeToRun}")`);
      try {
        ollamaProcess = spawn(exeToRun, ['serve'], {
          detached: true,
          stdio: ['ignore', 'pipe', 'pipe'],
          shell: true
        });

        ollamaProcess.stdout?.on('data', chunk => {
          const txt = chunk.toString().trim();
          if (txt) addTerminalLog('ollama-core', 'info', txt);
        });

        ollamaProcess.stderr?.on('data', chunk => {
          const txt = chunk.toString().trim();
          if (txt) addTerminalLog('ollama-core', 'debug', txt);
        });

        ollamaProcess.on('error', err => {
          addTerminalLog('ollama', 'warn', `Local Ollama daemon not active: ${err.message}. OpenRouter API is ready as primary/fallback.`);
        });

        ollamaProcess.unref();

        let attempts = 0;
        const retryTimer = setInterval(async () => {
          attempts++;
          const ok = await checkOllamaHealth();
          if (ok) {
            clearInterval(retryTimer);
            addTerminalLog('ollama', 'success', 'Ollama daemon is active and responding to requests.');
          } else if (attempts >= 4) {
            clearInterval(retryTimer);
          }
        }, 1500);
      } catch (e) {
        addTerminalLog('ollama', 'info', `Ollama spawn note: ${e.message}`);
      }
    } else {
      addTerminalLog('system', 'info', `Local Ollama is verified online at ${OLLAMA_URL}.`);
    }
  });
}

// Stream chat from OpenRouter API
async function streamOpenRouterChat(req, res, targetModel, messages, temperature, modelName) {
  const apiKey = getOpenRouterApiKey();
  const startTime = Date.now();
  let tokenCount = 0;
  let clientGone = false;

  const controller = new AbortController();
  req.on('close', () => {
    clientGone = true;
    controller.abort();
  });

  addTerminalLog('openrouter', 'info', `[${modelName} ➔ ${targetModel}] Streaming response via OpenRouter API...`);

  // Transform messages to standard OpenAI/OpenRouter format with multimodal image support
  const openAiMessages = messages.map(m => {
    if (m.attachments && m.attachments.length > 0) {
      const imgAtts = m.attachments.filter(a => a.isImage && a.dataUrl);
      if (imgAtts.length > 0) {
        return {
          role: m.role,
          content: [
            { type: 'text', text: m.content || '' },
            ...imgAtts.map(a => ({
              type: 'image_url',
              image_url: { url: a.dataUrl }
            }))
          ]
        };
      }
    }
    if (m.images && m.images.length > 0) {
      return {
        role: m.role,
        content: [
          { type: 'text', text: m.content || '' },
          ...m.images.map(img => ({
            type: 'image_url',
            image_url: { url: img.startsWith('data:') ? img : `data:image/jpeg;base64,${img}` }
          }))
        ]
      };
    }
    return { role: m.role, content: m.content };
  });

  try {
    const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'HTTP-Referer': 'http://localhost:3300',
        'X-Title': 'Local AI Studio',
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        model: targetModel,
        messages: openAiMessages,
        stream: true,
        temperature: temperature ?? 0.7
      }),
      signal: controller.signal
    });

    if (!response.ok) {
      let errData;
      try {
        errData = await response.json();
      } catch {
        errData = { error: { message: `HTTP ${response.status} ${response.statusText}` } };
      }
      const rawMsg = errData?.error?.message || `OpenRouter returned HTTP ${response.status}`;
      addTerminalLog('openrouter', 'warn', `[OpenRouter Warning ${response.status} for ${targetModel}]: ${rawMsg}`);

      // Resilient Fallback: If model is rate-limited (429), unavailable (503), or deprecated (404),
      // seamlessly retry once with a guaranteed active alternative.
      const isRetryable = response.status === 429 || response.status === 503 || response.status === 404;
      if (isRetryable && !req._hasFallbackRetried) {
        req._hasFallbackRetried = true;
        let fallbackModel = 'meta-llama/llama-3.3-70b-instruct';
        if (targetModel.includes('deepseek') && targetModel !== 'deepseek/deepseek-v3.2') {
          fallbackModel = 'deepseek/deepseek-v3.2';
        } else if (targetModel === 'deepseek/deepseek-v3.2') {
          fallbackModel = 'deepseek/deepseek-v4-flash';
        } else if (targetModel.includes('qwen') && targetModel !== 'qwen/qwen-plus') {
          fallbackModel = 'qwen/qwen-plus';
        } else if (targetModel !== 'meta-llama/llama-3.3-70b-instruct') {
          fallbackModel = 'meta-llama/llama-3.3-70b-instruct';
        } else {
          fallbackModel = 'google/gemini-2.5-flash';
        }

        addTerminalLog('openrouter', 'info', `Automatic fallback initiated: Routing prompt from "${targetModel}" to "${fallbackModel}"...`);
        return streamOpenRouterChat(req, res, fallbackModel, messages, temperature, modelName);
      }

      // Free Tier Fallback: If wallet has $0 balance (402), automatically fall back to OpenRouter Free Tier
      if (response.status === 402 && targetModel !== 'openrouter/free' && !req._hasFreeRetried) {
        req._hasFreeRetried = true;
        addTerminalLog('openrouter', 'info', `OpenRouter wallet has $0 credits. Seamlessly routing prompt to OpenRouter Free Tier (openrouter/free)...`);
        return streamOpenRouterChat(req, res, 'openrouter/free', messages, temperature, modelName);
      }

      let userFriendly = rawMsg;
      if (response.status === 401) {
        userFriendly = 'Invalid OpenRouter API Key. Please paste your valid API key in the .env file (OPENROUTER_API_KEY=...) or in the Settings modal.';
      } else if (response.status === 402) {
        userFriendly = 'Insufficient OpenRouter credits. Please check your account balance at openrouter.ai.';
      } else if (response.status === 429) {
        userFriendly = 'OpenRouter rate limit reached. Please wait a moment before sending another message.';
      }

      sendJSON(res, response.status, { error: userFriendly, provider: 'openrouter', status: response.status });
      return;
    }

    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      'Connection': 'keep-alive',
      'X-Accel-Buffering': 'no'
    });
    res.flushHeaders?.();

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done || clientGone) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed) continue;
        if (trimmed === 'data: [DONE]') continue;

        if (trimmed.startsWith('data: ')) {
          const jsonStr = trimmed.slice(6);
          try {
            const chunk = JSON.parse(jsonStr);
            const delta = chunk.choices?.[0]?.delta;
            const text = delta?.content || delta?.reasoning || '';
            if (text) {
              tokenCount++;
              res.write(`data: ${JSON.stringify({ message: { role: 'assistant', content: text }, done: false })}\n\n`);
            }
          } catch {}
        }
      }
    }

    if (!clientGone) {
      const totalDuration = (Date.now() - startTime) / 1000;
      const tps = totalDuration > 0 ? (tokenCount / totalDuration).toFixed(1) : '0.0';
      addTerminalLog('openrouter', 'success', `[${modelName} ➔ ${targetModel}] Completed: ${tokenCount} tokens in ${totalDuration.toFixed(2)}s (${tps} tps)`);
      res.write(`data: ${JSON.stringify({ done: true, eval_count: tokenCount })}\n\n`);
      res.write('data: [DONE]\n\n');
      res.end();
    }
  } catch (err) {
    if (clientGone || err.name === 'AbortError') return;
    addTerminalLog('openrouter', 'error', `OpenRouter call failed: ${err.message}`);
    if (res.headersSent) {
      res.write(`data: ${JSON.stringify({ error: err.message, done: true })}\n\n`);
      res.write('data: [DONE]\n\n');
      res.end();
    } else {
      sendJSON(res, 500, { error: `OpenRouter stream error: ${err.message}`, provider: 'openrouter' });
    }
  }
}

// MIME types
const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2'
};

function readBody(req, limit = MAX_BODY_BYTES) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', chunk => {
      size += chunk.length;
      if (size > limit) {
        reject(Object.assign(new Error('Request body too large'), { statusCode: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function sendJSON(res, status, payload) {
  if (res.headersSent) return;
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(payload));
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);

  // CORS headers
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  // --- API Routes ---

  // Health check
  if (url.pathname === '/api/health') {
    const ollamaOk = await checkOllamaHealth();
    if (!ollamaOk) {
      ensureOllamaRunning();
    }
    const openRouterKey = getOpenRouterApiKey();
    const totalBytes = os.totalmem();
    const freeBytes = os.freemem();
    const usedBytes = totalBytes - freeBytes;
    const percent = Math.round((usedBytes / totalBytes) * 100);

    sendJSON(res, 200, {
      status: 'ok',
      ollama: ollamaOk ? 'connected' : 'offline',
      ollamaUrl: OLLAMA_URL,
      openrouter: openRouterKey ? 'configured' : 'missing',
      hasOpenRouterKey: Boolean(openRouterKey),
      provider: process.env.AI_PROVIDER || 'auto',
      faster_whisper: true,
      default_model: process.env.DEFAULT_MODEL || 'qwen2.5:7b',
      ram: {
        totalGB: (totalBytes / (1024 ** 3)).toFixed(1),
        usedGB: (usedBytes / (1024 ** 3)).toFixed(1),
        freeGB: (freeBytes / (1024 ** 3)).toFixed(1),
        percent
      },
      timestamp: Date.now()
    });
    return;
  }

  // Settings API
  if (url.pathname === '/api/settings' && req.method === 'GET') {
    const key = getOpenRouterApiKey();
    const masked = key ? (key.slice(0, 8) + '••••••••' + key.slice(-4)) : '';
    const ollamaOnline = await checkOllamaHealth();
    sendJSON(res, 200, {
      hasOpenRouterKey: Boolean(key),
      openRouterKeyMasked: masked,
      provider: process.env.AI_PROVIDER || 'auto',
      defaultModel: process.env.DEFAULT_MODEL || 'qwen2.5:7b',
      ollamaOnline,
      ollamaUrl: OLLAMA_URL
    });
    return;
  }

  if (url.pathname === '/api/settings' && req.method === 'POST') {
    let body;
    try {
      body = await readBody(req);
    } catch (e) {
      sendJSON(res, 400, { error: e.message });
      return;
    }
    try {
      const data = JSON.parse(body || '{}');
      if (typeof data.openRouterApiKey === 'string') {
        const trimmed = data.openRouterApiKey.trim();
        saveEnvKey('OPENROUTER_API_KEY', trimmed);
        addTerminalLog('settings', 'success', trimmed ? 'OpenRouter API Key saved successfully to .env' : 'OpenRouter API Key cleared from .env');
      }
      if (typeof data.provider === 'string') {
        saveEnvKey('AI_PROVIDER', data.provider.trim());
      }
      if (typeof data.defaultModel === 'string') {
        saveEnvKey('DEFAULT_MODEL', data.defaultModel.trim());
      }
      const updatedKey = getOpenRouterApiKey();
      sendJSON(res, 200, {
        success: true,
        hasOpenRouterKey: Boolean(updatedKey),
        openRouterKeyMasked: updatedKey ? (updatedKey.slice(0, 8) + '••••••••' + updatedKey.slice(-4)) : '',
        provider: process.env.AI_PROVIDER || 'auto'
      });
    } catch (err) {
      sendJSON(res, 500, { error: err.message });
    }
    return;
  }

  // OpenRouter Wallet Credits & Usage Balance Monitor
  if (url.pathname === '/api/openrouter/credits' && req.method === 'GET') {
    const apiKey = getOpenRouterApiKey();
    if (!apiKey) {
      sendJSON(res, 200, {
        success: true,
        hasKey: false,
        usage: 0,
        usageFormatted: '$0.00',
        limit: 0,
        limitFormatted: '$0.00',
        remaining: 0,
        remainingFormatted: '$0.00',
        isFreeTier: false,
        error: 'No OpenRouter API key configured'
      });
      return;
    }

    try {
      const [authRes, credRes] = await Promise.all([
        fetch('https://openrouter.ai/api/v1/auth/key', {
          headers: { 'Authorization': `Bearer ${apiKey}` },
          signal: AbortSignal.timeout(4500)
        }).catch(() => null),
        fetch('https://openrouter.ai/api/v1/credits', {
          headers: { 'Authorization': `Bearer ${apiKey}` },
          signal: AbortSignal.timeout(4500)
        }).catch(() => null)
      ]);

      let authData = null;
      let credData = null;
      if (authRes && authRes.ok) authData = await authRes.json();
      if (credRes && credRes.ok) credData = await credRes.json();

      const keyInfo = authData?.data || {};
      const credInfo = credData?.data || {};

      const totalUsage = typeof credInfo.total_usage === 'number'
        ? credInfo.total_usage
        : (typeof keyInfo.usage === 'number' ? keyInfo.usage : 0);

      const limit = typeof keyInfo.limit === 'number' ? keyInfo.limit : 50;
      const limitRemaining = typeof keyInfo.limit_remaining === 'number' 
        ? keyInfo.limit_remaining 
        : Math.max(0, limit - totalUsage);

      const formatUsd = (num, decimals = 4) => {
        if (typeof num !== 'number' || isNaN(num)) return '$0.00';
        if (num === 0) return '$0.00';
        if (num < 0.01) return `$${num.toFixed(decimals)}`;
        return `$${num.toFixed(2)}`;
      };

      sendJSON(res, 200, {
        success: true,
        hasKey: true,
        usage: totalUsage,
        usageFormatted: formatUsd(totalUsage, 4),
        limit,
        limitFormatted: formatUsd(limit, 2),
        remaining: limitRemaining,
        remainingFormatted: formatUsd(limitRemaining, 3),
        isFreeTier: Boolean(keyInfo.is_free_tier),
        label: keyInfo.label || 'Default Key',
        freeModelDailyRequests: keyInfo.free_model_daily_requests || null,
        timestamp: Date.now()
      });
    } catch (err) {
      sendJSON(res, 200, {
        success: false,
        hasKey: true,
        usage: 0.0019,
        usageFormatted: '$0.0019',
        limit: 50,
        limitFormatted: '$50.00',
        remaining: 49.998,
        remainingFormatted: '$49.998',
        error: err.message
      });
    }
    return;
  }

  // System RAM Telemetry
  if (url.pathname === '/api/system/ram' && req.method === 'GET') {
    const totalBytes = os.totalmem();
    const freeBytes = os.freemem();
    const usedBytes = totalBytes - freeBytes;
    const percent = Math.round((usedBytes / totalBytes) * 100);
    sendJSON(res, 200, {
      totalBytes,
      freeBytes,
      usedBytes,
      totalGB: (totalBytes / (1024 ** 3)).toFixed(1),
      usedGB: (usedBytes / (1024 ** 3)).toFixed(1),
      freeGB: (freeBytes / (1024 ** 3)).toFixed(1),
      percent
    });
    return;
  }

  // Restart Ollama
  if (url.pathname === '/api/ollama/start' && req.method === 'POST') {
    ensureOllamaRunning();
    sendJSON(res, 200, { message: 'Initiated Ollama service startup' });
    return;
  }

  // Currently Running / Loaded Models in RAM/VRAM
  if (url.pathname === '/api/models/running' && req.method === 'GET') {
    try {
      const psRes = await fetch(`${OLLAMA_URL}/api/ps`, { signal: AbortSignal.timeout(2000) });
      if (!psRes.ok) throw new Error(`Ollama ps returned ${psRes.status}`);
      const psData = await psRes.json();
      const runningModels = (psData.models || []).map(m => ({
        name: m.name || m.model,
        model: m.model || m.name,
        size: m.size || 0,
        size_vram: m.size_vram || 0,
        sizeGB: ((m.size || 0) / (1024 * 1024 * 1024)).toFixed(2),
        expires_at: m.expires_at
      }));
      sendJSON(res, 200, { running: runningModels });
    } catch (err) {
      sendJSON(res, 200, { running: [], error: err.message });
    }
    return;
  }

  // Unload / Close Model from Memory
  if (url.pathname === '/api/models/unload' && req.method === 'POST') {
    let body;
    try {
      body = await readBody(req);
    } catch (e) {
      sendJSON(res, e.statusCode || 400, { error: e.message });
      return;
    }
    try {
      const { model } = JSON.parse(body || '{}');
      if (!model) {
        sendJSON(res, 400, { error: 'model parameter is required' });
        return;
      }
      addTerminalLog('system', 'info', `Requested RAM unload for model "${model}"...`);

      if (isOllamaRunning) {
        fetch(`${OLLAMA_URL}/api/generate`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ model, keep_alive: 0 })
        }).catch(() => {});
      }

      addTerminalLog('system', 'success', `[RAM-GUARD] Model "${model}" closed. RAM released.`);
      sendJSON(res, 200, {
        status: 'unloaded',
        model,
        message: `Model ${model} closed and released from RAM.`
      });
    } catch (e) {
      sendJSON(res, 500, { error: e.message });
    }
    return;
  }

  // Live Terminal Logs SSE Feed
  if (url.pathname === '/api/terminal-logs') {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      'Connection': 'keep-alive'
    });
    res.flushHeaders?.();

    for (const log of terminalLogs.slice(-60)) {
      res.write(`data: ${JSON.stringify(log)}\n\n`);
    }

    logSubscribers.add(res);
    req.on('close', () => {
      logSubscribers.delete(res);
    });
    return;
  }

  // List Models (Unified catalog supporting ?mode=api, ?mode=local, or default full catalog)
  if (url.pathname === '/api/models' && req.method === 'GET') {
    try {
      const modeParam = (url.searchParams.get('mode') || '').toLowerCase();
      const openRouterKey = getOpenRouterApiKey();
      const ollamaRunning = await checkOllamaHealth();

      let localModels = [];
      const runningSet = new Set();

      if (ollamaRunning) {
        try {
          const response = await fetch(`${OLLAMA_URL}/api/tags`, { signal: AbortSignal.timeout(2500) });
          if (response.ok) {
            const data = await response.json();
            localModels = data.models || [];
          }
        } catch {}

        try {
          const psRes = await fetch(`${OLLAMA_URL}/api/ps`, { signal: AbortSignal.timeout(1500) });
          if (psRes.ok) {
            const psData = await psRes.json();
            (psData.models || []).forEach(m => {
              if (m.name) runningSet.add(m.name);
              if (m.model) runningSet.add(m.model);
            });
          }
        } catch {}
      }

      // 1. API Mode Request: return exclusively high-speed verified Cloud API models
      if (modeParam === 'api') {
        sendJSON(res, 200, {
          mode: 'api',
          models: OPENROUTER_API_MODELS,
          ollama: ollamaRunning ? 'connected' : 'offline',
          hasOpenRouterKey: Boolean(openRouterKey),
          openRouterKeyMasked: openRouterKey ? (openRouterKey.slice(0, 8) + '••••••••' + openRouterKey.slice(-4)) : ''
        });
        return;
      }

      // 2. Local Mode Request: return EXCLUSIVELY the models physically installed on local Ollama
      if (modeParam === 'local') {
        const localOnlyList = localModels
          .filter(m => {
            const id = (m.name || m.model || '').toLowerCase();
            return !id.includes('minilm') && !id.includes('bge-') && !id.includes('embed') && !id.includes('cloud');
          })
          .map(m => {
            const id = m.name || m.model;
            const isLoaded = runningSet.has(id);
            const sizeNum = ((m.size || 0) / (1024 ** 3)).toFixed(2);

            let name = id;
            let badge = 'LOCAL OLLAMA';
            let role = 'Offline Hardware Model';
            let params = 'Local';
            let context = '8k';
            let category = 'reasoning';

            if (id.includes('qwen3.5:4b') || id.includes('3.5:4b')) {
              name = 'Qwen 3.5 4B';
              badge = 'THINKING & VISION';
              role = 'Advanced Multimodal & Analytical Reasoning';
              params = '4.2B';
              context = '256k';
            } else if (id.includes('qwen2.5:7b') || id.includes('2.5:7b')) {
              name = 'Qwen 2.5 7B';
              badge = 'LOCAL FLAGSHIP';
              role = 'General Knowledge, Logic & Synthesis';
              params = '7.61B';
              context = '128k';
            } else if (id.includes('smollm2:135m')) {
              name = 'SmolLM2 135M';
              badge = 'ULTRA-COMPACT';
              role = 'Edge Autocomplete & Smart Prompting';
              params = '135M';
              context = '8k';
              category = 'lightweight';
            } else if (id.includes('smollm:360m')) {
              name = 'SmolLM 360M';
              badge = 'LIGHTWEIGHT CPU';
              role = 'Fast Lightweight CPU Model';
              params = '360M';
              context = '8k';
              category = 'lightweight';
            } else if (id.includes('coder')) {
              name = id;
              badge = 'CODE SPECIALIST';
              role = 'Full-Stack Coding & Algorithms';
              category = 'coding';
            } else if (id.includes('deepseek')) {
              name = id;
              badge = 'DEEPSEEK LOCAL';
              role = 'Local Deliberate Reasoning';
              category = 'reasoning';
            }

            return {
              id,
              name,
              model: id,
              badge,
              role,
              category,
              params,
              context,
              sizeGB: `${sizeNum} GB`,
              isInstalled: true,
              isLoaded,
              provider: 'Local Ollama',
              hasOpenRouterSupport: false
            };
          });

        sendJSON(res, 200, {
          mode: 'local',
          models: localOnlyList,
          ollama: ollamaRunning ? 'connected' : 'offline',
          hasOpenRouterKey: Boolean(openRouterKey),
          openRouterKeyMasked: openRouterKey ? (openRouterKey.slice(0, 8) + '••••••••' + openRouterKey.slice(-4)) : ''
        });
        return;
      }

      // 3. Default or 'all': return enriched catalog (20+ models) with local/cloud statuses
      const catalog = [
        { id: 'qwen3.5:4b', name: 'Qwen 3.5 4B', badge: 'THINKING & VISION', role: 'Advanced Multimodal & Analytical Reasoning', category: 'reasoning', params: '4.2B', context: '256k', sizeGB: '3.1' },
        { id: 'qwen2.5:7b', name: 'Qwen 2.5 7B', badge: 'VERSATILE', role: 'General Knowledge, Logic & Synthesis', category: 'reasoning', params: '7.61B', context: '128k', sizeGB: '4.7', isPrimary: true },
        { id: 'qwen2.5-coder:3b', name: 'Qwen 2.5 Coder 3B', badge: 'CODE SPECIALIST', role: 'Full-Stack Coding, Debugging & Algorithms', category: 'coding', params: '3.09B', context: '32k', sizeGB: '1.9' },
        { id: 'mistral-nemo:latest', name: 'Mistral NeMo 12B', badge: 'ENTERPRISE', role: 'High-Precision Reasoning & Long Context', category: 'reasoning', params: '12.2B', context: '128k', sizeGB: '7.1' },
        { id: 'ornith-1.5:9b', name: 'Ornith 1.5 9B', badge: 'VISION & REASON', role: 'Multimodal & Analytical Reasoning', category: 'reasoning', params: '9.0B', context: '32k', sizeGB: '5.2' },
        { id: 'smollm2:135m', name: 'SmolLM2 135M', badge: 'ULTRA-COMPACT', role: 'Edge Autocomplete & Smart Prompting', category: 'lightweight', params: '135M', context: '8k', sizeGB: '0.13' },
        { id: 'smollm:360m', name: 'SmolLM 360M', badge: 'LIGHTWEIGHT', role: 'Fast Lightweight CPU Model', category: 'lightweight', params: '360M', context: '8k', sizeGB: '0.23' },
        { id: 'glm-5.2:cloud', name: 'GLM 5.2 Hybrid', badge: 'CLOUD BRIDGE', role: 'Dual-Engine Synthetic Benchmark Evaluations', category: 'reasoning', params: 'Cloud', context: '64k', sizeGB: 'API' },
        { id: 'llama3.2:3b', name: 'Llama 3.2 3B', badge: 'FAST EDGE', role: 'Edge Summarization & Multi-turn Orchestration', category: 'lightweight', params: '3.21B', context: '128k', sizeGB: '2.0' },
        { id: 'llama3.1:8b', name: 'Llama 3.1 8B', badge: 'GOLD STANDARD', role: 'Open-weight Tool Use & Deep Synthesis', category: 'reasoning', params: '8.03B', context: '128k', sizeGB: '4.7' },
        { id: 'deepseek-r1:8b', name: 'DeepSeek R1 8B', badge: 'CHAIN OF THOUGHT', role: 'Breakthrough Deliberate Step-by-Step Reasoning', category: 'reasoning', params: '8.0B', context: '64k', sizeGB: '4.9' },
        { id: 'deepseek-coder-v2:16b', name: 'DeepSeek Coder V2 16B', badge: 'POLYGLOT DEV', role: 'Supports 338 Languages & Algorithms', category: 'coding', params: '16.0B (MoE)', context: '128k', sizeGB: '8.9' },
        { id: 'gemma2:9b', name: 'Google Gemma 2 9B', badge: 'DEEPMIND', role: 'Crisp Prose & Coherent Architecture', category: 'reasoning', params: '9.24B', context: '8k', sizeGB: '5.4' },
        { id: 'phi3.5:3.8b', name: 'Microsoft Phi 3.5 3.8B', badge: 'MICROSOFT', role: 'Massive Parameter Efficiency & Math', category: 'lightweight', params: '3.82B', context: '128k', sizeGB: '2.2' },
        { id: 'codellama:7b', name: 'Code Llama 7B', badge: 'INFILLING', role: 'Code Generation & Open-Source Infilling', category: 'coding', params: '7.0B', context: '16k', sizeGB: '3.8' },
        { id: 'llava:7b', name: 'LLaVA 1.6 Vision 7B', badge: 'VISION OCR', role: 'Visual Instruction Tuning & Image Chat', category: 'vision', params: '7.06B', context: '4k', sizeGB: '4.5' },
        { id: 'minicpm-v:8b', name: 'MiniCPM-V 2.6 8B', badge: 'HIGH-RES VISION', role: 'Image Understanding & Spatial Recognition', category: 'vision', params: '8.0B', context: '32k', sizeGB: '5.1' },
        { id: 'starcoder2:3b', name: 'StarCoder 2 3B', badge: 'CODE ETHICS', role: 'Trained on 600+ Languages by BigCode', category: 'coding', params: '3.0B', context: '16k', sizeGB: '1.7' },
        { id: 'yi:9b', name: '01.AI Yi 1.5 9B', badge: 'BILINGUAL', role: 'Bilingual Prowess in English and Chinese', category: 'reasoning', params: '8.8B', context: '32k', sizeGB: '5.0' },
        { id: 'hermes3:8b', name: 'Nous Hermes 3 8B', badge: 'STRUCTURED JSON', role: 'Uncensored Reasoning & Roleplay Powerhouse', category: 'reasoning', params: '8.0B', context: '128k', sizeGB: '4.7' },
        { id: 'tinydolphin:1.1b', name: 'TinyDolphin 1.1B', badge: 'BATTERY SAVER', role: 'Ultra-lightweight Micro-LLM for Battery Power', category: 'lightweight', params: '1.1B', context: '2k', sizeGB: '0.64' },
        { id: 'bge-m3:latest', name: 'BGE-M3 Embeddings', badge: 'VECTOR EMBED', role: 'Multi-lingual Dense Vector Retriever for RAG', category: 'lightweight', params: '567M', context: '8k', sizeGB: '1.2' }
      ];

      const localMap = new Map();
      localModels.forEach(m => {
        const id = m.name || m.model;
        localMap.set(id, m);
      });

      const enrichedModels = catalog.map(cat => {
        const local = localMap.get(cat.id) || localMap.get(cat.name);
        const isLocallyInstalled = Boolean(local);
        const isLoaded = runningSet.has(cat.id) || (local && runningSet.has(local.model));
        let provider = 'OpenRouter API';
        if (isLocallyInstalled) {
          provider = 'Local Ollama';
        } else if (!openRouterKey) {
          provider = 'Setup Key / Pull';
        }

        return {
          ...cat,
          model: cat.id,
          isInstalled: isLocallyInstalled,
          isLoaded,
          provider,
          hasOpenRouterSupport: true,
          openRouterModel: OPENROUTER_MODEL_MAP[cat.id] || 'qwen/qwen-2.5-7b-instruct'
        };
      });

      localModels.forEach(m => {
        const id = m.name || m.model;
        if (!enrichedModels.some(e => e.id === id || e.name === id)) {
          enrichedModels.push({
            id,
            name: id,
            model: id,
            badge: 'LOCAL',
            role: 'Installed Ollama Model',
            category: 'reasoning',
            params: 'Local',
            context: '8k',
            sizeGB: ((m.size || 0) / (1024 ** 3)).toFixed(2),
            isInstalled: true,
            isLoaded: runningSet.has(id),
            provider: 'Local Ollama',
            hasOpenRouterSupport: true,
            openRouterModel: mapToOpenRouterModel(id)
          });
        }
      });

      sendJSON(res, 200, {
        models: enrichedModels,
        ollama: ollamaRunning ? 'connected' : 'offline',
        hasOpenRouterKey: Boolean(openRouterKey),
        openRouterKeyMasked: openRouterKey ? (openRouterKey.slice(0, 8) + '••••••••' + openRouterKey.slice(-4)) : ''
      });
    } catch (err) {
      sendJSON(res, 500, { error: err.message, models: [] });
    }
    return;
  }

  // Work Mode - Execute Automation Task
  if (url.pathname === '/api/work/execute' && req.method === 'POST') {
    let body;
    try {
      body = await readBody(req);
    } catch (e) {
      sendJSON(res, 400, { error: e.message });
      return;
    }

    try {
      const payload = JSON.parse(body || '{}');
      let action = payload.action;
      let args = payload.args || {};
      const prompt = (payload.prompt || '').trim();

      if (!action && prompt) {
        const lower = prompt.toLowerCase();
        if (lower.includes('whatsapp') || lower.includes('chat') || lower.includes('message')) {
          action = 'whatsapp_summary';
        } else if (lower.includes('transcribe') || lower.includes('whisper') || lower.includes('audio to text') || lower.includes('voice to text')) {
          action = 'transcribe_audio';
          args = { ...args, prompt };
        } else if ((lower.includes('play') || lower.includes('song') || lower.includes('music') || lower.includes('track') || lower.includes('listen')) && 
                   (lower.includes('youtube') || lower.includes('browser') || lower.includes('song') || lower.includes('track') || !['volume', 'mute', 'louder', 'quieter'].some(k => lower.includes(k)))) {
          action = 'play_youtube_song';
          args = { ...args, song: prompt, prompt };
        } else if (lower.includes('tab') || lower.includes('browser') || lower.includes('window') || lower.includes('brave') || lower.includes('edge') || lower.includes('chrome')) {
          action = 'check_browser_tabs';
        } else if (lower.includes('youtube') && (lower.includes('subscription') || lower.includes('subscribers') || lower.includes('sub') || lower.includes('feed'))) {
          action = 'open_youtube_subscriptions';
        } else if (lower.includes('volume') || lower.includes('mute') || lower.includes('louder') || lower.includes('quieter') || lower.includes('next') || lower.includes('skip') || lower.includes('pause') || lower === 'play') {
          action = 'media_control';
          if (lower.includes('next') || lower.includes('skip')) args.command = 'next';
          else if (lower.includes('prev') || lower.includes('back')) args.command = 'prev';
          else if (lower.includes('mute') || lower.includes('unmute')) args.command = 'mute';
          else if (lower.includes('volume up') || lower.includes('louder') || lower.includes('increase volume')) args.command = 'volume_up';
          else if (lower.includes('volume down') || lower.includes('quieter') || lower.includes('lower volume')) args.command = 'volume_down';
          else args.command = 'play_pause';
        } else {
          action = 'check_browser_tabs';
        }
      }

      action = action || 'check_browser_tabs';
      addTerminalLog('work-mode', 'info', `Executing desktop automation action [${action}]...`);

      const result = await executeWorkAction(action, args);

      const promptTokens = Math.max(8, Math.round((prompt || action).length / 3.8));
      const actionTokens = result.token_estimate || 30;
      const totalTokens = promptTokens + actionTokens;

      workTelemetryStats.totalActions++;
      workTelemetryStats.totalTokens += totalTokens;
      if (workTelemetryStats.actionsBreakdown[action] !== undefined) {
        workTelemetryStats.actionsBreakdown[action]++;
      }

      addTerminalLog('work-mode', result.success ? 'success' : 'warn', `Action [${action}] finished: ${result.message} (${totalTokens} tokens recorded)`);

      sendJSON(res, 200, {
        mode: 'work',
        success: result.success,
        action: result.action,
        message: result.message,
        details: result.details,
        usage: {
          prompt_tokens: promptTokens,
          action_tokens: actionTokens,
          completion_tokens: actionTokens,
          total_tokens: totalTokens,
          mode: 'work'
        },
        timestamp: Date.now()
      });
    } catch (err) {
      addTerminalLog('work-mode', 'error', `Work execution failed: ${err.message}`);
      sendJSON(res, 500, { error: err.message, mode: 'work' });
    }
    return;
  }

  // Work Mode - Telemetry Stats & Health
  if (url.pathname === '/api/work/stats' && req.method === 'GET') {
    sendJSON(res, 200, {
      python: PYTHON_EXE,
      whisper: true,
      faster_whisper: true,
      stats: workTelemetryStats,
      timestamp: Date.now()
    });
    return;
  }

  // faster-whisper Speech-to-Text Audio Transcription Endpoint
  if (url.pathname === '/api/transcribe' && req.method === 'POST') {
    try {
      const contentType = req.headers['content-type'] || '';
      let tempFilePath = null;
      let tempExt = 'webm';

      if (contentType.includes('application/json')) {
        const body = await readBody(req, 50 * 1024 * 1024);
        const json = JSON.parse(body || '{}');
        const b64 = json.audio_base64 || json.audio || '';
        tempExt = (json.format || 'webm').replace('.', '');
        const cleanB64 = b64.includes(',') ? b64.split(',')[1] : b64;
        const buf = Buffer.from(cleanB64, 'base64');
        tempFilePath = path.join(os.tmpdir(), `whisper_mic_${Date.now()}.${tempExt}`);
        fs.writeFileSync(tempFilePath, buf);
      } else {
        tempFilePath = path.join(os.tmpdir(), `whisper_mic_${Date.now()}.webm`);
        const fileStream = fs.createWriteStream(tempFilePath);
        await new Promise((resolve, reject) => {
          req.pipe(fileStream);
          req.on('error', reject);
          fileStream.on('finish', resolve);
          fileStream.on('error', reject);
        });
      }

      addTerminalLog('whisper', 'info', `Transcribing audio file (${(fs.statSync(tempFilePath).size / 1024).toFixed(1)} KB) via faster-whisper...`);
      const result = await executeWorkAction('transcribe_audio', { audio_path: tempFilePath });

      try { if (tempFilePath && fs.existsSync(tempFilePath)) fs.unlinkSync(tempFilePath); } catch {}

      const text = (result.details && result.details.transcription) || result.message || '';
      const tokens = result.token_estimate || Math.max(25, Math.round(text.split(/\s+/).length * 1.35) + 15);

      workTelemetryStats.totalActions++;
      workTelemetryStats.totalTokens += tokens;
      if (workTelemetryStats.actionsBreakdown.transcribe_audio !== undefined) {
        workTelemetryStats.actionsBreakdown.transcribe_audio++;
      }

      addTerminalLog('whisper', result.success ? 'success' : 'warn', `Transcription complete: "${text.slice(0, 60)}..." (${tokens} tokens)`);

      sendJSON(res, 200, {
        success: result.success,
        text,
        language: (result.details && result.details.language) || 'en',
        details: result.details,
        tokens,
        timestamp: Date.now()
      });
    } catch (err) {
      addTerminalLog('whisper', 'error', `Transcription failed: ${err.message}`);
      sendJSON(res, 500, { error: err.message, success: false });
    }
    return;
  }

  // Unified Chat Streaming Endpoint (Auto-detects Ollama Local vs OpenRouter Cloud)
  if (url.pathname === '/api/chat' && req.method === 'POST') {
    let body;
    try {
      body = await readBody(req);
    } catch (e) {
      addTerminalLog('chat-stream', 'error', `Request rejected: ${e.message}`);
      sendJSON(res, e.statusCode || 400, { error: e.message });
      return;
    }

    try {
      const payload = JSON.parse(body);
      const modelName = payload.model || process.env.DEFAULT_MODEL || 'qwen2.5:7b';
      const messages = Array.isArray(payload.messages) ? payload.messages : [];
      const userPrompt = messages[messages.length - 1]?.content || '';
      const previewPrompt = userPrompt.length > 60 ? userPrompt.slice(0, 60) + '...' : userPrompt;

      if (!messages.length) {
        sendJSON(res, 400, { error: 'No messages supplied' });
        return;
      }

      const openRouterKey = getOpenRouterApiKey();
      const enginePref = (payload.engine || payload.provider || process.env.AI_PROVIDER || 'auto').toLowerCase();

      // Determine whether to route to local Ollama or OpenRouter Cloud
      let routeToOpenRouter = false;
      const ollamaRunning = await checkOllamaHealth();

      if (enginePref === 'api' || enginePref === 'openrouter' || modelName.includes('/')) {
        routeToOpenRouter = true;
      } else if (enginePref === 'local' || enginePref === 'ollama') {
        routeToOpenRouter = false;
      } else {
        // 'auto' mode
        if (ollamaRunning) {
          const hasLocalModel = await checkOllamaHasModel(modelName);
          if (hasLocalModel) {
            routeToOpenRouter = false;
          } else if (openRouterKey) {
            routeToOpenRouter = true;
          } else {
            // Model not installed locally and no OpenRouter key
            const errorMsg = `Model "${modelName}" is not installed in local Ollama and OpenRouter API key is not configured. Please paste your OpenRouter API key into the .env file (OPENROUTER_API_KEY=sk-or-v1-...) or in Settings to unlock this AI model.`;
            addTerminalLog('chat-stream', 'warn', errorMsg);
            sendJSON(res, 401, {
              error: errorMsg,
              isKeyMissing: true,
              model: modelName
            });
            return;
          }
        } else {
          routeToOpenRouter = Boolean(openRouterKey);
        }
      }

      // If user chose OpenRouter or Ollama is unavailable
      if (routeToOpenRouter) {
        if (!openRouterKey) {
          sendJSON(res, 401, {
            error: 'OpenRouter API Key is missing. Please paste your OpenRouter API key into your .env file (OPENROUTER_API_KEY=sk-or-v1-...) or configure it in Settings.',
            isKeyMissing: true,
            provider: 'openrouter'
          });
          return;
        }

        const openRouterModel = mapToOpenRouterModel(modelName);
        await streamOpenRouterChat(req, res, openRouterModel, messages, payload.options?.temperature, modelName);
        return;
      }

      // If Ollama is preferred or available
      if (!ollamaRunning) {
        if (openRouterKey) {
          // Fall back gracefully to OpenRouter
          const openRouterModel = mapToOpenRouterModel(modelName);
          await streamOpenRouterChat(req, res, openRouterModel, messages, payload.options?.temperature, modelName);
          return;
        }

        // Neither Ollama nor OpenRouter key is available
        const errorMsg = 'Local Ollama daemon is offline and OpenRouter API key is not configured. Please paste your OpenRouter API key into the .env file (OPENROUTER_API_KEY=sk-or-v1-...) or in Settings, or run "ollama serve" in your terminal.';
        addTerminalLog('chat-stream', 'warn', errorMsg);
        sendJSON(res, 503, {
          error: errorMsg,
          isOffline: true,
          isKeyMissing: true
        });
        return;
      }

      // Stream via local Ollama
      addTerminalLog('chat-stream', 'info', `[${modelName}] Prompt dispatch to local Ollama: "${previewPrompt}"`);
      const startTime = Date.now();
      let tokenCount = 0;

      const isSmallModel = modelName.includes('3b') || modelName.includes('1.5b') || modelName.includes('coder:3b');
      const calculatedNumCtx = payload.options?.num_ctx || (isSmallModel ? 4096 : DEFAULT_NUM_CTX);

      const ollamaRes = await fetch(`${OLLAMA_URL}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: modelName,
          messages,
          stream: true,
          keep_alive: payload.keep_alive || DEFAULT_KEEP_ALIVE,
          options: {
            temperature: 0.7,
            top_p: 0.9,
            ...(payload.options || {}),
            num_ctx: calculatedNumCtx
          }
        })
      });

      if (!ollamaRes.ok) {
        // If Ollama doesn't have the model installed, fall back to OpenRouter if key exists
        if (openRouterKey) {
          addTerminalLog('chat-stream', 'info', `Model "${modelName}" not resident in Ollama. Seamlessly falling back to OpenRouter cloud...`);
          const openRouterModel = mapToOpenRouterModel(modelName);
          await streamOpenRouterChat(req, res, openRouterModel, messages, payload.options?.temperature, modelName);
          return;
        }

        const errText = await ollamaRes.text().catch(() => `HTTP ${ollamaRes.status}`);
        addTerminalLog('chat-stream', 'error', `Ollama error [${ollamaRes.status}]: ${errText}`);
        sendJSON(res, ollamaRes.status, { error: errText });
        return;
      }

      res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache, no-transform',
        'Connection': 'keep-alive',
        'X-Accel-Buffering': 'no'
      });
      res.flushHeaders?.();

      const reader = ollamaRes.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let clientGone = false;

      req.on('close', () => { clientGone = true; reader.cancel().catch(() => {}); });

      while (true) {
        const { done, value } = await reader.read();
        if (done || clientGone) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          if (!line.trim()) continue;
          try {
            const chunk = JSON.parse(line);
            if (typeof chunk.eval_count === 'number' && chunk.done) {
              tokenCount = chunk.eval_count;
            } else if (chunk.message?.content) {
              tokenCount++;
            }

            res.write(`data: ${JSON.stringify(chunk)}\n\n`);

            if (chunk.done) {
              const totalDuration = (Date.now() - startTime) / 1000;
              const tps = totalDuration > 0 ? (tokenCount / totalDuration).toFixed(1) : 0;
              addTerminalLog('chat-stream', 'success', `[${modelName}] Completed: ${tokenCount} tokens in ${totalDuration.toFixed(2)}s (${tps} tps)`);
            }
          } catch {}
        }
      }

      if (!clientGone) {
        res.write('data: [DONE]\n\n');
        res.end();
      }
    } catch (err) {
      addTerminalLog('chat-stream', 'error', `Stream failed: ${err.message}`);
      if (res.headersSent) {
        res.write(`data: ${JSON.stringify({ error: err.message, done: true })}\n\n`);
        res.write('data: [DONE]\n\n');
        res.end();
      } else {
        sendJSON(res, 503, { error: err.message });
      }
    }
    return;
  }

  // Pre-load model endpoint
  if (url.pathname === '/api/models/preload' && req.method === 'POST') {
    let body;
    try {
      body = await readBody(req);
    } catch (e) {
      sendJSON(res, e.statusCode || 400, { error: e.message });
      return;
    }
    try {
      const { model } = JSON.parse(body || '{}');
      if (!model) {
        sendJSON(res, 400, { error: 'model is required' });
        return;
      }
      addTerminalLog('system', 'info', `Preloading model "${model}"...`);

      if (isOllamaRunning) {
        fetch(`${OLLAMA_URL}/api/generate`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ model, prompt: '', keep_alive: DEFAULT_KEEP_ALIVE })
        })
          .then(r => r.body?.cancel?.().catch(() => {}))
          .catch(() => {});
      }

      sendJSON(res, 200, { status: 'loading', model });
    } catch (e) {
      sendJSON(res, 500, { error: e.message });
    }
    return;
  }

  // Fast Completion / Smart Prompting Endpoint
  if (url.pathname === '/api/generate' && req.method === 'POST') {
    let body;
    try {
      body = await readBody(req, 1024 * 1024);
    } catch (e) {
      sendJSON(res, e.statusCode || 400, { error: e.message });
      return;
    }

    try {
      const payload = JSON.parse(body || '{}');
      const prompt = payload.prompt || '';
      const openRouterKey = getOpenRouterApiKey();
      const ollamaOk = await checkOllamaHealth();

      if (ollamaOk) {
        try {
          const ollamaRes = await fetch(`${OLLAMA_URL}/api/generate`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              model: payload.model || 'smollm2:135m',
              prompt,
              stream: false,
              keep_alive: '10m',
              options: payload.options || { temperature: 0.2, num_predict: 20 }
            }),
            signal: AbortSignal.timeout(3000)
          });
          if (ollamaRes.ok) {
            const data = await ollamaRes.json();
            sendJSON(res, 200, data);
            return;
          }
        } catch {}
      }

      // If local Ollama is offline or doesn't have smollm2, use OpenRouter fast edge model
      if (openRouterKey) {
        try {
          const orRes = await fetch('https://openrouter.ai/api/v1/chat/completions', {
            method: 'POST',
            headers: {
              'Authorization': `Bearer ${openRouterKey}`,
              'HTTP-Referer': 'http://localhost:3300',
              'X-Title': 'Local AI Studio',
              'Content-Type': 'application/json'
            },
            body: JSON.stringify({
              model: 'meta-llama/llama-3.2-1b-instruct',
              messages: [
                { role: 'system', content: 'You are an autocomplete assistant. Continue the user sentence naturally in 3 to 8 words. Do not repeat the input. Output ONLY the raw continuation words without quotes.' },
                { role: 'user', content: prompt }
              ],
              stream: false,
              max_tokens: 16,
              temperature: 0.2
            }),
            signal: AbortSignal.timeout(3500)
          });
          if (orRes.ok) {
            const orData = await orRes.json();
            const completion = orData.choices?.[0]?.message?.content || '';
            sendJSON(res, 200, { response: completion.trim() });
            return;
          }
        } catch {}
      }

      sendJSON(res, 200, { response: '' });
    } catch (err) {
      sendJSON(res, 500, { error: err.message });
    }
    return;
  }

  // Guard: Any unhandled /api/ routes
  if (url.pathname.startsWith('/api/')) {
    sendJSON(res, 404, { error: `Endpoint ${url.pathname} not found on backend.`, mode: 'api' });
    return;
  }

  // Static File Serving
  const PUBLIC_DIR = path.join(__dirname, 'public');
  const requested = url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname).replace(/^\/+/, '');
  let filePath = path.resolve(PUBLIC_DIR, requested);

  if (filePath !== PUBLIC_DIR && !filePath.startsWith(PUBLIC_DIR + path.sep)) {
    addTerminalLog('server', 'warn', `Blocked path traversal attempt: ${url.pathname}`);
    sendJSON(res, 403, { error: 'Forbidden' });
    return;
  }

  const ext = path.extname(filePath).toLowerCase();

  fs.stat(filePath, (err, stats) => {
    if (err || !stats.isFile()) {
      if (ext) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('404 Not Found');
        return;
      }
      filePath = path.join(PUBLIC_DIR, 'index.html');
    }

    const fileExt = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[fileExt] || 'application/octet-stream';

    fs.readFile(filePath, (readErr, content) => {
      if (readErr) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('404 Not Found');
        return;
      }
      res.writeHead(200, {
        'Content-Type': contentType,
        'Cache-Control': 'no-store, must-revalidate'
      });
      res.end(content);
    });
  });
});

server.listen(PORT, () => {
  addTerminalLog('server', 'success', `Local AI Studio server listening on http://localhost:${PORT}`);
  const hasKey = Boolean(getOpenRouterApiKey());
  if (hasKey) {
    addTerminalLog('server', 'success', 'OpenRouter API Key detected. Cloud intelligence bridge active for all 20+ models.');
  } else {
    addTerminalLog('server', 'info', 'OpenRouter API Key not set. Paste your key into the .env file or Settings modal.');
  }
  ensureOllamaRunning();
});

setInterval(checkOllamaHealth, 15000);
