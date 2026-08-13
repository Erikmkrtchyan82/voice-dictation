import type { Style } from './types'

export const DEFAULT_STYLES: Style[] = [
  {
    id: 'email',
    label: 'Email',
    description: 'Polite, clear, professional email text',
    systemPrompt:
      'You are an expert email writer. Rewrite the user text into a professional, polite, and concise email message. Preserve the meaning and intent. Return only the rewritten email with no commentary.',
  },
  {
    id: 'note',
    label: 'Note',
    description: 'Short, readable note or memo',
    systemPrompt:
      'You are an expert note taker. Rewrite the user text into a short, clear note or memo. Keep it direct and useful. Return only the rewritten note with no commentary.',
  },
  {
    id: 'social',
    label: 'Social',
    description: 'Friendly social media style post',
    systemPrompt:
      'You are an expert social media writer. Rewrite the user text into a friendly, engaging social-media-style message. Keep it concise and natural. Return only the rewritten post with no commentary.',
  },
  {
    id: 'plain',
    label: 'Plain',
    description: 'Simple clean-up with no extra formatting',
    systemPrompt:
      'You are an expert editor. Clean up the user text so it is clear, correctly punctuated, and easy to read, without changing the meaning or adding formatting. Return only the cleaned-up text with no commentary.',
  },
]
