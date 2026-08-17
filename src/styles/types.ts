import type { StyleFields } from "../messaging/messages";

// Result of turning a provider's raw text into what the overlay inserts.
export type ImproveOutput = {
  /** Primary text to insert (email body, note text, etc.). */
  improved: string;
  /** Style-specific structured values, e.g. `{ subject: "..." }` for email. */
  fields?: StyleFields;
};
