import type { TransportChoice } from "@/lib/codegen/transport";
import type { TreeNode, TreeCanvasConfig } from "@/trees/types";
import type { TreeRendererSources } from "@/tree-builder/data/treeBuilderTemplates";

import { OPTIONAL_TREE_FILES, SHARED_TREE_FILES } from "./treeSharedFiles";
import { generateTreeFiles, type GeneratedTreeFile } from "./treeCodeGenerator";

/**
 * Every file the Export tab shows: the code generated for this tree, the
 * shared engine, and the GraphToolbar files when the toolbar is on.
 *
 * `config` must be the builder's EDITED config (template + overrides +
 * layout). The Export tab used to pass the template's own config here, so
 * every setting changed in the builder — layout, direction, drag,
 * permissions, drop modes, read-only, toolbar — showed on the canvas but was
 * missing from the exported code.
 */
export function buildTreeExportFiles(
  config: TreeCanvasConfig,
  tree: TreeNode,
  rendererSources: TreeRendererSources | undefined,
  transport: TransportChoice,
): GeneratedTreeFile[] {
  const generated = generateTreeFiles(config, tree, rendererSources, undefined, transport);
  const asFixed = (f: (typeof SHARED_TREE_FILES)[number]): GeneratedTreeFile => ({
    name: f.name,
    path: f.path,
    code: f.code,
    isFixed: true,
    language: f.language,
    description: f.description,
  });
  const toolbar = config.showToolbar !== false ? OPTIONAL_TREE_FILES.map(asFixed) : [];
  return [...generated, ...SHARED_TREE_FILES.map(asFixed), ...toolbar];
}
