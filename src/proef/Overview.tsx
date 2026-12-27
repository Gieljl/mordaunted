// De UX-analyse van de statusbalk en de vier voorstellen, op ware grootte in het echte spel gefotografeerd.
import * as React from "react";
import type { StatusLook } from "./statusLook";
import "./overview.css";

const IMG = "img/";
export const LOOKS: { id: Exclude<StatusLook, "nu">; name: string; text: string; plus: string; min: string }[] = [
  {
    id: "stempel",
    name: "Stempel",
    text: "Links een stempel zoals de acties op je nieuwe kaarten, in de kleur van wie aan zet is. Vol gekleurd: jij moet iets doen. Bleek met een zandloper: wachten. Kies je een actie, dan staat het stempel van die actie in de balk.",
    plus: "Je ziet zonder lezen of je aan zet bent, en de zin zegt altijd wie en wat.",
    min: "Tegen de computer is de balk tijdens de orders 15 px hoger dan nu.",
  },
  {
    id: "scorebord",
    name: "Scorebord",
    text: "Elke speler heeft een eigen helft, onder zijn eigen score. Wie aan zet is, is vol gekleurd. De ronde staat in het midden en het zegel ligt bij wie het initiatief heeft, zoals op tafel.",
    plus: "Alles van een speler staat bij elkaar, dus je hoeft niet te zoeken wat van wie is.",
    min: "Het drukst van kleur, en ook de balk met de punten verandert.",
  },
  {
    id: "spoor",
    name: "Rondespoor",
    text: "Een zin, met daaronder de hele ronde in de taal van de tijdlijn in History: eerst bieden, dan per kant een stip voor elke kaart. Het lichte bakje staat op nu.",
    plus: "Laat zien wat er nog komt, en legt nieuwe spelers uit hoe een ronde loopt.",
    min: "Het meest om te lezen en met 60 px de hoogste van de vier.",
  },
  {
    id: "hand",
    name: "Bij je hand",
    text: "De opdracht staat direct boven je kaarten, waar je duim is. Bovenin blijft alleen een lipje met de ronde over.",
    plus: "De meeste ruimte voor de kaart, en de opdracht staat bij wat je moet aantikken.",
    min: "Een geopende kaart schuift over de regel heen, en dan zie je de tijd en Undo even niet.",
  },
];
const MOMENTS: { id: string; name: string }[] = [
  { id: "wacht", name: "Wachten op bod" },
  { id: "bod", name: "Jouw bod" },
  { id: "orders", name: "Jouw orders" },
  { id: "actie", name: "Actie gekozen" },
  { id: "thoran", name: "Orders van Thoran" },
  { id: "tijd", name: "Bijna om tijd" },
];
/** Waar elk nummer staat (in procenten van de breedte), boven of onder de foto, en hoe ver de lijn de foto in gaat. */
const PARTS: { at: [x: number, from: "top" | "bottom", deep: number]; name: string; says: string; wrong: string; then: string }[] = [
  { at: [50, "top", 7], name: "Het zegel in het midden", says: "Wie het initiatief heeft. Het staat tussen de scores omdat het van hand kan wisselen.", wrong: "Het is het grootste gekleurde teken bovenin, dus je leest het als “die is aan zet”. Dat klopt alleen voor wie de ronde begint.", then: "Blijft. Wie aan zet is krijgt een eigen, duidelijker teken." },
  { at: [4, "bottom", 43], name: "R8", says: "Ronde 8. Vooraan, omdat bieden en orders stappen van die ronde zijn.", wrong: "Op smalle telefoons is “Round 8” afgekort tot een code.", then: "Voluit: Round 8, op een vaste plek." },
  { at: [16, "top", 62], name: "1 Bid", says: "Stap 1 van de ronde. Stap 2 heet “2 Orders”.", wrong: "Op een telefoon valt stap 2 weg. Dan leest het als “één bod”. Rood is ook de kleur van de Shadow én van de waarschuwing voor de laatste rondes.", then: "Weg. De zin zegt het al: Your bid, Thoran's orders." },
  { at: [25.5, "top", 62], name: "Waiting for Thoran's bid", says: "De opdracht van dit moment.", wrong: "Even groot of je nu iets moet doen of wacht. Alleen een streepje van 3 px verraadt dat jij aan zet bent. En dezelfde tegenstander heet soms Thoran en soms Shadow.", then: "Blijft de hoofdzaak, met een duidelijk verschil tussen doen en wachten, en altijd dezelfde naam." },
  { at: [28, "bottom", 8], name: "You, bid in", says: "Jij bent verbonden en je bod is binnen.", wrong: "Je eigen bolletje is bijna altijd groen. En je bod staat al op je kaart, met “Your bid” erop.", then: "Weg. Je ziet alleen nog iets als de verbinding wegvalt." },
  { at: [73, "bottom", 8], name: "Thoran, 21 h choosing…", says: "Thoran is offline (open bolletje) en heeft nog 21 uur om te kiezen.", wrong: "Het leest alsof Thoran al 21 uur aan het kiezen is.", then: "“21 h left”, en het bolletje altijd bij de tegenstander." },
];
const HEIGHTS: { name: string; px: number; add?: string }[] = [
  { name: "Tegen de computer, jouw orders", px: 35 },
  { name: "Online, orders van de ander", px: 66 },
  { name: "Online, wachten op een bod", px: 68 },
  { name: "Online, jouw bod", px: 94 },
  { name: "Online, jouw bod, Beginner view", px: 124 },
];
const NEW: { name: string; px: number }[] = [
  { name: "Stempel", px: 50 },
  { name: "Scorebord", px: 50 },
  { name: "Rondespoor", px: 60 },
  { name: "Bij je hand", px: 36 },
];
const Bars = ({ rows, own }: { rows: { name: string; px: number }[]; own?: boolean }) => (
  <ul className={own ? "ov-bars ov-new" : "ov-bars"}>
    {rows.map((r) => (
      <li key={r.name}><span>{r.name}</span><i style={{ width: `${(r.px / 124) * 100}%` }}><b>{r.px} px</b></i></li>
    ))}
  </ul>
);

/** Alleen de balk, uit de foto van het hele scherm; bij de hand ook het stuk boven de kaarten. */
const Crop = ({ look, moment, name }: { look: StatusLook; moment: string; name: string }) => {
  const src = `${IMG}${moment}-${look}.jpg`;
  const alt = `${LOOKS.find((l) => l.id === look)?.name ?? "Nu"}, ${name}`;
  return (
    <div className="ov-crop">
      <img src={src} alt={alt} style={{ aspectRatio: look === "hand" ? "375 / 84" : "375 / 156" }} />
      {look === "hand" && <img className="ov-low" src={src} alt="" />}
    </div>
  );
};

export function Overview({ play }: { play: (look: StatusLook) => void }) {
  const [moment, setMoment] = React.useState("wacht");
  const name = MOMENTS.find((m) => m.id === moment)!.name;
  return (
    <div className="ov md-root">
      <div className="ov-in">
        <header className="ov-head">
          <div>
          <h1>De statusbalk zegt alles even hard</h1>
          <p>Op jouw schermfoto staat vier keer dat je op Thoran wacht: in de opdracht, bij “You”, bij “Thoran” en op je kaart. Maar in één oogopslag zien wie er aan zet is, dat lukt niet.</p>
          <p><b>Mijn advies is Stempel:</b> één regel van vaste hoogte met wie er aan zet is, wat er moet gebeuren en hoeveel tijd er nog is. Hieronder staan de analyse en vier opties, die je allemaal kunt spelen.</p>
          <p className="ov-go"><button className="md-btn md-primary" onClick={() => play("stempel")}>Speel met Stempel</button><button className="md-btn" onClick={() => document.getElementById("opties")!.scrollIntoView({ behavior: "smooth" })}>Naar de opties</button></p>
          </div>
          <div className="ov-pair">
            <h3>Nu</h3>
            <Crop look="nu" moment="wacht" name="Wachten op bod" />
            <h3>Stempel</h3>
            <Crop look="stempel" moment="wacht" name="Wachten op bod" />
          </div>
        </header>

        <section>
          <h2>Wat er nu staat, en waarom daar</h2>
          <div className="ov-now">
            <img src={`${IMG}balk-nu.png`} alt="De statusbalk van nu, nagespeeld zoals op je schermfoto" />
            {PARTS.map((p, i) => <b key={p.name} className="ov-pin" style={{ left: `${p.at[0]}%`, [p.at[1]]: 0, "--deep": p.at[2] } as React.CSSProperties} data-from={p.at[1]} aria-hidden="true">{i + 1}</b>)}
          </div>
          <ol className="ov-parts">
            {PARTS.map((p, i) => (
              <li key={p.name}>
                <h3><b className="ov-pin" aria-hidden="true">{i + 1}</b>{p.name}</h3>
                <p>{p.says}</p>
                <p><strong>Onduidelijk:</strong> {p.wrong}</p>
                <p className="ov-then"><strong>In de opties:</strong> {p.then}</p>
              </li>
            ))}
          </ol>
          <p>De balk is zo gegroeid. De opdracht, de stap en de klokken stonden er vanaf het begin. Op 21 december kwam de ronde erbij en op 22 december kwamen de bolletjes. Er ging nooit iets weg.</p>
        </section>

        <section>
          <h2>De balk duwt de kaart heen en weer</h2>
          <p>Op jouw telefoon is hij één, twee of drie regels hoog. Zodra je bod binnen is, schuift de kaart 26 px omhoog. In de opties is de hoogte altijd gelijk.</p>
          <div className="ov-two">
            <div><h3>Nu</h3><Bars rows={HEIGHTS} /></div>
            <div><h3>In de opties, op elk moment</h3><Bars rows={NEW} own /></div>
          </div>
        </section>

        <section>
          <h2 id="opties">Vier opties</h2>
          <p>Ze beantwoorden dezelfde vragen in dezelfde volgorde: wie is er aan zet, wat moet er gebeuren, hoeveel tijd is er, welke ronde is het, en is de tegenstander er. Kies een moment om ze te vergelijken.</p>
          <div className="ov-tabs" role="group" aria-label="Moment">
            {MOMENTS.map((m) => <button key={m.id} aria-pressed={m.id === moment} onClick={() => setMoment(m.id)}>{m.name}</button>)}
          </div>
          <div className="ov-looks">
            <article>
              <Crop look="nu" moment={moment} name={name} />
              <div>
                <h3>Nu</h3>
                <p>Alles staat er in losse stukjes, met ongeveer dezelfde grootte.</p>
              </div>
            </article>
            {LOOKS.map((l) => (
              <article key={l.id}>
                <Crop look={l.id} moment={moment} name={name} />
                <div>
                  <h3>{l.name}{l.id === "stempel" && <small>advies</small>}</h3>
                  <p>{l.text}</p>
                  <p><strong>Voordeel:</strong> {l.plus}</p>
                  <p><strong>Nadeel:</strong> {l.min}</p>
                  <button className="md-btn md-primary" onClick={() => play(l.id)}>Speel met {l.name}</button>
                </div>
              </article>
            ))}
          </div>
          <h3 className="ov-full">Hetzelfde moment, het hele scherm</h3>
          <div className="ov-phones">
            {[{ id: "nu", name: "Nu" }, ...LOOKS].map((l) => (
              <figure key={l.id}>
                <figcaption>{l.name}</figcaption>
                <img src={`${IMG}${moment}-${l.id}.jpg`} alt={`${l.name}, ${name}`} width="750" height="1400" />
              </figure>
            ))}
          </div>
        </section>

        <section>
          <h2>Wat in elke optie verandert</h2>
          <ul className="ov-list">
            <li>De tegenstander heet overal hetzelfde: online de naam, anders de kant.</li>
            <li>Bijna om tijd krijgt een donker vlak in plaats van rood, want rood is de Shadow.</li>
            <li>De laatste ronde staat er in woorden: “Last round”.</li>
            <li>“Sending…” flitst niet meer voorbij na elke zet.</li>
            <li>Valt de verbinding weg, dan staat dat groot in de balk in plaats van klein bij je naam.</li>
          </ul>
          <h2>Past bij wat er nog openstaat</h2>
          <p>De opties zijn gebouwd bovenop de nieuwe speelkaarten met de iconen van Houtsnede origineel, en met de toasts waarin belangrijke momenten groter zijn. Die toasts heb je nog niet gekozen, dus zie ze hier als mijn voorstel. De donkere balk van History blijft zoals hij is.</p>
          <p>In het spel zelf is nog niets veranderd. Na je keuze loop ik ook de tutorial na, want die wijst een paar keer naar de balk.</p>
        </section>
      </div>
    </div>
  );
}
