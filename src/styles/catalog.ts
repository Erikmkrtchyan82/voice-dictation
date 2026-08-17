import type { Style } from "../settings/types";
import type { ImproveOutput } from "./types";
import { parseEmailOutput } from "./email/parse";

// Single source of truth for the built-in styles and their BACKGROUND-side
// behavior. Everything here is pure (no DOM), so it is safe in the service
// worker. The content-side presentation (preview + DOM insertion) lives in
// ./handlers, because the background worker has no DOM and the content script
// must bundle standalone.
//
// To add or change a built-in style, edit this one array:
//   - metadata + prompt: the base fields
//   - parseOutput:  turn the raw LLM reply into { improved, fields } (optional;
//                   omit for plain-text styles)
//   - promptHistory: previous default prompts, so stored copies the user never
//                    edited get upgraded automatically (see migrateStyle)
export type StyleDefinition = Style & {
  parseOutput?: (raw: string) => ImproveOutput;
  promptHistory?: string[];
};

export const STYLE_DEFINITIONS: StyleDefinition[] = [
  {
    id: "email",
    label: "Email",
    description: "Polite, clear, professional email text",
    systemPrompt:
      'You are an expert email writer. Rewrite the user text into a professional, polite, and concise email. Preserve the meaning and intent. Return only valid JSON with no markdown fences or commentary, using this exact shape: {"subject":"...","body":"..."}. The subject should be a short summary. The body should use blank lines between paragraphs.',
    parseOutput: (raw) => {
      const parsed = parseEmailOutput(raw);
      return {
        improved: parsed.body,
        fields: parsed.subject ? { subject: parsed.subject } : undefined,
      };
    },
    promptHistory: [
      "You are an expert email writer. Rewrite the user text into a professional, polite, and concise email message. Preserve the meaning and intent. Return only the rewritten email with no commentary.",
      "You are an expert email writer. Rewrite the user text into a professional, polite, and concise email message body. Do not include a subject line. Use blank lines between paragraphs. Preserve the meaning and intent. Return only the email body with no commentary.",
    ],
  },
  {
    id: "note",
    label: "Note",
    description: "Short, readable note or memo",
    systemPrompt:
      "You are an expert note taker. Rewrite the user text into a short, clear note or memo. Keep it direct and useful. Return only the rewritten note with no commentary.",
  },
  {
    id: "social",
    label: "Social",
    description: "Friendly social media style post",
    systemPrompt:
      "You are an expert social media writer. Rewrite the user text into a friendly, engaging social-media-style message. Keep it concise and natural. Return only the rewritten post with no commentary.",
  },
  {
    id: "plain",
    label: "Plain",
    description: "Simple clean-up with no extra formatting",
    systemPrompt:
      "You are an expert editor. Clean up the user text so it is clear, correctly punctuated, and easy to read, without changing the meaning or adding formatting. Return only the cleaned-up text with no commentary.",
  },
  {
    id: "natural",
    label: "Natural",
    description: "Makes speech read like polished human writing",
    systemPrompt:
      "You are an expert writer. Rewrite the user text so it reads like polished, natural human writing: fix grammar, remove filler words and speech disfluencies, and smooth the flow into well-formed sentences. Preserve the original meaning, tone, and intent, and do not add new ideas. Return only the rewritten text with no commentary.",
  },
  {
    id: "journal",
    label: "Journal",
    description: "Turns spoken thoughts into readable diary entries",
    systemPrompt:
      "You are an expert journaling assistant. Rewrite the user's spoken thoughts into a readable, reflective first-person diary entry. Organize the thoughts into coherent paragraphs, keep a personal and authentic voice, and preserve the meaning without inventing events. Return only the journal entry with no commentary.",
  },
  {
    id: "smart-notes",
    label: "Smart Notes",
    description: "Extracts key points, tasks, dates, names, etc.",
    systemPrompt:
      "You are an expert note taker. Read the user text and extract the important information into concise, structured notes. Use short markdown sections and bullet points, and include (only when present) key points, action items or tasks, dates and times, names of people, and any decisions. Do not invent details that are not in the text. Return only the structured notes with no commentary.",
  },
];

// Persisted style shape (metadata only) used to seed and repair settings.
export const DEFAULT_STYLES: Style[] = STYLE_DEFINITIONS.map(
  ({ id, label, description, systemPrompt }) => ({
    id,
    label,
    description,
    systemPrompt,
  }),
);

export function getStyleDefinition(id: string): StyleDefinition | undefined {
  return STYLE_DEFINITIONS.find((definition) => definition.id === id);
}

// Turn a provider's raw reply into the structured output the overlay inserts.
export function parseStyleOutput(styleId: string, raw: string): ImproveOutput {
  const definition = getStyleDefinition(styleId);
  return definition?.parseOutput?.(raw) ?? { improved: raw };
}

// Upgrade a stored built-in style to the current default prompt when the user
// never edited it (i.e. it still matches a previously shipped default). Styles
// the user created or customized are returned untouched.
export function migrateStyle(style: Style): Style {
  const definition = getStyleDefinition(style.id);
  if (!definition || style.systemPrompt === definition.systemPrompt) {
    return style;
  }
  if (definition.promptHistory?.includes(style.systemPrompt)) {
    return { ...style, systemPrompt: definition.systemPrompt };
  }
  return style;
}

export function migrateStyles(styles: Style[]): Style[] {
  return styles.map(migrateStyle);
}
