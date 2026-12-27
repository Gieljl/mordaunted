// The owner's rule: no emoji anywhere on the screen, and so no character that
// a phone may draw as one (a sword, a gear, an arrow). Signs on buttons are
// drawn: Sign.tsx, ActIcon.tsx, Glyph.tsx. See "How the game looks" in CLAUDE.md.
const files = import.meta.glob<string>(["../**/*.{ts,tsx,css}", "!../**/*.test.{ts,tsx}", "!../**/fixtures/**", "../../index.html", "../../play/index.html", "../../stats/index.html"], { eager: true, query: "?raw", import: "default" });

/** Release notes stay as they were written, this sign included. */
const HISTORY: Record<string, string> = { "./news.ts": "⚔" };

const withoutComments = (code: string) => code.replace(/\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->|(?<![:"'`])\/\/.*$/gm, (c) => c.replace(/[^\n]/g, " "));

it("has no emoji on the screen", () => {
  expect(Object.keys(files).length).toBeGreaterThan(80);
  const found = Object.entries(files).flatMap(([file, code]) =>
    withoutComments(code)
      .split("\n")
      .flatMap((line, i) => (line.match(/\p{Extended_Pictographic}/gu) ?? []).filter((c) => c !== HISTORY[file]).map((c) => `${file}:${i + 1} ${c}`)),
  );
  expect(found).toEqual([]);
});
