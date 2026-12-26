/** The drawn signs on buttons: a character would turn into an emoji on some phones. */
const SIGNS = {
  close: "M5.5 5.5l13 13M18.5 5.5l-13 13",
  menu: "M4 6.5h16M4 12h16M4 17.5h16",
  back: "M20 12H4.5M10.5 5.5L4 12l6.5 6.5",
  check: "M4.5 12.5l5 5.5L19.5 6",
  up: "M5 15.5l7-7 7 7",
  down: "M5 8.5l7 7 7-7",
  prev: "M15.5 4.5L8 12l7.5 7.5",
  next: "M8.5 4.5L16 12l-7.5 7.5",
  here: "M4 12h15M12.5 5.5L19 12l-6.5 6.5",
  plus: "M12 4.5v15M4.5 12h15",
  minus: "M4.5 12h15",
  whole: "M14 4.5h5.5V10M10 19.5H4.5V14M19.5 4.5L13.5 10.5M4.5 19.5l6-6",
  swords: "M4.5 4.5l12 12M4.5 4.5l.7 3.6L15 18M4.5 4.5l3.6.7L18 15M13 19.500l6.5-6.500M16.8 16.800l3.2 3.200M19.5 4.500l-6.3 6.300M19.5 4.500l-.7 3.6-3.6 3.600M19.5 4.500l-3.6.7-3.6 3.600M8.7 15l-1.5 1.500M4.5 13l6.5 6.500M7.2 16.800L4 20",
  history: "M4 12a8 8 0 1 0 2.6-5.9M4 3.5v4h4M12 8v4.5l3 2",
  // The buttons on the map: all line, of one weight.
  alliance: "M12 2.5l1.9 5 4.8-2.2-2.2 4.8 5 1.9-5 1.9 2.2 4.8-4.8-2.2-1.9 5-1.9-5-4.8 2.2 2.2-4.8-5-1.9 5-1.9-2.2-4.8 4.8 2.2z",
  shadow: "M2.5 12C5.5 7.5 8.5 5.5 12 5.500s6.5 2 9.5 6.500c-3 4.5-6 6.5-9.5 6.500S5.5 16.5 2.5 12zM12 9v6",
  log: "M7 20.500h10a2.5 2.5 0 0 0 2.5-2.500V6A2.5 2.5 0 0 0 17 3.500H7A2.5 2.5 0 0 0 4.5 6v12A2.5 2.5 0 0 0 7 20.500zM8.5 8.500h7M8.5 12h7M8.5 15.500h4",
  chat: "M6 4.500h12A2.5 2.5 0 0 1 20.5 7v7a2.5 2.5 0 0 1-2.5 2.500h-6l-4.5 4v-4H6A2.5 2.5 0 0 1 3.5 14V7A2.5 2.5 0 0 1 6 4.500zM8 10.500h8",
  table: "M3 6.500h6.500L6 10.700a3.4 3.4 0 1 1-3.2 5M14 6.500v11h2a5.5 5.5 0 0 0 0-11z",
  flat: "M3 9.300a3.2 3.2 0 1 1 5.7 2L3 17.500h6.700M14 6.500v11h2a5.5 5.5 0 0 0 0-11z",
};

export function Sign({ of, size = 18 }: { of: keyof typeof SIGNS; size?: number }) {
  return (
    <svg className="md-sign" viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth={of === "swords" ? 1.6 : size < 24 ? 2.4 : 2} strokeLinecap="round" strokeLinejoin="round">
      <path d={SIGNS[of]} />
    </svg>
  );
}
