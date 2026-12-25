import { describe, expect, it } from "vitest";

import { DEFAULT_TRANSPORT } from "@/lib/codegen/transport";
import type { TreeNode } from "@/trees/types";
import { treeTemplates, defaultTreeKey } from "@/tree-builder/data/treeBuilderTemplates";
import { buildTreeExportFiles } from "@/tree-builder/utils/treeExportFiles";
import { cloneTreeBuilderState, findNode, updateNode } from "@/tree-builder/utils/treeOps";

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
