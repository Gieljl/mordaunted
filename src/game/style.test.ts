// How the game looks, as the owner decided it ("How the game looks" in CLAUDE.md), as far as a test can see it:
// - no emoji on the screen, and every sign on a button from the one set (Sign.tsx, ActIcon.tsx, Glyph.tsx);
// - the letters of a title only on titles, names and the main button, and digits that change keep their place;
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

// ---------------------------------------------------------------- the signs are one set

/** Drawings that are no sign on a button: the map, a card, a chart and the figures of an explanation. */
const FIGURES = [
  "./AddToHome.tsx", // the phone that shows the steps
  "./BigHex.tsx", // a hex with its units, large
  "./CardPicture.tsx",
  "./Coach.tsx", // the pieces beside a step of the tutorial
  "./Die.tsx", // a die, as it rolls and as it lies
  "./HitFx.tsx", // the streak from a die to the unit it hits, and the card that is lost
  "./InBrief.tsx",
  "./MapView.tsx",
  "./Rulebook.tsx", // the pieces and figures of the rules
  "./Spotlight.tsx",
  "./TableMap.tsx",
  "./table3d.ts", // the print on the pieces of the 3D table
  "../home/Home.tsx", // the emblem on a way into the game
  "../stats/StatsPage.tsx", // the chart
];

it("draws every sign in Sign.tsx, ActIcon.tsx or Glyph.tsx", () => {
  const drawn = Object.keys(code).filter((file) => withoutComments(code[file]).includes("<svg"));
  expect(drawn.sort()).toEqual([...FIGURES, "./Sign.tsx", "./ActIcon.tsx", "./Glyph.tsx"].sort());
  // Nor in a style file: there a sign would keep a size and a weight of its own.
  const inStyle = Object.entries(styles).flatMap(([file, text]) => (withoutComments(text).includes("data:image") ? [file] : []));
  expect(inStyle).toEqual([]);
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
const DRAWINGS = ["AttackFx.tsx", "BannerFx.tsx", "CardPicture.tsx", "Glyph.tsx", "MapView.tsx", "ReturnFx.tsx", "TableMap.tsx", "attackAnim.ts", "emblemParts.tsx", "emblems.tsx", "engine/data.ts", "lostCard.ts", "table3d.ts"];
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
    /** "0 0 0 2px --ink" or "inset 0 -3px --bark": without a blur it is a line. */
    const line = (v: string) => /^(inset )?-?\d+(px)? -?\d+(px)?( 0( -?[\d.]+px)?)? (--|color-mix)/.test(v);
    /** The shadows of a value, each name without its var(). */
    const layers = (value: string) => value.replace(/var\((--[\w-]+)\)/g, "$1").split(/,\s*(?![^(]*\))/);
    expect(wrong(/^box-shadow$/, ({ value }) => value !== "none" && !layers(value).every((v) => /^--(lies|lifted|gold-light)$/.test(v) || line(v)))).toEqual([]);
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

/** Every place in the style files where `what` is found, with the selector of its rule. */
const rulesWith = (what: RegExp) =>
  Object.entries(styles).flatMap(([file, text]) => {
    const bare = withoutComments(text);
    return [...bare.matchAll(what)].map((m) => {
      const rule = bare.slice(0, bare.lastIndexOf("{", m.index));
      return { at: `${file}:${lineAt(bare, m.index)}`, found: m[0], selector: rule.slice(Math.max(...["{", "}", ";"].map((c) => rule.lastIndexOf(c))) + 1).trim().replace(/\s+/g, " ") };
    });
  });

describe("each kind of letters has its own part", () => {
  // Almendra (--display) is for what has a name on a printed game: the title of a page, a popup or a message, the name
  // of a battlefield, a card, a unit, an action or a player, and the main button. All else is in Brygada (--book).
  const TITLED = [
    // the main button
    /\.md-primary$/, /\.ah-install$/, /\.nv-restart$/, /\.st-btn$/, /\.hm-btn$/,
    // titles
    /\bh[1-4]$/, /-title$/, /-head$/, /^\.md-round-banner b$/, /^\.tt-said > b$/, /^\.md-prompt p$/, /^\.md-strip b$/, /^\.md-round b$/, /^\.md-control-steps b$/, /^\.hn-(label|continue) b$/, /^\.md-news figcaption b$/, /^\.md-open > header > div > b$/, /^\.md-inspect > b$/,
    // names
    /-name( b)?$/, /-who( b)?$/, /-act$/, /-acts dt$/, /^\.md-tok-band$/, /^\.md-field-tile b$/,
    // the letter sizes on the style sheet
    /^\.trial-text b$/,
  ];

  it("the letters of a title are on titles, names and the main button", () => {
    const other = rulesWith(/var\(--display\)/g).flatMap(({ at, selector }) => selector.split(", ").filter((s) => !TITLED.some((t) => t.test(s))).map((s) => `${at} ${s}`));
    expect(other).toEqual([]);
  });

  it("there is no third kind", () => {
    // The letter of a company and the numbers on the map are print on a piece: too small for a letter with serifs.
    const PRINT = /^\.md-(co|route-number|tok-letter|lost-squad)$/;
    const other = rulesWith(/(?<![\w-])font(?:-family)?:\s*[^;}]+/g).filter(({ found, selector }) => /serif|system-ui|mono|"/.test(found) && selector !== "@font-face" && !PRINT.test(selector));
    expect(other.map(({ at, found }) => `${at} ${found}`)).toEqual([]);
  });

  it("digits that change under your eyes all have one width", () => {
    // On the rule itself: `font:` puts it back to how the letters came.
    const fixed = rulesWith(/font-variant-numeric: lining-nums tabular-nums/g).map(({ selector }) => selector);
    for (const place of [".md-score-count", ".md-goal", ".md-step-round b", ".md-root .sb-words", ".st-looking .sb-short", ".md-cardpile b", ".md-reserve-n", ".be-score"]) expect(fixed).toContain(place);
  });
});

describe("a colour means one thing", () => {
  // Red is the Shadow, an attack, a hit, or what cannot be undone. A heading is in ink, and what is chosen has a brown line.
  const REDS: Record<string, RegExp | null> = {
    "--danger": /\.md-danger/,
    "--danger-ink": /danger/,
    "--hit": /\.md-blast-own/,
    "--hit-ink": /-hit|\.tt-own|\.md-fig-arrow/,
    "--mark-attack": /attack/,
    "--mark-attack-chosen": /attack/,
    "--mark-attack-tint": /attack/,
    // The Shadow's own: a side's colour comes from the game (theme.ts, engine/data.ts), never from a style file.
    "--shadow": null,
    "--side-ink-1": null,
    // A die is print, as a card is: the one that hits is the same red in both themes, and so is the streak from it to the unit.
    "--print-red": /\.md-(die-hit|streak)/,
  };

  it("red is only where it says something", () => {
    const found = Object.entries(styles).flatMap(([file, text]) => {
      const bare = withoutComments(text);
      return [...bare.matchAll(/var\((--[\w-]+)\)/g)]
        .filter((m) => m[1] in REDS)
        .filter((m) => {
          const rule = bare.slice(0, bare.lastIndexOf("{", m.index));
          return !REDS[m[1]]?.test(rule.slice(Math.max(...["{", "}", ";"].map((c) => rule.lastIndexOf(c))) + 1));
        })
        .map((m) => `${file}:${lineAt(bare, m.index)} ${m[1]}`);
    });
    expect(found).toEqual([]);
  });

  it("there is no red for everything", () => {
    // Until December 2026 --rubric was the colour of headings, of what is chosen and of the Shadow at once.
    expect(Object.entries({ ...styles, ...code, tokens }).filter(([, text]) => withoutComments(text).includes("--rubric")).map(([file]) => file)).toEqual([]);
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
    // The colours of the two sides are for the drawings; the style sheet shows them.
    expect([...names].filter((n) => !used.has(n))).toEqual(["--alliance", "--shadow"]);
    // A name of tokens.css means one thing: no other file gives it another value.
    expect(all.filter((d) => names.has(d.property)).map((d) => `${d.at} ${d.property}`)).toEqual([]);
  });

  // ---- letters can be read

  type Rgb = [number, number, number];
  type Theme = "light" | "dark" | "card in the dark";
  const rules = [...withoutComments(tokens).matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, selector, body]) => ({
    selector,
    values: new Map([...body.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()] as const)),
  }));
  /** What a name stands for on the page in a theme; a printed card keeps the light one's. */
  const valueIn = (theme: Theme, name: string): string => {
    const has = rules.filter((r) => r.values.has(name));
    const dark = has.find((r) => r.selector.includes("dark"));
    const card = has.find((r) => r.selector.includes(".md-card"));
    const rule = theme === "light" || (theme === "card in the dark" && card) ? has.find((r) => r !== dark) : (dark ?? has[0]);
    return rule!.values.get(name)!;
  };
  /** The colour of a value, over what lies under it. */
  const colourOf = (theme: Theme, value: string, under: Rgb): Rgb => {
    const over = (top: Rgb, part: number, below: Rgb) => top.map((c, i) => c * part + below[i] * (1 - part)) as Rgb;
    const name = /^var\((--[\w-]+)\)$/.exec(value);
    if (name) return colourOf(theme, valueIn(theme, name[1]), under);
    const mix = /^color-mix\(in srgb, (.+) (\d+)%, (.+)\)$/.exec(value);
    if (mix) return over(colourOf(theme, mix[1], under), Number(mix[2]) / 100, mix[3] === "transparent" ? under : colourOf(theme, mix[3], under));
    const hex = /^#([\da-f]{6})$/i.exec(value);
    if (!hex) throw new Error(`No plain colour: ${value}`);
    return [0, 2, 4].map((i) => parseInt(hex[1].slice(i, i + 2), 16)) as Rgb;
  };
  const contrast = (a: Rgb, b: Rgb): number => {
    const light = (c: Rgb) => c.map((v) => v / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
    const [low, high] = [light(a), light(b)].sort((x, y) => x - y);
    return (high + 0.05) / (low + 0.05);
  };
  /** The letters, each on every ground it can stand on: a ground, or a plate on it. */
  const LETTERS = ["--ink", "--ink-soft", "--faded", "--bark", "--danger-ink", "--hit-ink", "--side-ink-0", "--side-ink-1"];
  const GROUNDS = ["--vellum", "--cream", "--paper", "--prompt", "--pop", "--slip", "--on-map", "--card"];
  const PLATES: [letters: string, plates: string[], grounds?: string[]][] = [
    ["--ink", ["--plate-btn", "--plate-btn-hover", "--row-on", "--chosen", "--lift", "--plate-hex", "--plate-cover", "--tan", "--card-command"]],
    // Such a button is in a popup, a panel or the page, never in a message or on the map.
    ["--danger-ink", ["--plate-btn", "--row-on"], ["--vellum", "--paper", "--pop"]],
    ["--bark", ["--row-on", "--chosen", "--lift"]],
    ["--cream", ["--bark", "--bark-hover"]],
    ["--print", ["--print-red", "--danger", "--grey", "--shadow", "--news-new", "--news-improved", "--news-changed", "--news-fixed"]],
  ];
  const cardNames = rules.filter((r) => r.selector.includes(".md-card")).flatMap((r) => [...r.values.keys()]);

  it.each<Theme>(["light", "dark", "card in the dark"])("letters have a contrast of at least 4.5 to 1: %s", (theme) => {
    const onCard = theme === "card in the dark";
    const at = (name: string, under: Rgb) => colourOf(theme, `var(${name})`, under);
    const low: string[] = [];
    const check = (letters: string, ground: string, plate?: string) => {
      const under = at(ground, [0, 0, 0]);
      const on = plate ? at(plate, under) : under;
      const c = contrast(at(letters, on), on);
      if (c < 4.5) low.push(`${letters} on ${plate ?? ground}${plate ? ` on ${ground}` : ""}: ${c.toFixed(2)}`);
    };
    // On a card there are only the names it has values for: what else is used there takes the page's.
    for (const ground of onCard ? ["--card", "--card-command"] : GROUNDS) {
      for (const letters of LETTERS) if (!onCard || cardNames.includes(letters)) check(letters, ground);
      for (const [letters, plates, grounds = [ground]] of PLATES)
        for (const plate of plates) if (grounds.includes(ground) && (!onCard || cardNames.includes(plate))) check(letters, ground, plate);
    }
    expect([...new Set(low)]).toEqual([]);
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
