import React from "react";
import { Sign } from "./Sign";

/** A battle as it is copied: its start, every order and when each was given, and any change of its rules on the way. */
export function battleRecord(saved: { mode: string; ai?: string; me?: 0 | 1; start: unknown; actions: unknown[]; startedAt?: number; times?: number[]; rules?: unknown[] }): string {
  return JSON.stringify({
    v: 1,
    mode: saved.mode,
    ai: saved.ai ?? null,
    ...(saved.me ? { me: saved.me } : {}),
    startedAt: saved.startedAt ?? null,
    start: saved.start,
    actions: saved.actions,
    ...(saved.rules?.length ? { rules: saved.rules } : {}),
    times: saved.times ?? null,
  });
}

/**
 * Copies a finished battle's record, to send to the makers: how long people
 * take over their orders helps tune the computer opponent. Where copying is
 * not allowed, the record shows in a field to copy by hand.
 */
export function CopyRecord({ record }: { record: () => string }) {
  const [state, setState] = React.useState<null | "ok" | { text: string }>(null);
  const timer = React.useRef(0);
  React.useEffect(() => () => window.clearTimeout(timer.current), []);
  const copy = async () => {
    const text = record();
    window.clearTimeout(timer.current);
    try {
      await navigator.clipboard.writeText(text);
      setState("ok");
      timer.current = window.setTimeout(() => setState(null), 2500);
    } catch {
      setState({ text });
    }
  };
  return (
    <div className="md-center md-note">
      <button className="md-link-btn" title="Copies this battle with the time of each order, to help tune the computer opponent" onClick={() => void copy()}>
        {state === "ok" ? <>Record copied <Sign of="check" size={16} /></> : "Copy record"}
      </button>
      {state && state !== "ok" && (
        <>
          <p className="md-muted">Copying is not allowed here: select the record below and copy it.</p>
          <textarea className="md-input" readOnly rows={3} value={state.text} onFocus={(e) => e.currentTarget.select()} aria-label="Battle record" />
        </>
      )}
    </div>
  );
}
