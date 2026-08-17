import { describe, it, expect } from "vitest";
import { base64ToBytes } from "./base64";

// The audio is round-tripped base64 -> bytes across the messaging boundary; a
// decoding bug here silently corrupts every transcription request.
describe("base64ToBytes", () => {
  it("decodes base64 back into the original bytes (incl. high byte values)", () => {
    const original = new Uint8Array([0, 1, 2, 65, 127, 200, 250, 255]);
    const encoded = btoa(String.fromCharCode(...original));

    expect(Array.from(base64ToBytes(encoded))).toEqual(Array.from(original));
  });

  it("returns an empty array for empty input", () => {
    expect(base64ToBytes("").length).toBe(0);
  });
});
