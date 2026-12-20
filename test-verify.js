const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

console.log('====================================================');
console.log('🧪 LOCAL AI STUDIO - VERSION 2 COMPREHENSIVE VERIFICATION');
console.log('====================================================\n');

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
assert(html.includes('mode-switch-segmented'), 'HTML includes mode-switch-segmented');
assert(html.includes('mode-btn-chat'), 'HTML includes mode-btn-chat');
assert(html.includes('mode-btn-work'), 'HTML includes mode-btn-work');
assert(html.includes('work-mode-panel'), 'HTML includes work-mode-panel');
assert(html.includes('card-whatsapp'), 'HTML includes WhatsApp automation card');
assert(html.includes('card-browser-tabs'), 'HTML includes Browser Tabs inspection card');
assert(html.includes('card-youtube'), 'HTML includes YouTube Subscriptions card');
assert(html.includes('card-media'), 'HTML includes System Media Controller card');
assert(html.includes('telemetry-mode-tag'), 'HTML includes telemetry-mode-tag in stream telemetry');
assert(html.includes('skyline-mode-breakdown-strip'), 'HTML includes unified skyline-mode-breakdown-strip');

// 2. Verify CSS Rules
const css = fs.readFileSync(path.join(__dirname, 'public', 'style.css'), 'utf8');
assert(css.includes('.mode-switch-segmented'), 'CSS defines .mode-switch-segmented');
assert(css.includes('.mode-segment-btn.active#mode-btn-work'), 'CSS defines active purple styling for Work Mode');
assert(css.includes('.work-mode-panel'), 'CSS defines .work-mode-panel');
assert(css.includes('.work-action-result-card'), 'CSS defines .work-action-result-card');
assert(css.includes('.skyline-mode-breakdown-strip'), 'CSS defines .skyline-mode-breakdown-strip');

// 3. Verify JavaScript Logic
const appJs = fs.readFileSync(path.join(__dirname, 'public', 'app.js'), 'utf8');
assert(appJs.includes('this.currentMode = localStorage.getItem(\'localai_mode\') || \'chat\''), 'app.js initializes currentMode state');
assert(appJs.includes('setMode(mode)'), 'app.js implements setMode(mode) switcher');
assert(appJs.includes('executeWorkTask('), 'app.js implements executeWorkTask automation bridge');
assert(appJs.includes('updateTelemetryBadgeWithTotals()'), 'app.js implements updateTelemetryBadgeWithTotals()');
assert(appJs.includes('msg.workResult'), 'app.js renders workResult cards in thread feed');
assert(appJs.includes('this.currentMode === \'work\''), 'app.js routes Work Mode prompt inputs to executeWorkTask');

// 4. Verify Server Implementation
const serverJs = fs.readFileSync(path.join(__dirname, 'server.js'), 'utf8');
assert(serverJs.includes('findPythonExecutable()'), 'server.js includes findPythonExecutable()');
assert(serverJs.includes('executeWorkAction(action, args)'), 'server.js includes executeWorkAction helper');
assert(serverJs.includes('/api/work/execute'), 'server.js handles /api/work/execute endpoint');
assert(serverJs.includes('/api/work/stats'), 'server.js handles /api/work/stats endpoint');

// 5. Test Python Automation Agent directly
const pythonExe = 'C:\\Program Files\\Blender Foundation\\Blender 5.2\\5.2\\python\\bin\\python.exe';
if (fs.existsSync(pythonExe)) {
  const agentPath = path.join(__dirname, 'automation_agent.py');
  
  // Test check_browser_tabs
  const runTabs = spawnSync(pythonExe, [agentPath, 'check_browser_tabs'], { encoding: 'utf8' });
  assert(runTabs.status === 0, 'automation_agent.py executes check_browser_tabs with exit code 0');
  try {
    const data = JSON.parse(runTabs.stdout.trim());
    assert(data.success === true && data.action === 'check_browser_tabs', 'check_browser_tabs returns valid JSON with success: true');
    assert(typeof data.token_estimate === 'number' && data.token_estimate > 0, 'check_browser_tabs calculates token_estimate');
  } catch (e) {
    assert(false, 'Failed parsing check_browser_tabs output: ' + e.message);
  }

  // Test media_control
  const runMedia = spawnSync(pythonExe, [agentPath, 'media_control', JSON.stringify({ command: 'volume_up', steps: 1 })], { encoding: 'utf8' });
  assert(runMedia.status === 0, 'automation_agent.py executes media_control with exit code 0');
  try {
    const data = JSON.parse(runMedia.stdout.trim());
    assert(data.success === true && data.action === 'media_control', 'media_control returns valid JSON with success: true');
  } catch (e) {
    assert(false, 'Failed parsing media_control output: ' + e.message);
  }
} else {
  console.log('⚠️ Blender Python not at standard path, skipping direct subprocess test.');
}

console.log(`\n====================================================`);
console.log(`TEST SUMMARY: ${passed} Passed, ${failed} Failed`);
console.log(`====================================================`);

if (failed > 0) process.exit(1);
