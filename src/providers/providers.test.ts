import { describe, it, expect } from "vitest";
import {
  getLlmProvider,
  getSttProvider,
  listLlmProviders,
  listSttProviders,
} from "./index";

// The registry is the core of the "add a provider in one file" design. These
// tests verify decorator auto-registration works, the lists stay in sync with
// lookups, and unknown ids fail loud (rather than silently returning undefined
// and crashing later).
describe("provider registries", () => {
  it("resolves registered LLM providers by id", () => {
    expect(getLlmProvider("openai").id).toBe("openai");
    expect(getLlmProvider("gemini").id).toBe("gemini");
  });

  it("resolves the registered STT provider by id", () => {
    expect(getSttProvider("deepgram").id).toBe("deepgram");
  });

  it("throws a clear error for an unknown LLM provider", () => {
    expect(() => getLlmProvider("nope")).toThrow(/Unknown LLM provider: nope/);
  });

  it("throws a clear error for an unknown STT provider", () => {
    expect(() => getSttProvider("nope")).toThrow(/Unknown STT provider: nope/);
  });

  it("every listed provider is resolvable (list and map stay consistent)", () => {
    const llms = listLlmProviders();
    const stts = listSttProviders();
    expect(llms.length).toBeGreaterThan(0);
    expect(stts.length).toBeGreaterThan(0);
    for (const provider of llms) {
      expect(getLlmProvider(provider.id)).toBe(provider);
    }
    for (const provider of stts) {
      expect(getSttProvider(provider.id)).toBe(provider);
    }
  });
});
