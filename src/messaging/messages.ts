// Single source of truth for everything that crosses the content <-> background
// boundary: command names, message `type` discriminants, and request/response
// shapes. Import from here in background.ts and content.ts so the two sides can
// never drift.

// Keyboard command ids (must match manifest.json "commands").
export const COMMANDS = {
  VOICE_WRITE: "voice-write",
} as const;

// Message `type` discriminants used across chrome.runtime messaging.
export const MESSAGES = {
  START_VOICE_WRITE: "startVoiceWrite",
  GET_OVERLAY_CONFIG: "get-overlay-config",
  TRANSCRIBE_AND_IMPROVE: "transcribe-and-improve",
  IMPROVE_TEXT: "improve-text",
} as const;

// Structured values a style may return alongside the primary improved text
// (e.g. an email subject). Kept generic so new styles need no new message field.
export type StyleFields = Record<string, string>;

export type StartVoiceWriteMessage = {
  type: typeof MESSAGES.START_VOICE_WRITE;
};

export type GetOverlayConfigRequest = {
  type: typeof MESSAGES.GET_OVERLAY_CONFIG;
};

export type OverlayStyle = {
  id: string;
  label: string;
  description: string;
};

export type OverlayConfig = {
  styles: OverlayStyle[];
  defaultStyleId: string;
  // Provider names (e.g. "deepgram", "openai") that are selected but have no
  // API key configured. Empty means the pipeline is ready to record. The
  // overlay uses this to block recording before any audio is captured.
  missingKeys: string[];
};

export type GetOverlayConfigResponse =
  | { ok: true; config: OverlayConfig }
  | { ok: false; error: string };

export type TranscribeAndImproveRequest = {
  type: typeof MESSAGES.TRANSCRIBE_AND_IMPROVE;
  audioBase64: string;
  mimeType: string;
  styleId: string;
};

export type TranscribeAndImproveResponse =
  | { ok: true; transcript: string; improved: string; fields?: StyleFields }
  | { ok: false; error: string; transcript?: string; noSpeech?: boolean };

export type ImproveTextRequest = {
  type: typeof MESSAGES.IMPROVE_TEXT;
  text: string;
  styleId: string;
};

export type ImproveTextResponse =
  | { ok: true; improved: string; fields?: StyleFields }
  | { ok: false; error: string };
