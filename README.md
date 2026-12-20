# LOCAL AI HOST • Offline Intelligence Studio

A high-performance offline local LLM studio powered by [Ollama](https://ollama.com) faithfully reproducing the clean, luminous UI aesthetic from the reference video demo.

![Local AI Host](public/ai_orb.jpg)

---

## Architecture & Design Highlights

* **Clean Minimalist Design System**:
  * **Floating 3D AI Orb**: Smooth floating keyframe physics with soft purple iridescent backlight glow.
  * **Slim Left Navigation Dock**: Sun/iris logo button, active glowing purple pill indicator, quick tool links, live RAM indicator badge, and user portrait avatar.
  * **Top Navigation Bar**: Dynamic model picker (`✨ [Model Name] ⌄`), tone/persona picker (`Casual ⌄`, `Smart Assistant`, `Senior Architect`, etc.), breadcrumb thread title, search, invite, and distinctive black pill button `+ New Thread`.
  * **Contextual Sources Row**: Dynamic source cards with domain icons, citation indices, and expandable `+3 More` badge.
  * **Markdown Streaming Results**: Real-time token streaming with `✳ Results` header, clean bullet points, code blocks, and action bar (`Share`, `Export`, `Rewrite`, `Copy`).
  * **Right Contextual Widget Sidebar**:
    1. **Sources Knowledge Card**: Illustrated document dropzone with `📎 Upload file` and `🖼 Upload media`.
    2. **Suggested Tasks**: Interactive pill cards (`Give me itinerary`, `Explain me the public transportation route`, `Plan the holiday from financial stand point`).
    3. **Suggested Questions**: Contextual follow-up query pills (`Is the traffic bad?`, `What days are they open?`, etc.).
  * **Version 2 Dual Mode Architecture (`Chat Mode` ⇄ `Work Mode`)**:
    * **💬 Chat Mode**: Conversational reasoning, brainstorming, coding synthesis, and Ollama local token streaming.
    * **⚡ Work Mode**: Operating system desktop automation powered by `pyautogui`, `pywinauto`, and `pygetwindow`:
      1. **WhatsApp Desktop**: Focuses app & extracts conversational message activity summary.
      2. **Active Browser Tabs & Windows**: Real-time inspection of open web pages across Edge, Chrome, Brave, and Firefox.
      3. **YouTube Subscriptions**: Automated launch directly into your subscriptions channel feed.
      4. **System Media Controller**: Global OS playback controls (Play/Pause, Next Track, Previous Track, Vol Up, Vol Down, Mute).
      5. **faster-whisper Offline Speech-to-Text**: Fast offline voice note and microphone audio transcription using `faster-whisper` (int8 CPU quantized).
    * **Unified Token Telemetry**: Continuous interlinked token tracking where both Chat Mode tokens and Work Mode automation tokens synchronize into a single interface, daily ledger, and 3D isometric Activity Skyline.
  * **Laptop RAM Guard**: Eject model from memory button to protect system resources and avoid background memory hoarding.

---

## Getting Started

### 1. One-Click Launch
Double-click:
```bash
Local AI Studio.bat
# or run: start.bat
```
This automatically:
1. Detects local Ollama and starts `ollama serve` if offline.
2. Starts the Local AI Studio backend on `http://localhost:3300`.
3. Opens your default web browser to `http://localhost:3300`.

### 2. Manual Startup
```bash
# Terminal 1 (Optional for local offline models): Start Ollama Daemon
ollama serve

# Terminal 2: Start Studio Server
node server.js
```
Open [http://localhost:3300](http://localhost:3300) in your browser.

---

## OpenRouter API Key Setup (Unlock All 20+ AIs)

For high-speed responses across all 20+ AI models without requiring high GPU/VRAM hardware, configure your OpenRouter API key:

### Method 1: The `.env` File (Recommended for Security)
Open or create the `.env` file in the project root:
```
C:\Users\ajays\.gemini\antigravity-ide\scratch\local-ai-studio\.env
```
Paste your OpenRouter API key:
```env
OPENROUTER_API_KEY=sk-or-v1-your-actual-key-here
AI_PROVIDER=auto
PORT=3300
```
> **Security Note:** The `.env` file is protected by `.gitignore` so your API key will never be accidentally committed or exposed.

### Method 2: Web Interface Settings
1. Click the **Settings ⚙️** icon in the left slim dock (or press `Ctrl + U`).
2. Paste your key in the **OpenRouter API Key** field.
3. Click **Save Key**. The key is saved securely to `.env` immediately.

---

## Supported AI Models (Smooth Switching Across All 20+)

The studio supports all of the following models with smooth real-time switching:
* **Reasoning & General Intelligence:**
  * `qwen2.5:7b` (Flagship Qwen 2.5)
  * `qwen3.5:4b` (Thinking & Multimodal)
  * `deepseek-r1:8b` (Chain-of-thought deliberate logic)
  * `mistral-nemo:latest` (12.2B enterprise reasoning)
  * `llama3.1:8b` (Meta tool-use & synthesis)
  * `gemma2:9b` (Google DeepMind coherent prose)
  * `yi:9b` (01.AI bilingual powerhouse)
  * `hermes3:8b` (Nous Research structured outputs)
* **Code & Development:**
  * `qwen2.5-coder:3b` (Python, web dev & algorithms)
  * `deepseek-coder-v2:16b` (338 programming languages)
  * `codellama:7b` (Meta code infilling)
  * `starcoder2:3b` (BigCode development)
* **Vision & Multimodal:**
  * `llava:7b` (Visual instruction tuning & OCR)
  * `minicpm-v:8b` (High-resolution image understanding)
  * `ornith-1.5:9b` (Multimodal analysis)
* **Edge & Ultra-Lightweight:**
  * `smollm2:135m` (HuggingFace autocomplete & edge intelligence)
  * `smollm:360m` (CPU featherlight offline model)
  * `llama3.2:3b` (Meta edge summarization)
  * `phi3.5:3.8b` (Microsoft synthetic parameter efficiency)
  * `tinydolphin:1.1b` (Battery-saver micro model)
  * `bge-m3:latest` (Dense vector retrieval for RAG)
