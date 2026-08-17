import type { LlmProvider, SttProvider } from "./types";

// Central registries. Providers add themselves here via the class decorators
// below, so no file lists every provider by hand.
const sttProviders = new Map<string, SttProvider>();
const llmProviders = new Map<string, LlmProvider>();

type Constructor<T> = new () => T;

function register<T extends { id: string }>(
  registry: Map<string, T>,
  kind: string,
  provider: T,
): void {
  if (registry.has(provider.id)) {
    throw new Error(`Duplicate ${kind} provider id: ${provider.id}`);
  }
  registry.set(provider.id, provider);
}

// Class decorator: mark a speech-to-text provider class to auto-register a
// singleton instance. Usage:
//
//   @SttPlugin
//   export class MyStt implements SttProvider { ... }
//
// Combined with the eager glob import in ./index, adding a provider is just:
// drop a file in ./stt and decorate its class.
export function SttPlugin<T extends Constructor<SttProvider>>(target: T): T {
  register(sttProviders, "STT", new target());
  return target;
}

// Class decorator: mark an LLM provider class to auto-register a singleton.
export function LlmPlugin<T extends Constructor<LlmProvider>>(target: T): T {
  register(llmProviders, "LLM", new target());
  return target;
}

export function getSttProvider(id: string): SttProvider {
  const provider = sttProviders.get(id);
  if (!provider) {
    throw new Error(`Unknown STT provider: ${id}`);
  }
  return provider;
}

export function getLlmProvider(id: string): LlmProvider {
  const provider = llmProviders.get(id);
  if (!provider) {
    throw new Error(`Unknown LLM provider: ${id}`);
  }
  return provider;
}

export function listSttProviders(): SttProvider[] {
  return [...sttProviders.values()];
}

export function listLlmProviders(): LlmProvider[] {
  return [...llmProviders.values()];
}
