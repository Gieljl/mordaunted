// Is there a newer version on the site than the one on screen? A phone keeps the app open in the background for days
// and shows it again as it was, so an update can pass a player by. The code files carry a hash of what is in them: when
// the page on the site names a file that this page does not have, the game has changed.

/** Look again this often while the app is on screen, and at most this often when the player comes back to it. */
export const LOOK_EVERY = 10 * 60_000;
export const LOOK_AGAIN = 60_000;
/** After "Later", this long without asking again (unless a yet newer version comes out). */
export const ASK_AGAIN = 60 * 60_000;

/** The code and style files a page names, as full addresses. */
export function codeFiles(doc: Document, base: string): string[] {
  const out = new Set<string>();
  for (const el of doc.querySelectorAll("script[src], link[href]")) {
    const url = new URL(el.getAttribute("src") ?? el.getAttribute("href") ?? "", base).href;
    if (/\/assets\/[^?#]+\.(js|css)$/.test(url)) out.add(url);
  }
  return [...out].sort();
}

/** Which newer version the site has, as a name to tell versions apart; null when there is none, or it cannot be told. */
export async function newerVersion(): Promise<string | null> {
  const here = codeFiles(document, location.href);
  // The development server has no such files.
  if (!here.length) return null;
  try {
    const url = new URL(location.pathname, location.origin);
    // Past every cache on the way.
    url.searchParams.set("look", String(Date.now()));
    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) return null;
    const there = codeFiles(new DOMParser().parseFromString(await res.text(), "text/html"), location.href);
    // Files loaded along the way are only here: what counts is a file there that is missing here.
    return there.some((f) => !here.includes(f)) ? there.join(" ") : null;
  } catch {
    return null; // offline
  }
}

/** Where a restart opens the game: the battle on screen, set by the game; null for the page as it was opened. */
let resume: { key: "continue" | "game"; value: string } | null = null;
export const resumeAt = (at: typeof resume) => {
  resume = at;
};

/** The address that loads this page fresh, past the cache, and goes on with the battle on screen. */
export function restartUrl(): string {
  const q = new URLSearchParams(location.search);
  if (resume) q.set(resume.key, resume.value);
  q.set("fresh", String(Date.now()));
  return `${location.pathname}?${q}${location.hash}`;
}
