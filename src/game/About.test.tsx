import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { About, UNDAUNTED_URL } from "./About";

describe("about", () => {
  const html = renderToStaticMarkup(<About />);
  const text = html.replace(/<[^>]+>/g, "").replace(/&#x27;/g, "'");

  it("links to Undaunted: Normandy on BoardGameGeek, in a new tab", () => {
    expect(UNDAUNTED_URL).toBe("https://boardgamegeek.com/boardgame/268864/undaunted-normandy");
    expect(html).toContain(`href="${UNDAUNTED_URL}"`);
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');
  });

  it("says it is a fan's game, not affiliated with Osprey Games or the Tolkien Estate", () => {
    expect(text).toContain("not affiliated with, endorsed or sponsored by Osprey Games or the Tolkien Estate");
    expect(text).toContain("purely by a fan of Undaunted and of The Lord of the Rings");
  });

  it("says the maker owns every Undaunted game, and asks players to buy them", () => {
    expect(text).toContain("I own every Undaunted game, and you should buy them too");
  });
});
