import type { SttProvider, SttTranscribeInput } from "../types";
import { SttPlugin } from "../registry";

@SttPlugin
export class DeepgramProvider implements SttProvider {
  id = "deepgram";
  label = "Deepgram";
  defaultModel = "nova-3";

  async transcribe({
    audio,
    mimeType,
    apiKey,
    model,
    signal,
  }: SttTranscribeInput): Promise<string> {
    const url = `https://api.deepgram.com/v1/listen?model=${encodeURIComponent(
      model || this.defaultModel,
    )}&punctuate=true`;

    const response = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Token ${apiKey}`,
        "Content-Type": mimeType || "audio/webm",
      },
      // A fresh ArrayBuffer copy keeps TS happy (BodyInit) and avoids
      // SharedArrayBuffer typing issues.
      body: audio.slice().buffer,
      signal,
    });

    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      throw new Error(
        `Deepgram error ${response.status}: ${detail.slice(0, 300)}`,
      );
    }

    const data = await response.json();
    const channel = data?.results?.channels?.[0];
    const transcript: string | undefined =
      channel?.alternatives?.[0]?.transcript;

    return (transcript ?? "").trim();
  }
}
