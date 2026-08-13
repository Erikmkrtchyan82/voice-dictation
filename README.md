# Voice Dictation (Chrome Extension)

Dictate anywhere in Chrome. Press a keyboard shortcut, speak, and the extension:

1. records your microphone,
2. transcribes it with a speech-to-text (STT) provider (Deepgram),
3. rewrites the transcript with an LLM (OpenAI or Google Gemini) using a writing **style** you define (e.g. "Email"),
4. inserts the result where you are typing — or copies it to the clipboard if no text field is focused.

Providers are pluggable via a small strategy-pattern registry, so new STT/LLM backends can be added with a single file.

---

## Prerequisites

- **Node.js 18+** and npm.
- **Google Chrome** (or any Chromium browser that supports Manifest V3).
- A **Deepgram** API key for speech-to-text — <https://console.deepgram.com/> (the free trial credit is enough for this task).
- An **LLM** API key, either:
  - **OpenAI** — <https://platform.openai.com/api-keys>, or
  - **Google Gemini** — <https://aistudio.google.com/app/apikey>.

## Build

```bash
cd voice-dictation
npm install
npm run build
```

This produces a `dist/` folder containing the unpacked extension (`manifest.json`, `background.js`, `content.js`, and the settings page).

## Load it into Chrome

1. Open `chrome://extensions`.
2. Enable **Developer mode** (top-right).
3. Click **Load unpacked** and select the `voice-dictation/dist` folder.
4. (Optional) Open `chrome://extensions/shortcuts` to review or change the shortcut (default **Ctrl+Shift+S**).

## Configure

1. Click the extension icon (or right-click it → **Options**) to open the settings page.
2. Under **Speech-to-text**, pick **Deepgram** and paste your Deepgram API key.
3. Under **Text improvement (LLM)**, pick **OpenAI** or **Google Gemini**, paste that provider's key, and optionally set a model (leave blank for the default).
4. Under **Writing styles**, edit the seeded styles or add your own. Each style has a label, description, and a system prompt that tells the LLM how to rewrite the transcript. Choose a **default style**.
5. Click **Save settings**.

Settings are stored with `chrome.storage.local` on your machine; keys are never sent anywhere except directly to the STT/LLM APIs you configured.

## Use it

1. Focus a text field (or don't — see below) on any page.
2. Press **Ctrl+Shift+S**. A small panel appears in the bottom-right.
3. Pick a style if needed, click **Start recording**, speak, then click **Stop recording**.
4. The first time on a site, Chrome asks for microphone permission — click **Allow**.
5. The improved text is inserted at your cursor. If no editable field is focused, it is copied to your clipboard instead.

## How it works

```
Ctrl+Shift+S ──▶ background service worker ──▶ content script overlay
                                                    │ getUserMedia + MediaRecorder
                                                    ▼
                          background ◀── base64 audio ──┘
                             │  STT registry  (Deepgram)      → transcript
                             │  LLM registry  (OpenAI/Gemini) → improved text
                             ▼
                        content script ──▶ insert at cursor / copy to clipboard
```

- The **microphone** is recorded in the content script because it needs a page/document context and hosts the overlay UI.
- All **network calls and API keys** live in the **background service worker**.

### About `host_permissions`

The manifest lists the API hosts under `host_permissions`:

```json
"host_permissions": [
  "https://api.deepgram.com/*",
  "https://api.openai.com/*",
  "https://generativelanguage.googleapis.com/*"
]
```

These are **not** the sites the extension runs on — `content_scripts.matches: ["<all_urls>"]` controls where dictation is available. In Manifest V3, `host_permissions` also grants the **background service worker cross-origin `fetch` privileges** for those hosts, so calls to Deepgram/OpenAI/Gemini are not blocked by CORS. That is why the API domains are listed here.

## Adding a new provider

The strategy pattern keeps this to one file + one line:

- **LLM:** create `src/lib/providers/llm/<name>.ts` implementing the `LlmProvider` interface (`id`, `label`, `defaultModel`, `improve()`), then add it to the array in `src/lib/providers/llm/index.ts`.
- **STT:** create `src/lib/providers/stt/<name>.ts` implementing the `SttProvider` interface (`id`, `label`, `transcribe()`), then add it to the array in `src/lib/providers/stt/index.ts`.

The settings page and background worker read from those registries, so the new provider appears automatically.

## Project layout

```
voice-dictation/
├─ public/manifest.json      # MV3 manifest
├─ index.html                # settings page (popup + options)
├─ src/
│  ├─ background.ts          # command handling + STT/LLM orchestration
│  ├─ content.ts             # recording overlay + text insertion
│  ├─ main.tsx, App.tsx      # React settings UI
│  └─ lib/
│     ├─ types.ts, storage.ts, styles.ts
│     └─ providers/
│        ├─ stt/  (types, deepgram, index)
│        └─ llm/  (types, openai, gemini, index)
└─ vite.config.ts
```

## Push to GitHub

This folder is a self-contained git repo. To publish it:

```bash
cd voice-dictation
# git init && git add -A && git commit -m "Initial commit"  # already done for you
git branch -M main
git remote add origin https://github.com/<your-user>/<your-repo>.git
git push -u origin main
```

## Notes / limitations

- Microphone permission is requested per site the first time; some pages with a restrictive Permissions-Policy may block the mic.
- Extension pages (`chrome://`, the Web Store) cannot run content scripts, so dictation is unavailable there.
- Rewriting quality depends on your chosen LLM/model and style prompts.
