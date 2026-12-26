import { useFresh } from "./look";

/** The drawn signs on buttons, each with the character it takes the place of. */
const SIGNS = {
  close: ["✕", "M5.5 5.5l13 13M18.5 5.5l-13 13"],
  menu: ["☰", "M4 6.5h16M4 12h16M4 17.5h16"],
  back: ["←", "M20 12H4.5M10.5 5.5L4 12l6.5 6.5"],
  check: ["✓", "M4.5 12.5l5 5.5L19.5 6"],
  up: ["▴", "M5 15.5l7-7 7 7"],
  down: ["▾", "M5 8.5l7 7 7-7"],
  prev: ["‹", "M15.5 4.5L8 12l7.5 7.5"],
  next: ["›", "M8.5 4.5L16 12l-7.5 7.5"],
  here: ["➤", "M4 12h15M12.5 5.5L19 12l-6.5 6.5"],
  plus: ["+", "M12 4.5v15M4.5 12h15"],
  minus: ["−", "M4.5 12h15"],
  whole: ["⤢", "M14 4.5h5.5V10M10 19.5H4.5V14M19.5 4.5L13.5 10.5M4.5 19.5l6-6"],
  swords: ["⚔", "M4.5 4.5l12 12M4.5 4.5l.7 3.6L15 18M4.5 4.5l3.6.7L18 15M13 19.500l6.500-6.500M16.800 16.800l3.200 3.200M19.500 4.500l-6.300 6.300M19.500 4.500l-.7 3.600-3.600 3.600M19.500 4.500l-3.600.7-3.600 3.600M8.700 15l-1.500 1.500M4.500 13l6.500 6.500M7.200 16.800L4 20"],
  timeline: ["", "M3 12h18M6 7.5v9M12 7.5v9M18 7.5v9"],
  log: ["", "M5 6h14M5 12h14M5 18h9"],
  view: ["", "M4 7.500h8M18 7.500h2M15 5a2.500 2.500 0 1 0 .01 0M4 16.500h2M12 16.500h8M9 14a2.500 2.500 0 1 0 .01 0"],
  map: ["", "M4 6l5.500-2 5 2L20 4v14l-5.500 2-5-2L4 20zM9.500 4v14M14.500 6v14"],
} as const;

export function Sign({ of, size = 18 }: { of: keyof typeof SIGNS; size?: number }) {
  const [old, path] = SIGNS[of];
  if (!useFresh() && old) return <>{old}</>;
  return (
    <svg className="md-sign" viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth={of === "swords" ? 1.6 : 2.4} strokeLinecap="round" strokeLinejoin="round">
      <path d={path} />
    </svg>
  );
}
