import { describe, it, expect, beforeEach } from "vitest";
import { getStyleHandler } from "./handlers";

beforeEach(() => {
  document.body.innerHTML = "";
});

function markVisible(element: HTMLElement) {
  Object.defineProperty(element, "offsetParent", {
    configurable: true,
    value: document.body,
  });
}

describe("getStyleHandler", () => {
  it("uses the default handler for unknown styles", () => {
    document.body.innerHTML = '<textarea id="t"></textarea>';
    const textarea = document.getElementById("t") as HTMLTextAreaElement;
    textarea.focus();

    const handler = getStyleHandler("note");
    const output = { improved: "Short memo." };

    expect(handler.formatPreview(output)).toBe("Short memo.");
    const result = handler.insert(output, {
      target: textarea,
      savedRange: null,
    });
    expect(result.inserted).toBe(true);
    expect(textarea.value).toBe("Short memo.");
  });

  it("previews and inserts email subject + body into compose fields", () => {
    document.body.innerHTML = `
      <input name="subjectbox" aria-label="Subject" />
      <div role="textbox" aria-label="Message Body" contenteditable="true"></div>
    `;
    const subject = document.querySelector("input") as HTMLInputElement;
    const body = document.querySelector('[role="textbox"]') as HTMLElement;
    markVisible(subject);
    markVisible(body);
    body.focus();

    const handler = getStyleHandler("email");
    const output = {
      improved: "Hi team,\n\nThanks.",
      fields: { subject: "Project update" },
    };

    expect(handler.formatPreview(output)).toBe(
      "Subject: Project update\n\nHi team,\n\nThanks.",
    );
    const result = handler.insert(output, { target: body, savedRange: null });
    expect(result.inserted).toBe(true);
    expect(subject.value).toBe("Project update");
    expect(body.textContent).toContain("Hi team");
  });

  it("falls back to plain insertion when no compose fields exist", () => {
    document.body.innerHTML = '<textarea id="t"></textarea>';
    const textarea = document.getElementById("t") as HTMLTextAreaElement;
    textarea.focus();

    const handler = getStyleHandler("email");
    const output = { improved: "Body only.", fields: { subject: "Ignored" } };

    const result = handler.insert(output, {
      target: textarea,
      savedRange: null,
    });
    expect(result.inserted).toBe(true);
    expect(textarea.value).toBe("Body only.");
  });
});
