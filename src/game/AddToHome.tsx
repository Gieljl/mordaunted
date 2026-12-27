/**
 * How to put the game on the Home Screen: a moving picture of a phone that
 * plays the taps one after the other, beside the same steps in words. Shown
 * from Settings and on the homepage (which has no game stylesheet: the colours
 * fall back to the page's own).
 */
import * as React from "react";
import "./addToHome.css";
import { MordauntedLogo } from "./Glyph";
import { installPrompt, isAndroid, isIos } from "./device";

type Phone = "ios" | "android";
type Scene = "page" | "menu" | "sheet" | "confirm" | "app";

interface Step {
  scene: Scene;
  /** Where the finger taps in the picture (200 × 300). */
  tap: [number, number];
  text: React.ReactNode;
  more?: string;
}

const STEPS: Record<Phone, Step[]> = {
  ios: [
    {
      scene: "page",
      tap: [174, 273],
      text: (
        <>
          In Safari, tap <b>•••</b> beside the address bar.
        </>
      ),
      more: "A Share button there instead (iPad, older iPhones)? Tap it and go to step 3.",
    },
    {
      scene: "menu",
      tap: [112, 160],
      text: (
        <>
          Tap <b>Share</b>.
        </>
      ),
    },
    {
      scene: "sheet",
      tap: [100, 249],
      text: (
        <>
          Scroll down and tap <b>Add to Home Screen</b>.
        </>
      ),
    },
    {
      scene: "confirm",
      tap: [168, 122],
      text: (
        <>
          Leave <b>Open as Web App</b> on and tap <b>Add</b>.
        </>
      ),
    },
    {
      scene: "app",
      tap: [48, 124],
      text: (
        <>
          Open Mordaunted from your Home Screen. For notifications, turn them on there under <b>Settings → Online</b>.
        </>
      ),
    },
  ],
  android: [
    {
      scene: "page",
      tap: [181, 37],
      text: (
        <>
          In Chrome, tap <b>⋮</b> beside the address bar.
        </>
      ),
    },
    {
      scene: "menu",
      tap: [120, 128],
      text: (
        <>
          Tap <b>Install and create shortcut</b>.
        </>
      ),
      more: "Or: Add to Home screen, or Install app.",
    },
    {
      scene: "confirm",
      tap: [150, 194],
      text: (
        <>
          Tap <b>Install</b>.
        </>
      ),
    },
    {
      scene: "app",
      tap: [48, 124],
      text: (
        <>
          Open Mordaunted from your Home Screen. For notifications, turn them on there under <b>Settings → Online</b>.
        </>
      ),
    },
  ],
};

/** How long a step stays on screen; the last one also shows the app opening and a notification coming in. */
const STEP_MS = 3200;
const LAST_MS = 6500;

const PAPER = "var(--print)";
const VELLUM = "var(--print-vellum)";
const INK = "var(--print-ink)";
const GREY = "var(--print-plate)";
const BARK = "var(--print-bark)";

/** The words on the phone, in the letters of the game: `title` is the game's name on its own page. */
const Label = ({ x, y, children, size = 11, bold, title, anchor, fill = INK }: { x: number; y: number; children: string; size?: number; bold?: boolean; title?: boolean; anchor?: "middle" | "end"; fill?: string }) => (
  <text x={x} y={y} fontSize={size} fontWeight={title ? 700 : bold ? 600 : 400} textAnchor={anchor} fill={fill} style={{ fontFamily: `var(--${title ? "display" : "book"})` }}>
    {children}
  </text>
);

const Icon = ({ x, y, size }: { x: number; y: number; size: number }) => (
  <g transform={`translate(${x} ${y})`}>
    <rect width={size} height={size} rx={size * 0.23} fill={VELLUM} stroke={BARK} strokeWidth="0.8" />
    <g transform={`translate(${size * 0.12} ${size * 0.12})`}>
      <MordauntedLogo size={size * 0.76} />
    </g>
  </g>
);

/** The other lines of a menu: there, but not what to look for. */
const Bar = ({ x, y, w }: { x: number; y: number; w: number }) => <rect x={x} y={y} width={w} height="5" rx="2.5" fill={GREY} />;

/** iPhone's Share sign: an arrow up out of a box. */
const ShareIcon = ({ x, y }: { x: number; y: number }) => (
  <path transform={`translate(${x} ${y})`} d="M3.5 4.5H1.5v8h9v-8h-2M6 8.5v-8M3.5 3L6 .5 8.5 3" fill="none" stroke={INK} strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
);

/** The game as it shows on the phone, a few hexes of its map. */
const Hexes = ({ y }: { y: number }) => (
  <g stroke={BARK} strokeWidth="1">
    {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((i) => {
      const cx = 37 + (i % 4) * 42;
      const cy = y + Math.floor(i / 4) * 48 + (i % 2) * 24;
      return <path key={i} fill={["plains", "village", "farm", "ruins", "grain"].map((land) => `var(--land-${land})`)[(i * 3) % 5]} d={`M${cx - 28} ${cy}l14-24h28l14 24-14 24h-28z`} />;
    })}
  </g>
);

function Picture({ phone, step, index }: { phone: Phone; step: Step; index: number }) {
  const clip = React.useId();
  const on = (...scenes: Scene[]) => (scenes.includes(step.scene) ? "ah-layer ah-on" : "ah-layer");
  const ios = phone === "ios";
  return (
    <svg className="ah-phone" viewBox="0 0 200 300" aria-hidden="true">
      <clipPath id={clip}>
        <rect x="6" y="6" width="188" height="288" rx="20" />
      </clipPath>
      <rect x="1.5" y="1.5" width="197" height="297" rx="24" fill={INK} />
      <g clipPath={`url(#${clip})`}>
        <rect width="200" height="300" fill={VELLUM} />

        {/* the page in the browser */}
        <g transform={ios ? "translate(0 26)" : "translate(0 58)"}>
          <g transform="translate(76 0)">
            <MordauntedLogo size={48} />
          </g>
          <Label x={100} y={67} size={22} title anchor="middle">
            Mordaunted
          </Label>
          <Bar x={40} y={80} w={120} />
          <Bar x={52} y={92} w={96} />
          <rect x="54" y="110" width="92" height="22" fill={BARK} />
          <Label x={100} y={125} anchor="middle" fill={VELLUM}>
            Enter the camp
          </Label>
        </g>
        {ios ? (
          <g>
            <rect x="14" y="260" width="26" height="26" rx="13" fill={PAPER} />
            <path d="M29 268l-5 5 5 5" fill="none" stroke={INK} strokeWidth="1.5" strokeLinecap="round" />
            <rect x="46" y="260" width="109" height="26" rx="13" fill={PAPER} />
            <Label x={100} y={276.5} anchor="middle">
              Mordaunted
            </Label>
            <rect x="161" y="260" width="26" height="26" rx="13" fill={PAPER} />
            {[168, 174, 180].map((x) => (
              <circle key={x} cx={x} cy="273" r="1.7" fill={INK} />
            ))}
          </g>
        ) : (
          <g>
            <rect width="200" height="54" fill={PAPER} />
            <rect x="16" y="25" width="150" height="24" rx="12" fill={VELLUM} />
            <Label x={30} y={40.5}>
              Mordaunted
            </Label>
            {[31, 37, 43].map((y) => (
              <circle key={y} cx="181" cy={y} r="1.7" fill={INK} />
            ))}
          </g>
        )}

        {/* the browser's menu */}
        <g className={on("menu")}>
          {ios ? (
            <g>
              <rect x="64" y="142" width="124" height="112" rx="14" fill={PAPER} stroke={GREY} />
              <ShareIcon x={76} y={153} />
              <Label x={98} y={164} size={12} bold>
                Share
              </Label>
              <Bar x={98} y={185} w={70} />
              <Bar x={98} y={208} w={54} />
              <Bar x={98} y={231} w={62} />
            </g>
          ) : (
            <g>
              <rect x="42" y="30" width="148" height="164" rx="8" fill={PAPER} stroke={GREY} />
              <Bar x={54} y={46} w={56} />
              <Bar x={54} y={70} w={80} />
              <Bar x={54} y={94} w={64} />
              <Label x={54} y={131} size={10} bold>
                Install and create shortcut
              </Label>
              <Bar x={54} y={152} w={72} />
              <Bar x={54} y={174} w={50} />
            </g>
          )}
        </g>

        {/* iPhone's share sheet */}
        {ios && (
          <g className={`${on("sheet")} ah-rise`}>
            <rect x="6" y="90" width="188" height="230" rx="16" fill={PAPER} stroke={GREY} />
            <Icon x={18} y={102} size={28} />
            <Label x={54} y={120} size={12} bold>
              Mordaunted
            </Label>
            {[0, 1, 2, 3].map((i) => (
              <circle key={i} cx={36 + i * 43} cy="158" r="14" fill={VELLUM} />
            ))}
            <Bar x={22} y={190} w={74} />
            <Bar x={22} y={212} w={92} />
            <rect x="14" y="235" width="172" height="28" rx="8" fill={VELLUM} />
            <rect x="22" y="243" width="12" height="12" rx="3" fill="none" stroke={INK} strokeWidth="1.2" />
            <path d="M28 246v6m-3-3h6" stroke={INK} strokeWidth="1.2" strokeLinecap="round" />
            <Label x={42} y={253} size={12} bold>
              Add to Home Screen
            </Label>
            <Bar x={22} y={274} w={66} />
          </g>
        )}

        {/* the last question */}
        <g className={`${on("confirm")} ah-rise`}>
          {ios ? (
            <g>
              <rect x="6" y="104" width="188" height="216" rx="16" fill={PAPER} stroke={GREY} />
              <Label x={20} y={126} bold>
                Add to Home Screen
              </Label>
              <rect x="150" y="111" width="36" height="22" rx="11" fill={BARK} />
              <Label x={168} y={126} bold anchor="middle" fill={PAPER}>
                Add
              </Label>
              <Icon x={20} y={148} size={36} />
              <Label x={66} y={170} size={13}>
                Mordaunted
              </Label>
              <rect x="14" y="202" width="172" height="32" rx="8" fill={VELLUM} />
              <Label x={24} y={221.5}>
                Open as Web App
              </Label>
              <rect x="150" y="209" width="28" height="18" rx="9" fill="var(--yes)" />
              <circle cx="169" cy="218" r="7" fill={PAPER} />
            </g>
          ) : (
            <g>
              <rect x="6" y="6" width="188" height="288" fill={INK} opacity="0.35" />
              <rect x="20" y="100" width="160" height="112" rx="14" fill={PAPER} />
              <Label x={34} y={122} size={13} bold>
                Install app
              </Label>
              <Icon x={34} y={134} size={32} />
              <Label x={76} y={154} size={13}>
                Mordaunted
              </Label>
              <Label x={92} y={198} anchor="middle">
                Cancel
              </Label>
              <rect x="126" y="183" width="48" height="22" rx="11" fill={BARK} />
              <Label x={150} y={197.5} bold anchor="middle" fill={PAPER}>
                Install
              </Label>
            </g>
          )}
        </g>

        {/* the Home Screen, the app that opens from it, and its notification */}
        <g className={on("app")}>
          <rect width="200" height="300" fill="var(--grey)" />
          {[0, 1, 2, 3, 4, 5, 6, 7].map((i) =>
            i === 3 ? null : <rect key={i} x={30 + (i % 3) * 52} y={50 + Math.floor(i / 3) * 56} width="36" height="36" rx="8" fill={PAPER} opacity="0.5" />,
          )}
          <Icon x={30} y={106} size={36} />
          <Label x={48} y={153} size={9} anchor="middle" fill={PAPER}>
            Mordaunted
          </Label>
          {step.scene === "app" && (
            <g key={index}>
              <g className="ah-open">
                <rect width="200" height="300" fill={VELLUM} />
                <Hexes y={74} />
                {[0, 1, 2, 3].map((i) => (
                  <rect key={i} x={20 + i * 41} y="244" width="36" height="60" rx="3" fill={PAPER} stroke={BARK} />
                ))}
              </g>
              <g className="ah-notice">
                <rect x="14" y="16" width="172" height="42" rx="12" fill={PAPER} stroke={BARK} />
                <Icon x={22} y={24} size={26} />
                <Label x={56} y={34} bold>
                  Mordaunted
                </Label>
                <Label x={56} y={48}>
                  It is your move.
                </Label>
              </g>
            </g>
          )}
        </g>

        {/* the finger */}
        <g className={step.scene === "app" ? "ah-finger ah-finger-last" : "ah-finger"} style={{ transform: `translate(${step.tap[0]}px, ${step.tap[1]}px)` }}>
          <g key={index} className="ah-press">
            <circle r="15" fill="var(--print-bark)" fillOpacity="0.22" stroke="var(--print-bark)" strokeWidth="2.5" />
          </g>
        </g>
      </g>
    </svg>
  );
}

const lessMotion = () => !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

export function AddToHome() {
  const [phone, setPhone] = React.useState<Phone>(() => (isAndroid() ? "android" : "ios"));
  const [at, setAt] = React.useState(0);
  // Who asked for less motion steps through it by hand.
  const [playing, setPlaying] = React.useState(() => !lessMotion());
  const canInstall = React.useSyncExternalStore(installPrompt.subscribe, installPrompt.ready, () => false);
  const steps = STEPS[phone];
  const last = at === steps.length - 1;
  React.useEffect(() => {
    if (!playing) return;
    const timer = window.setTimeout(() => setAt(last ? 0 : at + 1), last ? LAST_MS : STEP_MS);
    return () => window.clearTimeout(timer);
  }, [playing, at, last, phone]);
  const pick = (p: Phone) => {
    setPhone(p);
    setAt(0);
  };
  return (
    <div className="ah">
      <ul className="ah-why">
        <li>
          <b>Full screen:</b> no browser bars, more room for the map.
        </li>
        <li>
          <b>Notifications</b> when it is your move in an online battle.{phone === "ios" && " On iPhone and iPad only the app gets them."}
        </li>
      </ul>
      {canInstall && !isIos() && (
        <button className="ah-btn ah-install" onClick={() => void installPrompt.ask()}>
          Install Mordaunted now
        </button>
      )}
      <div className="ah-seg" role="group" aria-label="Your phone">
        <button aria-pressed={phone === "ios"} onClick={() => pick("ios")}>
          iPhone, iPad
        </button>
        <button aria-pressed={phone === "android"} onClick={() => pick("android")}>
          Android
        </button>
      </div>
      <div className="ah-show">
        <div className="ah-view">
          <Picture key={phone} phone={phone} step={steps[at]} index={at} />
          <button className="ah-btn" onClick={() => setPlaying(!playing)}>
            {playing ? "Pause" : "Play"}
          </button>
        </div>
        <ol className="ah-steps">
          {steps.map((s, i) => (
            <li key={i}>
              <button
                aria-current={i === at ? "step" : undefined}
                onClick={() => {
                  setAt(i);
                  setPlaying(false);
                }}
              >
                <span className="ah-num">{i + 1}</span>
                <span>
                  {s.text}
                  {s.more && <small>{s.more}</small>}
                </span>
              </button>
            </li>
          ))}
        </ol>
      </div>
      <p className="ah-note">
        {phone === "ios"
          ? "The app keeps its own battles, apart from those in Safari. To take your online battles along, make a link in Safari with Back up your battles (in Camp, under Battles), and open it in the app with Open a link."
          : "Installed with Chrome, the app has the battles you began in Chrome too."}
      </p>
    </div>
  );
}
