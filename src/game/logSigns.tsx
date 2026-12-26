import type { Row } from "./logRows";

/** The same two signs in the list and on the timeline: a hit, and a banner raised. */
export const HitSign = ({ size = 15 }: { size?: number }) => (
  <svg className="st-sign" viewBox="0 0 16 16" width={size} height={size} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round">
    <path d="M2 2l9.500 9.500M14 2l-9.500 9.500M9 13.500l4.500-4.500M2.500 9l4.500 4.500M12 12l2 2M4 12l-2 2" />
  </svg>
);
export const BannerSign = ({ size = 15 }: { size?: number }) => (
  <svg className="st-sign" viewBox="0 0 16 16" width={size} height={size} aria-hidden="true" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
    <path d="M3.500 14.500v-13" strokeWidth="1.900" />
    <path d="M4 2.200h10l-2.800 3.300 2.800 3.300H4z" fill="currentColor" />
  </svg>
);

/** A hit or a banner raised. */
export const isKey = (row: Row) => !!row.vp || (!!row.roll && row.roll.result !== "Miss");

/** The timeline: the rounds, and a dot at the moment on the map. */
export const TimelineSign = () => (
  <svg viewBox="0 0 32 24" width={32} height={24} aria-hidden="true" fill="currentColor">
    <g fontFamily="Georgia, serif" fontSize="13" fontWeight="700" textAnchor="middle">
      <text x="5" y="12">1</text>
      <text x="16" y="12">2</text>
      <text x="27" y="12">3</text>
    </g>
    <path d="M2 19h28" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
    <circle cx="16" cy="19" r="3.6" />
  </svg>
);
