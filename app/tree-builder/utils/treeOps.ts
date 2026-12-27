/**
 * Pure helpers the tree builder uses to read and edit its `TreeNode` tree.
 * No React, no state — the page and its panels call these.
 */

import type { TreeNode } from "@/trees/types";

export function findNode(root: TreeNode, id: string): TreeNode | null {
  if (root.id === id) return root;
  for (const c of root.children ?? []) {
    const r = findNode(c, id);
    if (r) return r;
  }
  return null;
}

export function mapTree(root: TreeNode, fn: (n: TreeNode) => TreeNode): TreeNode {
  const next = fn(root);
  return { ...next, children: next.children?.map((c) => mapTree(c, fn)) };
}

export function updateNode(
  root: TreeNode,
  id: string,
  updater: (n: TreeNode) => TreeNode,
): TreeNode {
  return mapTree(root, (n) => (n.id === id ? updater(n) : n));
}

function isPlainObject(value: object): boolean {
  // React elements are plain objects too, but they are opaque values to us.
  if ("$$typeof" in value) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

/**
 * Deep clone for the builder's undo history that keeps functions.
 *
 * The shared history's default clone is a JSON round-trip, which silently
 * drops functions — and tree templates carry `meta.render` / `renderNode`
 * functions, so the first edit would wipe a template's custom node renderer.
 * Plain objects and arrays are copied (so history entries stay isolated from
 * later mutation); functions, React elements and class instances are shared
 * by reference, which is safe because they are never mutated.
 */
export function cloneTreeBuilderState<T>(value: T): T {
  if (Array.isArray(value)) return value.map((v) => cloneTreeBuilderState(v)) as T;
  if (value === null || typeof value !== "object" || !isPlainObject(value)) return value;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    out[k] = cloneTreeBuilderState(v);
  }
  return out as T;
}

/**
 * Re-attaches nodes a "hide" filter pruned out of the view.
 *
 * The Preview canvas edits the FILTERED tree and reports the whole edited tree
 * back; storing that as-is would delete every hidden node. `full` is the tree
 * before the edit, `visible` the filtered view the canvas was given, and `next`
 * the canvas's edited view. A pruned node's subtree is entirely hidden (the
 * filter keeps ancestors of every match), so each one is restored whole, under
 * its original parent, right after its nearest earlier sibling still present.
 * A hidden subtree whose parent was deleted in the edit goes with it.
 *
 * A free (body) drag shifts `meta.positionOffset` of the dragged node and every
 * visible descendant by the same delta; hidden descendants get that delta too,
 * so the subtree still moves as one. A node that was reparented / reordered in
 * the edit is not a free drag (its offset is reset, not shifted), so its hidden
 * children keep their own offsets.
 */
export function restoreHiddenNodes(full: TreeNode, visible: TreeNode, next: TreeNode): TreeNode {
  const visibleIds = new Set<string>();
  const visibleSlot = slotsById(visible);
  const nextSlot = slotsById(next);
  const collect = (n: TreeNode) => {
    visibleIds.add(n.id);
    n.children?.forEach(collect);
  };
  collect(visible);

  const fullById = new Map<string, TreeNode>();
  const index = (n: TreeNode) => {
    fullById.set(n.id, n);
    n.children?.forEach(index);
  };
  index(full);

  /** The free-drag delta applied to `n` in this edit, or null. */
  const freeDragDelta = (n: TreeNode): { dx: number; dy: number } | null => {
    const before = fullById.get(n.id);
    if (!before) return null;
    const a = visibleSlot.get(n.id);
    const b = nextSlot.get(n.id);
    if (!a || !b || a.parentId !== b.parentId || a.index !== b.index) return null;
    const o0 = before.meta?.positionOffset ?? { dx: 0, dy: 0 };
    const o1 = n.meta?.positionOffset ?? { dx: 0, dy: 0 };
    const dx = o1.dx - o0.dx;
    const dy = o1.dy - o0.dy;
    return dx || dy ? { dx, dy } : null;
  };

  const shift = (n: TreeNode, d: { dx: number; dy: number }): TreeNode => {
    const o = n.meta?.positionOffset ?? { dx: 0, dy: 0 };
    return {
      ...n,
      meta: { ...n.meta, positionOffset: { dx: o.dx + d.dx, dy: o.dy + d.dy } },
      ...(n.children ? { children: n.children.map((c) => shift(c, d)) } : {}),
    };
  };

  const rebuild = (n: TreeNode): TreeNode => {
    const children = (n.children ?? []).map(rebuild);
    const original = fullById.get(n.id)?.children ?? [];
    if (!original.some((c) => !visibleIds.has(c.id))) {
      return n.children ? { ...n, children } : n;
    }
    const delta = freeDragDelta(n);
    original.forEach((c, i) => {
      if (visibleIds.has(c.id)) return;
      let at = 0;
      for (let j = i - 1; j >= 0; j--) {
        const pos = children.findIndex((x) => x.id === original[j].id);
        if (pos !== -1) {
          at = pos + 1;
          break;
        }
      }
      children.splice(at, 0, delta ? shift(c, delta) : c);
    });
    return { ...n, children };
  };
  return rebuild(next);
}

function slotsById(root: TreeNode): Map<string, { parentId: string | null; index: number }> {
  const out = new Map<string, { parentId: string | null; index: number }>();
  const walk = (n: TreeNode, parentId: string | null, index: number) => {
    out.set(n.id, { parentId, index });
    n.children?.forEach((c, i) => walk(c, n.id, i));
  };
  walk(root, null, 0);
  return out;
}

/**
 * True when `next` gives some node more children than its `meta.maxChildren`
 * allows AND more than it had in `prev`. The Preview canvas counts only the
 * children a filter left visible, so it can allow an add the full tree can't
 * take; such an edit is rejected rather than saved over the limit.
 */
export function exceedsChildLimit(prev: TreeNode, next: TreeNode): boolean {
  const prevCount = new Map<string, number>();
  const count = (n: TreeNode) => {
    prevCount.set(n.id, n.children?.length ?? 0);
    n.children?.forEach(count);
  };
  count(prev);
  const check = (n: TreeNode): boolean => {
    const max = n.meta?.maxChildren;
    const len = n.children?.length ?? 0;
    if (max != null && len > max && len > (prevCount.get(n.id) ?? 0)) return true;
    return (n.children ?? []).some(check);
  };
  return check(next);
}
