import { describe, it, expect, beforeEach } from "vitest";
import { getSettings, saveSettings, defaultSettings } from "./storage";
import { installChromeStorageMock } from "../test/chromeMock";

const STORAGE_KEY = "voiceDictationSettings";

// getSettings is the app's defensive boundary against missing/partial/corrupt
// persisted data (schema drift across versions). These tests lock in that a bad
// stored blob can never crash the UI or drop required defaults.
describe("getSettings", () => {
  beforeEach(() => {
    installChromeStorageMock();
  });

  it("returns full defaults when nothing is stored", async () => {
    const settings = await getSettings();
    expect(settings).toEqual(defaultSettings());
    expect(settings.styles.length).toBeGreaterThan(0);
  });

  it("merges partial stored settings over defaults", async () => {
    installChromeStorageMock({
      [STORAGE_KEY]: {
        sttProvider: "custom-stt",
        apiKeys: { deepgram: "key-1" },
      },
    });

    const settings = await getSettings();
    expect(settings.sttProvider).toBe("custom-stt");
    // Untouched fields keep their defaults.
    expect(settings.llmProvider).toBe("openai");
    expect(settings.apiKeys.deepgram).toBe("key-1");
    expect(settings.styles.length).toBeGreaterThan(0);
  });

  it("falls back to default styles when stored styles are empty/invalid", async () => {
    installChromeStorageMock({ [STORAGE_KEY]: { styles: [] } });

    const settings = await getSettings();
    expect(settings.styles).toEqual(defaultSettings().styles);
  });

  it("repairs a defaultStyleId that no longer points to a real style", async () => {
    installChromeStorageMock({
      [STORAGE_KEY]: {
        styles: [{ id: "a", label: "A", description: "", systemPrompt: "" }],
        defaultStyleId: "does-not-exist",
      },
    });

    const settings = await getSettings();
    expect(settings.defaultStyleId).toBe("a");
  });
});

describe("saveSettings", () => {
  it("persists settings under the storage key", async () => {
    const mock = installChromeStorageMock();
    const settings = defaultSettings();

    await saveSettings(settings);

    expect(mock.read()[STORAGE_KEY]).toEqual(settings);
  });
});
