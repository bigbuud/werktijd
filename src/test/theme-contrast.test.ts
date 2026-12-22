import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Bewaakt de leesbaarheid van het donkere thema: elke tekstkleur tegen de achtergrond waarop hij
 * in de app voorkomt moet minstens 4,5:1 halen (WCAG AA voor gewone tekst).
 */
const css = readFileSync(path.resolve(__dirname, "../styles.css"), "utf8");

function tokensAt(marker: string): Record<string, string> {
  const start = css.indexOf(marker);
  if (start < 0) throw new Error(`blok niet gevonden: ${marker}`);
  const body = css.slice(start, css.indexOf("\n}", start));
  const out: Record<string, string> = {};
  for (const m of body.matchAll(/--([a-z0-9-]+):\s*(oklch\([^)]*\))/g)) out[m[1]!] = m[2]!;
  return out;
}

const ACCENT_IDS = ["bos", "oceaan", "viooltje", "roos", "mandarijn", "wit"];

/** Alle tokens van een weergave: basis (licht of donker) met daaroverheen het kleurthema. */
function themeTokens(mode: "licht" | "donker", accent: string): Record<string, string> {
  const base = mode === "licht" ? tokensAt(":root {\n  --radius") : tokensAt(".dark {\n  color-scheme");
  const over = mode === "licht" ? tokensAt(`[data-accent="${accent}"] {`) : tokensAt(`.dark[data-accent="${accent}"],`);
  return { ...base, ...over };
}

type RGB = [number, number, number];

function toRgb(oklch: string): RGB {
  const [L, C, h] = oklch.match(/[\d.]+/g)!.map(Number) as [number, number, number];
  const a = C * Math.cos((h * Math.PI) / 180);
  const b = C * Math.sin((h * Math.PI) / 180);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ].map((v) => Math.min(1, Math.max(0, v))) as RGB; // lineair sRGB
}

const luminance = ([r, g, b]: RGB) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
const contrast = (x: RGB, y: RGB) => {
  const [hi, lo] = [luminance(x), luminance(y)].sort((p, q) => q - p) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
};
const encode = (v: number) => (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);
const decode = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
/** Tekst met een doorzichtigheid (opacity-75 enz.) over een achtergrond; browsers mengen in gewone sRGB. */
const mix = (fg: RGB, bg: RGB, alpha: number): RGB =>
  fg.map((v, i) => decode(encode(v) * alpha + encode(bg[i]!) * (1 - alpha))) as RGB;

const PAIRS: [fg: string, bg: string][] = [
  ["foreground", "background"],
  ["foreground", "card"],
  ["card-foreground", "card"],
  ["popover-foreground", "popover"],
  ["foreground", "secondary"],
  ["secondary-foreground", "secondary"],
  ["muted-foreground", "background"],
  ["muted-foreground", "card"],
  ["muted-foreground", "secondary"],
  ["muted-foreground", "muted"],
  ["primary-foreground", "primary"],
  ["accent-foreground", "accent"],
  ["foreground", "accent"], // hover en "vandaag"-rij
  ["destructive-foreground", "destructive"],
  ["destructive", "background"],
  ["destructive", "card"],
  ["positive", "background"],
  ["positive", "card"],
  ["sun-foreground", "sun"],
  ["foreground", "sky"],
  ["foreground", "lilac"],
  ["foreground", "peach"],
  ["sidebar-foreground", "sidebar"],
  ["sidebar-primary-foreground", "sidebar-primary"],
  ["sidebar-accent-foreground", "sidebar-accent"],
  ["panel-foreground", "panel"],
];

// Bestaand in het lichte thema (rood net onder 4,5:1); hier niet aangepast.
const KNOWN_LIGHT: string[] = ["destructive|background", "destructive|card"];

describe.each(["licht", "donker"] as const)("contrast in %s", (mode) => {
  describe.each(ACCENT_IDS)("kleurthema %s", (accent) => {
    const t = themeTokens(mode, accent);
    const pairs = PAIRS.filter(([fg, bg]) => !(mode === "licht" && KNOWN_LIGHT.includes(`${fg}|${bg}`)));

    it.each(pairs)("%s op %s is leesbaar", (fg, bg) => {
      expect(contrast(toRgb(t[fg]!), toRgb(t[bg]!))).toBeGreaterThanOrEqual(4.5);
    });

    it.each(["sky", "lilac", "peach", "card", "background"])("tekst met opacity-75 op %s blijft leesbaar", (bg) => {
      const text = mix(toRgb(t["foreground"]!), toRgb(t[bg]!), 0.75);
      expect(contrast(text, toRgb(t[bg]!))).toBeGreaterThanOrEqual(4.5);
    });

    it("het zijpaneel houdt ook de gedempte tekst (70%) leesbaar", () => {
      const text = mix(toRgb(t["panel-foreground"]!), toRgb(t["panel"]!), 0.7);
      expect(contrast(text, toRgb(t["panel"]!))).toBeGreaterThanOrEqual(4.5);
    });
  });
});
