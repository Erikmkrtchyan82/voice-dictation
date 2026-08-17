// Public entry point for the provider layer. Importing this module eagerly loads
// every provider file so each class decorator runs and self-registers. To add a
// provider, drop a file in ./stt or ./llm and decorate its class with
// @SttPlugin / @LlmPlugin — no edits here.
const providerModules = import.meta.glob(
  ["./stt/*.ts", "./llm/*.ts", "!./**/*.test.ts"],
  { eager: true },
);

// Referencing the map keeps the eager side-effect imports in the bundle.
export const LOADED_PROVIDER_MODULES = Object.keys(providerModules).length;

export {
  getSttProvider,
  getLlmProvider,
  listSttProviders,
  listLlmProviders,
} from "./registry";

export type {
  SttProvider,
  LlmProvider,
  SttTranscribeInput,
  LlmImproveInput,
} from "./types";
