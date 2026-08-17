import { describe, it, expect } from "vitest";
import type { Style } from "../settings/types";
import {
  DEFAULT_STYLES,
  getStyleDefinition,
  migrateStyle,
  migrateStyles,
  parseStyleOutput,
} from "./catalog";

function builtin(id: string): Style {
  const style = DEFAULT_STYLES.find((item) => item.id === id);
  if (!style) throw new Error(`missing built-in style ${id}`);
  return style;
}

describe("parseStyleOutput", () => {
  it("parses structured email output into fields", () => {
    const raw =
      '{"subject":"Project update","body":"Hi team,\\n\\nThanks for your help."}';
    expect(parseStyleOutput("email", raw)).toEqual({
      improved: "Hi team,\n\nThanks for your help.",
      fields: { subject: "Project update" },
    });
  });

  it("returns plain text for styles without a parser", () => {
    expect(parseStyleOutput("note", "Short memo.")).toEqual({
      improved: "Short memo.",
    });
  });

  it("returns plain text for unknown styles", () => {
    expect(parseStyleOutput("does-not-exist", "text")).toEqual({
      improved: "text",
    });
  });
});

describe("migrateStyle", () => {
  it("upgrades a stored built-in prompt that matches an old default", () => {
    const oldPrompt = getStyleDefinition("email")!.promptHistory![0];
    const stored: Style = { ...builtin("email"), systemPrompt: oldPrompt };

    expect(migrateStyle(stored).systemPrompt).toBe(
      builtin("email").systemPrompt,
    );
  });

  it("preserves a built-in style the user has customized", () => {
    const stored: Style = {
      ...builtin("email"),
      systemPrompt: "My own email prompt.",
    };

    expect(migrateStyle(stored).systemPrompt).toBe("My own email prompt.");
  });

  it("leaves user-created styles untouched", () => {
    const custom: Style = {
      id: "style-123",
      label: "Custom",
      description: "",
      systemPrompt: "Whatever the user typed.",
    };

    expect(migrateStyle(custom)).toEqual(custom);
  });

  it("leaves a built-in style already on the current default untouched", () => {
    const current = builtin("note");
    expect(migrateStyle({ ...current })).toEqual(current);
  });
});

describe("migrateStyles", () => {
  it("migrates each style independently", () => {
    const result = migrateStyles([
      {
        ...builtin("email"),
        systemPrompt: getStyleDefinition("email")!.promptHistory![1],
      },
      { id: "x", label: "X", description: "", systemPrompt: "custom" },
    ]);

    expect(result[0].systemPrompt).toBe(builtin("email").systemPrompt);
    expect(result[1].systemPrompt).toBe("custom");
  });
});
