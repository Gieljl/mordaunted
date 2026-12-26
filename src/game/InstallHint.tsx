import { Sign } from "../voorstel/Sign";
import * as React from "react";
import { isAndroid, isIos, isStandalone } from "./device";
import { MordauntedLogo } from "./Glyph";

const OFF_KEY = "mordaunted:install-hint-off";
const dismissed = () => {
  try {
    return localStorage.getItem(OFF_KEY) !== null;
  } catch {
    return false;
  }
};

/** In the camp, on a phone's browser: the game can stand on the Home Screen. Gone for good once closed. */
export function InstallHint({ onShow }: { onShow: () => void }) {
  const [off, setOff] = React.useState(dismissed);
  if (off || isStandalone() || !(isIos() || isAndroid())) return null;
  const close = () => {
    setOff(true);
    try {
      localStorage.setItem(OFF_KEY, "1");
    } catch {
      /* no storage: it shows again next time */
    }
  };
  return (
    <section className="md-install" aria-label="Add to Home Screen">
      <span className="md-install-icon">
        <MordauntedLogo size={38} />
      </span>
      <p>
        <b>Play it as an app</b>
        <span>Full screen, and told when it is your move.</span>
      </p>
      <button className="md-btn md-primary" onClick={onShow} aria-label="Add to Home Screen: show how">
        Add
      </button>
      <button className="md-icon" onClick={close} aria-label="Close" title="Don't show this again">
        <Sign of="close" />
      </button>
    </section>
  );
}
