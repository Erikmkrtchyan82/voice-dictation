export type Style = {
  id: string
  label: string
  description: string
  systemPrompt: string
}

// Keys and models are indexed by provider id so no provider is hardcoded into
// the settings shape. Adding a provider needs no change here.
export type Settings = {
  sttProvider: string
  llmProvider: string
  apiKeys: Record<string, string>
  models: Record<string, string>
  defaultStyleId: string
  styles: Style[]
}

// Messages exchanged between the content script and the background worker.
export type TranscribeAndImproveRequest = {
  type: 'transcribe-and-improve'
  audioBase64: string
  mimeType: string
  styleId: string
}

export type TranscribeAndImproveResponse =
  | { ok: true; transcript: string; improved: string }
  | { ok: false; error: string }

export type StartVoiceWriteMessage = {
  type: 'startVoiceWrite'
}
