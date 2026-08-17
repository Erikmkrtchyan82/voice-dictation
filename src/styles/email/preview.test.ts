import { describe, it, expect } from "vitest";
import { formatEmailPreview } from "./preview";

describe("formatEmailPreview", () => {
  it("includes the subject when present", () => {
    expect(formatEmailPreview("Hello", "Body text")).toBe(
      "Subject: Hello\n\nBody text",
    );
  });

  it("returns only the body when there is no subject", () => {
    expect(formatEmailPreview("", "Body text")).toBe("Body text");
  });
});
