import { brand } from "./brand";

/**
 * Colour tokens. This is the single source for the palette: the root layout
 * injects these as CSS variables, `globals.css` maps them to Tailwind colours,
 * and a unit test checks every text/background pair below for WCAG AA.
 */
export const palette = {
  /** Warm paper page background. */
  paper: "#F8F7F2",
  /** Slightly lifted surface for panels and inputs. */
  raised: "#FDFCFA",
  /** Recessed surface for wells, code and hover states. */
  sunken: "#F0EEE6",
  /** Primary text. */
  ink: "#20201E",
  /** Body text of secondary importance. */
  inkSoft: "#45443F",
  /** Metadata. Darkened from #77766F, which fails AA on the paper background. */
  muted: "#6B6A63",
  line: "#E2DFD6",
  lineStrong: "#CBC7BA",
  accent: brand.accent,
  accentStrong: brand.accentHover,
  accentWash: "#F5E6DC",
  good: "#2C6A3E",
  goodWash: "#E3EEDF",
  caution: "#7D5200",
  cautionWash: "#F4EAD0",
  bad: "#A1271F",
  badWash: "#F6E2DE",
  note: "#2C5884",
  noteWash: "#E2EBF4",
} as const;

export type PaletteName = keyof typeof palette;

const cssName = (name: string) => `--${name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)}`;

/** CSS custom properties for the root element. */
export function themeStyle(): Record<string, string> {
  return Object.fromEntries(Object.entries(palette).map(([name, value]) => [cssName(name), value]));
}

/** Text/background pairs used in the interface. Each must reach 4.5:1. */
export const TEXT_PAIRS: readonly [text: PaletteName | "#FFFFFF", background: PaletteName][] = [
  ["ink", "paper"],
  ["ink", "raised"],
  ["ink", "sunken"],
  ["inkSoft", "paper"],
  ["inkSoft", "sunken"],
  ["muted", "paper"],
  ["muted", "raised"],
  ["accent", "paper"],
  ["accent", "raised"],
  ["accentStrong", "accentWash"],
  ["#FFFFFF", "accent"],
  ["#FFFFFF", "accentStrong"],
  ["good", "paper"],
  ["good", "goodWash"],
  ["caution", "paper"],
  ["caution", "cautionWash"],
  ["bad", "paper"],
  ["bad", "badWash"],
  ["note", "paper"],
  ["note", "noteWash"],
  ["#FFFFFF", "ink"],
];

function channel(value: number): number {
  const scaled = value / 255;
  return scaled <= 0.03928 ? scaled / 12.92 : ((scaled + 0.055) / 1.055) ** 2.4;
}

export function relativeLuminance(hex: string): number {
  const clean = hex.replace("#", "");
  const [r, g, b] = [0, 2, 4].map((offset) => parseInt(clean.slice(offset, offset + 2), 16));
  return 0.2126 * channel(r!) + 0.7152 * channel(g!) + 0.0722 * channel(b!);
}

/** WCAG 2 contrast ratio between two hex colours. */
export function contrastRatio(a: string, b: string): number {
  const [light, dark] = [relativeLuminance(a), relativeLuminance(b)].sort((x, y) => y - x);
  return (light! + 0.05) / (dark! + 0.05);
}
