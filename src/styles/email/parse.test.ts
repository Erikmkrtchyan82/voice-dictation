import { describe, it, expect } from "vitest";
import { parseEmailOutput } from "./parse";

describe("parseEmailOutput", () => {
  it("parses JSON email output", () => {
    const input =
      '{"subject":"Project update","body":"Hi team,\\n\\nThanks for your help."}';
    expect(parseEmailOutput(input)).toEqual({
      subject: "Project update",
      body: "Hi team,\n\nThanks for your help.",
    });
  });

  it("parses JSON wrapped in a code block", () => {
    const input = '```json\n{"subject":"Follow up","body":"Dear Alex,"}\n```';
    expect(parseEmailOutput(input)).toEqual({
      subject: "Follow up",
      body: "Dear Alex,",
    });
  });

  it("parses a Subject:-line fallback", () => {
    const input =
      "Subject: Project update\n\nHi team,\n\nThanks for your help.";
    expect(parseEmailOutput(input)).toEqual({
      subject: "Project update",
      body: "Hi team,\n\nThanks for your help.",
    });
  });

  it("treats plain text as body-only output", () => {
    const input = "Hi Alex,\n\nJust checking in.";
    expect(parseEmailOutput(input)).toEqual({
      subject: "",
      body: input,
    });
  });
});
