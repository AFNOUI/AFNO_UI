/**
 * Custom Pointer DnD — Context Provider (shared library).
 *
 * Promoted from `src/components/kanban/dnd` so it can power any builder
 * (kanban, table rows, page-builder canvas, column reordering, …).
 *
 * Improvements over the kanban-only version:
 *   - **Axis-aware autoscroll.** A zone may declare `axis: "x"|"y"|"both"`.
 *     The provider scrolls the nearest scrollable ancestor on the matching
 *     axis when the pointer hugs an edge.
 *   - **Axis-aware index resolver.** When `axis: "x"` we compare X midpoints
 *     instead of Y, so horizontal lists (kanban columns, table column reorder)
 *     compute the correct insertion index.
 *   - Same single-render-per-slot-change flicker-killer as before.
 *   - Same Escape-to-cancel and pointer-event coverage.
 */
import {
  useRef,
  useMemo,
  useState,
  useEffect,
  useContext,
  useCallback,
  createContext,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";

import type {
  HoverState,
  DragSnapshot,
  DndContextValue,
  ZoneRegistration,
} from "./types";

const DndCtx = createContext<DndContextValue | null>(null);

const AUTOSCROLL_EDGE = 56;
const AUTOSCROLL_MAX_SPEED = 18;

/** Shared listener identity so add/removeEventListener actually pair up. */
function preventBrowserDefault(event: Event) {
  event.preventDefault();
}

function findScrollableAncestor(
  el: HTMLElement | null,
  axis: "x" | "y" | "both",
): HTMLElement | Window {
  let node: HTMLElement | null = el;
  while (node && node !== document.body) {
    const style = window.getComputedStyle(node);
    const overflowY = style.overflowY;
    const overflowX = style.overflowX;
    const scrollableY = (overflowY === "auto" || overflowY === "scroll" || overflowY === "overlay") && node.scrollHeight > node.clientHeight;
    const scrollableX = (overflowX === "auto" || overflowX === "scroll" || overflowX === "overlay") && node.scrollWidth > node.clientWidth;
    if (axis === "y" && scrollableY) return node;
    if (axis === "x" && scrollableX) return node;
    if (axis === "both" && (scrollableX || scrollableY)) return node;
    node = node.parentElement;
  }
  return window;
}

function getScrollRect(target: HTMLElement | Window): DOMRect {
  if (target === window) {
    return new DOMRect(0, 0, window.innerWidth, window.innerHeight);
  }
  return (target as HTMLElement).getBoundingClientRect();
}

function scrollBy(target: HTMLElement | Window, dx: number, dy: number) {
  if (target === window) window.scrollBy(dx, dy);
  else {
    (target as HTMLElement).scrollTop += dy;
    (target as HTMLElement).scrollLeft += dx;
  }
}

function getDragCenter(snap: DragSnapshot) {
  return {
    x: snap.clientX - snap.offsetX + snap.width / 2,
    y: snap.clientY - snap.offsetY + snap.height / 2,
  };
}


function getZoneItems(zoneEl: HTMLElement): HTMLElement[] {
  return Array.from(zoneEl.querySelectorAll<HTMLElement>('[data-dnd-item="true"]')).filter((el) => {
    const nearestZone = el.closest<HTMLElement>("[data-dnd-zone]");
    return nearestZone === zoneEl;
  });
}

interface Slot {
  el: HTMLElement;
  rect: DOMRect;
}

/** A zone's item boxes, relative to its scrolled content origin. */
interface ZoneLayout {
  items: HTMLElement[];
  offsets: { x: number; y: number; width: number; height: number }[];
}

/** An item's box without the "make room" translate. */
function layoutRect(el: HTMLElement): DOMRect {
  const rect = el.getBoundingClientRect();
  const transform = window.getComputedStyle(el).transform;
  if (!transform || transform === "none") return rect;
  const { m41: dx, m42: dy } = new DOMMatrixReadOnly(transform);
  return new DOMRect(rect.x - dx, rect.y - dy, rect.width, rect.height);
}

function measureZone(zoneEl: HTMLElement): ZoneLayout {
  const zoneRect = zoneEl.getBoundingClientRect();
  const items = getZoneItems(zoneEl);
  const offsets = items.map((el) => {
    const r = layoutRect(el);
    return {
      x: r.left - zoneRect.left + zoneEl.scrollLeft,
      y: r.top - zoneRect.top + zoneEl.scrollTop,
      width: r.width,
      height: r.height,
    };
  });
  return { items, offsets };
}

/**
 * The cached layout once items were added mid-drag (e.g. a column loading more).
 * Appended items in a vertical list are placed after the last known one with the
 * list's own gap, so a placeholder shown now can't skew them; else re-measure.
 */
function refreshLayout(zoneEl: HTMLElement, layout: ZoneLayout, axis: "x" | "y" | "grid"): ZoneLayout {
  const items = getZoneItems(zoneEl);
  const known = layout.items.length;
  if (items.length === known && items.every((el, i) => el === layout.items[i])) return layout;
  const appended = axis === "y" && known > 0 && items.length > known && layout.items.every((el, i) => el === items[i]);
  if (!appended) return measureZone(zoneEl);
  const fresh = measureZone(zoneEl);
  const old = layout.offsets;
  let gap = 0;
  for (let i = known - 1; i > 0; i -= 1) {
    if (old[i].height > 0 && old[i - 1].height > 0) {
      gap = Math.max(0, old[i].y - (old[i - 1].y + old[i - 1].height));
      break;
    }
  }
  const last = old[known - 1];
  const shift = last.y + last.height + gap - fresh.offsets[known].y;
  return { items, offsets: [...old, ...fresh.offsets.slice(known).map((o) => ({ ...o, y: o.y + shift }))] };
}

/**
 * Sibling slots from the layout measured when the drag first entered the zone,
 * so placeholders reflowing the zone can't move the target under a still pointer.
 */
function visibleSlots(zoneEl: HTMLElement, layout: ZoneLayout): Slot[] {
  const zoneRect = zoneEl.getBoundingClientRect();
  const originX = zoneRect.left - zoneEl.scrollLeft;
  const originY = zoneRect.top - zoneEl.scrollTop;
  const slots: Slot[] = [];
  layout.items.forEach((el, i) => {
    if (el.dataset.dragging === "true") return;
    const o = layout.offsets[i];
    slots.push({ el, rect: new DOMRect(originX + o.x, originY + o.y, o.width, o.height) });
  });
  return slots;
}

/** Nearest row to the pointer, then the first slot whose midpoint is past it in reading order. */
function resolveRowIndex(slots: Slot[], clientX: number, clientY: number, isRtl: boolean): number {
  const rows: { start: number; end: number; top: number; bottom: number }[] = [];
  slots.forEach(({ rect }, i) => {
    const row = rows[rows.length - 1];
    if (row && rect.top < row.bottom && rect.bottom > row.top) {
      row.end = i;
      row.top = Math.min(row.top, rect.top);
      row.bottom = Math.max(row.bottom, rect.bottom);
    } else {
      rows.push({ start: i, end: i, top: rect.top, bottom: rect.bottom });
    }
  });
  let row = rows[0];
  let best = Infinity;
  for (const r of rows) {
    const distance = clientY < r.top ? r.top - clientY : clientY > r.bottom ? clientY - r.bottom : 0;
    if (distance < best) {
      best = distance;
      row = r;
    }
  }
  for (let i = row.start; i <= row.end; i += 1) {
    const { rect } = slots[i];
    const mid = rect.left + rect.width / 2;
    if (isRtl ? clientX > mid : clientX < mid) return i;
  }
  return row.end + 1;
}

function isRtlZone(zoneEl: HTMLElement, axis: "x" | "y" | "grid"): boolean {
  return axis !== "y" && window.getComputedStyle(zoneEl).direction === "rtl";
}

/**
 * The start or end when the pointer is past either end of the list, so an edge
 * drop doesn't depend on where the item was grabbed; otherwise null.
 */
function edgeIndex(slots: Slot[], x: number, y: number, axis: "x" | "y" | "grid", isRtl: boolean): number | null {
  if (slots.length === 0) return 0;
  const first = slots[0].rect;
  const last = slots[slots.length - 1].rect;
  if (axis !== "x") {
    if (y < first.top) return 0;
    if (y > last.bottom) return slots.length;
    if (axis === "y" || last.top >= first.bottom) return null;
  }
  if (isRtl ? x > first.right : x < first.left) return 0;
  if (isRtl ? x < last.left : x > last.right) return slots.length;
  return null;
}

/** Insertion index among `slots` (dragged item excluded): Y midpoints, or rows in reading order. */
function resolveDropIndex(
  zoneEl: HTMLElement,
  slots: Slot[],
  clientX: number,
  clientY: number,
  axis: "x" | "y" | "grid",
): number {
  if (slots.length === 0) return 0;
  if (axis === "y") {
    const index = slots.findIndex(({ rect }) => clientY < rect.top + rect.height / 2);
    return index === -1 ? slots.length : index;
  }
  return resolveRowIndex(slots, clientX, clientY, isRtlZone(zoneEl, axis));
}

interface ProviderProps {
  children: ReactNode;
  onDragStart?: (snap: DragSnapshot) => void;
  onDragEnd?: (snap: DragSnapshot, dropped: boolean) => void;
  /**
   * Disable the smooth "make room" sibling translation animations.
   * Defaults to false. The provider also auto-disables animations when the
   * OS reports `prefers-reduced-motion: reduce`, regardless of this prop.
   */
  reduceMotion?: boolean;
}

export function DndProvider({ children, onDragStart, onDragEnd, reduceMotion = false }: ProviderProps) {
  const zonesRef = useRef<Map<string, ZoneRegistration>>(new Map());
  const [active, setActive] = useState<DragSnapshot | null>(null);
  const [hover, setHover] = useState<HoverState | null>(null);
  const [overlay, setOverlay] = useState<{ x: number; y: number; node: ReactNode } | null>(null);
  const [systemReducedMotion, setSystemReducedMotion] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setSystemReducedMotion(mq.matches);
    update();
    mq.addEventListener?.("change", update);
    return () => mq.removeEventListener?.("change", update);
  }, []);

  const animationsEnabled = !reduceMotion && !systemReducedMotion;

  const activeRef = useRef<DragSnapshot | null>(null);
  const hoverRef = useRef<HoverState | null>(null);
  const dropZoneCacheRef = useRef<{ zone: ZoneRegistration; rect: DOMRect } | null>(null);
  const rehoverRef = useRef<(() => void) | null>(null);

  useEffect(() => { activeRef.current = active; }, [active]);
  useEffect(() => { hoverRef.current = hover; }, [hover]);

  const registerZone = useCallback((registration: ZoneRegistration) => {
    zonesRef.current.set(registration.id, registration);
    return () => {
      zonesRef.current.delete(registration.id);
    };
  }, []);

  const findZoneAt = useCallback((clientX: number, clientY: number, snap: DragSnapshot) => {
    let result: { zone: ZoneRegistration; rect: DOMRect } | null = null;
    for (const zone of zonesRef.current.values()) {
      if (zone.accepts && !zone.accepts(snap)) continue;
      const rect = zone.element.getBoundingClientRect();
      if (
        clientX >= rect.left &&
        clientX <= rect.right &&
        clientY >= rect.top &&
        clientY <= rect.bottom
      ) {
        if (!result || rect.width * rect.height < result.rect.width * result.rect.height) {
          result = { zone, rect };
        }
      }
    }
    return result;
  }, []);

  // Auto-scroll near an edge. Each axis scrolls its own nearest scroller under the
  // pointer, so a card scrolls its column vertically and the board horizontally.
  useEffect(() => {
    if (!active) return;
    let rafId = 0;
    let lastX = active.clientX;
    let lastY = active.clientY;

    const edgeSpeed = (pos: number, start: number, end: number) => {
      const fromStart = pos - start;
      const fromEnd = end - pos;
      if (fromStart > 0 && fromStart < AUTOSCROLL_EDGE) return -((AUTOSCROLL_EDGE - fromStart) / AUTOSCROLL_EDGE) * AUTOSCROLL_MAX_SPEED;
      if (fromEnd > 0 && fromEnd < AUTOSCROLL_EDGE) return ((AUTOSCROLL_EDGE - fromEnd) / AUTOSCROLL_EDGE) * AUTOSCROLL_MAX_SPEED;
      return 0;
    };

    const tick = () => {
      const origin =
        (document.elementFromPoint(lastX, lastY) as HTMLElement | null) ?? dropZoneCacheRef.current?.zone.element ?? null;
      const yTarget = findScrollableAncestor(origin, "y");
      const xTarget = findScrollableAncestor(origin, "x");
      const yRect = getScrollRect(yTarget);
      const xRect = getScrollRect(xTarget);
      const dy = edgeSpeed(lastY, yRect.top, yRect.bottom);
      const dx = edgeSpeed(lastX, xRect.left, xRect.right);
      if (xTarget === yTarget) {
        if (dx !== 0 || dy !== 0) scrollBy(xTarget, dx, dy);
      } else {
        if (dy !== 0) scrollBy(yTarget, 0, dy);
        if (dx !== 0) scrollBy(xTarget, dx, 0);
      }
      if (dx !== 0 || dy !== 0) rehoverRef.current?.();
      rafId = requestAnimationFrame(tick);
    };

    const trackPos = (event: PointerEvent) => {
      lastX = event.clientX;
      lastY = event.clientY;
    };
    window.addEventListener("pointermove", trackPos, { passive: true });
    rafId = requestAnimationFrame(tick);

    return () => {
      window.removeEventListener("pointermove", trackPos);
      cancelAnimationFrame(rafId);
    };
  }, [active]);

  const beginDrag = useCallback<DndContextValue["beginDrag"]>((payload, pointerEvent) => {
    const snap: DragSnapshot = {
      id: payload.id,
      data: payload.data,
      clientX: pointerEvent.clientX,
      clientY: pointerEvent.clientY,
      width: payload.width,
      height: payload.height,
      offsetX: payload.offsetX,
      offsetY: payload.offsetY,
      sourceLeft: payload.sourceLeft,
      sourceTop: payload.sourceTop,
      sourceRight: payload.sourceRight,
      sourceBottom: payload.sourceBottom,
      dir: payload.dir,
      previewNode: payload.preview ? payload.preview() : null,
    };
    setActive(snap);
    setOverlay({
      x: pointerEvent.clientX,
      y: pointerEvent.clientY,
      node: snap.previewNode,
    });
    if (typeof document !== "undefined") {
      document.body.style.cursor = "grabbing";
      document.body.style.userSelect = "none";
      document.body.style.setProperty("-webkit-user-select", "none");

      window.getSelection?.()?.removeAllRanges();
      document.addEventListener("selectstart", preventBrowserDefault);
      // Blocks the native HTML5 drag that images/links inside a card would
      // otherwise start, which fights the pointer-based drag.
      document.addEventListener("dragstart", preventBrowserDefault);
    }
    onDragStart?.(snap);

    let dropped = false;
    const layouts = new Map<HTMLElement, ZoneLayout>();
    const slotsOf = (zoneEl: HTMLElement, axis: "x" | "y" | "grid"): Slot[] => {
      const cached = layouts.get(zoneEl);
      const layout = cached ? refreshLayout(zoneEl, cached, axis) : measureZone(zoneEl);
      if (layout !== cached) layouts.set(zoneEl, layout);
      return visibleSlots(zoneEl, layout);
    };

    const handleMove = (event: PointerEvent) => {
      const next: DragSnapshot = { ...snap, clientX: event.clientX, clientY: event.clientY };
      activeRef.current = next;
      setOverlay((prev) => (prev ? { ...prev, x: event.clientX, y: event.clientY } : prev));
      updateHover(next);
    };
    rehoverRef.current = () => {
      if (activeRef.current) updateHover(activeRef.current);
    };

    function updateHover(next: DragSnapshot) {
      // A handle at the item's edge can leave the pointer outside the zone its centre is over.
      const dragCenter = getDragCenter(next);
      const found =
        findZoneAt(next.clientX, next.clientY, next) ?? findZoneAt(dragCenter.x, dragCenter.y, next);
      dropZoneCacheRef.current = found;

      if (!found) {
        if (hoverRef.current !== null) {
          hoverRef.current = null;
          setHover(null);
        }
        return;
      }

      const zoneAxis = found.zone.axis;
      const axis = (zoneAxis === "x" ? "x" : zoneAxis === "grid" ? "grid" : "y") as "x" | "y" | "grid";
      const sourceIndex = found.zone.getItemIndex?.(next) ?? undefined;
      const prevHover = hoverRef.current;
      const slots = slotsOf(found.zone.element, axis);
      const index =
        edgeIndex(slots, next.clientX, next.clientY, axis, isRtlZone(found.zone.element, axis)) ??
        resolveDropIndex(found.zone.element, slots, dragCenter.x, dragCenter.y, axis);
      const nextHover: HoverState = { zoneId: found.zone.id, index, sourceIndex };
      if (!prevHover || prevHover.zoneId !== nextHover.zoneId || prevHover.index !== nextHover.index || prevHover.sourceIndex !== nextHover.sourceIndex) {
        hoverRef.current = nextHover;
        setHover(nextHover);
      }
    }

    const cleanup = () => {
      rehoverRef.current = null;
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleUp);
      window.removeEventListener("pointercancel", handleCancel);
      window.removeEventListener("keydown", handleKey);
      activeRef.current = null;
      hoverRef.current = null;
      dropZoneCacheRef.current = null;
      setActive(null);
      setHover(null);
      setOverlay(null);
      if (typeof document !== "undefined") {
        document.body.style.cursor = "";
        document.body.style.userSelect = "";
        document.body.style.removeProperty("-webkit-user-select");
        document.removeEventListener("selectstart", preventBrowserDefault);
        document.removeEventListener("dragstart", preventBrowserDefault);
      }
      onDragEnd?.(snap, dropped);
    };

    const handleUp = (event: PointerEvent) => {
      const cache = dropZoneCacheRef.current;
      const finalSnap = { ...(activeRef.current ?? snap), clientX: event.clientX, clientY: event.clientY };
      // Ask again on release: what the zone accepts can change mid-drag (e.g. a column
      // filling up to its WIP limit while a card is held over it).
      let acceptsNow = false;
      try {
        acceptsNow = !!cache && (!cache.zone.accepts || cache.zone.accepts(finalSnap));
      } catch (err) {
        console.error("[dnd] accepts handler threw:", err);
      }
      if (cache && acceptsNow) {
        // Trust the last visible hover index — that is exactly what the user
        // saw as the drop target.
        const lastHover = hoverRef.current;
        let index: number;
        if (lastHover && lastHover.zoneId === cache.zone.id) {
          index = lastHover.index;
        } else {
          const cAxis = cache.zone.axis;
          const axis = (cAxis === "x" ? "x" : cAxis === "grid" ? "grid" : "y") as "x" | "y" | "grid";
          const center = getDragCenter(finalSnap);
          index = resolveDropIndex(cache.zone.element, slotsOf(cache.zone.element, axis), center.x, center.y, axis);
        }
        try {
          cache.zone.onDrop({
            item: finalSnap,
            zoneId: cache.zone.id,
            zoneData: cache.zone.data,
            index,
            clientX: event.clientX,
            clientY: event.clientY,
          });
          dropped = true;
        } catch (err) {
          console.error("[dnd] onDrop handler threw:", err);
        }
      }
      cleanup();
    };

    const handleCancel = () => cleanup();
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") cleanup();
    };

    window.addEventListener("pointermove", handleMove, { passive: true });
    window.addEventListener("pointerup", handleUp);
    window.addEventListener("pointercancel", handleCancel);
    window.addEventListener("keydown", handleKey);
  }, [findZoneAt, onDragEnd, onDragStart]);

  const value = useMemo<DndContextValue>(() => ({
    active,
    hover,
    animationsEnabled,
    registerZone,
    beginDrag,
  }), [active, hover, animationsEnabled, registerZone, beginDrag]);

  return (
    <DndCtx.Provider value={value}>
      {children}
      {overlay && typeof document !== "undefined" && createPortal(
        (() => {
          const offX = active?.offsetX ?? 0;
          const offY = active?.offsetY ?? 0;
          const w = active?.width ?? 0;
          const h = active?.height ?? 0;
          const vw = typeof window !== "undefined" ? window.innerWidth : 0;
          const vh = typeof window !== "undefined" ? window.innerHeight : 0;
          // Anchored on the source's start edge (right in RTL).
          const rtl = active?.dir === "rtl";
          const rawStart = rtl ? vw - (overlay.x + (w - offX)) : overlay.x - offX;
          const rawTop = overlay.y - offY;
          // Clamp so a small sliver of the preview always stays visible,
          // but never restrict pointer travel — otherwise wide cards can't
          // be dragged near the viewport's edges.
          const MIN_VISIBLE = 40;
          const start = Math.max(MIN_VISIBLE - w, Math.min(rawStart, vw - MIN_VISIBLE));
          const top = Math.max(MIN_VISIBLE - h, Math.min(rawTop, vh - MIN_VISIBLE));
          return (
            <div
              style={{
                position: "fixed",
                [rtl ? "right" : "left"]: start,
                top,
                pointerEvents: "none",
                zIndex: 9999,
                transform: "translateZ(0)",
                opacity: 0.95,
                filter: "drop-shadow(0 12px 24px rgba(0,0,0,0.18))",
              }}
              dir={active?.dir}
              aria-hidden="true"
            >
              {overlay.node}
            </div>
          );
        })(),
        document.body,
      )}
    </DndCtx.Provider>
  );
}

export function useDndContext(): DndContextValue {
  const ctx = useContext(DndCtx);
  if (!ctx) {
    throw new Error("Custom DnD hooks must be used inside <DndProvider>.");
  }
  return ctx;
}
