import type { LlmImproveInput, LlmProvider } from "../types";
import { LlmPlugin } from "../registry";

@LlmPlugin
export class GeminiProvider implements LlmProvider {
  id = "gemini";
  label = "Google Gemini";
  defaultModel = "gemini-3.7-flash";

  async improve({
    text,
    systemPrompt,
    apiKey,
    model,
    signal,
  }: LlmImproveInput): Promise<string> {
    // The API key is sent in the `x-goog-api-key` header rather than the URL
    // query string so it does not leak into request logs / proxies.
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      model,
    )}:generateContent`;

    const response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: "user", parts: [{ text }] }],
        generationConfig: { temperature: 0.7 },
      }),
      signal,
    });

    if (!response.ok) {
      const detail = await response
        .json()
        .catch(() => ({ error: { message: "" } }));
      throw new Error(
        `Gemini error ${response.status}: ${detail.error.message.slice(0, 300)}`,
      );
    }

    const data = await response.json();
    const parts: Array<{ text?: string }> | undefined =
      data?.candidates?.[0]?.content?.parts;
    const reply = parts
      ?.map((part) => part.text ?? "")
      .join("")
      .trim();
    if (!reply) {
      throw new Error("Gemini returned an empty response.");
    }
    return reply;
  }
}
