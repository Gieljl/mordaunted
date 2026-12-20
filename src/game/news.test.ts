// @vitest-environment jsdom
import { HISTORY_SHOWN, NEWS_TAG_NAME, RELEASES, Release, latestReleases, markNewsSeen, newsOnOpening, unseenReleases } from "./news";

const rel = (id: string): Release => ({ id, title: id, date: id, items: [] });
const list = ["2027-03-01", "2027-02-01", "2027-01-01", "2026-12-01", "2026-11-01"].map(rel);
const ids = (rs: Release[]) => rs.map((r) => r.id);

describe("what's new", () => {
  beforeEach(() => localStorage.clear());

  it("shows the releases newer than the last one seen, newest first", () => {
    expect(ids(unseenReleases("2027-01-01", true, list))).toEqual(["2027-03-01", "2027-02-01"]);
    expect(unseenReleases("2027-03-01", true, list)).toEqual([]);
  });

  it("shows at most three", () => {
    expect(ids(unseenReleases("2026-11-01", true, list))).toEqual(["2027-03-01", "2027-02-01", "2027-01-01"]);
  });

  it("shows nothing to a new player, and the latest to one from before there was news", () => {
    expect(unseenReleases(null, false, list)).toEqual([]);
    expect(ids(unseenReleases(null, true, list))).toEqual(["2027-03-01"]);
    expect(ids(unseenReleases("gone", true, list))).toEqual(["2027-03-01"]);
  });

  it("marks a new player's device up to date at once", () => {
    expect(newsOnOpening(false)).toEqual([]);
    localStorage.setItem("mordaunted:view", "advanced");
    expect(newsOnOpening(false)).toEqual([]);
  });

  it("shows a returning player the news once, unless the game opens for something else", () => {
    localStorage.setItem("mordaunted:tutorial-done", "1");
    expect(newsOnOpening(true)).toEqual([]);
    expect(ids(newsOnOpening(false))).toEqual([RELEASES[0].id]);
    markNewsSeen();
    expect(newsOnOpening(false)).toEqual([]);
  });

  it("gives every release a unique id, newest first", () => {
    const all = RELEASES.map((r) => r.id);
    expect(new Set(all).size).toBe(all.length);
    expect([...all].sort().reverse()).toEqual(all);
    for (const r of RELEASES) expect(r.items.length).toBeGreaterThan(0);
  });

  it("gives every line a tag with a name", () => {
    for (const r of RELEASES)
      for (const item of r.items) {
        expect(NEWS_TAG_NAME[item.tag]).toBeTruthy();
        expect(item.text.length).toBeGreaterThan(0);
      }
  });

  it("keeps a longer history to read again than a popup shows", () => {
    expect(latestReleases()).toEqual(RELEASES.slice(0, HISTORY_SHOWN));
    expect(HISTORY_SHOWN).toBeGreaterThan(3);
  });
});
