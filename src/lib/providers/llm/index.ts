import type { LlmProvider } from './types'
import { openAiProvider } from './openai'
import { geminiProvider } from './gemini'

// Register new LLM providers here; the config UI and background worker pick
// them up automatically.
const providers: LlmProvider[] = [openAiProvider, geminiProvider]

export const LLM_PROVIDERS: Record<string, LlmProvider> = Object.fromEntries(
  providers.map((provider) => [provider.id, provider])
)

export const LLM_PROVIDER_LIST = providers

export function getLlmProvider(id: string): LlmProvider {
  const provider = LLM_PROVIDERS[id]
  if (!provider) {
    throw new Error(`Unknown LLM provider: ${id}`)
  }
  return provider
}

export type { LlmProvider } from './types'
