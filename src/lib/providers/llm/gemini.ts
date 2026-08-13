import type { LlmProvider } from './types'

export const geminiProvider: LlmProvider = {
  id: 'gemini',
  label: 'Google Gemini',
  defaultModel: 'gemini-2.0-flash',

  async improve({ text, systemPrompt, apiKey, model }) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      model
    )}:generateContent?key=${encodeURIComponent(apiKey)}`

    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: 'user', parts: [{ text }] }],
        generationConfig: { temperature: 0.7 },
      }),
    })

    if (!response.ok) {
      const detail = await response.text().catch(() => '')
      throw new Error(`Gemini error ${response.status}: ${detail.slice(0, 300)}`)
    }

    const data = await response.json()
    const parts: Array<{ text?: string }> | undefined =
      data?.candidates?.[0]?.content?.parts
    const reply = parts?.map((part) => part.text ?? '').join('').trim()
    if (!reply) {
      throw new Error('Gemini returned an empty response.')
    }
    return reply
  },
}
