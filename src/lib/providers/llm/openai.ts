import type { LlmProvider } from './types'

export const openAiProvider: LlmProvider = {
  id: 'openai',
  label: 'OpenAI',
  defaultModel: 'gpt-4o-mini',

  async improve({ text, systemPrompt, apiKey, model }) {
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0.7,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: text },
        ],
      }),
    })

    if (!response.ok) {
      const detail = await response.text().catch(() => '')
      throw new Error(`OpenAI error ${response.status}: ${detail.slice(0, 300)}`)
    }

    const data = await response.json()
    const reply: string | undefined = data?.choices?.[0]?.message?.content
    const trimmed = reply?.trim()
    if (!trimmed) {
      throw new Error('OpenAI returned an empty response.')
    }
    return trimmed
  },
}
