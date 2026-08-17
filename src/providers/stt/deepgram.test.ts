import { describe, it, expect, afterEach, vi } from "vitest";
import { DeepgramProvider } from "./deepgram";

function mockFetch(impl: () => Partial<Response>) {
  const fn = vi.fn(async () => impl() as Response);
  vi.stubGlobal("fetch", fn);
  return fn;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

const provider = new DeepgramProvider();
const audio = new Uint8Array([1, 2, 3]);
const base = { audio, mimeType: "audio/webm", apiKey: "k", model: "nova-3" };

describe("DeepgramProvider.transcribe", () => {
  it("extracts and trims the top alternative transcript", async () => {
    mockFetch(() => ({
      ok: true,
      json: async () => ({
        results: {
          channels: [{ alternatives: [{ transcript: "  hello world  " }] }],
        },
      }),
    }));

    const out = await provider.transcribe(base);
    expect(out).toBe("hello world");
  });

  it("returns an empty string when no transcript is present", async () => {
    mockFetch(() => ({
      ok: true,
      json: async () => ({ results: { channels: [] } }),
    }));

    const out = await provider.transcribe(base);
    expect(out).toBe("");
  });

  it("authenticates with a Token header", async () => {
    const fn = mockFetch(() => ({
      ok: true,
      json: async () => ({
        results: { channels: [{ alternatives: [{ transcript: "x" }] }] },
      }),
    }));

    await provider.transcribe({ ...base, apiKey: "secret" });

    const [, init] = fn.mock.calls[0] as unknown as [string, RequestInit];
    expect((init.headers as Record<string, string>).Authorization).toBe(
      "Token secret",
    );
  });

  it("uses the requested model in the request URL", async () => {
    const fn = mockFetch(() => ({
      ok: true,
      json: async () => ({
        results: { channels: [{ alternatives: [{ transcript: "x" }] }] },
      }),
    }));

    await provider.transcribe({ ...base, model: "nova-2" });

    const [url] = fn.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toContain("model=nova-2");
  });

  it("throws with status detail on a non-OK response", async () => {
    mockFetch(() => ({
      ok: false,
      status: 500,
      text: async () => "server error",
    }));

    await expect(provider.transcribe(base)).rejects.toThrow(
      /Deepgram error 500/,
    );
  });
});
