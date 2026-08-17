export type Style = {
  id: string;
  label: string;
  description: string;
  systemPrompt: string;
};

// API keys and models are indexed by provider id (STT and LLM share the map,
// their ids never collide) so no provider is hardcoded into the settings shape.
// Adding a provider needs no change here.
export type Settings = {
  sttProvider: string;
  llmProvider: string;
  apiKeys: Record<string, string>;
  models: Record<string, string>;
  defaultStyleId: string;
  styles: Style[];
};
