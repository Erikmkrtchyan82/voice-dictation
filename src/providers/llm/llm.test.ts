import { describe, it, expect, afterEach, vi } from "vitest";
import { OpenAiProvider } from "./openai";
import { GeminiProvider } from "./gemini";

// These tests pin down each provider's request shape (auth location) and
// response parsing, plus the error/empty paths that the overlay surfaces to the
// user. They mock fetch so no network/keys are needed.

function mockFetch(impl: () => Partial<Response>) {
  const fn = vi.fn(async () => impl() as Response);
  vi.stubGlobal("fetch", fn);
  return fn;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

const openAiProvider = new OpenAiProvider();
const geminiProvider = new GeminiProvider();

describe("OpenAiProvider.improve", () => {
  it("returns the trimmed assistant message", async () => {
    mockFetch(() => ({
      ok: true,
      json: async () => ({
        choices: [{ message: { content: "  Hello there  " } }],
      }),
    }));

    const out = await openAiProvider.improve({
      text: "hi",
      systemPrompt: "sys",
      apiKey: "k",
      model: "gpt-4o-mini",
    });
    expect(out).toBe("Hello there");
  });

  it("sends the key as a Bearer header (never in the URL)", async () => {
    const fn = mockFetch(() => ({
      ok: true,
      json: async () => ({ choices: [{ message: { content: "x" } }] }),
    }));

    await openAiProvider.improve({
      text: "t",
      systemPrompt: "s",
      apiKey: "secret",
      model: "m",
    });

    const [url, init] = fn.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).not.toContain("secret");
    expect((init.headers as Record<string, string>).Authorization).toBe(
      "Bearer secret",
    );
  });

  it("throws with status detail on a non-OK response", async () => {
    mockFetch(() => ({
      ok: false,
      status: 401,
      json: async () => ({ error: { message: "bad key" } }),
    }));

    await expect(
      openAiProvider.improve({
        text: "t",
        systemPrompt: "s",
        apiKey: "k",
        model: "m",
      }),
    ).rejects.toThrow(/OpenAI error 401/);
  });

  it("throws when the model returns an empty message", async () => {
    mockFetch(() => ({
      ok: true,
      json: async () => ({ choices: [{ message: { content: "" } }] }),
    }));

    await expect(
      openAiProvider.improve({
        text: "t",
        systemPrompt: "s",
        apiKey: "k",
        model: "m",
      }),
    ).rejects.toThrow(/empty response/);
  });
});

describe("GeminiProvider.improve", () => {
  it("joins and trims the response parts", async () => {
    mockFetch(() => ({
      ok: true,
      json: async () => ({
        candidates: [{ content: { parts: [{ text: "Hel" }, { text: "lo" }] } }],
      }),
    }));

    const out = await geminiProvider.improve({
      text: "hi",
      systemPrompt: "s",
      apiKey: "k",
      model: "m",
    });
    expect(out).toBe("Hello");
  });

  it("sends the key in the x-goog-api-key header, not the URL query string", async () => {
    const fn = mockFetch(() => ({
      ok: true,
      json: async () => ({
        candidates: [{ content: { parts: [{ text: "x" }] } }],
      }),
    }));

    await geminiProvider.improve({
      text: "t",
      systemPrompt: "s",
      apiKey: "secret",
      model: "m",
    });

    const [url, init] = fn.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).not.toContain("secret");
    expect(url).not.toContain("key=");
    expect((init.headers as Record<string, string>)["x-goog-api-key"]).toBe(
      "secret",
    );
  });

  it("throws with status detail on a non-OK response", async () => {
    mockFetch(() => ({
      ok: false,
      status: 429,
      json: async () => ({ error: { message: "rate limited" } }),
    }));

    await expect(
      geminiProvider.improve({
        text: "t",
        systemPrompt: "s",
        apiKey: "k",
        model: "m",
      }),
    ).rejects.toThrow(/Gemini error 429/);
  });
});
