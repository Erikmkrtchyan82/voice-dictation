// Content-script-only registry mapping a style id to how its output is PREVIEWED
// and INSERTED into the page. This is the counterpart to ../styles/catalog: the
// catalog handles pure, background-safe processing (parsing/migration), while
// this file owns the DOM side. They stay separate because the background worker
// has no DOM and the content script must bundle standalone (no shared chunk).
//
// To give a style custom presentation, add an entry to STYLE_HANDLERS keyed by
// its id; everything else falls back to defaultHandler.
import { insertText } from "../editor/insert";
import { insertEmailIntoCompose } from "./email/compose";
import { formatEmailPreview } from "./email/preview";
import type { ImproveOutput } from "./types";

export type InsertContext = {
  target: HTMLElement | null;
  savedRange: Range | null;
};

export type InsertResult = {
  inserted: boolean;
  status?: string;
};

export type StyleHandler = {
  /** Text shown in the overlay's result box. */
  formatPreview(output: ImproveOutput): string;
  /** Insert into the page. Returns whether anything was inserted. */
  insert(output: ImproveOutput, ctx: InsertContext): InsertResult;
};

const INSERTED_STATUS = "Inserted into the focused field.";

const defaultHandler: StyleHandler = {
  formatPreview: (output) => output.improved,
  insert: (output, ctx) => ({
    inserted: insertText(output.improved, ctx.target, ctx.savedRange),
    status: INSERTED_STATUS,
  }),
};

const STYLE_HANDLERS: Record<string, StyleHandler> = {
  email: {
    formatPreview: (output) =>
      formatEmailPreview(output.fields?.subject ?? "", output.improved),
    insert: (output, ctx) => {
      const insertedIntoCompose = insertEmailIntoCompose(
        output.fields?.subject ?? "",
        output.improved,
        ctx.target,
        ctx.savedRange,
      );
      if (insertedIntoCompose) {
        return {
          inserted: true,
          status: "Inserted into the email compose fields.",
        };
      }
      return {
        inserted: insertText(output.improved, ctx.target, ctx.savedRange),
        status: INSERTED_STATUS,
      };
    },
  },
};

export function getStyleHandler(styleId: string): StyleHandler {
  return STYLE_HANDLERS[styleId] ?? defaultHandler;
}
