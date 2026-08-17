// DOM text-insertion helpers used by the content script. Kept in its own module
// so the logic can be unit-tested under jsdom. Imported only by the content
// script, so the bundler inlines it into content.js. It touches DOM globals
// (HTMLInputElement, document) and therefore must never be imported by the
// background service worker, which has no DOM.

function isContentEditableElement(element: HTMLElement): boolean {
  return (
    element.isContentEditable ||
    element.contentEditable === "true" ||
    element.getAttribute("contenteditable") === "true" ||
    element.getAttribute("contenteditable") === ""
  );
}

export function isEditable(element: Element | null): boolean {
  if (!element) return false;
  if (
    element instanceof HTMLInputElement ||
    element instanceof HTMLTextAreaElement
  ) {
    return !element.disabled && !element.readOnly;
  }
  return element instanceof HTMLElement && isContentEditableElement(element);
}

// React (and other controlled components) track the input value through the
// native value setter, so assigning `element.value` directly is silently
// reverted. We call the prototype setter and then dispatch an `input` event so
// controlled inputs pick up the change. See React's ChangeEventPlugin.
const nativeInputValueSetter = Object.getOwnPropertyDescriptor(
  HTMLInputElement.prototype,
  "value",
)?.set;
const nativeTextareaValueSetter = Object.getOwnPropertyDescriptor(
  HTMLTextAreaElement.prototype,
  "value",
)?.set;

function setControlledValue(
  element: HTMLInputElement | HTMLTextAreaElement,
  value: string,
): void {
  const setter =
    element instanceof HTMLTextAreaElement
      ? nativeTextareaValueSetter
      : nativeInputValueSetter;
  if (setter) {
    setter.call(element, value);
  } else {
    element.value = value;
  }
}

export function setInputValue(
  element: HTMLInputElement | HTMLTextAreaElement,
  value: string,
): void {
  setControlledValue(element, value);
  element.dispatchEvent(
    new InputEvent("input", {
      bubbles: true,
      inputType: "insertText",
      data: value,
    }),
  );
}

function rangeIsInside(range: Range | null, element: HTMLElement): boolean {
  return !!range && element.contains(range.commonAncestorContainer);
}

function canUseInsertTextCommand(): boolean {
  return typeof document.execCommand === "function";
}

function tryExecInsertText(text: string): boolean {
  return (
    canUseInsertTextCommand() && document.execCommand("insertText", false, text)
  );
}

function dispatchContentEditableInput(
  element: HTMLElement,
  text: string,
): void {
  element.dispatchEvent(
    new InputEvent("input", {
      bubbles: true,
      inputType: "insertText",
      data: text,
    }),
  );
}

function insertPlainTextNode(
  range: Range,
  text: string,
  selection: Selection | null,
): void {
  range.deleteContents();
  const node = document.createTextNode(text);
  range.insertNode(node);
  range.setStartAfter(node);
  range.collapse(true);
  selection?.removeAllRanges();
  selection?.addRange(range);
}

/**
 * Inserts `text` at the caret of the given target (or the currently focused
 * element if it is editable). Returns false when there is no editable target,
 * so the caller can fall back to the clipboard.
 *
 * `savedRange` is the selection captured when dictation started, used to
 * restore the caret in a contentEditable element after the overlay stole focus.
 */
export function insertText(
  text: string,
  target: HTMLElement | null,
  savedRange?: Range | null,
): boolean {
  const element = isEditable(document.activeElement)
    ? (document.activeElement as HTMLElement)
    : target;

  if (!element || !isEditable(element)) {
    return false;
  }

  element.focus();

  if (
    element instanceof HTMLInputElement ||
    element instanceof HTMLTextAreaElement
  ) {
    const start = element.selectionStart ?? element.value.length;
    const end = element.selectionEnd ?? element.value.length;
    const next =
      element.value.slice(0, start) + text + element.value.slice(end);
    setControlledValue(element, next);
    const caret = start + text.length;
    element.setSelectionRange(caret, caret);
    element.dispatchEvent(
      new InputEvent("input", {
        bubbles: true,
        inputType: "insertText",
        data: text,
      }),
    );
    return true;
  }

  if (isContentEditableElement(element)) {
    const selection = window.getSelection();

    // Prefer the live selection if it is inside the target; otherwise restore
    // the range captured at record-start (focus() does not restore the caret).
    let range: Range | null = null;
    if (
      selection &&
      selection.rangeCount > 0 &&
      element.contains(selection.anchorNode)
    ) {
      range = selection.getRangeAt(0);
    } else if (rangeIsInside(savedRange ?? null, element)) {
      range = savedRange as Range;
      selection?.removeAllRanges();
      selection?.addRange(range);
    }

    if (range) {
      selection?.removeAllRanges();
      selection?.addRange(range);
      if (tryExecInsertText(text)) {
        dispatchContentEditableInput(element, text);
        return true;
      }
      insertPlainTextNode(range, text, selection);
    } else if (tryExecInsertText(text)) {
      dispatchContentEditableInput(element, text);
      return true;
    } else {
      // No usable caret: append rather than lose the text.
      element.textContent = (element.textContent ?? "") + text;
    }

    dispatchContentEditableInput(element, text);
    return true;
  }

  return false;
}
