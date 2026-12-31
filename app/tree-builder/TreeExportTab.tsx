"use client";

import { useMemo, useState } from "react";

import { BuilderFilesPanel, BuilderInstallPanel, isFile } from "@/components/shared/builder-export";
import { DEFAULT_TRANSPORT, transportNpmDependencies, type TransportChoice } from "@/lib/codegen/transport";

import type { TreeNode, TreeCanvasConfig } from "@/trees/types";
import { TREE_DEPENDENCIES } from "@/tree-builder/utils/treeSharedFiles";
import { buildTreeExportFiles } from "@/tree-builder/utils/treeExportFiles";
import type { TreeRendererSources } from "@/tree-builder/data/treeBuilderTemplates";

/**
 * Export tab — Install & set up + Generated files, the same layout every
 * builder uses. `config` is the builder's edited config, so the exported code
 * matches what the canvas shows.
 */
export function TreeExportTab({
  tree,
  config,
  rendererSources,
}: {
  tree: TreeNode;
  config: TreeCanvasConfig;
  rendererSources?: TreeRendererSources;
}) {
  const [transport, setTransport] = useState<TransportChoice>(DEFAULT_TRANSPORT);
  const allFiles = useMemo(
    () => buildTreeExportFiles(config, tree, rendererSources, transport),
    [config, tree, rendererSources, transport],
  );

  const [activeFile, setActiveFile] = useState<string>(allFiles[0]?.path ?? "");
  const current = allFiles.find((f) => isFile(f, activeFile)) ?? allFiles[0];
  // transport opt-ins are additive on top of the engine deps (R-56)
  const npmInstall = `npm install ${[...TREE_DEPENDENCIES.runtime, ...transportNpmDependencies(transport)].join(" ")}`;
  const npmInstallDev = TREE_DEPENDENCIES.dev.length
    ? `npm install -D ${[...TREE_DEPENDENCIES.dev].join(" ")}`
    : undefined;

  return (
    <div className="space-y-4">
      <BuilderInstallPanel
        subject="tree"
        idPrefix="tree-builder"
        devCommand={npmInstallDev}
        runtimeCommand={npmInstall}
        transport={{
          value: transport,
          onChange: setTransport,
          idPrefix: "tree-transport",
        }}
        notes={[...TREE_DEPENDENCIES.notes]}
        sharedCount={allFiles.filter((f) => f.isFixed).length}
        generatedCount={allFiles.filter((f) => !f.isFixed).length}
        cliScope={{ commandId: "tree-init", lockCommand: true, lockArgs: true }}
      />

      <BuilderFilesPanel
        subject="tree"
        files={allFiles}
        activeFile={current.path}
        onActiveFileChange={setActiveFile}
      />
    </div>
  );
}
