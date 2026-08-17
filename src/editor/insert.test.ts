import { describe, it, expect, beforeEach } from "vitest";
import { insertText, isEditable } from "./insert";

// Text insertion is the extension's final, user-visible step. These tests run
// under jsdom and cover the input/textarea splice paths (incl. the synthetic
// `input` event that controlled React components rely on) and the "no editable
// target" path that triggers the clipboard fallback.
//

beforeEach(() => {
  document.body.innerHTML = "";
});

describe("isEditable", () => {
  it("recognizes enabled inputs and textareas", () => {
    const input = document.createElement("input");
    const textarea = document.createElement("textarea");
    expect(isEditable(input)).toBe(true);
    expect(isEditable(textarea)).toBe(true);
  });

  it("rejects disabled or read-only fields and plain elements", () => {
    const disabled = document.createElement("input");
    disabled.disabled = true;
    const readonly = document.createElement("input");
    readonly.readOnly = true;
    expect(isEditable(disabled)).toBe(false);
    expect(isEditable(readonly)).toBe(false);
    expect(isEditable(document.createElement("div"))).toBe(false);
    expect(isEditable(null)).toBe(false);
  });
});

describe("insertText", () => {
  it("splices text at the caret of an input and fires an input event", () => {
    document.body.innerHTML = '<input id="i" />';
    const input = document.getElementById("i") as HTMLInputElement;
    input.value = "ac";
    input.focus();
    input.setSelectionRange(1, 1);

    let fired = false;
    input.addEventListener("input", () => {
      fired = true;
    });

    const ok = insertText("B", input);

    expect(ok).toBe(true);
    expect(input.value).toBe("aBc");
    expect(input.selectionStart).toBe(2);
    expect(fired).toBe(true);
  });

  it("replaces the current selection in a textarea", () => {
    document.body.innerHTML = '<textarea id="t"></textarea>';
    const textarea = document.getElementById("t") as HTMLTextAreaElement;
    textarea.value = "hello world";
    textarea.focus();
    textarea.setSelectionRange(0, 5); // select "hello"

    const ok = insertText("bye", textarea);

    expect(ok).toBe(true);
    expect(textarea.value).toBe("bye world");
  });

  it("returns false when the target is not editable (clipboard fallback path)", () => {
    document.body.innerHTML = '<div id="d">x</div>';
    const div = document.getElementById("d") as HTMLElement;

    expect(insertText("y", div)).toBe(false);
  });

  it("returns false when there is no target at all", () => {
    expect(insertText("y", null)).toBe(false);
  });
});
