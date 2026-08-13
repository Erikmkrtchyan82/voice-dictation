export type LlmImproveInput = {
  text: string
  systemPrompt: string
  apiKey: string
  model: string
}

// Strategy interface for an LLM text-improvement backend. Implement this and
// register it in ./index.ts to add a new provider.
export interface LlmProvider {
  id: string
  label: string
  defaultModel: string
  improve(input: LlmImproveInput): Promise<string>
}
