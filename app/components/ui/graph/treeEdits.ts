/**
 * Saving edits made on a filtered tree.
 *
 * In "hide" mode the canvas is handed a pruned tree and reports the whole
 * edited tree back; storing that as-is would delete every hidden node. These
 * helpers merge the edit back into the full tree.
 */

/** The node shape the merge needs — `TreeNode` satisfies it. */
export interface EditableNode {
  id: string;
  children?: EditableNode[];
  meta?: { positionOffset?: { dx: number; dy: number }; maxChildren?: number | null };
}

type Slot = { parentId: string | null; index: number };

function slotsById(root: EditableNode): Map<string, Slot> {
  const out = new Map<string, Slot>();
  const walk = (n: EditableNode, parentId: string | null, index: number) => {
    out.set(n.id, { parentId, index });
    n.children?.forEach((c, i) => walk(c, n.id, i));
  };
  walk(root, null, 0);
  return out;
}

/**
 * Re-attaches nodes the filter pruned out of the view. `full` is the tree
 * before the edit, `visible` the filtered view the canvas was given, and `next`
 * the canvas's edited view. A pruned node's subtree is entirely hidden (the
 * filter keeps ancestors of every match), so each one is restored whole, under
 * its original parent, right after its nearest earlier sibling still present.
 * A hidden subtree whose parent was deleted in the edit goes with it.
 *
 * A free (body) drag shifts `meta.positionOffset` of the dragged node and every
 * visible descendant by the same delta; hidden descendants get it too, so the
 * subtree still moves as one. A reparented / reordered node is not a free drag
 * (its offset is reset, not shifted), so its hidden children keep theirs.
 */
export function restoreHiddenNodes<N extends EditableNode>(full: N, visible: N, next: N): N {
  const visibleIds = new Set<string>();
  const collect = (n: EditableNode) => {
    visibleIds.add(n.id);
    n.children?.forEach(collect);
  };
  collect(visible);
  const visibleSlot = slotsById(visible);
  const nextSlot = slotsById(next);

  const fullById = new Map<string, EditableNode>();
  const index = (n: EditableNode) => {
    fullById.set(n.id, n);
    n.children?.forEach(index);
  };
  index(full);

  const freeDragDelta = (n: EditableNode): { dx: number; dy: number } | null => {
    const before = fullById.get(n.id);
    const a = visibleSlot.get(n.id);
    const b = nextSlot.get(n.id);
    if (!before || !a || !b || a.parentId !== b.parentId || a.index !== b.index) return null;
    const o0 = before.meta?.positionOffset ?? { dx: 0, dy: 0 };
    const o1 = n.meta?.positionOffset ?? { dx: 0, dy: 0 };
    const dx = o1.dx - o0.dx;
    const dy = o1.dy - o0.dy;
    return dx || dy ? { dx, dy } : null;
  };

  const shift = (n: EditableNode, d: { dx: number; dy: number }): EditableNode => {
    const o = n.meta?.positionOffset ?? { dx: 0, dy: 0 };
    return {
      ...n,
      meta: { ...n.meta, positionOffset: { dx: o.dx + d.dx, dy: o.dy + d.dy } },
      ...(n.children ? { children: n.children.map((c) => shift(c, d)) } : {}),
    };
  };

  const rebuild = (n: EditableNode): EditableNode => {
    const children = (n.children ?? []).map(rebuild);
    const original = fullById.get(n.id)?.children ?? [];
    if (original.every((c) => visibleIds.has(c.id))) {
      return n.children ? { ...n, children } : n;
    }
    const delta = freeDragDelta(n);
    original.forEach((c, i) => {
      if (visibleIds.has(c.id)) return;
      // After the nearest earlier original sibling still present, else first.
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
  return rebuild(next) as N;
}

/**
 * True when `next` gives some node more children than its `meta.maxChildren`
 * allows AND more than it had in `prev`. A canvas showing a filtered tree
 * counts only the visible children, so it can allow an add the full tree
 * can't take; such an edit should be rejected rather than saved over the limit.
 */
export function exceedsChildLimit(prev: EditableNode, next: EditableNode): boolean {
  const prevCount = new Map<string, number>();
  const count = (n: EditableNode) => {
    prevCount.set(n.id, n.children?.length ?? 0);
    n.children?.forEach(count);
  };
  count(prev);
  const check = (n: EditableNode): boolean => {
    const max = n.meta?.maxChildren;
    const len = n.children?.length ?? 0;
    if (max != null && len > max && len > (prevCount.get(n.id) ?? 0)) return true;
    return (n.children ?? []).some(check);
  };
  return check(next);
}
