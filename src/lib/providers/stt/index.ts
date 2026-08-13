import type { SttProvider } from './types'
import { deepgramProvider } from './deepgram'

// Register new STT providers here; the config UI and background worker pick
// them up automatically.
const providers: SttProvider[] = [deepgramProvider]

export const STT_PROVIDERS: Record<string, SttProvider> = Object.fromEntries(
  providers.map((provider) => [provider.id, provider])
)

export const STT_PROVIDER_LIST = providers

export function getSttProvider(id: string): SttProvider {
  const provider = STT_PROVIDERS[id]
  if (!provider) {
    throw new Error(`Unknown STT provider: ${id}`)
  }
  return provider
}

export type { SttProvider } from './types'
