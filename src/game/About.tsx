/**
 * About Mordaunted: where the game comes from, and that it is a fan's work,
 * not affiliated with the publisher of Undaunted or with the Tolkien Estate.
 * Shown in the game (start screen, menu, Settings) and on the homepage.
 */

import { inWorld } from "./world";

/** Undaunted: Normandy on BoardGameGeek. */
export const UNDAUNTED_URL = "https://boardgamegeek.com/boardgame/268864/undaunted-normandy";

export function About() {
  return (
    <div className="md-about">
      <p>
        Mordaunted is a fan game. Its rules are inspired by <i>Undaunted: Normandy</i>, the board game by Trevor Benjamin and David Thompson,
        published by Osprey Games. Its world is the Middle-earth of J.R.R. Tolkien's <i>The Lord of the Rings</i>
        {inWorld({ middleEarth: ".", roman: ", or the one you see now: the Batavian Revolt.", ww2: ", or the one you see now: the year 1944." })}
      </p>
      {inWorld({
        middleEarth: null,
        roman: (
          <p>
            In the years 69 and 70 the Batavi rose against Rome, on the Rhine and the Waal round what is now Nijmegen. Tacitus tells of it in his{" "}
            <i>Histories</i>. The battles here are made up, and so are the elephant and some of the places: the town was only called Noviomagus
            some thirty years later. The music begins with the Song of Seikilos, from a gravestone of the first or second century in what is now
            Turkey: the oldest song that is known whole, with its notes.
          </p>
        ),
        ww2: (
          <p>
            This theme goes back to where the rules come from: infantry platoons in the year 1944, with the words that players of such games
            know. The drawings, the texts, the battlefields and the music are made for Mordaunted. The places are real, the battles are made up.
          </p>
        ),
      })}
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
