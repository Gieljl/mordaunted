// The proof of the style "Uit de doos" (the owner's plan for the look, package 3): the real game with a stylesheet over
// it (proof.css), a switch for each choice the owner has to make. Nothing in src/ knows of it.
//
// ?proof=now        the game as it is        ?proof=box           the style as advised
// ?proof=bark,flat  only these choices       ?proof=box&at=forces&bar   opened at a screen, with the switches
//
// The words are Dutch: they are for the owner, not for players.
import type { Moment } from "../main";
import { signVariables } from "./prints";
import "./proof.css";

export const CHOICES = [
  { id: "bark", name: "Rood naar bruin", advised: true, screen: "settings", says: "Koppen worden inkt, gekozen wordt een volle bruine lijn. Rood blijft voor de Shadow, een treffer en wat niet terug kan." },
  { id: "knob", name: "Kaartknop bruin", advised: true, screen: "history", says: "Een kaartknop die aan staat: een bruin teken in een gevuld kader. Nu is het teken rood, dat koos je op 26 december." },
  { id: "warm", name: "Warm donker", advised: true, screen: "camp", dark: true, says: "Het donkere thema wordt dezelfde tafel bij kaarslicht: donkerbruin in plaats van nachtblauw." },
  { id: "flat", name: "Vlak karton", advised: true, screen: "camp", says: "Geen ruis en geen vignet. Alles heeft een van vier vormen: recht, 4 pixels, 9 pixels of rond." },
  { id: "letters", name: "Almendra voor namen", advised: true, screen: "camp", says: "Almendra voor titels, namen en de hoofdknop. Tabs, keuzes, rijen en gewone knoppen, nu ook Almendra, gaan naar Brygada. De cijfers van de score blijven Brygada: de 1 van Almendra leest als een I." },
  { id: "sheet", name: "Forces van onder", advised: true, screen: "forces", says: "Op de telefoon schuift Forces van onder in beeld, net als de chat en de aflegstapel. Nu komt het van links; op een liggende telefoon blijft dat zo." },
  { id: "signs", name: "Eigen tekens", advised: true, screen: "battle", says: "Regelboek, Settings, History en chat als houtsnede, met ernaast ook Forces, Timeline, Log en het kompas: anders staan er twee soorten door elkaar. Sluiten, terug, zoomen en het menu blijven lijnen." },
] as const;
export type Choice = (typeof CHOICES)[number]["id"];

export interface Screen {
  id: string;
  name: string;
  at: Moment;
  /** What to tap to get there (CSS selectors). */
  taps: string[];
}
const SETTINGS = '.md-setup [aria-label="Settings"]';
export const SCREENS: Screen[] = [
  { id: "camp", name: "Camp", at: "camp", taps: [] },
  { id: "battle", name: "Slag met een open kaart", at: "orders", taps: [".md-hand [data-card]"] },
  { id: "settings", name: "Settings", at: "camp", taps: [SETTINGS] },
  { id: "end", name: "Einde van een slag", at: "end", taps: [] },
  { id: "forces", name: "Forces", at: "orders", taps: [".md-forces-btn"] },
  { id: "history", name: "History", at: "computer", taps: [".md-log-btn", '.md-tools [aria-label="Timeline"][aria-pressed="false"]'] },
];

/** From the address: "now", "box" (as advised) or the choices themselves. */
export function read(wearing: string): Choice[] {
  if (wearing === "now") return [];
  if (wearing === "box" || !wearing) return CHOICES.filter((c) => c.advised).map((c) => c.id);
  return CHOICES.map((c) => c.id).filter((id) => wearing.split(",").includes(id));
}

/** Puts the choices on the page, where proof.css finds them. */
export function put(on: Choice[]): void {
  document.documentElement.dataset.proof = on.join(" ");
}
/** The same for an address, once, at the start. */
export function wear(wearing: string): void {
  for (const [name, value] of Object.entries(signVariables())) document.documentElement.style.setProperty(name, value);
  put(read(wearing));
}
