"use client";

import { createContext, useContext, useRef, useSyncExternalStore, type ReactNode } from "react";

import type { FormConfig } from "./types/types";

type FormDir = FormConfig["dir"];

/** `null` = no provider above; `undefined` = inside one, no direction anywhere. */
const FormDirectionContext = createContext<FormDir | null>(null);

/**
 * Resolves a form's text direction and supplies it to its fields, which pass
 * it on to what renders outside the form — popovers, select menus and
 * calendars portal to <body>. An explicit `dir` wins; unset, the form follows
 * the nearest `dir` around it (a page wrapper, or <html> after a language
 * switch) and keeps following it when that changes.
 */
export function FormDirectionProvider({ dir, children }: { dir?: FormDir; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const inherited = useSyncExternalStore(
    dir ? noSubscription : subscribeDir,
    () => (dir ? undefined : readDir(ref.current)),
    serverDir,
  );
  return (
    <FormDirectionContext.Provider value={dir ?? inherited}>
      <div ref={ref} dir={dir} className="contents">
        {children}
      </div>
    </FormDirectionContext.Provider>
  );
}

/** The enclosing form's direction; outside a form shell, the page's. */
export function useFormDirection(): FormDir {
  const formDir = useContext(FormDirectionContext);
  const inForm = formDir !== null;
  const pageDir = useSyncExternalStore(
    inForm ? noSubscription : subscribeDir,
    inForm ? serverDir : readPageDir,
    serverDir,
  );
  return inForm ? formDir : pageDir;
}

const serverDir = (): FormDir => undefined;
const readPageDir = (): FormDir => readDir(null);
const noSubscription = () => () => {};

/**
 * The nearest declared direction, by the HTML rules: keywords are
 * case-insensitive, `auto` is resolved by the browser from the content, and an
 * invalid value is ignored in favour of the next ancestor. `undefined` when
 * nothing declares one.
 */
function readDir(from: Element | null): FormDir {
  let host = (from ?? document.documentElement).closest("[dir]");
  while (host) {
    const value = host.getAttribute("dir")?.trim().toLowerCase();
    if (value === "rtl" || value === "ltr") return value;
    if (value === "auto") return getComputedStyle(host).direction === "rtl" ? "rtl" : "ltr";
    host = host.parentElement?.closest("[dir]") ?? null;
  }
  return undefined;
}

// One observer for the whole page, shared by every subscribed form.
const listeners = new Set<() => void>();
let observer: MutationObserver | null = null;

/** Any `dir` change in the page can change what a form inherits. */
function subscribeDir(onChange: () => void): () => void {
  listeners.add(onChange);
  if (!observer) {
    observer = new MutationObserver(() => listeners.forEach((notify) => notify()));
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["dir"], subtree: true });
  }
  return () => {
    listeners.delete(onChange);
    if (listeners.size === 0) {
      observer?.disconnect();
      observer = null;
    }
  };
}
