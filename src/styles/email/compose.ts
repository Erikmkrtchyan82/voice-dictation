// Email compose DOM targeting. Runs in the CONTENT script: locates the Gmail/
// Outlook subject + body fields and writes the parsed email into them. Depends
// on the generic DOM helpers in ../../editor/insert.
import { insertText, isEditable, setInputValue } from "../../editor/insert";

export type EmailComposeFields = {
  subject: HTMLInputElement | null;
  body: HTMLElement | null;
};

const SUBJECT_SELECTORS = [
  'input[name="subjectbox"]',
  'input[aria-label*="Subject" i]',
  'input[placeholder*="Subject" i]',
  'input[data-automation-id="subjectInput"]',
  "#subjectLine",
];

const BODY_SELECTORS = [
  '[role="textbox"][aria-label*="Message" i]',
  '[aria-label*="Message body" i]',
  'div[contenteditable="true"][g_editable="true"]',
  '[data-automation-id="bodyEditor"]',
  'textarea[aria-label*="Message" i]',
];

function isVisible(element: HTMLElement): boolean {
  return element.offsetParent !== null;
}

function fieldHints(element: Element): string {
  return [
    element.getAttribute("aria-label"),
    element.getAttribute("placeholder"),
    element.getAttribute("name"),
    element.getAttribute("id"),
    element.getAttribute("data-automation-id"),
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
}

function isSubjectInput(element: HTMLElement): element is HTMLInputElement {
  return (
    element instanceof HTMLInputElement &&
    isEditable(element) &&
    fieldHints(element).includes("subject") &&
    !fieldHints(element).includes("search")
  );
}

function isBodyField(element: HTMLElement): boolean {
  if (!isEditable(element)) {
    return false;
  }
  if (element instanceof HTMLInputElement) {
    return false;
  }
  const hints = fieldHints(element);
  if (hints.includes("subject")) {
    return false;
  }
  if (
    element instanceof HTMLTextAreaElement ||
    element.isContentEditable ||
    element.contentEditable === "true" ||
    element.getAttribute("contenteditable") === "true" ||
    element.getAttribute("contenteditable") === ""
  ) {
    return (
      hints.includes("message") ||
      hints.includes("body") ||
      hints.includes("compose") ||
      element.getAttribute("role") === "textbox"
    );
  }
  return false;
}

function queryVisibleSubject(): HTMLInputElement | null {
  for (const selector of SUBJECT_SELECTORS) {
    const element = document.querySelector<HTMLInputElement>(selector);
    if (element && isSubjectInput(element) && isVisible(element)) {
      return element;
    }
  }

  for (const input of document.querySelectorAll<HTMLInputElement>("input")) {
    if (isSubjectInput(input) && isVisible(input)) {
      return input;
    }
  }

  return null;
}

function queryVisibleBody(preferred?: HTMLElement | null): HTMLElement | null {
  if (preferred && isBodyField(preferred) && isVisible(preferred)) {
    return preferred;
  }

  for (const selector of BODY_SELECTORS) {
    const element = document.querySelector<HTMLElement>(selector);
    if (element && isBodyField(element) && isVisible(element)) {
      return element;
    }
  }

  for (const element of document.querySelectorAll<HTMLElement>(
    '[contenteditable="true"], [contenteditable=""], textarea',
  )) {
    if (isBodyField(element) && isVisible(element)) {
      return element;
    }
  }

  return null;
}

export function findEmailComposeFields(
  preferredBody?: HTMLElement | null,
): EmailComposeFields {
  const subject = queryVisibleSubject();
  let body = queryVisibleBody(preferredBody);

  if (
    subject &&
    !body &&
    preferredBody &&
    isBodyField(preferredBody) &&
    isVisible(preferredBody)
  ) {
    body = preferredBody;
  }

  return { subject, body };
}

export function insertEmailIntoCompose(
  subject: string,
  body: string,
  preferredBody?: HTMLElement | null,
  savedRange?: Range | null,
): boolean {
  const fields = findEmailComposeFields(preferredBody);
  if (!fields.subject || !fields.body) {
    return false;
  }

  let inserted = false;

  if (!fields.subject.value.trim() && subject.trim()) {
    setInputValue(fields.subject, subject.trim());
    inserted = true;
  }

  if (body.trim() && insertText(body, fields.body, savedRange)) {
    inserted = true;
  }

  return inserted;
}
