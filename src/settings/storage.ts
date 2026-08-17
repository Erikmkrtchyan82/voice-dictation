import type { Settings } from "./types";
import { DEFAULT_STYLES, migrateStyles } from "../styles/catalog";

const STORAGE_KEY = "voiceDictationSettings";

export function defaultSettings(): Settings {
  return {
    sttProvider: "deepgram",
    llmProvider: "openai",
    apiKeys: {},
    models: {},
    defaultStyleId: DEFAULT_STYLES[0].id,
    styles: DEFAULT_STYLES.map((style) => ({ ...style })),
  };
}

export async function getSettings(): Promise<Settings> {
  const stored = await chrome.storage.local.get(STORAGE_KEY);
  const value = stored?.[STORAGE_KEY] as Partial<Settings> | undefined;
  const defaults = defaultSettings();

  if (!value) {
    return defaults;
  }

  // Merge so newly added fields always have sane defaults, then upgrade any
  // built-in prompts the user hasn't edited to the current shipped defaults.
  const styles = migrateStyles(
    Array.isArray(value.styles) && value.styles.length > 0
      ? value.styles
      : defaults.styles,
  );

  const defaultStyleId =
    value.defaultStyleId &&
    styles.some((style) => style.id === value.defaultStyleId)
      ? value.defaultStyleId
      : styles[0].id;

  return {
    sttProvider: value.sttProvider ?? defaults.sttProvider,
    llmProvider: value.llmProvider ?? defaults.llmProvider,
    apiKeys: { ...defaults.apiKeys, ...(value.apiKeys ?? {}) },
    models: { ...defaults.models, ...(value.models ?? {}) },
    defaultStyleId,
    styles,
  };
}

export async function saveSettings(settings: Settings): Promise<void> {
  await chrome.storage.local.set({ [STORAGE_KEY]: settings });
}
