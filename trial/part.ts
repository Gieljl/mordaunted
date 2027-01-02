// The tests in the browser take six minutes on one computer, which keeps four pages busy at once and no more. So
// GitHub has several machines run them side by side, each with a part: `PART=2/5 yarn test:browser` runs the second of
// five. Without PART every test runs, as on the machine of whoever changes the game.
import { type TestFunction, describe as group, it as test } from "vitest";

const asked = process.env.PART || "1/1";
const [part, parts] = asked.split("/").map(Number);
// A part that no machine has would leave its tests out without anyone seeing it.
if (!/^\d+\/\d+$/.test(asked) || part < 1 || part > parts) throw new Error(`PART=${asked}: expected a part and how many there are, such as 2/5.`);

let tests = 0;
let mine = 0;
/** The tests of this part in the group that is being read. */
let dealt: [name: string, run: TestFunction][] | null = null;

/**
 * A test of this part. The tests are dealt out as cards are, one to each part in turn, in the order the file names
 * them: every test goes to one part, and the tests of one kind, which take about as long, are spread over all. A test
 * of another part is not there at all: it does not count as skipped, since another machine runs it.
 */
export function it(name: string, run: TestFunction) {
  if (tests++ % parts !== part - 1) return;
  mine++;
  if (dealt) dealt.push([name, run]);
  else test(name, run);
}

export const describe = {
  /** A group of tests that run at the same time. One without a test of this part is left out: a group must have a test. */
  concurrent(name: string, names: () => void) {
    dealt = [];
    names();
    const here = dealt;
    dealt = null;
    if (here.length) group.concurrent(name, () => here.forEach(([name, run]) => test(name, run)));
  },
};

/** What this run has of the tests: "part 2 of 5: 81 of the 402 tests". Nothing when it has them all. */
export const share = () => (parts > 1 ? `part ${part} of ${parts}: ${mine} of the ${tests} tests` : "");
