import { getSettings } from "./settings/storage";
import { getSttProvider, getLlmProvider } from "./providers";
import { base64ToBytes } from "./utils/base64";
import { parseStyleOutput } from "./styles/catalog";
import {
  COMMANDS,
  MESSAGES,
  type GetOverlayConfigResponse,
  type ImproveTextRequest,
  type ImproveTextResponse,
  type TranscribeAndImproveRequest,
  type TranscribeAndImproveResponse,
} from "./messaging/messages";

// Upper bound on each provider call so a hung request cannot leave the overlay
// stuck on "Processing..." forever. The budget scales with the size of the work
// (audio payload for STT, character count for the LLM prompt) so large clips and
// long transcripts get proportionally more time, while a hard ceiling still
// guarantees the overlay never hangs indefinitely.
const BASE_TIMEOUT_MS = 30_000;
const MAX_TIMEOUT_MS = 180_000;

function clampTimeout(ms: number): number {
  return Math.min(MAX_TIMEOUT_MS, Math.max(BASE_TIMEOUT_MS, Math.round(ms)));
}

// STT time grows with how much audio has to be uploaded and transcribed: +20s
// per megabyte on top of the base budget.
function sttTimeoutMs(audioBytes: number): number {
  return clampTimeout(BASE_TIMEOUT_MS + (audioBytes / (1024 * 1024)) * 20_000);
}

// LLM time grows with the amount of text to rewrite: +12s per 1,000 characters
// of input on top of the base budget.
function llmTimeoutMs(chars: number): number {
  return clampTimeout(BASE_TIMEOUT_MS + (chars / 1000) * 12_000);
}

chrome.commands.onCommand.addListener((command, tab) => {
  if (command !== COMMANDS.VOICE_WRITE || !tab?.id) {
    return;
  }
  triggerVoiceWrite(tab.id);
});

// Ask the content script (injected declaratively via the manifest on every
// page load) to open the recording overlay. Tabs that were already open before
// the extension was installed/reloaded won't have the content script yet and
// must be refreshed once; there is deliberately no on-the-fly injection here,
// so the script is only ever loaded a single time per page.
function triggerVoiceWrite(tabId: number) {
  chrome.tabs.sendMessage(tabId, { type: MESSAGES.START_VOICE_WRITE }, () => {
    // Reading lastError suppresses the "Unchecked runtime.lastError" warning
    // when the tab has no content script (e.g. opened before install, or a
    // non-scriptable page like chrome://).
    void chrome.runtime.lastError;
  });
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === MESSAGES.TRANSCRIBE_AND_IMPROVE) {
    handleTranscribeAndImprove(message as TranscribeAndImproveRequest)
      .then(sendResponse)
      .catch((error: unknown) => {
        sendResponse({ ok: false, error: errorMessage(error) });
      });
    return true; // keep the message channel open for the async response
  }

  if (message?.type === MESSAGES.GET_OVERLAY_CONFIG) {
    handleGetOverlayConfig()
      .then(sendResponse)
      .catch((error: unknown) => {
        sendResponse({ ok: false, error: errorMessage(error) });
      });
    return true;
  }

  if (message?.type === MESSAGES.IMPROVE_TEXT) {
    handleImproveText(message as ImproveTextRequest)
      .then(sendResponse)
      .catch((error: unknown) => {
        sendResponse({ ok: false, error: errorMessage(error) });
      });
    return true;
  }

  return undefined;
});

// Returns only what the overlay needs to render (style labels + default). API
// keys and system prompts are deliberately withheld so they never enter the
// content script's execution context.
async function handleGetOverlayConfig(): Promise<GetOverlayConfigResponse> {
  const settings = await getSettings();

  // Report which selected providers are missing a key so the overlay can block
  // recording up front instead of failing after the user records a clip.
  const missingKeys: string[] = [];
  if (!settings.apiKeys[settings.sttProvider]?.trim()) {
    missingKeys.push(settings.sttProvider);
  }
  if (!settings.apiKeys[settings.llmProvider]?.trim()) {
    // Avoid a duplicate label when STT and LLM share the same provider.
    if (!missingKeys.includes(settings.llmProvider)) {
      missingKeys.push(settings.llmProvider);
    }
  }

  return {
    ok: true,
    config: {
      styles: settings.styles.map((style) => ({
        id: style.id,
        label: style.label,
        description: style.description,
      })),
      defaultStyleId: settings.defaultStyleId,
      missingKeys,
    },
  };
}

async function handleTranscribeAndImprove(
  request: TranscribeAndImproveRequest,
): Promise<TranscribeAndImproveResponse> {
  const settings = await getSettings();

  const sttKey = settings.apiKeys[settings.sttProvider]?.trim();
  if (!sttKey) {
    return {
      ok: false,
      error: `No API key set for the ${settings.sttProvider} STT provider. Open the extension settings to add one.`,
    };
  }

  const llmKey = settings.apiKeys[settings.llmProvider]?.trim();
  if (!llmKey) {
    return {
      ok: false,
      error: `No API key set for the ${settings.llmProvider} LLM provider. Open the extension settings to add one.`,
    };
  }

  const style =
    settings.styles.find((item) => item.id === request.styleId) ??
    settings.styles[0];
  if (!style) {
    return { ok: false, error: "No writing styles are configured." };
  }

  const stt = getSttProvider(settings.sttProvider);
  const sttModel =
    settings.models[settings.sttProvider]?.trim() || stt.defaultModel;
  const audio = base64ToBytes(request.audioBase64);
  const transcript = await withTimeout(
    "Speech-to-text request",
    sttTimeoutMs(audio.length),
    (signal) =>
      stt.transcribe({
        audio,
        mimeType: request.mimeType,
        apiKey: sttKey,
        model: sttModel,
        signal,
      }),
  );

  if (!transcript) {
    // Flag this so the overlay can steer the user to record a fresh clip
    // instead of retrying transcription on the same (speechless) audio.
    return {
      ok: false,
      error: "No speech was detected. Please try again.",
      noSpeech: true,
    };
  }

  const llm = getLlmProvider(settings.llmProvider);
  const model =
    settings.models[settings.llmProvider]?.trim() || llm.defaultModel;
  try {
    const processed = parseStyleOutput(
      style.id,
      await withTimeout(
        "Text-improvement request",
        llmTimeoutMs(transcript.length),
        (signal) =>
          llm.improve({
            text: transcript,
            systemPrompt: style.systemPrompt,
            apiKey: llmKey,
            model,
            signal,
          }),
      ),
    );
    return { ok: true, transcript, ...processed };
  } catch (error) {
    return { ok: false, error: errorMessage(error), transcript };
  }
}

async function handleImproveText(
  request: ImproveTextRequest,
): Promise<ImproveTextResponse> {
  const settings = await getSettings();

  const llmKey = settings.apiKeys[settings.llmProvider]?.trim();
  if (!llmKey) {
    return {
      ok: false,
      error: `No API key set for the ${settings.llmProvider} LLM provider. Open the extension settings to add one.`,
    };
  }

  const style =
    settings.styles.find((item) => item.id === request.styleId) ??
    settings.styles[0];
  if (!style) {
    return { ok: false, error: "No writing styles are configured." };
  }

  const llm = getLlmProvider(settings.llmProvider);
  const model =
    settings.models[settings.llmProvider]?.trim() || llm.defaultModel;
  const processed = parseStyleOutput(
    style.id,
    await withTimeout(
      "Text-improvement request",
      llmTimeoutMs(request.text.length),
      (signal) =>
        llm.improve({
          text: request.text,
          systemPrompt: style.systemPrompt,
          apiKey: llmKey,
          model,
          signal,
        }),
    ),
  );

  return { ok: true, ...processed };
}

// Runs an abortable async task, aborting (and reporting a clear error) if it
// exceeds timeoutMs. Always clears the timer to avoid leaks.
async function withTimeout<T>(
  label: string,
  timeoutMs: number,
  run: (signal: AbortSignal) => Promise<T>,
): Promise<T> {
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  try {
    return await run(controller.signal);
  } catch (error) {
    if (timedOut) {
      throw new Error(
        `${label} timed out after ${Math.round(timeoutMs / 1000)}s. Please try again.`,
        { cause: error },
      );
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return String(error);
}
