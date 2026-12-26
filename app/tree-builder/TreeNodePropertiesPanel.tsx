"use client";

import { useState } from "react";
import { X as XIcon, HelpCircle } from "lucide-react";

import { cn } from "@/lib/utils";

import {
  Select,
  SelectItem,
  SelectValue,
  SelectContent,
  SelectTrigger,
} from "@/components/ui/select";
import {
  Tooltip,
  TooltipTrigger,
  TooltipContent,
  TooltipProvider,
} from "@/components/ui/tooltip";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Card, CardContent } from "@/components/ui/card";

import type { TreeCanvasConfig, TreeNode, TreeNodeAction } from "@/trees/types";

/**
 * A text input that keeps the raw text while the user types and commits it on
 * blur / Enter. Fields whose stored value is parsed (comma-separated tags, a
 * numeric sort key) can't be controlled by the parsed value: re-formatting it
 * on every keystroke eats a trailing "," or "1." before the next key lands.
 */
function DraftInput({
  value,
  onCommit,
  ...props
}: Omit<React.ComponentProps<typeof Input>, "value" | "onChange" | "onBlur"> & {
  value: string;
  onCommit: (raw: string) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    if (draft !== null) onCommit(draft);
    setDraft(null);
  };
  return (
    <Input
      {...props}
      value={draft ?? value}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") commit();
      }}
    />
  );
}

/** Element ids for label ↔ control association (one panel on the page). */
const fieldId = (name: string) => `tree-node-prop-${name}`;

/* ============================================================ */
/*  Properties panel (right rail) — edits the selected node      */
/* ============================================================ */

export function TreeNodePropertiesPanel({
  node,
  globalDragModes,
  onChange,
  onClose,
}: {
  node: TreeNode | null;
  /** The flow-wide drop modes a node without its own override inherits. */
  globalDragModes?: TreeCanvasConfig["dragModes"];
  onChange: (id: string, updater: (n: TreeNode) => TreeNode) => void;
  onClose: () => void;
}) {
  if (!node) {
    return (
      <Card className="border-border">
        <CardContent className="p-4 text-xs text-muted-foreground">
          <p className="font-medium text-foreground mb-1">Node properties</p>
          Click a node in the canvas to edit its label, edge text, child limit,
          and click action.
        </CardContent>
      </Card>
    );
  }
  const meta = node.meta ?? {};
  const action: TreeNodeAction = meta.action ?? { kind: "none" };

  const setAction = (next: TreeNodeAction) =>
    onChange(node.id, (n) => ({ ...n, meta: { ...n.meta, action: next } }));

  return (
    <Card className="border-border">
      <CardContent className="p-3 space-y-3">
        <div className="flex items-center justify-between">
          <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
            Selected node
          </p>
          <button
            type="button"
            aria-label="Close node properties"
            onClick={onClose}
            className="h-5 w-5 grid place-items-center rounded hover:bg-muted"
          >
            <XIcon className="h-3 w-3" />
          </button>
        </div>

        <div className="space-y-1">
          <Label htmlFor={fieldId("label")} className="text-xs">Label</Label>
          <Input
            id={fieldId("label")}
            value={node.label}
            onChange={(e) =>
              onChange(node.id, (n) => ({ ...n, label: e.target.value }))
            }
            className="h-8 text-sm"
          />
        </div>

        <div className="space-y-1">
          <Label htmlFor={fieldId("badge")} className="text-xs flex items-center gap-1">
            Badge text
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <HelpCircle className="h-3 w-3 text-muted-foreground" />
                </TooltipTrigger>
                <TooltipContent className="max-w-xs text-xs">
                  Small uppercase label shown above the node — use it for
                  category, status, or type (e.g. COURSE, DRAFT, NEW).
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          </Label>
          <Input
            id={fieldId("badge")}
            value={meta.badge ?? ""}
            placeholder="e.g. COURSE"
            onChange={(e) =>
              onChange(node.id, (n) => ({
                ...n,
                meta: { ...n.meta, badge: e.target.value || undefined },
              }))
            }
            className="h-8 text-sm"
          />
        </div>

        <div className="space-y-1">
          <Label htmlFor={fieldId("edge-label")} className="text-xs">
            Edge label (text shown on the line from parent → this node)
          </Label>
          <Input
            id={fieldId("edge-label")}
            value={meta.edgeLabel ?? ""}
            placeholder="e.g. More than $50K"
            onChange={(e) =>
              onChange(node.id, (n) => ({
                ...n,
                meta: { ...n.meta, edgeLabel: e.target.value || undefined },
              }))
            }
            className="h-8 text-sm"
          />
          <p className="text-[10px] text-muted-foreground">
            Used by the connector line and the &quot;Has edge label&quot; filter
            predicate.
          </p>
        </div>

        <div className="space-y-1">
          <Label htmlFor={fieldId("tags")} className="text-xs flex items-center gap-1">
            Tags
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <HelpCircle className="h-3 w-3 text-muted-foreground" />
                </TooltipTrigger>
                <TooltipContent className="max-w-xs text-xs">
                  Comma-separated tags. Used by the toolbar&apos;s tag chips and the
                  &quot;Has any tag&quot; filter.
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          </Label>
          <DraftInput
            key={node.id}
            id={fieldId("tags")}
            value={(meta.tags ?? []).join(", ")}
            placeholder="auth, critical, billing"
            onCommit={(raw) => {
              const tags = raw
                .split(",")
                .map((t) => t.trim())
                .filter(Boolean);
              onChange(node.id, (n) => ({
                ...n,
                meta: { ...n.meta, tags: tags.length ? tags : undefined },
              }));
            }}
            className="h-8 text-sm"
          />
        </div>

        <div className="space-y-1">
          <Label htmlFor={fieldId("sort-key")} className="text-xs flex items-center gap-1">
            Custom sort key
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <HelpCircle className="h-3 w-3 text-muted-foreground" />
                </TooltipTrigger>
                <TooltipContent className="max-w-xs text-xs">
                  When the toolbar&apos;s Sort is &quot;Custom (meta.sortKey)&quot; each parent
                  orders its children by this value.
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          </Label>
          <DraftInput
            key={node.id}
            id={fieldId("sort-key")}
            value={meta.sortKey === undefined ? "" : String(meta.sortKey)}
            placeholder="e.g. 1 or A"
            onCommit={(raw) => {
              const v = raw.trim();
              const parsed: number | string | undefined =
                v === ""
                  ? undefined
                  : Number.isFinite(Number(v))
                    ? Number(v)
                    : v;
              onChange(node.id, (n) => ({
                ...n,
                meta: { ...n.meta, sortKey: parsed },
              }));
            }}
            className="h-8 text-sm w-32"
          />
        </div>

        <div className="space-y-1">
          <Label htmlFor={fieldId("max-children")} className="text-xs">
            Max children (blank = unlimited)
          </Label>
          <Input
            id={fieldId("max-children")}
            type="number"
            min={0}
            value={meta.maxChildren ?? ""}
            placeholder="∞"
            onChange={(e) => {
              const v = e.target.value;
              onChange(node.id, (n) => ({
                ...n,
                meta: {
                  ...n.meta,
                  maxChildren:
                    v === "" ? null : Math.max(0, parseInt(v, 10) || 0),
                },
              }));
            }}
            className="h-8 text-sm w-24"
          />
        </div>

        {/* Lock — disables every interaction on this node. */}
        <div className="flex items-center justify-between rounded-md border border-border bg-muted/40 px-2 py-1.5">
          <div>
            <Label htmlFor={fieldId("locked")} className="text-xs">Lock node</Label>
            <p className="text-[10px] text-muted-foreground">
              Disables add / edit / delete / drag for this node.
            </p>
          </div>
          <Switch
            id={fieldId("locked")}
            checked={meta.locked === true}
            onCheckedChange={(c) =>
              onChange(node.id, (n) => ({
                ...n,
                meta: { ...n.meta, locked: c || undefined },
              }))
            }
          />
        </div>

        {/* Per-node permission overrides */}
        <div className="space-y-1.5">
          <Label className="text-xs">Per-node permissions</Label>
          <p className="text-[10px] text-muted-foreground">
            Off here = forbidden, even if the flow allows it.
          </p>
          <div className="grid grid-cols-2 gap-1.5">
            {(["add", "edit", "delete", "drag"] as const).map((k) => {
              const perm = meta.permissions ?? {};
              const checked = perm[k] !== false;
              return (
                <label
                  key={k}
                  className={cn(
                    "flex items-center justify-between rounded border border-border px-2 py-1 text-xs",
                    meta.locked && "opacity-50",
                  )}
                >
                  <span className="capitalize">{k}</span>
                  <Switch
                    disabled={meta.locked === true}
                    checked={checked}
                    onCheckedChange={(c) =>
                      onChange(node.id, (n) => ({
                        ...n,
                        meta: {
                          ...n.meta,
                          permissions: {
                            ...(n.meta?.permissions ?? {}),
                            [k]: c,
                          },
                        },
                      }))
                    }
                  />
                </label>
              );
            })}
          </div>
        </div>

        {/* Per-node drag-mode overrides */}
        <div className="space-y-1.5">
          <Label className="text-xs">Per-node drop modes</Label>
          <p className="text-[10px] text-muted-foreground">
            Which drop positions other nodes can use when dragged onto this one.
          </p>
          <div className="grid grid-cols-3 gap-1.5">
            {(["child", "before", "after"] as const).map((k) => {
              const dm = meta.dragModes ?? {};
              // No override on the node → it inherits the flow-wide value.
              const checked = (dm[k] ?? globalDragModes?.[k] ?? true) !== false;
              return (
                <label
                  key={k}
                  className={cn(
                    "flex items-center justify-between rounded border border-border px-2 py-1 text-xs",
                    meta.locked && "opacity-50",
                  )}
                >
                  <span className="capitalize">{k}</span>
                  <Switch
                    disabled={meta.locked === true}
                    checked={checked}
                    onCheckedChange={(c) =>
                      onChange(node.id, (n) => ({
                        ...n,
                        meta: {
                          ...n.meta,
                          dragModes: { ...(n.meta?.dragModes ?? {}), [k]: c },
                        },
                      }))
                    }
                  />
                </label>
              );
            })}
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor={fieldId("action")} className="text-xs">On click (Preview)</Label>
          <p className="text-[10px] text-muted-foreground">
            Pick <em>None</em> for an informational node, or open a dialog /
            drawer / panel / table when clicked in Preview. Drives the &quot;Has an
            action&quot; filter predicate.
          </p>
          <Select
            value={action.kind}
            onValueChange={(v) => {
              const k = v as TreeNodeAction["kind"];
              if (k === "none") setAction({ kind: "none" });
              else if (k === "route")
                setAction({ kind: "route", href: "/", label: node.label });
              else if (k === "dialog")
                setAction({
                  kind: "dialog",
                  title: node.label,
                  body: "Configure dialog body…",
                });
              else if (k === "drawer")
                setAction({
                  kind: "drawer",
                  title: node.label,
                  body: "Configure drawer body…",
                });
              else if (k === "panel")
                setAction({
                  kind: "panel",
                  title: node.label,
                  body: "Configure inline panel body…",
                });
              else if (k === "table-dialog")
                setAction({
                  kind: "table-dialog",
                  title: `${node.label} — data`,
                });
              else if (k === "table-panel")
                setAction({
                  kind: "table-panel",
                  title: `${node.label} — data`,
                });
            }}
          >
            <SelectTrigger id={fieldId("action")} className="h-8 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none" className="text-xs">
                None (informational)
              </SelectItem>
              <SelectItem value="dialog" className="text-xs">
                Open dialog
              </SelectItem>
              <SelectItem value="drawer" className="text-xs">
                Open side drawer
              </SelectItem>
              <SelectItem value="panel" className="text-xs">
                Show panel below flow
              </SelectItem>
              <SelectItem value="route" className="text-xs">
                Route to a page
              </SelectItem>
              <SelectItem value="table-dialog" className="text-xs">
                Table builder in dialog
              </SelectItem>
              <SelectItem value="table-panel" className="text-xs">
                Table builder below flow
              </SelectItem>
            </SelectContent>
          </Select>

          {(action.kind === "dialog" ||
            action.kind === "drawer" ||
            action.kind === "panel") && (
            <>
              <Input
                placeholder="Title"
                value={action.title ?? ""}
                onChange={(e) =>
                  setAction({ ...action, title: e.target.value })
                }
                className="h-7 text-xs"
              />
              <Input
                placeholder="Body"
                value={action.body ?? ""}
                onChange={(e) => setAction({ ...action, body: e.target.value })}
                className="h-7 text-xs"
              />
            </>
          )}
          {action.kind === "route" && (
            <>
              <Input
                placeholder="Route (e.g. /table-builder)"
                value={action.href}
                onChange={(e) => setAction({ ...action, href: e.target.value })}
                className="h-7 text-xs"
              />
              <Input
                placeholder="Link label"
                value={action.label ?? ""}
                onChange={(e) =>
                  setAction({ ...action, label: e.target.value })
                }
                className="h-7 text-xs"
              />
            </>
          )}
          {action.kind === "table-dialog" || action.kind === "table-panel" ? (
            <p className="text-[10px] text-muted-foreground">
              Reuses the existing Data Table Builder. Hook in your dataset via{" "}
              <code>meta.dataset</code> on the node.
            </p>
          ) : null}
        </div>
      </CardContent>
    </Card>
  );
}
