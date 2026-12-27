// The safety net under the whole game: an error while the screen is drawn
// would otherwise leave an empty page, with no way back. In its place the
// player reads what happened and finds a way out: back to the menu, or, when
// the battle itself will not open, putting it aside and starting afresh. The
// battle is never thrown away: put aside, it is kept under a key of its own.

import * as React from "react";
import { reportError } from "./errorReport";
import { SERVER } from "./online";

/** Where the game keeps the battle in progress (as in MordauntedGame). */
const STORAGE_KEY = "mordaunted:v1";
/** Where a battle put aside after an error is kept, for a later version to open (or to send in with a bug report). */
export const ASIDE_KEY = "mordaunted:v1:aside";

/** The game's own page, without ?tutorial or an invite: it opens on the start screen. */
const menuUrl = () => `${import.meta.env.BASE_URL}play/`;

/** Keep the battle in progress aside, so that the game opens without it. */
export function putBattleAside(): boolean {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === null) return false;
    localStorage.setItem(ASIDE_KEY, raw);
    localStorage.removeItem(STORAGE_KEY);
    return true;
  } catch {
    return false;
  }
}

interface State {
  error: Error | null;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode; onMenu?: () => void }, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: unknown): State {
    return { error: error instanceof Error ? error : new Error(String(error)) };
  }

  componentDidCatch(error: unknown, info: React.ErrorInfo) {
    console.error("Mordaunted could not draw the screen:", error, info.componentStack);
    reportError(error, "screen");
  }

  private menu = () => (this.props.onMenu ? this.props.onMenu() : window.location.assign(menuUrl()));

  private aside = () => {
    putBattleAside();
    this.menu();
  };

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    return (
      <div className="md-root md-crash" role="alert">
        <div className="md-crash-card">
          <h1>Something went wrong</h1>
          <p>The game could not draw this screen. Your battle is still saved on this device.{SERVER && " The error has been sent to us, without your name."}</p>
          <div className="md-row">
            <button className="md-btn md-primary" onClick={this.menu}>
              Back to your battles
            </button>
          </div>
          <p className="md-muted">
            If the battle will not open again, put it aside: the game then starts afresh. The battle is kept on this device, not thrown away.
          </p>
          <div className="md-row">
            <button className="md-btn" onClick={this.aside}>
              Put the battle aside
            </button>
          </div>
          <details>
            <summary>What went wrong</summary>
            <pre>{error.message}</pre>
          </details>
        </div>
      </div>
    );
  }
}
