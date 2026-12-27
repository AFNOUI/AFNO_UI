"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useMemo, useState } from "react";
import { Info, X as XIcon, ExternalLink } from "lucide-react";

import {
  Sheet,
  SheetTitle,
  SheetHeader,
  SheetContent,
  SheetDescription,
} from "@/components/ui/sheet";
import {
  Dialog,
  DialogTitle,
  DialogHeader,
  DialogContent,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Table,
  TableRow,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
} from "@/components/ui/table";
import {
  GraphToolbar,
  useGraphFilter,
  defaultGraphFilter,
  type GraphPredicate,
} from "@/components/ui/graph";

import { TreeCanvas } from "@/trees/TreeCanvas";
import { NodeDataTable } from "@/tree-builder/NodeDataTable";
import type { TreeNode, TreeNodeAction, TreeCanvasConfig } from "@/trees/types";
import { exceedsChildLimit, restoreHiddenNodes } from "@/tree-builder/utils/treeOps";

type PanelState =
  | { node: TreeNode; action: Extract<TreeNodeAction, { kind: "panel" }> }
  | { node: TreeNode; action: Extract<TreeNodeAction, { kind: "table-panel" }> }
  | null;

/**
 * Preview tab — the tree as an end user sees it: the GraphToolbar filter,
 * and each node's click action (dialog, drawer, inline panel, route, table).
 */
export function TreePreview({
  tree,
  setTree,
  layout,
  config,
}: {
  tree: TreeNode;
  setTree: (n: TreeNode) => void;
  layout: TreeCanvasConfig["layout"];
  config: TreeCanvasConfig;
}) {
  const navigate = useRouter();
  const [dialogState, setDialogState] = useState<{
    node: TreeNode;
    action: Extract<TreeNodeAction, { kind: "dialog" | "table-dialog" }>;
  } | null>(null);
  const [drawerState, setDrawerState] = useState<{
    node: TreeNode;
    action: Extract<TreeNodeAction, { kind: "drawer" }>;
  } | null>(null);
  const [panelState, setPanelState] = useState<PanelState>(null);
  const [datasetNode, setDatasetNode] = useState<TreeNode | null>(null);

  const [filter, setFilter] = useState(defaultGraphFilter);
  const predicates = useMemo(
    () =>
      [
        {
          id: "with-action",
          label: "Has an action",
          test: (c: { meta: unknown }) => {
            const a = (c.meta as { action?: TreeNodeAction })?.action;
            return !!a && a.kind !== "none";
          },
        },
        {
          id: "with-edge-label",
          label: "Has edge label",
          test: (c: { meta: unknown }) =>
            !!(c.meta as { edgeLabel?: string })?.edgeLabel,
        },
      ] as GraphPredicate[],
    [],
  );
  const {
    tree: filteredTree,
    matches,
    stats,
    allTags,
  } = useGraphFilter(tree, filter, predicates);

  const handleNodeClick = useCallback(
    (node: TreeNode) => {
      const action: TreeNodeAction = node.meta?.action ?? { kind: "none" };
      if (action.kind === "none") return; // respect explicit "none"; no dataset fallback
      if (action.kind === "table-dialog") {
        setDatasetNode(node);
        return;
      }
      if (action.kind === "dialog") setDialogState({ node, action });
      else if (action.kind === "drawer") setDrawerState({ node, action });
      else if (action.kind === "panel") setPanelState({ node, action });
      else if (action.kind === "table-panel") setPanelState({ node, action });
      else if (action.kind === "route") navigate.push(action.href);
    },
    [navigate],
  );

  // Find a single "route" target if the selected dataset node has one
  const routeTargetForNode = (n: TreeNode | null) => {
    const a = n?.meta?.action;
    return a?.kind === "route" ? a : null;
  };

  return (
    <div className="space-y-3">
      {config.showToolbar !== false && (
        <GraphToolbar
          filter={filter}
          onChange={setFilter}
          allTags={allTags}
          predicates={predicates}
          matched={stats.matched}
          total={stats.total}
        />
      )}

      <div className="rounded-xl border border-border p-3 bg-card">
        <TreeCanvas
          config={{ ...config, layout }}
          tree={filteredTree}
          highlightIds={filter.mode === "dim" ? matches : undefined}
          onNodeClick={handleNodeClick}
          onTreeChange={(next) => {
            if (filteredTree === tree) return setTree(next);
            // A "hide" filter hands the canvas a pruned tree — put the hidden
            // nodes back rather than saving the pruned view as the whole tree,
            // and refuse an add the canvas allowed only because it couldn't
            // see the hidden children.
            const merged = restoreHiddenNodes(tree, filteredTree, next);
            if (!exceedsChildLimit(tree, merged)) setTree(merged);
          }}
        />
      </div>

      {/* Inline panel below the flow */}
      {panelState && (
        <Card className="border-primary/30">
          <CardContent className="p-4 space-y-2">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                  Panel
                </p>
                <h3 className="text-sm font-semibold">
                  {panelState.action.title ?? panelState.node.label}
                </h3>
              </div>
              <button
                type="button"
                aria-label="Close panel"
                onClick={() => setPanelState(null)}
                className="h-7 w-7 grid place-items-center rounded hover:bg-muted"
              >
                <XIcon className="h-4 w-4" />
              </button>
            </div>
            {panelState.action.kind === "panel" ? (
              <p className="text-sm text-muted-foreground">
                {panelState.action.body}
              </p>
            ) : panelState.node.meta?.dataset ? (
              <InlineDataset dataset={panelState.node.meta.dataset} />
            ) : (
              <Card className="border-dashed">
                <CardContent className="p-6 text-center text-sm text-muted-foreground">
                  Plug in any table from the{" "}
                  <Link href="/table-builder" className="text-primary underline">
                    Data Table Builder
                  </Link>
                  . Bind the dataset on this node via <code>meta.dataset</code>.
                </CardContent>
              </Card>
            )}
          </CardContent>
        </Card>
      )}

      {/* Dialog */}
      <Dialog
        open={!!dialogState}
        onOpenChange={(o) => !o && setDialogState(null)}
      >
        <DialogContent className="max-w-lg">
          {dialogState && (
            <>
              <DialogHeader>
                <DialogTitle>
                  {dialogState.action.title ?? dialogState.node.label}
                </DialogTitle>
                {dialogState.action.kind === "dialog" &&
                  dialogState.action.body && (
                    <DialogDescription>
                      {dialogState.action.body}
                    </DialogDescription>
                  )}
              </DialogHeader>
              {dialogState.action.kind === "table-dialog" && (
                <Card className="border-dashed">
                  <CardContent className="p-6 text-center text-sm text-muted-foreground">
                    Plug in any table from the{" "}
                    <Link
                      href="/table-builder"
                      className="text-primary underline"
                    >
                      Data Table Builder
                    </Link>
                    .
                  </CardContent>
                </Card>
              )}
              {routeTargetForNode(dialogState.node) && (
                <Button asChild size="sm" variant="outline" className="w-full">
                  <Link href={routeTargetForNode(dialogState.node)!.href}>
                    Open linked page <ExternalLink className="h-3 w-3 ml-1" />
                  </Link>
                </Button>
              )}
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Drawer */}
      <Sheet
        open={!!drawerState}
        onOpenChange={(o) => !o && setDrawerState(null)}
      >
        <SheetContent>
          {drawerState && (
            <SheetHeader>
              <SheetTitle>
                {drawerState.action.title ?? drawerState.node.label}
              </SheetTitle>
              <SheetDescription>{drawerState.action.body}</SheetDescription>
            </SheetHeader>
          )}
        </SheetContent>
      </Sheet>

      {/* Per-node dataset table (existing helper) */}
      <NodeDataTable
        open={!!datasetNode}
        onOpenChange={(o) => !o && setDatasetNode(null)}
        dataset={datasetNode?.meta?.dataset ?? null}
        nodeLabel={datasetNode?.label}
      />

      {/* Route actions render as small floating link cards under the canvas */}
      <RouteHints tree={tree} />
    </div>
  );
}

/** The `table-panel` action: the node's dataset rendered inline below the flow. */
function InlineDataset({ dataset }: { dataset: NonNullable<NonNullable<TreeNode["meta"]>["dataset"]> }) {
  return (
    <div className="rounded-md border border-border">
      <Table>
        <TableHeader>
          <TableRow>
            {dataset.columns.map((c) => (
              <TableHead key={c.key}>{c.label}</TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {dataset.rows.map((row, i) => (
            <TableRow key={i}>
              {dataset.columns.map((c) => (
                <TableCell key={c.key}>{String(row[c.key] ?? "")}</TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

function RouteHints({ tree }: { tree: TreeNode }) {
  const routes: { node: TreeNode; href: string; label: string }[] = [];
  const walk = (n: TreeNode) => {
    const a = n.meta?.action;
    if (a?.kind === "route")
      routes.push({ node: n, href: a.href, label: a.label ?? n.label });
    n.children?.forEach(walk);
  };
  walk(tree);
  if (!routes.length) return null;
  return (
    <Card className="border-border">
      <CardContent className="p-3 space-y-2">
        <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground flex items-center gap-1">
          <Info className="h-3 w-3" /> Route actions in this flow
        </p>
        <div className="flex flex-wrap gap-2">
          {routes.map((r) => (
            <Button
              key={r.node.id}
              asChild
              size="sm"
              variant="outline"
              className="h-7 text-xs"
            >
              <Link href={r.href}>
                {r.node.label} → {r.label}
                <ExternalLink className="h-3 w-3 ml-1" />
              </Link>
            </Button>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
