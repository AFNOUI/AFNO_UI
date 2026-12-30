/**
 * Tree Builder page — same shape as the kanban and table builders.
 * Tabs: Builder · Preview · Export · Guide.
 */
"use client";

import { Eye, Code2, BookOpen, GitBranch, TextCursorInput } from "lucide-react";
import { useCallback, useMemo, useState } from "react";

import { toast } from "@/hooks/use-toast";

import { TooltipProvider } from "@/components/ui/tooltip";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

import { PageBreadcrumb } from "@/components/shared/PageBreadcrumb";
import {
  BuilderHeader,
  useBuilderHistory,
  useTemplateOptions,
  BuilderTemplatePicker,
} from "@/components/shared/builder-header";
import {
  BuilderInsightsPanel,
  useBuilderInsights,
} from "@/components/shared/builder-insights";
import { useBuilderWorkspace } from "@/components/shared/builder-workspace";
import { BuilderPreviewFrame } from "@/components/shared/builder-preview";
import {
  BuilderDiffPanel,
  useBuilderDiff,
  deleteAtPath,
  type BuilderDiffEntry,
} from "@/components/shared/builder-diff";

import type { TreeNode, TreeCanvasConfig } from "@/trees/types";
import { TreeCanvas } from "@/trees/TreeCanvas";
import { treeTemplates, defaultTreeKey } from "@/tree-builder/data/treeBuilderTemplates";
import { getTreeInsights } from "@/tree-builder/utils/treeInsights";
import { isTreeDraft, type TreeDraft } from "@/tree-builder/utils/treeDraft";
import { cloneTreeBuilderState, findNode, reattachRenderers, updateNode } from "@/tree-builder/utils/treeOps";
import { TreeJsonImportDialog, type TreeFlowPayload } from "@/tree-builder/TreeJsonImportDialog";
import { TreePreview } from "@/tree-builder/TreePreview";
import { TreeExportTab } from "@/tree-builder/TreeExportTab";
import { TreeBuilderGuide } from "@/tree-builder/TreeBuilderGuide";
import { TreeBuilderToolbar } from "@/tree-builder/TreeBuilderToolbar";
import { TreeNodePropertiesPanel } from "@/tree-builder/TreeNodePropertiesPanel";

/**
 * Everything undo / redo covers. `configPatch` holds only the user's
 * overrides on top of the active template (see `TreeDraft`), and `layout` is
 * kept apart because the canvas toolbar edits it directly.
 */
interface TreeBuilderState {
  tree: TreeNode;
  configPatch: Partial<TreeCanvasConfig>;
  layout: TreeCanvasConfig["layout"];
}

const initialTemplateKey = defaultTreeKey in treeTemplates ? defaultTreeKey : Object.keys(treeTemplates)[0];

/** The builder state a template starts from, optionally seeded by an import or a saved build. */
function stateFromTemplate(
  key: string,
  seed?: { tree?: TreeNode; config?: Partial<TreeCanvasConfig> },
): TreeBuilderState {
  const template = treeTemplates[key];
  return {
    tree: seed?.tree ? reattachRenderers(seed.tree, template.tree) : template.tree,
    configPatch: seed?.config ? { ...seed.config } : {},
    layout: seed?.config?.layout ?? template.config.layout,
  };
}

export default function TreeBuilder() {
  const templateOptions = useTemplateOptions(treeTemplates);
  const [activeKey, setActiveKey] = useState(initialTemplateKey);
  const active = treeTemplates[activeKey];

  // A custom clone: templates carry `meta.render` functions on their nodes,
  // which the history's default JSON clone would drop on the first edit.
  const { state, set, reset, history } = useBuilderHistory<TreeBuilderState>(
    stateFromTemplate(initialTemplateKey),
    { clone: cloneTreeBuilderState },
  );
  const { tree, configPatch, layout } = state;

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<"builder" | "preview" | "code" | "guide">("builder");

  const mergedConfig = useMemo<TreeCanvasConfig>(
    () => ({ ...active.config, ...configPatch, layout }),
    [active, configPatch, layout],
  );

  /**
   * Switching template is starting over: a fresh state and an empty undo
   * stack. An import or a saved build that names a template passes its tree
   * and config as the seed, so it lands in the same step.
   */
  const loadTemplate = useCallback(
    (key: string, seed?: { tree?: TreeNode; config?: Partial<TreeCanvasConfig> }) => {
      if (!Object.hasOwn(treeTemplates, key)) return;
      setActiveKey(key);
      reset(stateFromTemplate(key, seed));
      setSelectedId(null);
    },
    [reset],
  );

  const setTree = useCallback((next: TreeNode) => set((prev) => ({ ...prev, tree: next })), [set]);
  const setLayout = useCallback(
    (next: TreeCanvasConfig["layout"]) => set((prev) => ({ ...prev, layout: next })),
    [set],
  );
  const setConfigOverride = useCallback(
    (patch: Partial<TreeCanvasConfig>) =>
      set((prev) => ({ ...prev, configPatch: { ...prev.configPatch, ...patch } })),
    [set],
  );
  const handleNodeChange = useCallback(
    (id: string, updater: (n: TreeNode) => TreeNode) =>
      set((prev) => ({ ...prev, tree: updateNode(prev.tree, id, updater) })),
    [set],
  );

  const workspace = useBuilderWorkspace<TreeDraft>({
    id: "tree",
    value: useMemo(() => ({ variant: activeKey, tree, configPatch, layout }), [activeKey, tree, configPatch, layout]),
    label: active.title,
    // Switching template is starting over, so the saved build you had open is
    // released rather than left open to a stray Update.
    identity: activeKey,
    validate: isTreeDraft,
    onRestore: (saved, source) => {
      // A restore is a new starting point, not an edit — it gets a fresh undo stack.
      const key = Object.hasOwn(treeTemplates, saved.variant) ? saved.variant : activeKey;
      setActiveKey(key);
      reset({
        tree: reattachRenderers(saved.tree, treeTemplates[key].tree),
        configPatch: saved.configPatch,
        layout: saved.layout,
      });
      setSelectedId(null);
      // Reopening the last build is how the page loads now — only a click in
      // the saved list is worth announcing.
      if (source === "user") {
        toast({ title: "Build opened", description: "Picked up where you left off." });
      }
    },
  });

  const insights = useBuilderInsights(useMemo(() => getTreeInsights(tree, mergedConfig), [tree, mergedConfig]));

  const diff = useBuilderDiff({
    current: mergedConfig,
    template: active.config,
    templateName: active.title,
  });

  /**
   * Resetting *removes the override* rather than writing the template's value
   * back: the config is a patch layered over the template, so deleting the key
   * is what returns the setting to the template — and keeps it following that
   * template if its defaults ever change.
   */
  const resetSettings = useCallback(
    (entries: BuilderDiffEntry[]) => {
      set((prev) => {
        let nextPatch = prev.configPatch;
        let nextLayout = prev.layout;
        for (const entry of entries) {
          nextPatch = deleteAtPath(nextPatch, entry.path);
          // `layout` lives in its own field, so dropping it from the patch
          // alone would leave the canvas unchanged.
          if (entry.path === "layout") nextLayout = active.config.layout;
        }
        return { ...prev, configPatch: nextPatch, layout: nextLayout };
      });
      if (entries.length > 1) {
        toast({ title: "Reset to template", description: `${entries.length} settings restored.` });
      }
    },
    [set, active],
  );

  /** Apply a payload validated by `<TreeJsonImportDialog />` — one undo step. */
  const applyImport = useCallback(
    ({ variant, config, tree: importedTree }: TreeFlowPayload) => {
      if (variant && variant !== activeKey) {
        loadTemplate(variant, { tree: importedTree, config });
        return;
      }
      set((prev) => ({
        tree: importedTree ? reattachRenderers(importedTree, treeTemplates[activeKey].tree) : prev.tree,
        configPatch: config ? { ...prev.configPatch, ...config } : prev.configPatch,
        layout: config?.layout ?? prev.layout,
      }));
    },
    [activeKey, loadTemplate, set],
  );

  const selectedNode = selectedId ? findNode(tree, selectedId) : null;

  return (
    <TooltipProvider>
      <div className="min-h-screen bg-background">
        <div className="container mx-auto py-4 sm:py-6 px-3 sm:px-4 max-w-[1600px]">
          <PageBreadcrumb items={[{ label: "Tree Builder" }]} />

          <BuilderHeader
            icon={GitBranch}
            title="Tree Builder"
            description={`${templateOptions.length} tree templates — edit nodes, set edge labels, configure click actions, export code.`}
            templatePicker={
              <BuilderTemplatePicker
                options={templateOptions}
                value={activeKey}
                onSelect={(key) => {
                  loadTemplate(key);
                  toast({ title: "Template loaded", description: treeTemplates[key]?.title });
                }}
              />
            }
            jsonActions={
              <TreeJsonImportDialog
                variant={activeKey}
                config={mergedConfig}
                tree={tree}
                onImport={applyImport}
              />
            }
            history={history}
            workspace={workspace.header}
            workspaceName={active.title}
          />

          <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as typeof activeTab)} className="space-y-4">
            <TabsList className="h-10">
              <TabsTrigger value="builder" className="gap-2 px-3 sm:px-4"><TextCursorInput className="h-4 w-4" /><span className="sr-only sm:not-sr-only">Builder</span></TabsTrigger>
              <TabsTrigger value="preview" className="gap-2 px-3 sm:px-4"><Eye className="h-4 w-4" /><span className="sr-only sm:not-sr-only">Preview</span></TabsTrigger>
              <TabsTrigger value="code" className="gap-2 px-3 sm:px-4"><Code2 className="h-4 w-4" /><span className="sr-only sm:not-sr-only">Export</span></TabsTrigger>
              <TabsTrigger value="guide" className="gap-2 px-3 sm:px-4"><BookOpen className="h-4 w-4" /><span className="sr-only sm:not-sr-only">Guide</span></TabsTrigger>
            </TabsList>

            <TabsContent value="builder" className="mt-0">
              <div className="grid lg:grid-cols-[1fr_320px] gap-4">
                <div className="min-w-0 space-y-3">
                  <TreeBuilderToolbar
                    layout={layout}
                    setLayout={setLayout}
                    config={mergedConfig}
                    setConfigOverride={setConfigOverride}
                    onResetTree={() => setTree(active.tree)}
                  />
                  <div className="rounded-xl border border-border p-3 bg-card">
                    <TreeCanvas
                      config={{ ...mergedConfig, editable: true }}
                      tree={tree}
                      onTreeChange={setTree}
                      onNodeClick={(n) => setSelectedId(n.id === selectedId ? null : n.id)}
                      onNodeAdd={(e) =>
                        toast({ title: "Node added", description: `"${e.newNode.label}" → "${e.parent.label}"` })
                      }
                      onNodeRemove={(e) => toast({ title: "Node removed", description: `"${e.node.label}"` })}
                      onNodeMove={(e) =>
                        toast({ title: "Node moved", description: `"${e.node.label}" → ${e.next.mode}` })
                      }
                    />
                  </div>
                </div>
                <TreeNodePropertiesPanel
                  node={selectedNode}
                  globalDragModes={mergedConfig.dragModes}
                  onChange={handleNodeChange}
                  onClose={() => setSelectedId(null)}
                />
              </div>
            </TabsContent>

            <TabsContent value="preview" className="mt-0">
              <div className="space-y-4">
                <BuilderPreviewFrame>
                  <TreePreview tree={tree} setTree={setTree} layout={layout} config={mergedConfig} />
                </BuilderPreviewFrame>
                <BuilderInsightsPanel
                  insights={insights}
                  emptyMessage="No issues found — this tree is ready to export."
                />
                <BuilderDiffPanel
                  diff={diff}
                  onReset={(entry) => resetSettings([entry])}
                  onResetAll={resetSettings}
                />
              </div>
            </TabsContent>

            <TabsContent value="code" className="mt-0">
              <TreeExportTab config={mergedConfig} tree={tree} rendererSources={active.rendererSources} />
            </TabsContent>

            <TabsContent value="guide" className="mt-0">
              <TreeBuilderGuide />
            </TabsContent>
          </Tabs>
        </div>
      </div>
    </TooltipProvider>
  );
}
