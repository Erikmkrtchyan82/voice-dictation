import { describe, it, expect, beforeEach } from "vitest";
import { findEmailComposeFields, insertEmailIntoCompose } from "./compose";

beforeEach(() => {
  document.body.innerHTML = "";
});

function markVisible(element: HTMLElement) {
  Object.defineProperty(element, "offsetParent", {
    configurable: true,
    value: document.body,
  });
}

describe("findEmailComposeFields", () => {
  it("finds Gmail-like subject and body fields", () => {
    document.body.innerHTML = `
      <input name="subjectbox" aria-label="Subject" />
      <div role="textbox" aria-label="Message Body" contenteditable="true"></div>
    `;
    const subject = document.querySelector("input") as HTMLInputElement;
    const body = document.querySelector('[role="textbox"]') as HTMLElement;
    markVisible(subject);
    markVisible(body);

    expect(findEmailComposeFields(body)).toEqual({
      subject,
      body,
    });
  });

  it("returns null subject outside email compose", () => {
    document.body.innerHTML = `<textarea id="note"></textarea>`;
    const note = document.getElementById("note") as HTMLTextAreaElement;
    markVisible(note);

    expect(findEmailComposeFields(note)).toEqual({
      subject: null,
      body: null,
    });
  });
});

describe("insertEmailIntoCompose", () => {
  it("fills an empty subject field and inserts the body", () => {
    document.body.innerHTML = `
      <input name="subjectbox" aria-label="Subject" />
      <div role="textbox" aria-label="Message Body" contenteditable="true"></div>
    `;
    const subject = document.querySelector("input") as HTMLInputElement;
    const body = document.querySelector('[role="textbox"]') as HTMLElement;
    markVisible(subject);
    markVisible(body);
    body.focus();

    const ok = insertEmailIntoCompose(
      "Project update",
      "Hi team,\n\nThanks for your help.",
      body,
    );

    expect(ok).toBe(true);
    expect(subject.value).toBe("Project update");
    expect(body.textContent).toContain("Hi team");
  });

  it("does not overwrite an existing subject", () => {
    document.body.innerHTML = `
      <input name="subjectbox" aria-label="Subject" value="Existing subject" />
      <div role="textbox" aria-label="Message Body" contenteditable="true"></div>
    `;
    const subject = document.querySelector("input") as HTMLInputElement;
    const body = document.querySelector('[role="textbox"]') as HTMLElement;
    markVisible(subject);
    markVisible(body);
    body.focus();

    const ok = insertEmailIntoCompose("New subject", "Body text", body);

    expect(ok).toBe(true);
    expect(subject.value).toBe("Existing subject");
    expect(body.textContent).toContain("Body text");
  });

  it("returns false when no email compose fields are present", () => {
    document.body.innerHTML = `<textarea id="note"></textarea>`;
    const note = document.getElementById("note") as HTMLTextAreaElement;
    markVisible(note);

    expect(insertEmailIntoCompose("Subject", "Body", note)).toBe(false);
  });
});
