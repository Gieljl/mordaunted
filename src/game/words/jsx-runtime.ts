// The texts of a component in the words of the world on screen.
//
// 1944 calls a hex a tile and a company a squad (TERMS in worlds/ww2.ts). A file that speaks of such things starts with
//
//   /** @jsxImportSource ./words */
//
// and then every text it draws goes through `say` by itself: what stands in its elements, and their aria-label, title
// and alt. Its texts stay written as they are, in the words of Middle-earth. For a text that is made elsewhere (a
// string for another component, a file without elements) call `say`.
//
// Not for a file that draws what a player wrote, such as a name or a message; where one does all the same, that
// element has `translate="no"`.
import type * as React from "react";
import { Fragment, jsx as plainJsx, jsxs as plainJsxs } from "react/jsx-runtime";
import { ownWords, say } from "../world";

export { Fragment };
export type { JSX } from "react/jsx-runtime";

type Props = Record<string, unknown> & { children?: React.ReactNode };
const isText = (child: unknown): child is string | number => typeof child === "string" || typeof child === "number";
/** Nothing on screen: `n > 1 && "es"`. */
const isNothing = (child: unknown) => child === null || child === undefined || typeof child === "boolean";

/** Texts beside each other are one text (`{n} hex{n === 1 ? "" : "es"}`): it takes the place of the first, and the others are empty. */
function worded(children: unknown[]): unknown[] {
  let out = children;
  for (let i = 0; i < children.length; i++) {
    if (!isText(children[i])) continue;
    const from = i;
    let text = "";
    for (; i < children.length && (isText(children[i]) || isNothing(children[i])); i++) if (isText(children[i])) text += children[i];
    const here = say(text);
    if (here === text) continue;
    if (out === children) out = [...children];
    for (let k = from; k < i; k++) if (isText(out[k])) out[k] = k === from ? here : "";
  }
  return out;
}

const NAMED = ["aria-label", "title", "alt"];
export function inWords(props: Props): Props {
  if (!ownWords() || props.translate === "no") return props;
  const { children } = props;
  const out: Props = { ...props };
  if (typeof children === "string") out.children = say(children);
  else if (Array.isArray(children)) out.children = worded(children) as React.ReactNode;
  for (const name of NAMED) if (typeof out[name] === "string") out[name] = say(out[name]);
  return out;
}

export const jsx = (type: React.ElementType, props: Props, key?: string) => plainJsx(type, inWords(props), key);
export const jsxs = (type: React.ElementType, props: Props, key?: string) => plainJsxs(type, inWords(props), key);
