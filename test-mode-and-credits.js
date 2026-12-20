const http = require('http');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

console.log('================================================================');
console.log('🧪 VERIFYING DUAL MODE (LOCAL vs API) & OPENROUTER WALLET CREDITS');
console.log('================================================================\n');

let passed = 0;
let failed = 0;

function assert(condition, message) {
  if (condition) {
    console.log(`✅ PASS: ${message}`);
    passed++;
  } else {
    console.error(`❌ FAIL: ${message}`);
    failed++;
  }
}

// 1. Verify HTML Structure
const html = fs.readFileSync(path.join(__dirname, 'public', 'index.html'), 'utf8');
assert(html.includes('engine-switch-segmented'), 'HTML includes engine-switch-segmented');
assert(html.includes('engine-btn-local'), 'HTML includes engine-btn-local');
assert(html.includes('engine-btn-api'), 'HTML includes engine-btn-api');
assert(html.includes('wallet-credits-pill'), 'HTML includes wallet-credits-pill');
assert(html.includes('wallet-credits-display'), 'HTML includes wallet-credits-display');
assert(html.includes('menu-tab-local'), 'HTML includes menu-tab-local in model dropdown');
assert(html.includes('menu-tab-api'), 'HTML includes menu-tab-api in model dropdown');
assert(html.includes('menu-wallet-strip'), 'HTML includes menu-wallet-strip in model dropdown');

// 2. Verify CSS Styling
const css = fs.readFileSync(path.join(__dirname, 'public', 'style.css'), 'utf8');
assert(css.includes('.engine-switch-segmented'), 'CSS defines .engine-switch-segmented');
assert(css.includes('.engine-segment-btn.active#engine-btn-local'), 'CSS defines .engine-segment-btn.active#engine-btn-local');
assert(css.includes('.engine-segment-btn.active#engine-btn-api'), 'CSS defines .engine-segment-btn.active#engine-btn-api');
assert(css.includes('.wallet-credits-pill'), 'CSS defines .wallet-credits-pill');
assert(css.includes('.menu-engine-tabs'), 'CSS defines .menu-engine-tabs');
assert(css.includes('.menu-wallet-strip'), 'CSS defines .menu-wallet-strip');

// 3. Verify JavaScript Logic in app.js
const appJs = fs.readFileSync(path.join(__dirname, 'public', 'app.js'), 'utf8');
assert(appJs.includes('this.engineMode = localStorage.getItem(\'localai_engine_mode\') || \'api\''), 'app.js initializes this.engineMode');
assert(appJs.includes('setEngineMode(engine)'), 'app.js implements setEngineMode(engine)');
assert(appJs.includes('fetchOpenRouterCredits()'), 'app.js implements fetchOpenRouterCredits()');
assert(appJs.includes('this.engineMode === \'local\''), 'app.js checks engineMode === local in renderModelsDropdown');
assert(appJs.includes('engine: this.engineMode'), 'app.js transmits engine parameter in sendMessage');

// 4. Live Server Endpoints Verification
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

async function runLiveTests() {
  let serverProc = null;
  const testPort = 3399;

  try {
    serverProc = spawn('node', ['server.js'], {
      cwd: __dirname,
      env: {
        ...process.env,
        PORT: String(testPort),
        OPENROUTER_API_KEY: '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',
        AI_PROVIDER: 'api'
      },
      stdio: 'pipe'
    });

    await new Promise(r => setTimeout(r, 2200));

    // Test 4A: GET /api/openrouter/credits
    const credRes = await request({ host: 'localhost', port: testPort, path: '/api/openrouter/credits', method: 'GET' });
    assert(credRes.statusCode === 200, 'GET /api/openrouter/credits returns HTTP 200');
    assert(credRes.json && credRes.json.hasKey === true, 'credits reports hasKey: true');
    assert(credRes.json && typeof credRes.json.usageFormatted === 'string' && credRes.json.usageFormatted.startsWith('$'), 'credits reports formatted usage (e.g. $0.0019)');
    assert(credRes.json && typeof credRes.json.limitFormatted === 'string' && credRes.json.limitFormatted.startsWith('$'), 'credits reports formatted limit (e.g. $50.00)');
    console.log(`   ℹ️ Current Wallet Stats: Used=${credRes.json.usageFormatted}, Limit=${credRes.json.limitFormatted}, Remaining=${credRes.json.remainingFormatted}`);

    // Test 4B: GET /api/models?mode=local
    const localRes = await request({ host: 'localhost', port: testPort, path: '/api/models?mode=local', method: 'GET' });
    assert(localRes.statusCode === 200, 'GET /api/models?mode=local returns HTTP 200');
    assert(localRes.json && Array.isArray(localRes.json.models), 'models?mode=local returns an array');
    const localIds = localRes.json.models.map(m => m.id);
    console.log('   ℹ️ Local Models Returned:', localIds);
    assert(localRes.json.models.every(m => m.provider === 'Local Ollama' && m.isInstalled === true), 'every model in local mode has provider: "Local Ollama" and isInstalled: true');
    assert(!localIds.includes('deepseek/deepseek-v3.2'), 'local mode excludes cloud models like deepseek-v3.2');
    assert(!localIds.includes('meta-llama/llama-3.3-70b-instruct'), 'local mode excludes cloud models like llama-3.3-70b');

    // Test 4C: GET /api/models?mode=api
    const apiRes = await request({ host: 'localhost', port: testPort, path: '/api/models?mode=api', method: 'GET' });
    assert(apiRes.statusCode === 200, 'GET /api/models?mode=api returns HTTP 200');
    assert(apiRes.json && Array.isArray(apiRes.json.models), 'models?mode=api returns an array');
    const apiIds = apiRes.json.models.map(m => m.id);
    console.log('   ℹ️ API Models Returned:', apiIds);
    assert(apiIds.includes('deepseek/deepseek-v3.2'), 'API mode includes DeepSeek V3.2');
    assert(apiIds.includes('meta-llama/llama-3.3-70b-instruct'), 'API mode includes Llama 3.3 70B');
    assert(apiIds.includes('qwen/qwen-plus'), 'API mode includes Qwen Plus');
    assert(apiIds.includes('qwen/qwen-2.5-coder-32b-instruct'), 'API mode includes Qwen 2.5 Coder 32B');
    assert(apiIds.includes('mistralai/mistral-nemo'), 'API mode includes Mistral NeMo');
    assert(apiIds.includes('openai/gpt-4o-mini'), 'API mode includes GPT-4o Mini');
    assert(apiIds.includes('google/gemini-2.5-flash'), 'API mode includes Gemini 2.5 Flash');

    // Test 4D: GET /api/models (default) preserves 20+ models catalog
    const allRes = await request({ host: 'localhost', port: testPort, path: '/api/models', method: 'GET' });
    assert(allRes.statusCode === 200, 'GET /api/models (default) returns HTTP 200');
    assert(allRes.json.models.length >= 20, `default /api/models returns 20+ models catalog (actual: ${allRes.json.models.length})`);

    // Test 4E: Live streaming chat call in API mode with DeepSeek
    const chatStream = await new Promise((resolve, reject) => {
      const creq = http.request({
        host: 'localhost',
        port: testPort,
        path: '/api/chat',
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
      }, (cres) => {
        let streamBody = '';
        cres.on('data', d => { streamBody += d.toString(); });
        cres.on('end', () => resolve({ statusCode: cres.statusCode, body: streamBody }));
      });
      creq.on('error', reject);
      creq.write(JSON.stringify({
        model: 'deepseek/deepseek-v3.2',
        engine: 'api',
        messages: [{ role: 'user', content: 'Reply with the single word: "CONFIRMED"' }]
      }));
      creq.end();
    });

    assert(chatStream.statusCode === 200, `POST /api/chat with deepseek-v3.2 returned HTTP ${chatStream.statusCode}`);
    assert(chatStream.body.includes('data: ') && chatStream.body.includes('[DONE]'), 'POST /api/chat streamed valid SSE event data ending in [DONE]');
    console.log('   ℹ️ SSE Stream Chunk Sample:', chatStream.body.slice(0, 160).replace(/\n/g, ' '));

  } catch (err) {
    console.error('Fatal live test error:', err);
    failed++;
  } finally {
    if (serverProc) {
      serverProc.kill();
    }
  }

  console.log('\n================================================================');
  console.log(`TEST SUMMARY: ${passed} Passed, ${failed} Failed`);
  console.log('================================================================');

  if (failed > 0) process.exit(1);
}

runLiveTests();
