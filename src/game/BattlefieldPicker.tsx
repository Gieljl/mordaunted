/** @jsxImportSource ./words */
import * as React from "react";
import { FieldTags, ORIGINAL_NOTE } from "./FieldTags";
import { MapView } from "./MapView";
import { Sign } from "./Sign";
import { MAP_GROUPS } from "./engine/data";
import { newGame } from "./engine/engine";
import { SCENARIOS, getScenario, missionText, useWorld } from "./world";

/** How far beside the row a small map is drawn already: two maps ahead, so that it is there when it slides into view. */
const AHEAD = "0px 360px";

/**
 * Whether what `ref` holds has come into view, of the row it slides in (`row`) or else of the page: from then on, for
 * good. A map is only drawn then: every battlefield at once made the camp slow to open, and a phone never shows the
 * large one. Where nothing is laid out (a panel that is not shown, a test without a screen) nothing comes into view.
 */
function useSeen(ref: React.RefObject<Element | null>, row?: React.RefObject<Element | null>) {
  const [seen, setSeen] = React.useState(false);
  React.useEffect(() => {
    if (seen || !ref.current || typeof IntersectionObserver === "undefined") return;
    const watch = new IntersectionObserver((found) => found.some((f) => f.isIntersecting) && setSeen(true), { root: row?.current ?? null, rootMargin: row ? AHEAD : undefined });
    watch.observe(ref.current);
    return () => watch.disconnect();
  }, [seen, ref, row]);
  return seen;
}

/** A battlefield as it looks at the start. */
function FieldMap({ id }: { id: string }) {
  const sc = getScenario(id);
  const preview = React.useMemo(() => newGame(id, 1), [id]);
  return <MapView state={preview} scenario={sc} targets={[]} targetKind={null} chosenHex={null} focusHex={null} inspectHex={null} onHexTap={() => undefined} still />;
}

/** A small map of a battlefield as it looks at the start, for its tile in the picker: drawn once it comes into view of the `row`. */
const FieldTile = React.memo(function FieldTile({ id, on, onPick, row }: { id: string; on: boolean; onPick: (id: string) => void; row: React.RefObject<Element | null> }) {
  useWorld();
  const sc = getScenario(id);
  const map = React.useRef<HTMLSpanElement>(null);
  const seen = useSeen(map, row);
  return (
    <button role="radio" aria-checked={on} data-field={id} className={on ? "md-field-tile md-field-tile-on" : "md-field-tile"} onClick={() => onPick(id)}>
      <span className="md-field-map" aria-hidden="true" ref={map}>
        {seen && <FieldMap id={id} />}
      </span>
      <b>{sc.name}</b>
      <span className="md-field-tags">
        <FieldTags sc={sc} />
      </span>
    </button>
  );
});

/**
 * The chosen battlefield large, as it looks at the start: only where it is shown, which is on a wide screen. Drawn
 * again only for another battlefield, not for every other choice in the camp.
 */
const BigMap = React.memo(function BigMap({ id }: { id: string }) {
  useWorld();
  const box = React.useRef<HTMLDivElement>(null);
  const seen = useSeen(box);
  return (
    <div className="md-map-preview" aria-hidden="true" ref={box}>
      {seen && <FieldMap id={id} />}
    </div>
  );
});

/** All battlefields in a row of small maps, the tested ones first; on a wide screen the chosen one large beside the form. */
const FIELD_ORDER = MAP_GROUPS.flatMap((g) => SCENARIOS.filter((s) => s.status === g.status).map((s) => s.id));

/**
 * A battlefield picker: a row of small maps, and of the chosen one what it is like, its goal and a button for the forces
 * of both sides (`onForces`); on a wide screen its map large.
 */
export function BattlefieldPicker({ scenario, setScenario, onForces }: { scenario: string; setScenario: (id: string) => void; onForces: () => void }) {
  const sc = getScenario(scenario);
  const id = React.useId();
  const row = React.useRef<HTMLDivElement>(null);
  // The chosen battlefield stays in view in the row (also when the camp opens on one further along).
  React.useEffect(() => {
    const tile = row.current?.querySelector<HTMLElement>(".md-field-tile-on");
    if (tile && row.current) row.current.scrollLeft = tile.offsetLeft - row.current.offsetLeft - 8;
  }, []);
  return (
    <div className="md-field">
      <h3 id={id}>Battlefield</h3>
      <div className="md-fields" role="radiogroup" aria-labelledby={id} ref={row}>
        {FIELD_ORDER.map((f) => (
          <FieldTile key={f} id={f} on={f === scenario} onPick={setScenario} row={row} />
        ))}
      </div>
      <div className="md-field-big">
        <BigMap id={scenario} />
        <p className="md-field-note md-field-about">
          <b>{sc.name}.</b> {sc.blurb}
        </p>
      </div>
      <p className="md-field-note md-field-goal">
        {sc.status === "beta" && (
          <>
            <span className="md-beta">Beta</span> {MAP_GROUPS.find((g) => g.status === "beta")!.note}{" "}
          </>
        )}
        {sc.tags.includes("original") && (
          <>
            <span className="md-tag">Original</span> {ORIGINAL_NOTE}{" "}
          </>
        )}
        <span className="md-muted">{missionText(sc)}</span>
      </p>
      <button className="md-btn md-field-forces" onClick={onForces}>
        <Sign of="helm" size={20} /> Forces
      </button>
    </div>
  );
}
