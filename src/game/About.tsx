/**
 * About Mordaunted: where the game comes from, and that it is a fan's work,
 * not affiliated with the publisher of Undaunted or with the Tolkien Estate.
 * Shown in the game (start screen, menu, Settings) and on the homepage.
 */
import * as React from "react";

/** Undaunted: Normandy on BoardGameGeek. */
export const UNDAUNTED_URL = "https://boardgamegeek.com/boardgame/268864/undaunted-normandy";

export function About() {
  return (
    <div className="md-about">
      <p>
        Mordaunted is a fan game. Its rules are inspired by <i>Undaunted: Normandy</i>, the board game by Trevor Benjamin and David Thompson,
        published by Osprey Games. Its world is the Middle-earth of J.R.R. Tolkien's <i>The Lord of the Rings</i>.
      </p>
      <p>
        Mordaunted is not affiliated with, endorsed or sponsored by Osprey Games or the Tolkien Estate. It is made purely by a fan of{" "}
        <i>Undaunted</i> and of <i>The Lord of the Rings</i>: free to play, with no accounts and no ads.
      </p>
      <p>
        I own every <i>Undaunted</i> game, and you should buy them too: Mordaunted is no stand-in for the real thing on your table. Start
        where it all began:{" "}
        <a href={UNDAUNTED_URL} target="_blank" rel="noopener noreferrer">
          Undaunted: Normandy on BoardGameGeek
        </a>
        .
      </p>
    </div>
  );
}
