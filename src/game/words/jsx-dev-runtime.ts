// The same as jsx-runtime.ts, for `yarn dev` and the tests.
import type * as React from "react";
import { Fragment, jsxDEV as plain } from "react/jsx-dev-runtime";
import { inWords } from "./jsx-runtime";

export { Fragment };
export type { JSX } from "react/jsx-runtime";

export const jsxDEV = (type: React.ElementType, props: Parameters<typeof inWords>[0], key: string | undefined, many: boolean, source?: object, self?: unknown) =>
  (plain as (...all: unknown[]) => React.ReactElement)(type, inWords(props), key, many, source, self);
