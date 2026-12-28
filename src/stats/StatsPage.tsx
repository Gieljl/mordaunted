// The statistics page (/stats/): how many battles are played, how long they
// last, online and offline. The page itself is public, like all of the site;
// the figures come from the server (GET /stats) only with the statistics
// token, the worker's STATS_TOKEN secret. The token is typed in here and kept
// in this tab only, or on this device when asked; never in the address.

import * as React from "react";
import "../fonts.css";
import "../style/tokens.css";
import "./stats.css";
import type { ErrorPlace, ErrorRecord } from "../../server/src/errors";
import type { ModeKey, StatsSummary } from "../../server/src/stats";
import { SCENARIOS, SIDES } from "../game/engine/data";
import { SERVER } from "../game/online";
import { countriesPerDay } from "./perDay";

const TOKEN_KEY = "mordaunted:stats-token";

function storedToken(): string {
  try {
    return sessionStorage.getItem(TOKEN_KEY) ?? localStorage.getItem(TOKEN_KEY) ?? "";
  } catch {
    return "";
  }
}

function keepToken(token: string, remember: boolean) {
  try {
    sessionStorage.setItem(TOKEN_KEY, token);
    if (remember) localStorage.setItem(TOKEN_KEY, token);
  } catch {
    /* kept in memory only */
  }
}

function forgetToken() {
  try {
    sessionStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* nothing stored */
  }
}

type Load = { state: "idle" } | { state: "loading" } | { state: "ok"; data: StatsSummary } | { state: "error"; message: string; signOut?: boolean };

async function fetchStats(token: string): Promise<StatsSummary> {
  let res: Response;
  try {
    res = await fetch(`${SERVER}/stats`, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" });
  } catch {
    throw new Error("Could not reach the server. Check your connection and try again.");
  }
  if (res.status === 401) throw Object.assign(new Error("That is not the statistics token."), { signOut: true });
  if (res.status === 404) throw new Error("The server has no statistics token yet: set the STATS_TOKEN secret on the worker (see README.md).");
  if (!res.ok) throw new Error(`Server error ${res.status}.`);
  return (await res.json()) as StatsSummary;
}

// ------------------------------------------------------------------ formatting

const whole = new Intl.NumberFormat("en-GB");
const n = (x: number) => whole.format(x);
const pct = (part: number, of: number) => (of ? `${Math.round((part / of) * 100)}%` : "–");
const oneDecimal = (x: number | null) => (x === null ? "–" : x.toFixed(1));

/** A length of time, as a person says it: 40 s, 12 min, 1 h 05 min, 2.5 days. */
export function duration(ms: number | null): string {
  if (ms === null) return "–";
  const minutes = ms / 60_000;
  if (minutes < 1) return `${Math.round(ms / 1000)} s`;
  if (minutes < 60) return `${Math.round(minutes)} min`;
  if (minutes < 48 * 60) return `${Math.floor(minutes / 60)} h ${String(Math.round(minutes % 60)).padStart(2, "0")} min`;
  return `${(minutes / (24 * 60)).toFixed(1)} days`;
}

const date = (t: number) => new Date(t).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
const dayLabel = (day: string) => new Date(`${day}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const scenarioName = (id: string) => SCENARIOS.find((s) => s.id === id)?.name ?? id;

const MODE_NAMES: Record<ModeKey, string> = {
  "online-realtime": "Online, realtime",
  "online-async": "Online, async",
  ai: "Against the computer",
  hotseat: "Pass and play",
  tutorial: "Tutorial",
};
const levelName = (level: string) => level.charAt(0).toUpperCase() + level.slice(1);

// ------------------------------------------------------------------ page

export function StatsPage() {
  const [token, setToken] = React.useState(storedToken);
  const [load, setLoad] = React.useState<Load>({ state: "idle" });

  const refresh = React.useCallback((t: string) => {
    setLoad((prev) => (prev.state === "ok" ? prev : { state: "loading" }));
    fetchStats(t).then(
      (data) => setLoad({ state: "ok", data }),
      (e: Error & { signOut?: boolean }) => {
        if (e.signOut) {
          forgetToken();
          setToken("");
        }
        setLoad({ state: "error", message: e.message, signOut: e.signOut });
      },
    );
  }, []);

  React.useEffect(() => {
    if (token && SERVER) refresh(token);
  }, [token, refresh]);

  const signOut = () => {
    forgetToken();
    setToken("");
    setLoad({ state: "idle" });
  };

  return (
    <div className="st">
      <header className="st-head">
        <div>
          <h1>Statistics</h1>
          <p className="st-sub">
            <a href={import.meta.env.BASE_URL}>Mordaunted</a>
            {load.state === "ok" && load.data.since !== null && <> · counted since {date(load.data.since)}</>}
          </p>
        </div>
        {token && (
          <div className="st-acts">
            <button className="st-btn" onClick={() => refresh(token)} disabled={load.state === "loading"}>
              Refresh
            </button>
            <button className="st-btn st-btn-alt" onClick={signOut}>
              Sign out
            </button>
          </div>
        )}
      </header>

      {!SERVER ? (
        <p className="st-msg">This build has no online server (VITE_ONLINE_SERVER), so there are no statistics to show.</p>
      ) : !token ? (
        <SignIn
          error={load.state === "error" ? load.message : null}
          onSignIn={(t, remember) => {
            keepToken(t, remember);
            setToken(t);
          }}
        />
      ) : load.state === "ok" ? (
        <Report data={load.data} />
      ) : load.state === "error" ? (
        <p className="st-msg st-error" role="alert">
          {load.message}
        </p>
      ) : (
        <p className="st-msg">Loading…</p>
      )}
    </div>
  );
}

function SignIn({ error, onSignIn }: { error: string | null; onSignIn: (token: string, remember: boolean) => void }) {
  const [value, setValue] = React.useState("");
  const [remember, setRemember] = React.useState(false);
  return (
    <form
      className="st-card st-signin"
      onSubmit={(e) => {
        e.preventDefault();
        if (value.trim()) onSignIn(value.trim(), remember);
      }}
    >
      <h2>Sign in</h2>
      <p>These figures are only for the keeper of the site. Enter the statistics token (the worker's STATS_TOKEN secret).</p>
      {/* A fixed user name, so a password manager can keep the token. */}
      <input type="text" name="username" autoComplete="username" value="mordaunted-stats" readOnly hidden />
      <label className="st-field">
        <span>Statistics token</span>
        <input type="password" name="password" autoComplete="current-password" value={value} onChange={(e) => setValue(e.target.value)} autoFocus required />
      </label>
      <label className="st-check">
        <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
        Remember on this device (otherwise only until this tab is closed)
      </label>
      {error && (
        <p className="st-error" role="alert">
          {error}
        </p>
      )}
      <button className="st-btn" type="submit">
        Show the statistics
      </button>
    </form>
  );
}

// ------------------------------------------------------------------ report

function Report({ data }: { data: StatsSummary }) {
  const t = data.totals;
  if (!t.games && !data.online.invites) {
    return (
      <>
        <p className="st-msg">No battles recorded yet. Battles count from the moment this version of the server and the game is live.</p>
        <Errors errors={data.errors} />
      </>
    );
  }
  return (
    <>
      <section className="st-kpis" aria-label="Totals">
        <Tile label="Battles begun" value={n(t.games)} />
        <Tile label="Finished" value={n(t.finished)} note={pct(t.finished, t.games)} />
        <Tile label="Last 7 days" value={n(t.last7Days)} />
        <Tile label="Last 30 days" value={n(t.last30Days)} />
      </section>

      <section className="st-card">
        <h2>Online and offline</h2>
        <Split
          label="Battles begun, online and offline"
          parts={[
            { name: "Online", value: t.online, color: "var(--chart-online)" },
            { name: "Offline", value: t.offline, color: "var(--chart-offline)" },
          ]}
        />
        <Daily days={data.daily} />
      </section>

      <section className="st-card">
        <h2>Length of a battle</h2>
        <div className="st-table-wrap">
          <table className="st-table">
            <thead>
              <tr>
                <th scope="col">Mode</th>
                <th scope="col">Battles</th>
                <th scope="col">Finished</th>
                <th scope="col">Rounds (avg)</th>
                <th scope="col">Time (avg)</th>
                <th scope="col">Time (median)</th>
              </tr>
            </thead>
            <tbody>
              {data.modes.map((m) => (
                <tr key={m.mode}>
                  <th scope="row">{MODE_NAMES[m.mode]}</th>
                  <td>{n(m.games)}</td>
                  <td>
                    {n(m.finished)} <span className="st-faded">({pct(m.finished, m.games)})</span>
                  </td>
                  <td>{oneDecimal(m.avgRounds)}</td>
                  <td>{duration(m.avgMs)}</td>
                  <td>{duration(m.medianMs)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="st-note">
          Of finished battles. Offline, the time is time spent playing: a pause of over 5 minutes counts as 5. Online, it runs from when the invite was accepted to the end, pauses
          and all, so async battles take days.
        </p>
      </section>

      <div className="st-two">
        <section className="st-card">
          <h2>Online</h2>
          <dl className="st-facts">
            <dt>Invites made</dt>
            <dd>{n(data.online.invites)}</dd>
            <dt>Accepted</dt>
            <dd>
              {n(data.online.accepted)} <span className="st-faded">({pct(data.online.accepted, data.online.invites)})</span>
            </dd>
            <dt>Won on the field</dt>
            <dd>{n(data.online.endedBy.victory)}</dd>
            <dt>Resigned</dt>
            <dd>{n(data.online.endedBy.resign)}</dd>
            <dt>Ran out of time</dt>
            <dd>{n(data.online.endedBy.timeout)}</dd>
          </dl>
        </section>

        <section className="st-card">
          <h2>Against the computer</h2>
          {data.levels.length ? (
            <table className="st-table">
              <thead>
                <tr>
                  <th scope="col">Level</th>
                  <th scope="col">Battles</th>
                  <th scope="col">Player won</th>
                </tr>
              </thead>
              <tbody>
                {data.levels.map((l) => (
                  <tr key={l.level}>
                    <th scope="row">{levelName(l.level)}</th>
                    <td>{n(l.games)}</td>
                    <td>
                      {n(l.playerWins)} of {n(l.finished)} <span className="st-faded">({pct(l.playerWins, l.finished)})</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="st-faded">No battles against the computer yet.</p>
          )}
        </section>
      </div>

      {data.battlefields.length > 0 && (
        <section className="st-card">
          <h2>Battlefields</h2>
          <div className="st-table-wrap">
            <table className="st-table">
              <thead>
                <tr>
                  <th scope="col">Battlefield</th>
                  <th scope="col">Battles</th>
                  <th scope="col" className="st-wins-head">
                    Wins:{" "}
                    <span className="st-key">
                      <i style={{ background: SIDES[0].color }} />
                      {SIDES[0].name}
                    </span>{" "}
                    <span className="st-key">
                      <i style={{ background: SIDES[1].color }} />
                      {SIDES[1].name}
                    </span>
                  </th>
                  <th scope="col">Rounds (avg)</th>
                </tr>
              </thead>
              <tbody>
                {data.battlefields.map((b) => (
                  <tr key={b.scenario}>
                    <th scope="row">{scenarioName(b.scenario)}</th>
                    <td>{n(b.games)}</td>
                    <td>
                      <WinSplit wins={b.wins} />
                    </td>
                    <td>{oneDecimal(b.avgRounds)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="st-note">All modes but the tutorial, which is scripted.</p>
        </section>
      )}

      <Countries data={data} />

      <Errors errors={data.errors} />

      <p className="st-note">
        Updated {new Date(data.generatedAt).toLocaleString("en-GB")}. No player data is kept for these figures: no names, chat or addresses, only the country a battle was
        played from.
      </p>
    </>
  );
}

// ------------------------------------------------------------------ errors

const PLACES: Record<ErrorPlace, string> = {
  screen: "The player saw “Something went wrong”",
  page: "The game went on",
  server: "On the server",
};

/** An error as text, to paste into a bug report or a conversation with Claude. */
export const errorText = (e: ErrorRecord) =>
  [
    `${e.message}`,
    `${PLACES[e.place]}. Seen ${e.count} time${e.count === 1 ? "" : "s"}, first ${new Date(e.first).toISOString()}, last ${new Date(e.last).toISOString()}.`,
    e.battle && `Battle: ${e.battle}`,
    e.browser && `Browser: ${e.browser}`,
    e.version && `Version: ${e.version}`,
    e.stack && `\n${e.stack}`,
  ]
    .filter(Boolean)
    .join("\n");

function Errors({ errors }: { errors: ErrorRecord[] | undefined }) {
  const [copied, setCopied] = React.useState<string | null>(null);
  // A server from before errors were counted.
  if (!errors) return null;
  const copy = (e: ErrorRecord) => navigator.clipboard.writeText(errorText(e)).then(() => setCopied(e.id));
  return (
    <section className="st-card">
      <h2>Errors</h2>
      {errors.length === 0 ? (
        <p className="st-faded">No errors in the last 30 days.</p>
      ) : (
        <ul className="st-errors">
          {errors.map((e) => (
            <li key={e.id}>
              <details>
                <summary>
                  <b>{e.message}</b>
                  <span className="st-faded">
                    {PLACES[e.place]} · {n(e.count)} time{e.count === 1 ? "" : "s"}, last {new Date(e.last).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
                  </span>
                </summary>
                <pre>{errorText(e)}</pre>
                <button className="st-btn st-btn-alt" onClick={() => void copy(e)}>
                  {copied === e.id ? "Copied" : "Copy"}
                </button>
              </details>
            </li>
          ))}
        </ul>
      )}
      <p className="st-note">What went wrong at players and on the server. An error goes from this list when it has not come back for 30 days.</p>
    </section>
  );
}

// ------------------------------------------------------------------ countries

const regionNames = typeof Intl !== "undefined" && "DisplayNames" in Intl ? new Intl.DisplayNames(["en"], { type: "region" }) : null;

/** A country's name in English, from its code ("T1": Cloudflare's code for Tor). */
export function countryName(code: string): string {
  if (code === "T1") return "Tor network";
  try {
    return regionNames?.of(code) ?? code;
  } catch {
    return code;
  }
}

/** The flag emoji of a country code (shown as two letters where the system has no flags). */
const flag = (code: string) => (/^[A-Z]{2}$/.test(code) ? String.fromCodePoint(...[...code].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65)) : "");

/** The countries shown one by one; the rest are added up in one row. */
const TOP_COUNTRIES = 12;

type CountryRow = { key: string; name: string; flag: string; online: number; offline: number };

function Countries({ data }: { data: StatsSummary }) {
  const [hover, setHover] = React.useState<string | null>(null);
  const [table, setTable] = React.useState(false);
  const all: CountryRow[] = data.countries.map((c) => ({ key: c.country, name: countryName(c.country), flag: flag(c.country), ...c }));
  const rest = all.slice(TOP_COUNTRIES);
  const rows: CountryRow[] = rest.length
    ? [
        ...all.slice(0, TOP_COUNTRIES),
        {
          key: "other",
          name: `${rest.length} other countr${rest.length === 1 ? "y" : "ies"}`,
          flag: "",
          online: rest.reduce((a, c) => a + c.online, 0),
          offline: rest.reduce((a, c) => a + c.offline, 0),
        },
      ]
    : all;
  const max = Math.max(1, ...rows.map((r) => r.online + r.offline));
  const { international, unknownCountry } = data;

  return (
    <section className="st-card">
      <div className="st-daily-head">
        <h2>Where players are from</h2>
        {rows.length > 0 && (
          <ul className="st-legend">
            <li>
              <i style={{ background: "var(--chart-online)" }} />
              Online
            </li>
            <li>
              <i style={{ background: "var(--chart-offline)" }} />
              Offline
            </li>
          </ul>
        )}
      </div>
      {rows.length === 0 ? (
        <p className="st-faded">No countries recorded yet.</p>
      ) : (
        <>
          <ol className="st-countries" onMouseLeave={() => setHover(null)}>
            {rows.map((r) => {
              const total = r.online + r.offline;
              const label = `${r.name}: ${total} battle${total === 1 ? "" : "s"}, ${r.online} online, ${r.offline} offline`;
              return (
                <li
                  key={r.key}
                  className={hover === r.key ? "st-country st-country-on" : "st-country"}
                  tabIndex={0}
                  aria-label={label}
                  onMouseEnter={() => setHover(r.key)}
                  onFocus={() => setHover(r.key)}
                  onBlur={() => setHover(null)}
                >
                  <span className="st-country-name" aria-hidden="true">
                    {r.flag && <span className="st-flag">{r.flag}</span>}
                    {r.name}
                  </span>
                  <span className="st-country-bar" aria-hidden="true">
                    <span className="st-country-fill" style={{ width: `calc((100% - 3.5em) * ${total / max})` }}>
                      {r.online > 0 && <span style={{ flexGrow: r.online, background: "var(--chart-online)" }} />}
                      {r.offline > 0 && <span style={{ flexGrow: r.offline, background: "var(--chart-offline)" }} />}
                    </span>
                    <span className="st-country-num">{n(total)}</span>
                  </span>
                  {hover === r.key && (
                    <span className="st-tip st-country-tip" role="status">
                      <span className="st-tip-day">{r.name}</span>
                      <span>
                        <i style={{ background: "var(--chart-online)" }} />
                        <b>{r.online}</b> online
                      </span>
                      <span>
                        <i style={{ background: "var(--chart-offline)" }} />
                        <b>{r.offline}</b> offline
                      </span>
                    </span>
                  )}
                </li>
              );
            })}
          </ol>
          <button className="st-link" onClick={() => setTable((v) => !v)} aria-expanded={table}>
            {table ? "Hide the table" : "Show as a table"}
          </button>
          {table && (
            <div className="st-table-wrap">
              <table className="st-table st-table-days">
                <thead>
                  <tr>
                    <th scope="col">Country</th>
                    <th scope="col">Online</th>
                    <th scope="col">Offline</th>
                    <th scope="col">Battles</th>
                  </tr>
                </thead>
                <tbody>
                  {all.map((r) => (
                    <tr key={r.key}>
                      <th scope="row">{r.name}</th>
                      <td>{n(r.online)}</td>
                      <td>{n(r.offline)}</td>
                      <td>{n(r.online + r.offline)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <CountryDays daily={data.daily} />
        </>
      )}
      <p className="st-note">
        Battles per country the players were in, as Cloudflare places their connection (so a VPN counts where it comes out). An online battle between two countries counts
        for both. These are battles, not people: there are no accounts.
        {international.known > 0 && (
          <>
            {" "}
            Online battles across a border: {n(international.battles)} of {n(international.known)} ({pct(international.battles, international.known)}).
          </>
        )}
        {unknownCountry > 0 && <> No country known for {n(unknownCountry)} battle{unknownCountry === 1 ? "" : "s"} (most from before countries were recorded).</>}
      </p>
    </section>
  );
}

/** The strongest tint of a day, in percent of bark on the card: the number on it keeps a contrast of over 6 to 1. */
const TINT = 50;

/** Where players are from, day by day: a row for each country and a column for each day, darker for more battles. */
function CountryDays({ daily }: { daily: StatsSummary["daily"] }) {
  const [all, setAll] = React.useState(false);
  const scroller = React.useRef<HTMLDivElement>(null);
  // The newest day is on the right: on a phone, where the table is wider than the screen, it begins there.
  React.useLayoutEffect(() => {
    if (scroller.current) scroller.current.scrollLeft = scroller.current.scrollWidth;
  }, []);

  const perDay = countriesPerDay(daily);
  if (!perDay) return null;
  const { countries, unknown } = perDay;
  const shown = all ? countries : countries.slice(0, TOP_COUNTRIES);
  const rest = countries.slice(shown.length);
  const max = Math.max(1, ...countries.flatMap((c) => c.days));
  const months = daily.reduce<Array<{ name: string; days: number }>>((list, d) => {
    const name = new Date(`${d.day}T00:00:00Z`).toLocaleDateString("en-GB", { month: "short", timeZone: "UTC" });
    if (list.at(-1)?.name === name) list.at(-1)!.days += 1;
    else list.push({ name, days: 1 });
    return list;
  }, []);
  /** What is no single country has no tint: its numbers are not to be compared with those of a country. */
  const row = (key: string, name: React.ReactNode, days: number[], tinted: boolean) => (
    <tr key={key} className={tinted ? undefined : "st-faded"}>
      <th scope="row">{name}</th>
      {days.map((v, i) => (
        <td key={daily[i].day} style={tinted && v > 0 ? { background: `color-mix(in srgb, var(--bark) ${Math.round(8 + (TINT - 8) * (v / max))}%, var(--card))` } : undefined}>
          {v > 0 && n(v)}
        </td>
      ))}
    </tr>
  );

  return (
    <div className="st-daily">
      <h3>Per day</h3>
      {countries.length === 0 && !unknown.some(Boolean) ? (
        <p className="st-faded">No battles in the last 30 days.</p>
      ) : (
        <>
          <div className="st-table-wrap st-days-wrap" ref={scroller} tabIndex={0} role="region" aria-label="Where players are from, per day">
            <table className="st-days">
              <thead>
                <tr>
                  <td />
                  {months.map((m) => (
                    <th key={m.name} scope="colgroup" colSpan={m.days}>
                      <span>{m.name}</span>
                    </th>
                  ))}
                </tr>
                <tr>
                  <td />
                  {daily.map((d) => (
                    <th key={d.day} scope="col" aria-label={dayLabel(d.day)}>
                      {Number(d.day.slice(8))}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {shown.map((c) =>
                  row(
                    c.country,
                    <>
                      {flag(c.country) && <span className="st-flag">{flag(c.country)}</span>}
                      {countryName(c.country)}
                    </>,
                    c.days,
                    true,
                  ),
                )}
                {rest.length > 0 &&
                  row(
                    "other",
                    `${rest.length} other countr${rest.length === 1 ? "y" : "ies"}`,
                    daily.map((_, i) => rest.reduce((sum, c) => sum + c.days[i], 0)),
                    false,
                  )}
                {unknown.some(Boolean) && row("unknown", "Not known", unknown, false)}
              </tbody>
            </table>
          </div>
          {countries.length > TOP_COUNTRIES && (
            <button className="st-link" onClick={() => setAll((v) => !v)} aria-expanded={all}>
              {all ? "Show fewer countries" : `Show all ${countries.length} countries`}
            </button>
          )}
          <p className="st-note">Battles begun on each of the last 30 days (UTC), newest on the right. The darker, the more battles.</p>
        </>
      )}
    </div>
  );
}

function Tile({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="st-tile">
      <div className="st-tile-label">{label}</div>
      <div className="st-tile-value">
        {value}
        {note && <span className="st-tile-note"> {note}</span>}
      </div>
    </div>
  );
}

/** One whole split in parts: a tall segmented bar with each part's share inside, and a legend. */
function Split({ label, parts }: { label: string; parts: Array<{ name: string; value: number; color: string }> }) {
  const total = parts.reduce((a, p) => a + p.value, 0);
  const shown = parts.filter((p) => p.value > 0);
  return (
    <div className="st-split">
      <div className="st-split-bar" role="img" aria-label={`${label}: ${parts.map((p) => `${p.name} ${p.value} (${pct(p.value, total)})`).join(", ")}`}>
        {total === 0 ? (
          <div className="st-split-empty" />
        ) : (
          shown.map((p) => (
            <div key={p.name} className="st-split-part" style={{ flexGrow: p.value, background: p.color }} title={`${p.name}: ${n(p.value)} (${pct(p.value, total)})`}>
              {p.value / total >= 0.12 && <span>{pct(p.value, total)}</span>}
            </div>
          ))
        )}
      </div>
      <ul className="st-legend">
        {parts.map((p) => (
          <li key={p.name}>
            <i style={{ background: p.color }} />
            {p.name} <b>{n(p.value)}</b>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Wins per side on a battlefield: a thin bar in the armies' colours, with the numbers beside it. */
function WinSplit({ wins }: { wins: [number, number] }) {
  const total = wins[0] + wins[1];
  return (
    <div className="st-win">
      <span className="st-win-num">{n(wins[0])}</span>
      <div className="st-win-bar" aria-hidden="true">
        {total > 0 &&
          wins.map((w, side) => (w > 0 ? <div key={side} style={{ flexGrow: w, background: SIDES[side].color }} /> : null))}
      </div>
      <span className="st-win-num">{n(wins[1])}</span>
      <span className="st-faded st-win-pct">{total ? `${pct(wins[0], total)} ${SIDES[0].name}` : "no results yet"}</span>
    </div>
  );
}

// ------------------------------------------------------------------ battles per day

const H = 220;
const PAD = { top: 12, right: 8, bottom: 26, left: 34 };

function niceMax(max: number): { top: number; step: number } {
  if (max <= 4) return { top: Math.max(max, 1), step: 1 };
  const rough = max / 4;
  const mag = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 5, 10].map((m) => m * mag).find((s) => s >= rough)!;
  return { top: Math.ceil(max / step) * step, step };
}

/** A column with its top corners rounded (r) and square at the baseline. */
function topRounded(x: number, y: number, w: number, h: number, r: number): string {
  const rr = Math.min(r, h, w / 2);
  return `M${x},${y + h}V${y + rr}Q${x},${y} ${x + rr},${y}H${x + w - rr}Q${x + w},${y} ${x + w},${y + rr}V${y + h}Z`;
}

/** The width of an element in CSS px, kept up to date: the chart is drawn at its real size, so its text stays legible. */
function useWidth<T extends HTMLElement>(): [React.RefObject<T>, number] {
  const ref = React.useRef<T>(null);
  const [width, setWidth] = React.useState(720);
  React.useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => setWidth(Math.max(280, Math.round(el.getBoundingClientRect().width)));
    update();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, width];
}

function Daily({ days }: { days: StatsSummary["daily"] }) {
  const [hover, setHover] = React.useState<number | null>(null);
  const [table, setTable] = React.useState(false);
  const [box, W] = useWidth<HTMLDivElement>();
  const max = Math.max(0, ...days.map((d) => d.online + d.offline));
  const { top, step } = niceMax(max);
  const plotW = W - PAD.left - PAD.right;
  const plotH = H - PAD.top - PAD.bottom;
  const slot = plotW / days.length;
  const barW = Math.max(3, Math.min(16, slot - (slot > 14 ? 6 : 3)));
  const y = (v: number) => PAD.top + plotH - (v / top) * plotH;
  const ticks = Array.from({ length: Math.floor(top / step) + 1 }, (_, i) => i * step);
  const GAP = 2;

  return (
    <div className="st-daily">
      <div className="st-daily-head">
        <h3>Battles begun per day</h3>
        <ul className="st-legend">
          <li>
            <i style={{ background: "var(--chart-online)" }} />
            Online
          </li>
          <li>
            <i style={{ background: "var(--chart-offline)" }} />
            Offline
          </li>
        </ul>
      </div>
      <div className="st-chart" ref={box}>
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Battles begun per day, online and offline, the last 30 days" onMouseLeave={() => setHover(null)}>
          {ticks.map((v) => (
            <g key={v}>
              <line x1={PAD.left} x2={W - PAD.right} y1={y(v)} y2={y(v)} className="st-grid" />
              <text x={PAD.left - 8} y={y(v)} className="st-axis" textAnchor="end" dominantBaseline="middle">
                {n(v)}
              </text>
            </g>
          ))}
          {days.map((d, i) => {
            const cx = PAD.left + slot * i + slot / 2;
            const x = cx - barW / 2;
            const total = d.online + d.offline;
            const onH = (d.online / top) * plotH;
            const offH = (d.offline / top) * plotH;
            const base = PAD.top + plotH;
            // Online at the bottom, offline on top, a 2px gap between them; the top end is rounded.
            const offTop = base - onH - offH;
            return (
              <g
                key={d.day}
                className={hover === i ? "st-col st-col-on" : "st-col"}
                tabIndex={0}
                role="img"
                aria-label={`${dayLabel(d.day)}: ${d.online} online, ${d.offline} offline`}
                onMouseEnter={() => setHover(i)}
                onFocus={() => setHover(i)}
                onBlur={() => setHover(null)}
              >
                <rect x={PAD.left + slot * i} y={PAD.top} width={slot} height={plotH} fill="transparent" />
                {d.online > 0 &&
                  (d.offline > 0 ? (
                    <rect x={x} y={base - onH} width={barW} height={onH} fill="var(--chart-online)" />
                  ) : (
                    <path d={topRounded(x, base - onH, barW, onH, 4)} fill="var(--chart-online)" />
                  ))}
                {d.offline > 0 && (
                  <path d={topRounded(x, offTop, barW, Math.max(0, offH - (d.online > 0 ? GAP : 0)), 4)} fill="var(--chart-offline)" />
                )}
                {total > 0 && hover === i && <line x1={cx} x2={cx} y1={PAD.top} y2={base} className="st-cross" />}
                {(days.length - 1 - i) % 7 === 0 ? (
                  <text x={cx} y={H - 8} className="st-axis" textAnchor="middle">
                    {dayLabel(d.day)}
                  </text>
                ) : null}
              </g>
            );
          })}
          <line x1={PAD.left} x2={W - PAD.right} y1={PAD.top + plotH} y2={PAD.top + plotH} className="st-baseline" />
        </svg>
        {hover !== null && (
          <div className="st-tip" style={{ left: `${Math.min(88, Math.max(12, ((PAD.left + slot * hover + slot / 2) / W) * 100))}%` }} role="status">
            <div className="st-tip-day">{dayLabel(days[hover].day)}</div>
            <div>
              <i style={{ background: "var(--chart-online)" }} />
              <b>{days[hover].online}</b> online
            </div>
            <div>
              <i style={{ background: "var(--chart-offline)" }} />
              <b>{days[hover].offline}</b> offline
            </div>
          </div>
        )}
      </div>
      <button className="st-link" onClick={() => setTable((v) => !v)} aria-expanded={table}>
        {table ? "Hide the table" : "Show as a table"}
      </button>
      {table && (
        <div className="st-table-wrap">
          <table className="st-table st-table-days">
            <thead>
              <tr>
                <th scope="col">Day (UTC)</th>
                <th scope="col">Online</th>
                <th scope="col">Offline</th>
              </tr>
            </thead>
            <tbody>
              {[...days].reverse().map((d) => (
                <tr key={d.day}>
                  <th scope="row">{dayLabel(d.day)}</th>
                  <td>{d.online}</td>
                  <td>{d.offline}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
