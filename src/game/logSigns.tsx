import type { Row } from "./logRows";

/** The same two signs in the list and on the timeline: a hit, and a banner raised. */
export const HitSign = ({ size = 15 }: { size?: number }) => (
  <svg className="st-sign" viewBox="0 0 16 16" width={size} height={size} aria-hidden="true">
    <circle cx="8" cy="8" r="6.3" fill="none" stroke="currentColor" strokeWidth="2.2" />
    <circle cx="8" cy="8" r="2.4" fill="currentColor" />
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

/** The timeline: a slider, as under a video. */
export const TimelineSign = () => (
  <svg viewBox="0 0 24 24" width={24} height={24} aria-hidden="true" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
    <path d="M2.5 12h19" />
    <circle cx="14.5" cy="12" r="5" fill="currentColor" stroke="none" />
  </svg>
);
