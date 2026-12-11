import { describe, expect, test } from "bun:test";

import { matchDescription } from "../shared/match.ts";

describe("preset matcher", () => {
  test("accepts the flange phrase and close edits", () => {
    const phrases = [
      "40 mm flange with 6 bolt holes and 2 mm bevel",
      "  40mm flange with 6 bolt holes and 2mm bevel  ",
      "40 mm flang with 6 bolt holes and 2 mm bevel",
      "40 mm flange with six bolt holes and a 2 mm bevel",
    ];
    for (const phrase of phrases) {
      const matched = matchDescription(phrase);
      expect(matched.kind).toBe("preset");
      if (matched.kind === "preset") expect(matched.preset.id).toBe("flange");
    }
  });

  test("maps the other preset phrases", () => {
    expect(idOf("48 mm L-bracket with four mounting holes and a 1.5 mm bevel")).toBe("bracket");
    expect(idOf("24 mm brass spacer with a 12 mm bore")).toBe("spacer");
    expect(idOf("60 by 40 by 24 mm enclosure with a 3 mm bevel and 2 mm walls")).toBe("enclosure");
  });

  test("does not invent geometry for unknown text", () => {
    expect(matchDescription("a teapot on a windowsill").kind).toBe("unknown");
    expect(matchDescription("").kind).toBe("unknown");
  });

  test("refuses two preset nouns at once", () => {
    const matched = matchDescription("bracket and spacer");
    expect(matched.kind).toBe("ambiguous");
  });
});

function idOf(phrase: string): string | null {
  const matched = matchDescription(phrase);
  return matched.kind === "preset" ? matched.preset.id : null;
}
