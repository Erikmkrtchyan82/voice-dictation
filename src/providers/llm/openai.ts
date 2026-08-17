import type { LlmImproveInput, LlmProvider } from "../types";
import { LlmPlugin } from "../registry";

@LlmPlugin
export class OpenAiProvider implements LlmProvider {
  id = "openai";
  label = "OpenAI";
  defaultModel = "gpt-4o-mini";

  async improve({
    text,
    systemPrompt,
    apiKey,
    model,
    signal,
  }: LlmImproveInput): Promise<string> {
    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0.7,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: text },
        ],
      }),
      signal,
    });

    if (!response.ok) {
      const detail = await response
        .json()
        .catch(() => ({ error: { message: "" } }));
      throw new Error(
        `OpenAI error ${response.status}: ${detail.error.message.slice(0, 300)}`,
      );
    }

    const data = await response.json();
    const reply: string | undefined = data?.choices?.[0]?.message?.content;
    const trimmed = reply?.trim();
    if (!trimmed) {
      throw new Error("OpenAI returned an empty response.");
    }
    return trimmed;
  }
}
