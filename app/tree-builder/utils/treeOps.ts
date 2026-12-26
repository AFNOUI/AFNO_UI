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
 */
export function restoreHiddenNodes(full: TreeNode, visible: TreeNode, next: TreeNode): TreeNode {
  const visibleIds = new Set<string>();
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

  const rebuild = (n: TreeNode): TreeNode => {
    const children = (n.children ?? []).map(rebuild);
    const original = fullById.get(n.id)?.children ?? [];
    if (!original.some((c) => !visibleIds.has(c.id))) {
      return n.children ? { ...n, children } : n;
    }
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
      children.splice(at, 0, c);
    });
    return { ...n, children };
  };
  return rebuild(next);
}
