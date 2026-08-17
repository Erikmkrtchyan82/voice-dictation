// Email output parsing. Runs in the BACKGROUND worker (on raw LLM text). Kept
// separate from ./preview so the content script and background never share a
// runtime module (which would force a shared ES chunk that a classic content
// script cannot load).

export type ParsedEmail = {
  subject: string;
  body: string;
};

/** Parse LLM email output (JSON preferred, Subject:-line fallback). */
export function parseEmailOutput(text: string): ParsedEmail {
  const trimmed = text.trim();

  const fromJson = tryParseEmailJson(trimmed);
  if (fromJson) {
    return fromJson;
  }

  const codeBlock = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (codeBlock) {
    const fromBlock = tryParseEmailJson(codeBlock[1].trim());
    if (fromBlock) {
      return fromBlock;
    }
  }

  const subjectMatch = trimmed.match(
    /^subject\s*(?:line)?\s*:\s*(.+?)(?:\r?\n\r?\n|\r?\n(?=[^\r\n])|$)/i,
  );
  if (subjectMatch) {
    return {
      subject: subjectMatch[1].trim(),
      body: trimmed.slice(subjectMatch[0].length).trim(),
    };
  }

  return { subject: "", body: trimmed };
}

function tryParseEmailJson(text: string): ParsedEmail | null {
  try {
    const parsed = JSON.parse(text) as { subject?: unknown; body?: unknown };
    if (typeof parsed.subject === "string" && typeof parsed.body === "string") {
      return { subject: parsed.subject.trim(), body: parsed.body.trim() };
    }
  } catch {
    return null;
  }
  return null;
}
