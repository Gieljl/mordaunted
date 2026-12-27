// How the game looks, as the owner decided it ("How the game looks" in CLAUDE.md), as far as a test can see it:
// - no emoji on the screen;
// - every colour, size, corner, shadow, duration and layer comes from src/style/tokens.css.
import { SIDES } from "./engine/data";
import tokens from "../style/tokens.css?raw";
import manifest from "../../public/manifest.webmanifest?raw";

const pages = import.meta.glob<string>(["../../index.html", "../../play/index.html", "../../stats/index.html"], { eager: true, query: "?raw", import: "default" });
const code = import.meta.glob<string>(["../**/*.{ts,tsx}", "!../**/*.test.{ts,tsx}", "!../**/fixtures/**"], { eager: true, query: "?raw", import: "default" });
const styles = import.meta.glob<string>(["../**/*.css", "../../trial/*.css", "!../style/tokens.css"], { eager: true, query: "?raw", import: "default" });

const withoutComments = (text: string) => text.replace(/\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->|(?<![:"'`])\/\/.*$/gm, (c) => c.replace(/[^\n]/g, " "));
const lineAt = (text: string, index: number) => text.slice(0, index).split("\n").length;

// ---------------------------------------------------------------- no emoji

// So no character that a phone may draw as one either (a sword, a gear, an arrow). Signs on buttons are drawn:
// Sign.tsx, ActIcon.tsx, Glyph.tsx.

/** Release notes stay as they were written, this sign included. */
const HISTORY: Record<string, string> = { "./news.ts": "⚔" };

it("has no emoji on the screen", () => {
  const files = { ...code, ...styles, ...pages, "../style/tokens.css": tokens };
  expect(Object.keys(files).length).toBeGreaterThan(80);
  const found = Object.entries(files).flatMap(([file, text]) =>
    withoutComments(text)
      .split("\n")
      .flatMap((line, i) => (line.match(/\p{Extended_Pictographic}/gu) ?? []).filter((c) => c !== HISTORY[file]).map((c) => `${file}:${i + 1} ${c}`)),
  );
  expect(found).toEqual([]);
});

// ---------------------------------------------------------------- one source for the style

interface Declaration {
  /** Where it is: file:line. */
  at: string;
  property: string;
  value: string;
  /** What the comment behind it says is its own, and why: "own size: ..." or "own time: ...". */
  own: "size" | "time" | undefined;
}
/** Every property: value of a style file. */
function declarations(file: string, text: string): Declaration[] {
  const bare = withoutComments(text);
  return [...bare.matchAll(/([\w-]+)\s*:\s*([^;{}]+)[;}]/g)].map((m) => {
    const end = m.index + m[0].length;
    const comment = text.slice(end, (text.indexOf("\n", end) + 1 || text.length + 1) - 1);
    return { at: `${file}:${lineAt(bare, m.index)}`, property: m[1], value: m[2].trim().replace(/\s+/g, " "), own: /\/\* own (size|time): \S/.exec(comment)?.[1] as Declaration["own"] };
  });
}
const all = Object.entries(styles).flatMap(([file, text]) => declarations(file, text));
/** The declarations of these properties whose value `bad` turns down, as file:line property: value. */
const wrong = (property: RegExp, bad: (d: Declaration) => boolean) => all.filter((d) => property.test(d.property) && bad(d)).map((d) => `${d.at} ${d.property}: ${d.value}`);

/** Pictures with colours of their own: the map and its pieces, the attacks on it, the 3D table and the drawing on a card. */
const DRAWINGS = ["AttackFx.tsx", "CardPicture.tsx", "Glyph.tsx", "MapView.tsx", "ReturnFx.tsx", "TableMap.tsx", "attackAnim.ts", "emblems.tsx", "engine/data.ts", "lostCard.ts", "table3d.ts"];
const COLOUR = /(?<![\w&/])#(?:[\da-f]{8}|[\da-f]{6}|[\da-f]{3,4})\b(?!-)|\b(?:rgb|hsl|hwb|lab|lch|oklab|oklch)a?\(/gi;

describe("the style comes from src/style/tokens.css", () => {
  it("reads the style files", () => {
    expect(Object.keys(styles).length).toBeGreaterThan(35);
    expect(all.length).toBeGreaterThan(2000);
  });

  it("no other file has a colour of its own", () => {
    const files = { ...styles, ...Object.fromEntries(Object.entries(code).filter(([file]) => !DRAWINGS.some((d) => file === `./${d}`))) };
    const found = Object.entries(files).flatMap(([file, text]) => {
      const bare = withoutComments(text);
      return [...bare.matchAll(COLOUR)].map((m) => `${file}:${lineAt(bare, m.index)} ${m[0]}`);
    });
    expect(found).toEqual([]);
    expect(wrong(/color|background|border|outline|fill|stroke|shadow/, ({ value }) => /(?:^|[\s,])(?:white|black|red|green|blue|gray|grey|brown|gold|orange|yellow)\b/.test(value.replace(/color-mix\(.*\)/, "")))).toEqual([]);
  });

  it("every letter size is a step of the scale", () => {
    // The print on a playing card grows with the card (cqw); a drawing has the size of its own units.
    expect(wrong(/^font(-size)?$/, ({ value, own }) => own !== "size" && !/var\(--text-|cqw/.test(value) && /\d(px|r?em|vw|%|pt)/.test(value))).toEqual([]);
  });

  it("every corner is one of the four", () => {
    expect(wrong(/radius$/, ({ value, own }) => own !== "size" && !/cqw/.test(value) && !value.split(/[\s/]+/).every((v) => /^(0|inherit|var\(--corner-\w+\))$/.test(v)))).toEqual([]);
  });

  it("every shadow is one of the two, or a line around something", () => {
    /** "0 0 0 2px --ink" or "inset 0 -3px --rubric": without a blur it is a line. */
    const line = (v: string) => /^(inset )?-?\d+(px)? -?\d+(px)?( 0( -?[\d.]+px)?)? (--|color-mix)/.test(v);
    /** The shadows of a value, each name without its var(). */
    const layers = (value: string) => value.replace(/var\((--[\w-]+)\)/g, "$1").split(/,\s*(?![^(]*\))/);
    expect(wrong(/^box-shadow$/, ({ value }) => value !== "none" && !layers(value).every((v) => /^--(lies|lifted|table-edge|gold-light)$/.test(v) || line(v)))).toEqual([]);
    expect(wrong(/^(text-shadow|filter)$/, ({ value, own }) => own !== "size" && /\dpx/.test(value))).toEqual([]);
  });

  it("every movement takes one of the three times, or says why not", () => {
    expect(wrong(/^(transition|animation)/, ({ value, own }) => own !== "time" && /(^|[\s,(])\d*\.?\d+m?s\b/.test(value.replace(/(^|\s)0s\b/g, " ")))).toEqual([]);
  });

  it("every distance is a step of the scale", () => {
    // A pixel is a line, and the edge of a phone's screen (env) has its own size.
    expect(wrong(/^(margin|padding|gap|row-gap|column-gap)/, ({ value, own }) => own !== "size" && !value.includes("env(") && /\d(px|r?em)/.test(value.replace(/(?<![\d.])1px/g, "")))).toEqual([]);
  });

  it("every layer has a name", () => {
    expect(wrong(/^z-index$/, ({ value }) => !/^var\(--layer-\w+\)$/.test(value))).toEqual([]);
  });

  it("there are three widths of the screen, and two for a low one", () => {
    const widths = ["(max-width: 359px)", "(max-width: 719px)", "(min-width: 720px)", "(orientation: landscape) and (max-height: 520px)", "(max-height: 600px)", "(min-height: 600px)"];
    /** The bar beside the map on a computer (MordauntedGame.tsx): no style, but another screen. */
    const COMPUTER = "(min-width: 1100px) and (min-height: 600px)";
    const queries = [
      ...Object.entries({ ...styles, tokens }).flatMap(([file, text]) => [...withoutComments(text).matchAll(/@(?:media|container)([^{]+)\{/g)].map((m) => ({ file, query: m[1].trim() }))),
      ...Object.entries(code).flatMap(([file, text]) => [...withoutComments(text).matchAll(/"(\((?:min|max)-(?:width|height)[^"]*)"/g)].map((m) => ({ file, query: m[1] }))),
    ];
    expect(queries.length).toBeGreaterThan(20);
    const other = queries.filter(({ query }) => query !== COMPUTER && /width|height/.test(widths.reduce((q, w) => q.replaceAll(w, ""), query)));
    expect(other.map(({ file, query }) => `${file} ${query}`)).toEqual([]);
  });
});

describe("tokens.css itself", () => {
  const own = declarations("tokens.css", tokens).filter((d) => d.property.startsWith("--"));
  const names = new Set(own.map((d) => d.property));
  const light = (name: string): string => {
    const value = own.find((d) => d.property === name)!.value;
    return value.startsWith("var(") ? light(value.slice(4, -1)) : value;
  };

  it("has the scales of the plan", () => {
    const count = (start: string) => [...names].filter((n) => n.startsWith(start)).length;
    expect({ letters: count("--text-"), distances: count("--space-"), corners: count("--corner-") }).toEqual({ letters: 9, distances: 8, corners: 4 });
  });

  it("names a colour once", () => {
    const hexes = own.filter((d) => /^#[\da-f]+$/i.test(d.value)).map((d) => d.value.toLowerCase());
    expect(hexes.filter((h, i) => hexes.indexOf(h) !== i)).toEqual([]);
  });

  it("has every name that is used, and no name that is not", () => {
    const text = Object.values({ ...styles, ...code, tokens }).map(withoutComments).join("\n");
    const used = new Set([...text.matchAll(/var\((--[\w-]+)/g)].map((m) => m[1]));
    // `var(--side-ink-${side})`: every name that begins so.
    for (const start of [...used].filter((n) => n.endsWith("-"))) {
      used.delete(start);
      for (const n of names) if (n.startsWith(start)) used.add(n);
    }
    /** Set where they are used: the colour of a side, the place of a card. */
    const set = new Set([...text.matchAll(/["'\s{;[](--[\w-]+)["'\]]*\s*[:,]/g)].map((m) => m[1]));
    expect([...used].filter((n) => !set.has(n))).toEqual([]);
    // The blue of the Alliance is only in the drawings so far, but the two sides belong together.
    expect([...names].filter((n) => !used.has(n))).toEqual(["--alliance"]);
    // A name of tokens.css means one thing: no other file gives it another value.
    expect(all.filter((d) => names.has(d.property)).map((d) => `${d.at} ${d.property}`)).toEqual([]);
  });

  it("agrees with the colours that cannot read it", () => {
    expect(SIDES.map((s) => s.color)).toEqual([light("--alliance"), light("--shadow")]);
    // Before the first paint a page has no styles yet.
    const known = [light("--vellum"), light("--cream"), own.filter((d) => d.property === "--vellum")[1].value];
    for (const [file, text] of [...Object.entries(pages), ["manifest", manifest]]) {
      const found = withoutComments(text).match(COLOUR) ?? [];
      expect(found.length, file).toBeGreaterThan(0);
      expect(found.filter((c) => !known.includes(c)), file).toEqual([]);
    }
  });
});
