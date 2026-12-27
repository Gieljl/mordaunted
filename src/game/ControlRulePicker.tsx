// The choice of control rule: the three Undaunted rules for capturing an
// objective with enemy units on it. Offered when a battle starts, and in the
// settings during a battle (read-only where it cannot change: online and in
// the tutorial).

import * as React from "react";
import { CONTROL_ORDER, CONTROL_RULES, ControlRule, DEFAULT_CONTROL } from "./engine/data";

const CONTROL_KEY = "mordaunted:control";

/** The control rule last picked on this device, for the next battle (the default, Normandy, until one is picked). */
export function storedControl(): ControlRule {
  try {
    const rule = localStorage.getItem(CONTROL_KEY);
    return rule && rule in CONTROL_RULES ? (rule as ControlRule) : DEFAULT_CONTROL;
  } catch {
    return DEFAULT_CONTROL;
  }
}

export function storeControl(rule: ControlRule) {
  try {
    localStorage.setItem(CONTROL_KEY, rule);
  } catch {
    /* not remembered: the next battle offers the default again */
  }
}

/** The rules side by side, and the chosen one in a sentence (the rulebook has it in full). Without `set` it only shows the rule. */
export function ControlRulePicker({ value, set, note }: { value: ControlRule; set?: (rule: ControlRule) => void; note?: React.ReactNode }) {
  const rule = CONTROL_RULES[value];
  return (
    <>
      <div className={set ? "md-seg" : "md-seg md-seg-fixed"} role="group" aria-label="Control rule">
        {CONTROL_ORDER.map((r) => (
          <button key={r} aria-pressed={value === r} className={value === r ? "md-seg-on" : undefined} disabled={!set} onClick={() => set?.(r)}>
            {CONTROL_RULES[r].name}
            {r === DEFAULT_CONTROL && <span className="md-seg-sub">default</span>}
          </button>
        ))}
      </div>
      <p className="md-muted md-note">{rule.short}</p>
      {note && <p className="md-muted md-note">{note}</p>}
    </>
  );
}
