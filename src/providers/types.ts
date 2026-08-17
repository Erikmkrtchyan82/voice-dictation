export type SttTranscribeInput = {
  audio: Uint8Array;
  mimeType: string;
  apiKey: string;
  model: string;
  // Optional abort signal so the caller can enforce a timeout / cancellation.
  signal?: AbortSignal;
};

// Strategy interface for a speech-to-text backend. Implement it as a class and
// mark the class with @SttPlugin (see ./registry) to auto-register it.
export interface SttProvider {
  id: string;
  label: string;
  defaultModel: string;
  transcribe(input: SttTranscribeInput): Promise<string>;
}

export type LlmImproveInput = {
  text: string;
  systemPrompt: string;
  apiKey: string;
  model: string;
  // Optional abort signal so the caller can enforce a timeout / cancellation.
  signal?: AbortSignal;
};

// Strategy interface for an LLM text-improvement backend. Implement it as a
// class and mark the class with @LlmPlugin (see ./registry) to auto-register it.
export interface LlmProvider {
  id: string;
  label: string;
  defaultModel: string;
  improve(input: LlmImproveInput): Promise<string>;
}
