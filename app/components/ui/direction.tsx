"use client";

import { DirectionProvider as RadixDirectionProvider } from "@radix-ui/react-direction";
import { createContext, useContext, useRef, useSyncExternalStore, type ReactNode } from "react";

export type Direction = "ltr" | "rtl";

/** `null` = no boundary above; `undefined` = inside one, no direction anywhere. */
const DirectionContext = createContext<Direction | undefined | null>(null);

/**
 * An explicit `dir` wins; unset, the nearest `dir` around it (live). Also feeds
 * Radix's direction context, which portaled menus and selects read.
 */
export function DirectionBoundary({ dir, children }: { dir?: Direction; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const inherited = useSyncExternalStore(
    dir ? noSubscription : subscribeDir,
    () => (dir ? undefined : readDir(ref.current)),
    serverDir,
  );
  const resolved = dir ?? inherited;
  // Always rendered (unresolved = LTR, the HTML default) so resolving after
  // hydration never swaps the element type and remounts the subtree.
  return (
    <DirectionContext.Provider value={resolved}>
      <RadixDirectionProvider dir={resolved ?? "ltr"}>
        <div ref={ref} dir={dir} className="contents">
          {children}
        </div>
      </RadixDirectionProvider>
    </DirectionContext.Provider>
  );
}

/** The enclosing boundary's direction; outside one, the page's. */
export function useDirection(): Direction | undefined {
  const boundaryDir = useContext(DirectionContext);
  const inBoundary = boundaryDir !== null;
  const pageDir = useSyncExternalStore(
    inBoundary ? noSubscription : subscribeDir,
    inBoundary ? serverDir : readPageDir,
    serverDir,
  );
  return inBoundary ? boundaryDir : pageDir;
}

const serverDir = (): Direction | undefined => undefined;
const readPageDir = () => readDir(null);
const noSubscription = () => () => {};

/** The nearest valid `dir` per the HTML rules (case-insensitive, `auto`, invalid skipped). */
function readDir(from: Element | null): Direction | undefined {
  let host = (from ?? document.documentElement).closest("[dir]");
  while (host) {
    const value = host.getAttribute("dir")?.trim().toLowerCase();
    if (value === "rtl" || value === "ltr") return value;
    if (value === "auto") return getComputedStyle(host).direction === "rtl" ? "rtl" : "ltr";
    host = host.parentElement?.closest("[dir]") ?? null;
  }
  return undefined;
}

// One page-wide observer shared by every subscriber.
const listeners = new Set<() => void>();
let observer: MutationObserver | null = null;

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
