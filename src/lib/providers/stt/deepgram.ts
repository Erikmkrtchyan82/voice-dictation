import type { SttProvider } from './types'

export const deepgramProvider: SttProvider = {
  id: 'deepgram',
  label: 'Deepgram',

  async transcribe({ audio, mimeType, apiKey }) {
    const response = await fetch(
      'https://api.deepgram.com/v1/listen?model=nova-2&smart_format=true&punctuate=true',
      {
        method: 'POST',
        headers: {
          Authorization: `Token ${apiKey}`,
          'Content-Type': mimeType || 'audio/webm',
        },
        // A fresh ArrayBuffer copy keeps TS happy (BodyInit) and avoids
        // SharedArrayBuffer typing issues.
        body: audio.slice().buffer,
      }
    )

    if (!response.ok) {
      const detail = await response.text().catch(() => '')
      throw new Error(`Deepgram error ${response.status}: ${detail.slice(0, 300)}`)
    }

    const data = await response.json()
    const transcript: string | undefined =
      data?.results?.channels?.[0]?.alternatives?.[0]?.transcript
    return (transcript ?? '').trim()
  },
}
