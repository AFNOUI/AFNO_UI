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

/**
 * Copies `meta.render` from the template's nodes onto a tree restored from JSON
 * (a saved build or an import), matched by node id. Functions don't survive
 * JSON, so without this a reopened build loses its custom node renderers.
 */
export function reattachRenderers(tree: TreeNode, template: TreeNode): TreeNode {
  const renderers = new Map<string, NonNullable<TreeNode["meta"]>["render"]>();
  const collect = (n: TreeNode) => {
    if (n.meta?.render) renderers.set(n.id, n.meta.render);
    n.children?.forEach(collect);
  };
  collect(template);
  if (renderers.size === 0) return tree;
  return mapTree(tree, (n) => {
    const render = renderers.get(n.id);
    return render && !n.meta?.render ? { ...n, meta: { ...n.meta, render } } : n;
  });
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

// Shipped with the graph toolbar so exported trees merge filtered edits too.
export { restoreHiddenNodes, exceedsChildLimit } from "@/components/ui/graph/treeEdits";
