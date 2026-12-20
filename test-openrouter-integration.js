const http = require('http');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

console.log('================================================================');
console.log('🧪 TESTING LOCAL AI STUDIO: OPENROUTER & MODEL SWITCHING SUITE');
console.log('================================================================\n');

let serverProc = null;

function request(options, data = null) {
  return new Promise((resolve, reject) => {
    const req = http.request(options, (res) => {
      let body = '';
      res.on('data', chunk => { body += chunk; });
      res.on('end', () => {
        try {
          resolve({ status: res.status, statusCode: res.statusCode, headers: res.headers, body, json: JSON.parse(body) });
        } catch {
          resolve({ status: res.status, statusCode: res.statusCode, headers: res.headers, body, json: null });
        }
      });
    });
    req.on('error', reject);
    if (data) req.write(typeof data === 'string' ? data : JSON.stringify(data));
    req.end();
  });
}

async function runTests() {
  let passed = 0;
  let failed = 0;
  const envPath = path.join(__dirname, '.env');
  const originalEnvContent = fs.existsSync(envPath) ? fs.readFileSync(envPath, 'utf8') : '';

  function assert(cond, msg) {
    if (cond) {
      console.log(`✅ PASS: ${msg}`);
      passed++;
    } else {
      console.error(`❌ FAIL: ${msg}`);
      failed++;
    }
  }

  try {
    // 1. Start server.js on port 3388 for test isolation
    process.env.PORT = '3388';
    serverProc = spawn('node', ['server.js'], {
      cwd: __dirname,
      env: { ...process.env, PORT: '3388', OPENROUTER_API_KEY: '' },
      stdio: 'pipe'
    });

    serverProc.stdout.on('data', d => console.log('   [Server STDOUT]', d.toString().trim()));
    serverProc.stderr.on('data', d => console.error('   [Server STDERR]', d.toString().trim()));

    // Wait 2.5 seconds for server to bind
    await new Promise(r => setTimeout(r, 2500));

    // Test 1: GET /api/health
    const health = await request({ host: 'localhost', port: 3388, path: '/api/health', method: 'GET' });
    assert(health.statusCode === 200, 'GET /api/health responds with HTTP 200');
    assert(health.json && health.json.status === 'ok', 'health status is "ok"');
    assert(health.json && typeof health.json.hasOpenRouterKey === 'boolean', 'health reports hasOpenRouterKey boolean');

    // Test 2: GET /api/settings
    const settings = await request({ host: 'localhost', port: 3388, path: '/api/settings', method: 'GET' });
    assert(settings.statusCode === 200, 'GET /api/settings responds with HTTP 200');
    assert(settings.json && (settings.json.provider === 'auto' || settings.json.provider === 'api'), 'settings reports default provider "auto" or "api"');

    // Test 3: GET /api/models returns all 20+ models
    const modelsRes = await request({ host: 'localhost', port: 3388, path: '/api/models', method: 'GET' });
    assert(modelsRes.statusCode === 200, 'GET /api/models responds with HTTP 200');
    assert(modelsRes.json && Array.isArray(modelsRes.json.models), 'models returns an array of models');
    assert(modelsRes.json.models.length >= 20, `models catalog returns 20+ models (actual: ${modelsRes.json.models.length})`);
    
    // Check specific models exist in catalog
    const ids = modelsRes.json.models.map(m => m.id);
    assert(ids.includes('qwen2.5:7b'), 'catalog includes flagship qwen2.5:7b');
    assert(ids.includes('qwen2.5-coder:3b'), 'catalog includes qwen2.5-coder:3b');
    assert(ids.includes('deepseek-r1:8b'), 'catalog includes deepseek-r1:8b');
    assert(ids.includes('mistral-nemo:latest'), 'catalog includes mistral-nemo:latest');
    assert(ids.includes('smollm2:135m'), 'catalog includes smollm2:135m');

    // Test 4: POST /api/chat when model is not installed locally and key is not set
    const chatNoKey = await request({
      host: 'localhost',
      port: 3388,
      path: '/api/chat',
      method: 'POST',
      headers: { 'Content-Type': 'application/json' }
    }, {
      model: 'deepseek-r1:8b',
      messages: [{ role: 'user', content: 'Hello' }]
    });
    assert(chatNoKey.statusCode === 401 || chatNoKey.statusCode === 503, `POST /api/chat without key returns HTTP ${chatNoKey.statusCode} (clean key-missing prompt)`);
    assert(chatNoKey.json && chatNoKey.json.isKeyMissing === true, 'error response identifies isKeyMissing: true');
    assert(chatNoKey.json && chatNoKey.json.error.includes('.env'), 'error response informs user about the .env file');

    // Test 5: POST /api/settings to save OpenRouter key
    const testKey = 'sk-or-v1-testmockkey1234567890abcdef';
    const saveRes = await request({
      host: 'localhost',
      port: 3388,
      path: '/api/settings',
      method: 'POST',
      headers: { 'Content-Type': 'application/json' }
    }, {
      openRouterApiKey: testKey,
      provider: 'openrouter'
    });
    assert(saveRes.statusCode === 200, 'POST /api/settings saves key with HTTP 200');
    assert(saveRes.json && saveRes.json.hasOpenRouterKey === true, 'POST /api/settings confirms hasOpenRouterKey is true');
    assert(saveRes.json && saveRes.json.openRouterKeyMasked.includes('••••••••'), 'POST /api/settings returns safely masked key');

    // Verify .env file was written with the key
    const envContent = fs.readFileSync(path.join(__dirname, '.env'), 'utf8');
    assert(envContent.includes(testKey), '.env file securely persisted the OpenRouter API key');

    // Test 6: Verify /api/settings GET now reflects the configured key
    const settingsUpdated = await request({ host: 'localhost', port: 3388, path: '/api/settings', method: 'GET' });
    assert(settingsUpdated.json.hasOpenRouterKey === true, 'GET /api/settings reflects key is configured');
    assert(settingsUpdated.json.provider === 'openrouter', 'GET /api/settings reflects provider is "openrouter"');

    // Test 7: Autocomplete endpoint /api/generate
    const genRes = await request({
      host: 'localhost',
      port: 3388,
      path: '/api/generate',
      method: 'POST',
      headers: { 'Content-Type': 'application/json' }
    }, {
      prompt: 'Artificial intelligence is'
    });
    assert(genRes.statusCode === 200, 'POST /api/generate responds with HTTP 200 without throwing errors');

  } catch (err) {
    console.error('Fatal test error:', err);
    failed++;
  } finally {
    if (originalEnvContent && fs.existsSync(envPath)) {
      fs.writeFileSync(envPath, originalEnvContent, 'utf8');
    }
    if (serverProc) {
      serverProc.kill();
    }
  }

  console.log('\n================================================================');
  console.log(`TEST SUMMARY: ${passed} Passed, ${failed} Failed`);
  console.log('================================================================\n');

  if (failed > 0) process.exit(1);
}

runTests();
