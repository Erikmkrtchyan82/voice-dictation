export type SttTranscribeInput = {
  audio: Uint8Array
  mimeType: string
  apiKey: string
}

// Strategy interface for a speech-to-text backend. Implement this and register
// it in ./index.ts to add a new provider.
export interface SttProvider {
  id: string
  label: string
  transcribe(input: SttTranscribeInput): Promise<string>
}
