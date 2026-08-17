// NOTE: content scripts run as classic (non-module) scripts, so this file is
// built as a standalone IIFE (see vite.config.ts). It must only import modules
// that are content-safe (DOM helpers under ./editor and ./styles/handlers, the
// email preview formatter) plus type-only imports (erased at build). It must
// never import background-only code (providers, storage, catalog, styles/email/parse),
// which would pull DOM-less/heavy code into the content bundle. Settings/styles
// are requested from the background worker so API keys never enter this context.
import { MESSAGES } from "./messaging/messages";
import type {
  GetOverlayConfigResponse,
  ImproveTextResponse,
  OverlayConfig,
  TranscribeAndImproveResponse,
} from "./messaging/messages";
import { isEditable } from "./editor/insert";
import { getStyleHandler } from "./styles/handlers";

const OVERLAY_ID = "voice-dictation-overlay-v1";

// Lightweight, prefixed logger so the whole dictation flow is easy to follow in
// the page DevTools console (filter by "[voice-dictation]"). Kept in the content
// script only; API keys never reach this context so nothing sensitive is logged.
const LOG_PREFIX = "[voice-dictation]";
const log = (...args: unknown[]) => console.log(LOG_PREFIX, ...args);
const warn = (...args: unknown[]) => console.warn(LOG_PREFIX, ...args);

// Auto-stop long recordings so we never buffer an unbounded blob in memory or
// ship a huge base64 payload over the message channel.
const MAX_RECORDING_MS = 120_000;
// Reject payloads that would be wasteful/expensive to transport and transcribe.
const MAX_AUDIO_BYTES = 20 * 1024 * 1024;

// Used only if the background worker cannot be reached; keeps the overlay usable.
const FALLBACK_CONFIG: OverlayConfig = {
  styles: [{ id: "plain", label: "Plain", description: "" }],
  defaultStyleId: "plain",
  missingKeys: [],
};

type RecordingSession = {
  recorder: MediaRecorder;
  stream: MediaStream;
  chunks: Blob[];
  cancelled: boolean;
  maxTimer: ReturnType<typeof setTimeout> | null;
};

type SavedRecording = {
  blob: Blob;
  mimeType: string;
  audioBase64: string;
  audioUrl: string;
  transcript: string | null;
};

type OverlayElements = {
  overlay: HTMLElement;
  recordButton: HTMLButtonElement;
  status: HTMLDivElement;
  resultSection: HTMLDivElement;
  resultText: HTMLDivElement;
  copyResultButton: HTMLButtonElement;
  styleSelect: HTMLSelectElement;
  recordingSection: HTMLDivElement;
  audioPlayer: HTMLAudioElement;
  retryLlmButton: HTMLButtonElement;
  recordAgainButton: HTMLButtonElement;
};

// Exactly one recording can be active per tab. Holding the whole session in a
// single object (rather than scattered globals) makes cancellation and
// supersession race-safe: stale `stop` handlers compare against `session`.
let session: RecordingSession | null = null;
let savedRecording: SavedRecording | null = null;

// The editable element (and caret) that was focused when dictation started,
// captured because clicking the overlay moves focus away from it.
let targetElement: HTMLElement | null = null;
let savedRange: Range | null = null;

chrome.runtime.onMessage.addListener((message) => {
  if (message?.type === MESSAGES.START_VOICE_WRITE) {
    log("Shortcut received -> starting voice write");
    void startVoiceWrite();
  }
});

async function startVoiceWrite() {
  // Tear down any in-flight recording first — fixes a mic-stream leak when the
  // shortcut is pressed again while a previous overlay is still recording.
  endSession();
  clearSavedRecording();

  const existing = document.getElementById(OVERLAY_ID);
  if (existing) {
    existing.remove();
  }

  captureTarget();

  const config = await fetchOverlayConfig();
  const overlay = buildOverlay(config);
  document.body.appendChild(overlay);
  positionOverlay(overlay, targetElement);
}

function captureTarget() {
  targetElement = isEditable(document.activeElement)
    ? (document.activeElement as HTMLElement)
    : null;

  savedRange = null;
  if (targetElement?.isContentEditable) {
    const selection = window.getSelection();
    if (
      selection &&
      selection.rangeCount > 0 &&
      targetElement.contains(selection.anchorNode)
    ) {
      savedRange = selection.getRangeAt(0).cloneRange();
    }
  }

  if (targetElement) {
    log(
      "Captured focused target:",
      targetElement.tagName.toLowerCase(),
      { contentEditable: targetElement.isContentEditable, savedRange: !!savedRange },
    );
  } else {
    log("No editable field focused -> result will go to clipboard");
  }
}

async function fetchOverlayConfig(): Promise<OverlayConfig> {
  try {
    const response = (await chrome.runtime.sendMessage({
      type: MESSAGES.GET_OVERLAY_CONFIG,
    })) as GetOverlayConfigResponse | undefined;
    if (response?.ok && response.config.styles.length > 0) {
      return response.config;
    }
  } catch (error) {
    warn("Could not load overlay config from background worker", error);
  }
  return FALLBACK_CONFIG;
}

function buildOverlay(config: OverlayConfig): HTMLElement {
  const overlay = document.createElement("div");
  overlay.id = OVERLAY_ID;
  overlay.style.cssText = `
    position: fixed; z-index: 2147483647; width: 340px;
    font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif; color: #0f172a;
  `;

  const styleOptions = config.styles
    .map(
      (style) =>
        `<option value="${escapeHtml(style.id)}" title="${escapeHtml(style.description)}">
          ${escapeHtml(style.label)}
        </option>`,
    )
    .join("");

  overlay.innerHTML = `
    <div class="vd-panel">
      <div class="vd-header">
        <span>Voice dictation</span>
        <button class="vd-close" title="Close">&times;</button>
      </div>
      <label class="vd-label">Style</label>
      <select class="vd-style">${styleOptions}</select>
      <button class="vd-record" type="button">Start recording</button>
      <div class="vd-status">Ready.</div>
      <div class="vd-recording-section" hidden>
        <label class="vd-label">Your recording</label>
        <audio class="vd-audio" controls preload="metadata"></audio>
        <div class="vd-actions">
          <button class="vd-retry-llm" type="button">Generate again</button>
          <button class="vd-record-again" type="button">Record again</button>
        </div>
      </div>
      <div class="vd-result-section" hidden>
        <div class="vd-result-head">
          <span class="vd-label">Result</span>
          <button class="vd-copy-result" type="button">Copy</button>
        </div>
        <div class="vd-result"></div>
      </div>
    </div>
  `;

  injectStyles(overlay);

  const styleSelect = overlay.querySelector<HTMLSelectElement>(".vd-style")!;
  styleSelect.value = config.defaultStyleId;

  const elements: OverlayElements = {
    overlay,
    recordButton: overlay.querySelector<HTMLButtonElement>(".vd-record")!,
    status: overlay.querySelector<HTMLDivElement>(".vd-status")!,
    resultSection: overlay.querySelector<HTMLDivElement>(".vd-result-section")!,
    resultText: overlay.querySelector<HTMLDivElement>(".vd-result")!,
    copyResultButton:
      overlay.querySelector<HTMLButtonElement>(".vd-copy-result")!,
    styleSelect,
    recordingSection: overlay.querySelector<HTMLDivElement>(
      ".vd-recording-section",
    )!,
    audioPlayer: overlay.querySelector<HTMLAudioElement>(".vd-audio")!,
    retryLlmButton: overlay.querySelector<HTMLButtonElement>(".vd-retry-llm")!,
    recordAgainButton:
      overlay.querySelector<HTMLButtonElement>(".vd-record-again")!,
  };

  overlay
    .querySelector<HTMLButtonElement>(".vd-close")!
    .addEventListener("click", () => {
      // Discard any in-progress recording without transcribing it.
      endSession();
      clearSavedRecording();
      overlay.remove();
    });

  elements.recordButton.addEventListener("click", () => {
    if (session && session.recorder.state === "recording") {
      stopRecording(elements);
    } else {
      void beginRecording(elements);
    }
  });

  elements.retryLlmButton.addEventListener("click", () => {
    void retryProcessing(elements);
  });

  elements.recordAgainButton.addEventListener("click", () => {
    prepareForNewRecording(elements);
    void beginRecording(elements);
  });

  elements.copyResultButton.addEventListener("click", () => {
    void copyResultToClipboard(elements);
  });

  makeOverlayDraggable(
    overlay,
    overlay.querySelector<HTMLElement>(".vd-header")!,
  );

  // Block recording entirely when a required provider has no API key: there is
  // nothing the pipeline can do with the audio, so surface the fix up front
  // instead of letting the user record a clip that will only fail afterwards.
  if (config.missingKeys.length > 0) {
    elements.recordButton.disabled = true;
    const providers = config.missingKeys.join(" and ");
    elements.status.textContent = `Add an API key for ${providers} in the extension settings before recording.`;
  }

  return overlay;
}

async function beginRecording(elements: OverlayElements) {
  hideResult(elements);
  elements.recordingSection.hidden = true;
  elements.retryLlmButton.disabled = true;
  elements.recordAgainButton.disabled = true;

  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch (error) {
    elements.status.textContent =
      "Microphone access was blocked. Allow the mic for this page and try again.";
    warn("getUserMedia failed", error);
    return;
  }

  // The overlay may have been closed while we awaited the permission prompt.
  if (!document.getElementById(OVERLAY_ID)) {
    stream.getTracks().forEach((track) => track.stop());
    return;
  }

  const mimeType = pickMimeType();
  const recorder = new MediaRecorder(
    stream,
    mimeType ? { mimeType } : undefined,
  );
  const current: RecordingSession = {
    recorder,
    stream,
    chunks: [],
    cancelled: false,
    maxTimer: null,
  };
  session = current;

  recorder.addEventListener("dataavailable", (event) => {
    if (event.data.size > 0) {
      current.chunks.push(event.data);
    }
  });

  recorder.addEventListener("stop", () => {
    void handleRecordingStop(current, elements);
  });

  recorder.start();
  log("Recording started", { mimeType: mimeType ?? "(browser default)" });

  current.maxTimer = setTimeout(() => {
    if (session === current && recorder.state === "recording") {
      elements.status.textContent =
        "Reached the maximum recording length; processing...";
      stopRecording(elements);
    }
  }, MAX_RECORDING_MS);

  elements.recordButton.textContent = "Stop recording";
  elements.recordButton.classList.add("vd-recording");
  elements.status.textContent = "Recording... click stop when you are done.";
}

function stopRecording(elements: OverlayElements) {
  log("Stop recording requested");
  elements.recordButton.disabled = true;
  elements.status.textContent = "Processing...";
  if (session?.maxTimer) {
    clearTimeout(session.maxTimer);
    session.maxTimer = null;
  }
  if (session && session.recorder.state !== "inactive") {
    session.recorder.stop();
  }
}

// Stops and discards the current recording (mic tracks released, no transcription).
function endSession() {
  const current = session;
  session = null;
  if (!current) return;
  current.cancelled = true;
  if (current.maxTimer) {
    clearTimeout(current.maxTimer);
    current.maxTimer = null;
  }
  if (current.recorder.state !== "inactive") {
    try {
      current.recorder.stop();
    } catch {
      // ignore — the recorder may already be stopping
    }
  }
  current.stream.getTracks().forEach((track) => track.stop());
}

async function handleRecordingStop(
  current: RecordingSession,
  elements: OverlayElements,
) {
  // Always release this session's mic tracks.
  current.stream.getTracks().forEach((track) => track.stop());
  if (current.maxTimer) {
    clearTimeout(current.maxTimer);
    current.maxTimer = null;
  }

  // Ignore cancelled or superseded sessions (e.g. panel closed / re-triggered).
  if (current.cancelled || session !== current) {
    return;
  }
  session = null;

  const blob = new Blob(current.chunks, {
    type: current.chunks[0]?.type || "audio/webm",
  });
  log("Recording stopped", { bytes: blob.size, type: blob.type });

  if (blob.size === 0) {
    elements.status.textContent = "No audio was captured. Please try again.";
    resetRecordButton(elements.recordButton);
    return;
  }

  if (blob.size > MAX_AUDIO_BYTES) {
    elements.status.textContent =
      "Recording is too large to process. Please record a shorter clip.";
    resetRecordButton(elements.recordButton);
    return;
  }

  try {
    await saveRecording(blob);
    showSavedRecording(elements);
  } catch (error) {
    elements.status.textContent = `Could not prepare recording: ${
      error instanceof Error ? error.message : String(error)
    }`;
    resetRecordButton(elements.recordButton);
    return;
  }

  await processSavedRecording(elements);
}

async function saveRecording(blob: Blob) {
  clearSavedRecording();
  const audioBase64 = await blobToBase64(blob);
  savedRecording = {
    blob,
    mimeType: blob.type || "audio/webm",
    audioBase64,
    audioUrl: URL.createObjectURL(blob),
    transcript: null,
  };
}

function showSavedRecording(elements: OverlayElements) {
  if (!savedRecording) return;
  elements.audioPlayer.src = savedRecording.audioUrl;
  elements.recordingSection.hidden = false;
  elements.retryLlmButton.disabled = false;
  elements.recordAgainButton.disabled = false;
}

function clearSavedRecording() {
  if (savedRecording?.audioUrl) {
    URL.revokeObjectURL(savedRecording.audioUrl);
  }
  savedRecording = null;
}

function prepareForNewRecording(elements: OverlayElements) {
  endSession();
  clearSavedRecording();
  elements.recordingSection.hidden = true;
  elements.audioPlayer.removeAttribute("src");
  elements.audioPlayer.load();
  hideResult(elements);
  elements.status.textContent = "Ready.";
  resetRecordButton(elements.recordButton);
}

async function retryProcessing(elements: OverlayElements) {
  if (!savedRecording) {
    elements.status.textContent = "No recording is available to retry.";
    return;
  }
  await processSavedRecording(elements);
}

async function processSavedRecording(elements: OverlayElements) {
  if (!savedRecording) return;

  elements.recordButton.disabled = true;
  elements.retryLlmButton.disabled = true;
  elements.recordAgainButton.disabled = true;
  elements.status.textContent = "Processing...";

  const styleId = elements.styleSelect.value;
  let response: TranscribeAndImproveResponse | ImproveTextResponse;
  try {
    if (savedRecording.transcript) {
      log("Requesting LLM improve (reusing transcript)", { styleId });
      response = (await chrome.runtime.sendMessage({
        type: MESSAGES.IMPROVE_TEXT,
        text: savedRecording.transcript,
        styleId,
      })) as ImproveTextResponse;
    } else {
      log("Requesting transcribe + improve", { styleId });
      response = (await chrome.runtime.sendMessage({
        type: MESSAGES.TRANSCRIBE_AND_IMPROVE,
        audioBase64: savedRecording.audioBase64,
        mimeType: savedRecording.mimeType,
        styleId,
      })) as TranscribeAndImproveResponse;
    }
  } catch (error) {
    warn("Background request threw", error);
    elements.status.textContent = `Something went wrong: ${
      error instanceof Error ? error.message : String(error)
    }`;
    resetAfterProcessing(elements);
    return;
  }

  if (!response || !response.ok) {
    if ("transcript" in response && response.transcript && savedRecording) {
      savedRecording.transcript = response.transcript;
    }
    // Handled, user-facing failures (timeout, missing key, no speech, provider
    // errors) are expected outcomes, not extension bugs. Log at debug level so
    // they stay visible in page DevTools but are NOT collected into the
    // chrome://extensions "Errors" panel (which captures console.warn/error).
    log("Background returned an error", response?.error ?? "(none)");

    // A "no speech" result means the recorded audio has nothing to transcribe,
    // so retrying "Generate again" would re-run the identical failing STT call.
    // Steer the user to record a fresh clip instead.
    const noSpeech = !!response && "noSpeech" in response && response.noSpeech;
    if (noSpeech) {
      elements.status.textContent =
        'No speech was detected in this recording. Click "Record again" to try a new take.';
      resetRecordButton(elements.recordButton);
      elements.retryLlmButton.disabled = true;
      elements.recordAgainButton.disabled = false;
      return;
    }

    elements.status.textContent = response?.error ?? "Unknown error.";
    resetAfterProcessing(elements);
    return;
  }

  log("Background responded ok", {
    hasTranscript: "transcript" in response && !!response.transcript,
    improvedChars: response.improved?.length ?? 0,
  });

  if ("transcript" in response && response.transcript && savedRecording) {
    savedRecording.transcript = response.transcript;
  }

  const output = { improved: response.improved, fields: response.fields };
  const handler = getStyleHandler(elements.styleSelect.value);
  const preview = handler.formatPreview(output);
  showResult(elements, preview);

  const hasTarget = !!targetElement && document.contains(targetElement);
  log("Delivering result", { styleId, hasTarget });
  const result = hasTarget
    ? handler.insert(output, { target: targetElement, savedRange })
    : { inserted: false };
  if (result.inserted) {
    log("Inserted into page", { status: result.status });
    elements.status.textContent =
      result.status ?? "Inserted into the focused field.";
  } else {
    await copyToClipboard(preview);
    log("Copied to clipboard (no insertion target)");
    elements.status.textContent =
      "No text field focused - copied to clipboard.";
  }
  resetAfterProcessing(elements);
}

function resetAfterProcessing(elements: OverlayElements) {
  resetRecordButton(elements.recordButton);
  elements.retryLlmButton.disabled = !savedRecording;
  elements.recordAgainButton.disabled = !savedRecording;
}

function resetRecordButton(recordButton: HTMLButtonElement | null | undefined) {
  if (!recordButton) return;
  recordButton.disabled = false;
  recordButton.textContent = "Start recording";
  recordButton.classList.remove("vd-recording");
}

function pickMimeType(): string | undefined {
  const candidates = ["audio/webm;codecs=opus", "audio/webm", "audio/ogg"];
  return candidates.find((type) => MediaRecorder.isTypeSupported(type));
}

function hideResult(elements: OverlayElements) {
  elements.resultSection.hidden = true;
  elements.resultText.textContent = "";
  elements.copyResultButton.textContent = "Copy";
}

function showResult(elements: OverlayElements, text: string) {
  elements.resultText.textContent = text;
  elements.resultSection.hidden = false;
  elements.copyResultButton.textContent = "Copy";
}

async function copyResultToClipboard(elements: OverlayElements) {
  const text = elements.resultText.textContent ?? "";
  if (!text) return;
  await copyToClipboard(text);
  elements.copyResultButton.textContent = "Copied!";
  window.setTimeout(() => {
    if (elements.copyResultButton.isConnected) {
      elements.copyResultButton.textContent = "Copy";
    }
  }, 1500);
}

function positionOverlay(overlay: HTMLElement, target: HTMLElement | null) {
  const margin = 12;
  const width = 340;
  const fallbackTop = margin;
  const fallbackLeft = Math.max(margin, window.innerWidth - width - margin);

  overlay.style.width = `${width}px`;
  overlay.style.right = "auto";
  overlay.style.bottom = "auto";

  if (!target || !document.contains(target)) {
    overlay.style.top = `${fallbackTop}px`;
    overlay.style.left = `${fallbackLeft}px`;
    return;
  }

  const targetRect = target.getBoundingClientRect();
  const overlayHeight = overlay.offsetHeight || 320;

  let top = targetRect.top - overlayHeight - margin;
  let left = targetRect.left;

  if (top < margin) {
    top = targetRect.bottom + margin;
  }

  if (top + overlayHeight > window.innerHeight - margin) {
    top = Math.max(
      margin,
      Math.min(targetRect.top, window.innerHeight - overlayHeight - margin),
    );
    left = targetRect.right + margin;
    if (left + width > window.innerWidth - margin) {
      left = targetRect.left - width - margin;
    }
  }

  left = Math.max(margin, Math.min(left, window.innerWidth - width - margin));
  top = Math.max(
    margin,
    Math.min(top, window.innerHeight - overlayHeight - margin),
  );

  if (rectsOverlap(targetRect, { top, left, width, height: overlayHeight })) {
    overlay.style.top = `${fallbackTop}px`;
    overlay.style.left = `${fallbackLeft}px`;
    return;
  }

  overlay.style.top = `${top}px`;
  overlay.style.left = `${left}px`;
}

function rectsOverlap(
  a: DOMRect,
  b: { top: number; left: number; width: number; height: number },
): boolean {
  const aRight = a.right;
  const aBottom = a.bottom;
  const bRight = b.left + b.width;
  const bBottom = b.top + b.height;
  return (
    a.left < bRight && aRight > b.left && a.top < bBottom && aBottom > b.top
  );
}

function makeOverlayDraggable(overlay: HTMLElement, handle: HTMLElement) {
  const margin = 12;
  let dragging = false;
  let offsetX = 0;
  let offsetY = 0;

  handle.title = "Drag to move";

  handle.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    if ((event.target as HTMLElement).closest(".vd-close")) return;

    dragging = true;
    handle.classList.add("vd-dragging");

    const rect = overlay.getBoundingClientRect();
    offsetX = event.clientX - rect.left;
    offsetY = event.clientY - rect.top;

    handle.setPointerCapture(event.pointerId);
    event.preventDefault();
  });

  handle.addEventListener("pointermove", (event) => {
    if (!dragging) return;

    const width = overlay.offsetWidth;
    const height = overlay.offsetHeight;
    let left = event.clientX - offsetX;
    let top = event.clientY - offsetY;

    left = Math.max(margin, Math.min(left, window.innerWidth - width - margin));
    top = Math.max(margin, Math.min(top, window.innerHeight - height - margin));

    overlay.style.left = `${left}px`;
    overlay.style.top = `${top}px`;
  });

  const stopDragging = (event: PointerEvent) => {
    if (!dragging) return;
    dragging = false;
    handle.classList.remove("vd-dragging");
    try {
      handle.releasePointerCapture(event.pointerId);
    } catch {
      // ignore if capture was already released
    }
  };

  handle.addEventListener("pointerup", stopDragging);
  handle.addEventListener("pointercancel", stopDragging);
}

async function copyToClipboard(text: string) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.style.position = "fixed";
    textarea.style.left = "-9999px";
    document.body.appendChild(textarea);
    textarea.select();
    document.execCommand("copy");
    textarea.remove();
  }
}

// --- Helpers --------------------------------------------------------------

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = reader.result as string;
      resolve(result.split(",")[1] ?? "");
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function injectStyles(overlay: HTMLElement) {
  const style = document.createElement("style");
  style.textContent = `
    #${OVERLAY_ID} .vd-panel {
      background: #ffffff; border: 1px solid rgba(15,23,42,0.12); border-radius: 14px;
      padding: 14px; box-shadow: 0 18px 45px rgba(15,23,42,0.18); display: grid; gap: 8px;
    }
    #${OVERLAY_ID} .vd-header {
      display: flex; align-items: center; justify-content: space-between;
      font-weight: 700; font-size: 15px; cursor: grab; touch-action: none;
      user-select: none; margin: -4px -4px 0; padding: 4px 4px 0;
    }
    #${OVERLAY_ID} .vd-header.vd-dragging { cursor: grabbing; }
    #${OVERLAY_ID} .vd-close {
      border: none; background: transparent; font-size: 20px; line-height: 1;
      cursor: pointer; color: #64748b;
    }
    #${OVERLAY_ID} .vd-label { font-size: 12px; color: #475569; }
    #${OVERLAY_ID} .vd-style {
      width: 100%; padding: 7px 9px; border-radius: 8px; border: 1px solid rgba(15,23,42,0.18);
      background: #fff; color: #0f172a; box-sizing: border-box;
    }
    #${OVERLAY_ID} .vd-record {
      width: 100%; padding: 9px 12px; border: none; border-radius: 10px;
      background: #2563eb; color: #fff; font-weight: 600; cursor: pointer;
    }
    #${OVERLAY_ID} .vd-record:disabled { opacity: 0.65; cursor: default; }
    #${OVERLAY_ID} .vd-record.vd-recording { background: #dc2626; }
    #${OVERLAY_ID} .vd-status { font-size: 12.5px; color: #334155; line-height: 1.4; }
    #${OVERLAY_ID} .vd-recording-section[hidden],
    #${OVERLAY_ID} .vd-result-section[hidden] { display: none !important; }
    #${OVERLAY_ID} .vd-recording-section { display: grid; gap: 8px; }
    #${OVERLAY_ID} .vd-audio {
      width: 100%; height: 36px; border-radius: 8px;
    }
    #${OVERLAY_ID} .vd-actions {
      display: grid; grid-template-columns: 1fr 1fr; gap: 8px;
    }
    #${OVERLAY_ID} .vd-retry-llm,
    #${OVERLAY_ID} .vd-record-again {
      padding: 8px 10px; border-radius: 8px; border: 1px solid rgba(15,23,42,0.18);
      background: #fff; color: #0f172a; font-weight: 600; cursor: pointer;
    }
    #${OVERLAY_ID} .vd-retry-llm:disabled,
    #${OVERLAY_ID} .vd-record-again:disabled {
      opacity: 0.55; cursor: default;
    }
    #${OVERLAY_ID} .vd-record-again {
      background: #f8fafc;
    }
    #${OVERLAY_ID} .vd-result-section { display: grid; gap: 6px; }
    #${OVERLAY_ID} .vd-result-head {
      display: flex; align-items: center; justify-content: space-between; gap: 8px;
    }
    #${OVERLAY_ID} .vd-copy-result {
      padding: 4px 10px; border-radius: 6px; border: 1px solid rgba(15,23,42,0.18);
      background: #fff; color: #0f172a; font-size: 12px; font-weight: 600; cursor: pointer;
    }
    #${OVERLAY_ID} .vd-result {
      font-size: 12.5px; color: #0f172a; background: #f1f5f9; border-radius: 8px;
      padding: 8px; max-height: 140px; overflow: auto; white-space: pre-wrap;
    }
  `;
  overlay.appendChild(style);
}
