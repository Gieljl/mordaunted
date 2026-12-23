// The three proposals for the tutorial's guide, picked with ?guide=bar, ?guide=bubble or ?guide=trail.
export type GuideStyle = "bar" | "bubble" | "trail";
const asked = typeof location === "undefined" ? null : new URLSearchParams(location.search).get("guide");
export const GUIDE: GuideStyle = asked === "bubble" || asked === "trail" ? asked : "bar";
