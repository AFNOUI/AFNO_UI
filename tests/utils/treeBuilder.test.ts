import { describe, expect, it } from "vitest";

import { DEFAULT_TRANSPORT } from "@/lib/codegen/transport";
import type { TreeNode } from "@/trees/types";
import { treeTemplates, defaultTreeKey } from "@/tree-builder/data/treeBuilderTemplates";
import { buildTreeExportFiles } from "@/tree-builder/utils/treeExportFiles";
import { cloneTreeBuilderState, exceedsChildLimit, findNode, restoreHiddenNodes, updateNode } from "@/tree-builder/utils/treeOps";

const tree: TreeNode = {
    id: "root",
    label: "Root",
    children: [
        { id: "a", label: "A", children: [{ id: "a1", label: "A1" }] },
        { id: "b", label: "B" },
    ],
};

describe("treeOps", () => {
    it("finds nested nodes and returns null for unknown ids", () => {
        expect(findNode(tree, "a1")?.label).toBe("A1");
        expect(findNode(tree, "nope")).toBeNull();
    });

    it("updates one node immutably", () => {
        const next = updateNode(tree, "a1", (n) => ({ ...n, label: "Renamed" }));
        expect(findNode(next, "a1")?.label).toBe("Renamed");
        expect(findNode(tree, "a1")?.label).toBe("A1");
        expect(findNode(next, "b")?.label).toBe("B");
    });
});

describe("cloneTreeBuilderState", () => {
    it("copies plain data but shares functions", () => {
        const render = () => null;
        const state = { tree: { id: "r", label: "R", meta: { render } }, list: [1, 2] };
        const copy = cloneTreeBuilderState(state);
        expect(copy).not.toBe(state);
        expect(copy.tree).not.toBe(state.tree);
        expect(copy.list).not.toBe(state.list);
        expect(copy.tree.meta.render).toBe(render);
    });

    it("treats React elements as opaque values", () => {
        const element = { $$typeof: Symbol.for("react.element"), props: {} };
        expect(cloneTreeBuilderState({ el: element }).el).toBe(element);
    });
});

describe("buildTreeExportFiles", () => {
    const template = treeTemplates[defaultTreeKey];
    const configFile = (files: ReturnType<typeof buildTreeExportFiles>) =>
        files.find((f) => f.name === "config.ts")?.code ?? "";

    it("exports the EDITED config, not the template's", () => {
        const edited = { ...template.config, dir: "rtl" as const, layout: "vertical" as const, draggable: true, readOnly: true };
        const code = configFile(buildTreeExportFiles(edited, template.tree, template.rendererSources, DEFAULT_TRANSPORT));
        expect(code).toContain('"dir": "rtl"');
        expect(code).toContain('"layout": "vertical"');
        expect(code).toContain('"draggable": true');
        expect(code).toContain('"readOnly": true');
    });

    it("includes the GraphToolbar files only when the edited config shows the toolbar", () => {
        const withToolbar = buildTreeExportFiles({ ...template.config, showToolbar: true }, template.tree, template.rendererSources, DEFAULT_TRANSPORT);
        const without = buildTreeExportFiles({ ...template.config, showToolbar: false }, template.tree, template.rendererSources, DEFAULT_TRANSPORT);
        const toolbarFiles = (files: typeof withToolbar) => files.filter((f) => /GraphToolbar|useGraphFilter/.test(f.name));
        expect(toolbarFiles(withToolbar).length).toBeGreaterThan(0);
        expect(toolbarFiles(without)).toHaveLength(0);
    });

    it("marks engine files as fixed and generated files as not", () => {
        const files = buildTreeExportFiles(template.config, template.tree, template.rendererSources, DEFAULT_TRANSPORT);
        expect(files.some((f) => f.isFixed)).toBe(true);
        expect(files.some((f) => !f.isFixed)).toBe(true);
        expect(files.find((f) => f.name === "config.ts")?.isFixed).toBe(false);
    });
});

describe("restoreHiddenNodes (Preview edits under a hide filter)", () => {
  const n = (id: string, children?: TreeNode[]): TreeNode => ({ id, label: id, ...(children ? { children } : {}) });
  const ids = (t: TreeNode): string => (t.children?.length ? `${t.id}(${t.children.map(ids).join(",")})` : t.id);

  // root → A, B(B1), C ; the filter keeps only A and C.
  const full = n("root", [n("A"), n("B", [n("B1")]), n("C")]);
  const visible = n("root", [n("A"), n("C")]);

  it("keeps a hidden subtree when a child is added to a visible node", () => {
    const next = n("root", [n("A", [n("new")]), n("C")]);
    expect(ids(restoreHiddenNodes(full, visible, next))).toBe("root(A(new),B(B1),C)");
  });

  it("puts the hidden node back after its nearest surviving earlier sibling", () => {
    const next = n("root", [n("C"), n("A")]); // visible siblings reordered
    expect(ids(restoreHiddenNodes(full, visible, next))).toBe("root(C,A,B(B1))");
  });

  it("puts a hidden first child at the front", () => {
    const f = n("root", [n("H"), n("A")]);
    const v = n("root", [n("A")]);
    expect(ids(restoreHiddenNodes(f, v, n("root", [n("A"), n("A2")])))).toBe("root(H,A,A2)");
  });

  it("drops hidden descendants of a node the edit deleted", () => {
    const f = n("root", [n("A", [n("hidden")]), n("C")]);
    const v = n("root", [n("A"), n("C")]);
    expect(ids(restoreHiddenNodes(f, v, n("root", [n("C")])))).toBe("root(C)");
  });

  it("restores hidden nodes at any depth", () => {
    const f = n("root", [n("A", [n("A1"), n("Ax", [n("deep")])])]);
    const v = n("root", [n("A", [n("A1")])]);
    const next = n("root", [n("A", [n("A1", [n("added")])])]);
    expect(ids(restoreHiddenNodes(f, v, next))).toBe("root(A(A1(added),Ax(deep)))");
  });
});

describe("restoreHiddenNodes — free drag + child limits", () => {
  const n = (id: string, children?: TreeNode[], dx = 0): TreeNode => ({
    id,
    label: id,
    ...(dx ? { meta: { positionOffset: { dx, dy: 0 } } } : {}),
    ...(children ? { children } : {}),
  });
  const off = (t: TreeNode, id: string) => findNode(t, id)?.meta?.positionOffset?.dx ?? 0;

  it("moves hidden descendants with a free-dragged parent", () => {
    const full = n("root", [n("P", [n("V", [], 5), n("H", [n("H1")], 5)], 5)]);
    const visible = n("root", [n("P", [n("V", [], 5)], 5)]);
    const next = n("root", [n("P", [n("V", [], 25)], 25)]); // body-dragged by +20
    const merged = restoreHiddenNodes(full, visible, next);
    expect(off(merged, "H")).toBe(25);
    expect(off(merged, "H1")).toBe(20);
  });

  it("does not shift hidden children of a node that was reparented (offset reset)", () => {
    const full = n("root", [n("A"), n("P", [n("H")], 30)]);
    const visible = n("root", [n("A"), n("P", [], 30)]);
    const next = n("root", [n("A", [n("P")])]); // P handle-dragged into A, offset reset
    expect(off(restoreHiddenNodes(full, visible, next), "H")).toBe(0);
  });

  it("flags an add that only fit because hidden children weren't counted", () => {
    const full: TreeNode = { id: "root", label: "root", meta: { maxChildren: 2 }, children: [n("V"), n("H")] };
    const visible: TreeNode = { ...full, children: [n("V")] };
    const next: TreeNode = { ...full, children: [n("V"), n("new")] };
    expect(exceedsChildLimit(full, restoreHiddenNodes(full, visible, next))).toBe(true);
  });

  it("still allows an add when the parent has spare capacity", () => {
    const full: TreeNode = { id: "root", label: "root", meta: { maxChildren: 3 }, children: [n("V"), n("H")] };
    const visible: TreeNode = { ...full, children: [n("V")] };
    const next: TreeNode = { ...full, children: [n("V"), n("new")] };
    expect(exceedsChildLimit(full, restoreHiddenNodes(full, visible, next))).toBe(false);
  });
});
