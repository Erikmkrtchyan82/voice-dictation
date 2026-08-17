// Email preview formatting. Runs in the CONTENT script (for the overlay result
// box). Kept separate from ./parse so background and content never share a
// runtime module — see the note in ./parse.

export function formatEmailPreview(subject: string, body: string): string {
  if (!subject) {
    return body;
  }
  return `Subject: ${subject}\n\n${body}`;
}
