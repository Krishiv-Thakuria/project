import { describe, expect, test } from "vitest";
import { contrastRatio, palette, TEXT_PAIRS } from "@/config/theme";

describe("colour palette", () => {
  test.each(TEXT_PAIRS.map(([text, background]) => [text, background] as const))(
    "%s on %s meets WCAG AA for body text",
    (text, background) => {
      const foreground = text === "#FFFFFF" ? text : palette[text];
      expect(contrastRatio(foreground, palette[background])).toBeGreaterThanOrEqual(4.5);
    },
  );

  test("contrast ratio is symmetric and bounded", () => {
    expect(contrastRatio("#000000", "#FFFFFF")).toBeCloseTo(21, 1);
    expect(contrastRatio("#FFFFFF", "#000000")).toBeCloseTo(21, 1);
    expect(contrastRatio("#777777", "#777777")).toBeCloseTo(1, 5);
  });
});
