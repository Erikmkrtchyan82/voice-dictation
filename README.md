# Voice Dictation — Chrome Extension

**Speak instead of type, anywhere in Chrome.** Press a keyboard shortcut, talk, and the extension turns your speech into clean, well‑written text and drops it right where your cursor is — or copies it to your clipboard if you're not in a text box.

Under the hood it does three things for you:

1. **Records** your microphone.
2. **Transcribes** your speech to text (using Deepgram).
3. **Rewrites** the raw transcript with an AI model (OpenAI or Google Gemini) in a **writing style** you choose — Email, Note, Social, Plain, Natural, Journal, or Smart Notes — then inserts the polished result.

> This is a **bring‑your‑own‑key** extension. You use your own Deepgram and OpenAI/Gemini API keys. Your keys stay on your machine and are sent only to those services — never to us or any third party.

---

## Table of contents

- [What it can do](#what-it-can-do)
- [What you need before you start](#what-you-need-before-you-start)
- [Install](#install)
- [Configure (one-time setup)](#configure-one-time-setup)
- [How to use it](#how-to-use-it)
- [Writing styles](#writing-styles)
- [Limitations & known issues](#limitations--known-issues)
- [Privacy & security](#privacy--security)
- [Troubleshooting](#troubleshooting)
- [For developers](#for-developers)

---

## What it can do

- **Dictate on (almost) any website** — Gmail, Outlook, docs, forms, chat apps, comment boxes, and more.
- **Cleans up your speech automatically** — removes filler, fixes punctuation, and rewrites into the tone you pick.
- **Smart email compose** — on Gmail/Outlook compose windows it can fill in **both the Subject and the Body** for you from a single dictation.
- **Insert or copy** — text is inserted at your cursor. If no text field is focused, the result is copied to your clipboard instead.
- **Review before you commit** — the panel shows the result with a play‑back of your recording, a **Copy** button, and options to **Generate again** or **Record again**.
- **Custom writing styles** — edit the built‑in styles or add your own with your own AI instructions.
- **Your choice of AI** — pick OpenAI or Google Gemini for the rewriting step.

---

## What you need before you start

| Requirement | Why | Where to get it |
| --- | --- | --- |
| **Google Chrome** (or any Chromium browser with Manifest V3) | To run the extension | <https://www.google.com/chrome/> |
| **A Deepgram API key** | Converts your speech to text | <https://console.deepgram.com/> |
| **An OpenAI *or* Google Gemini API key** | Rewrites the transcript into polished text | OpenAI: <https://platform.openai.com/api-keys> · Gemini: <https://aistudio.google.com/app/apikey> |
| **A working microphone** | To record your voice | — |
| **Node.js 18+ and npm** | Only needed to build the extension from source (see below) | <https://nodejs.org/> |

> **Cost note:** Deepgram and OpenAI/Gemini are paid services billed to *your* account by usage. Both typically offer free trial credits. This extension itself is free.

---

## Install

The extension isn't on the Chrome Web Store yet, so you build it once and load it as an "unpacked" extension.

### 1. Build it

```bash
# from the project folder
npm install
npm run build
```

This creates a **`dist/`** folder containing the ready‑to‑load extension.

### 2. Load it into Chrome

1. Open `chrome://extensions` in Chrome.
2. Turn on **Developer mode** (toggle in the top‑right).
3. Click **Load unpacked**.
4. Select the **`dist`** folder inside this project.
5. The **Voice Dictation** icon appears in your toolbar. (Click the puzzle‑piece icon and pin it for easy access.)

> After you pull new changes, run `npm run build` again and click the **refresh/reload** icon on the extension card in `chrome://extensions`.

---

## Configure (one-time setup)

Before first use you need to add your API keys.

1. Click the **Voice Dictation** toolbar icon (or right‑click it → **Options**) to open the settings page.
2. **Speech‑to‑text:** choose **Deepgram** and paste your Deepgram API key.
3. **Text improvement (AI):** choose **OpenAI** or **Google Gemini**, paste that provider's key, and optionally type a model name (leave blank to use the default).
4. **Writing styles:** review the built‑in styles, tweak them or add your own, and pick a **default style**.
5. Click **Save settings**.

Your settings are stored locally on your computer with `chrome.storage.local`. See [Privacy & security](#privacy--security).

---

## How to use it

1. Click into the text field where you want the text to go (e.g. an email body, a chat box, a form).
2. Press the shortcut: **Ctrl + Shift + S** (Windows/Linux) or **⌘ + Shift + S** (Mac). A small **Voice dictation** panel appears in the bottom‑right corner.
3. The **first time on a new site**, Chrome asks for microphone permission — click **Allow**.
4. Pick a **Style** from the dropdown if you want something other than your default.
5. Click **Start recording**, speak naturally, then click **Stop recording**.
6. Wait a moment while it transcribes and rewrites. The polished text is:
   - **inserted at your cursor** if a text field is focused, and
   - shown in the panel with a **Copy** button either way.
7. Not happy with the result? Use **Generate again** (re‑run the AI on the same recording) or **Record again**.

**Tip — change the shortcut:** open `chrome://extensions/shortcuts` to review or customize the keyboard shortcut.

**Tip — no text box focused?** Dictate anyway; the result is copied to your clipboard so you can paste it wherever you like.

---

## Writing styles

Each style is a set of instructions that tells the AI *how* to rewrite what you said. Several are built in:

| Style | Best for | What it does |
| --- | --- | --- |
| **Email** | Emails | Rewrites into a polite, professional email. On Gmail/Outlook it can also fill the **Subject** line. |
| **Note** | Memos, reminders | Short, clear, direct note. |
| **Social** | Posts, messages | Friendly, engaging, casual tone. |
| **Plain** | Anything | Just cleans up wording and punctuation without changing tone or adding formatting. |
| **Natural** | Anything | Makes speech read like polished human writing, removing filler and disfluencies. |
| **Journal** | Diary, reflections | Turns spoken thoughts into readable, first‑person diary entries. |
| **Smart Notes** | Meetings, planning | Extracts key points, tasks, dates, names, and decisions into structured notes. |

You can **edit any built‑in style's instructions** or **add your own** on the settings page. Each style has a label, a short description, and a system prompt (the instruction sent to the AI).

---

## Limitations & known issues

- **You must supply your own API keys** and pay for Deepgram + OpenAI/Gemini usage.
- **An internet connection is required** — audio is sent to Deepgram and the AI provider for processing (nothing runs locally/offline).
- **Some sites can't be dictated on:**
  - Chrome's own pages (`chrome://…`), the Chrome Web Store, and other extensions' pages don't allow content scripts.
  - A few sites use a restrictive permissions policy that blocks the microphone; dictation won't work there.
- **Microphone permission is per‑site** — you'll be asked to allow the mic the first time on each new website.
- **Rewriting quality depends on your model and style prompts.** The AI can occasionally change wording more than you'd like — always review the result before sending.
- **Long recordings auto‑stop** to avoid buffering huge audio in memory.
- **Smart email Subject/Body filling** is tuned for Gmail and Outlook web compose windows; other webmail clients may only receive the body text.
- **Not yet on the Chrome Web Store** — installation is manual ("Load unpacked").

---

## Privacy & security

- **Your API keys never leave your machine except to reach the services you configured.** They're stored with `chrome.storage.local` and sent only to Deepgram / OpenAI / Gemini, and only from the extension's background service worker.
- **The page you're on never sees your keys.** The on‑page overlay only receives the style list it needs to show — never your keys.
- **Audio & text** are sent to Deepgram (audio → transcript) and your chosen AI provider (transcript → polished text) for processing. Their handling of that data is governed by their own privacy policies.
- **Local‑only, single‑user design.** Keys live in local extension storage in plaintext — isolated from web pages, but readable by anyone with access to your computer/profile. For a shared or multi‑user product, keys would instead sit behind a backend proxy so the browser never holds them.

---

## Troubleshooting

| Problem | Fix |
| --- | --- |
| **Panel doesn't appear when I press the shortcut** | You may be on a `chrome://` page or the Web Store — try a normal website. Check the shortcut at `chrome://extensions/shortcuts`. |
| **"Microphone blocked" / no audio captured** | Allow the mic for the site (click the camera/mic icon in the address bar), and check your OS mic permissions. Some sites block the mic entirely. |
| **Error mentioning the API / nothing gets transcribed** | Re‑check your API keys on the settings page and make sure the accounts have available credit. |
| **Text is copied instead of inserted** | No editable field was focused — click into a text box first, or just paste from the clipboard. |
| **I updated the code but nothing changed** | Run `npm run build` again, then click **reload** on the extension in `chrome://extensions`. |

---

## For developers

### Scripts

```bash
npm install
npm run typecheck   # tsc -b (strict)
npm run lint        # eslint (flat config)
npm test            # vitest (unit tests, jsdom)
npm run build       # tsc -b && vite build -> dist/
npm run dev         # vite dev server (settings UI)
```

Tests live next to the code they cover (`src/**/*.test.ts`) and focus on the business‑critical, non‑obvious logic: settings validation/merge, the provider registry, each provider's request shape + response parsing, base64 decoding of the audio, email parsing/preview/compose targeting, and DOM text insertion.

### How it works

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
- All **network calls and API keys** live in the **background service worker**; the content script never receives keys.

### About `host_permissions`

The manifest lists the API hosts under `host_permissions`:

```json
"host_permissions": [
  "https://api.deepgram.com/*",
  "https://api.openai.com/*",
  "https://generativelanguage.googleapis.com/*"
]
```

These are **not** the sites the extension runs on — `content_scripts.matches: ["<all_urls>"]` controls where dictation is available. In Manifest V3, `host_permissions` grants the **background service worker cross‑origin `fetch` privileges** for those hosts, so calls to Deepgram/OpenAI/Gemini aren't blocked by CORS.

### Adding a new provider

Providers self‑register via a class decorator, so adding one is a single file with no central edits:

- **STT:** create `src/providers/stt/<name>.ts`, implement the `SttProvider` interface, and decorate the class with `@SttPlugin`.
- **LLM:** create `src/providers/llm/<name>.ts`, implement the `LlmProvider` interface, and decorate the class with `@LlmPlugin`.

An eager `import.meta.glob` in `src/providers/index.ts` picks up the new file automatically, so the settings page and background worker see the provider without further changes.

### Project layout

```
voice-dictation/
├─ public/manifest.json      # MV3 manifest
├─ index.html                # settings page (popup + options)
├─ src/
│  ├─ background.ts          # command handling + STT/LLM orchestration
│  ├─ content.ts             # recording overlay + text insertion
│  ├─ App.tsx                # React settings UI
│  ├─ providers/             # STT/LLM strategy registry
│  │  ├─ registry.ts, index.ts, types.ts
│  │  ├─ stt/  (deepgram)
│  │  └─ llm/  (openai, gemini)
│  ├─ settings/              # settings types + storage
│  ├─ styles/                # writing-style catalog + handlers
│  │  └─ email/              # email parse, preview, compose targeting
│  ├─ editor/                # generic DOM text insertion
│  ├─ messaging/             # typed messages between scripts
│  └─ utils/                 # base64 helpers
└─ vite.config.ts
```
