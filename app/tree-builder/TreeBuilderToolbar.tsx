"use client";

import { RotateCcw, ArrowUpDown, ArrowLeftRight } from "lucide-react";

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
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Card, CardContent } from "@/components/ui/card";

import type { TreeCanvasConfig } from "@/trees/types";

/**
 * The Builder tab's settings strip: layout, direction, background, and every
 * interaction switch. Edits are patches over the active template's config;
 * per-node overrides live in `TreeNodePropertiesPanel`.
 */
export function TreeBuilderToolbar({
  layout,
  setLayout,
  config,
  setConfigOverride,
  onResetTree,
}: {
  layout: TreeCanvasConfig["layout"];
  setLayout: (l: TreeCanvasConfig["layout"]) => void;
  config: TreeCanvasConfig;
  setConfigOverride: (patch: Partial<TreeCanvasConfig>) => void;
  /** Reload the active template's tree, discarding node edits. */
  onResetTree: () => void;
}) {
  return (
    <TooltipProvider delayDuration={200}>
      <Card className="border-border">
        <CardContent className="p-2 flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-md border border-border p-0.5">
            <button
              onClick={() => setLayout("horizontal")}
              className={cn(
                "px-2 py-1 rounded text-xs flex items-center gap-1.5",
                layout === "horizontal"
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:bg-muted",
              )}
            >
              <ArrowLeftRight className="h-3 w-3" /> Horizontal
            </button>
            <button
              onClick={() => setLayout("vertical")}
              className={cn(
                "px-2 py-1 rounded text-xs flex items-center gap-1.5",
                layout === "vertical"
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:bg-muted",
              )}
            >
              <ArrowUpDown className="h-3 w-3" /> Vertical
            </button>
          </div>

          <div className="flex items-center gap-1 rounded-md border border-border p-0.5">
            <button
              onClick={() => setConfigOverride({ dir: undefined })}
              title="Follow the page's direction"
              className={cn(
                "px-2 py-1 rounded text-xs",
                config.dir === undefined
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:bg-muted",
              )}
            >
              Auto
            </button>
            <button
              onClick={() => setConfigOverride({ dir: "ltr" })}
              className={cn(
                "px-2 py-1 rounded text-xs",
                config.dir === "ltr"
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:bg-muted",
              )}
            >
              LTR
            </button>
            <button
              onClick={() => setConfigOverride({ dir: "rtl" })}
              className={cn(
                "px-2 py-1 rounded text-xs",
                config.dir === "rtl"
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:bg-muted",
              )}
            >
              RTL
            </button>
          </div>

          <Select
            value={config.background ?? "none"}
            onValueChange={(v) =>
              setConfigOverride({
                background: v as TreeCanvasConfig["background"],
              })
            }
          >
            <SelectTrigger className="h-7 w-[120px] text-xs">
              <SelectValue placeholder="Background" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none" className="text-xs">
                No bg
              </SelectItem>
              <SelectItem value="dots" className="text-xs">
                Dots
              </SelectItem>
              <SelectItem value="grid" className="text-xs">
                Grid
              </SelectItem>
              <SelectItem value="cross" className="text-xs">
                Cross
              </SelectItem>
              <SelectItem value="diagonal" className="text-xs">
                Diagonal
              </SelectItem>
              <SelectItem value="blueprint" className="text-xs">
                Blueprint
              </SelectItem>
            </SelectContent>
          </Select>

          <div className="h-5 w-px bg-border" />

          <Tip
            label="Drag"
            hint="Free positioning: drag a node's body to move it (the offset is kept, and the whole subtree moves with it). Reparenting / reordering with the six-dot handle is separate — it is on whenever any Drop mode below is on."
          >
            <Switch
              checked={config.draggable === true}
              onCheckedChange={(c) => setConfigOverride({ draggable: c })}
            />
          </Tip>
          <Tip
            label="Invert axis"
            hint="Flip the drop indicator axis: horizontal flows show top/bottom drop zones; vertical flows show left/right."
          >
            <Switch
              checked={config.siblingDndAxisInverted === true}
              onCheckedChange={(c) =>
                setConfigOverride({ siblingDndAxisInverted: c })
              }
            />
          </Tip>
          <Tip
            label="Position controls"
            hint="Show ◀ ▶ / ▲ ▼ chevrons on every node so users can re-order siblings without dragging."
          >
            <Switch
              checked={config.showPositionControls === true}
              onCheckedChange={(c) =>
                setConfigOverride({ showPositionControls: c })
              }
            />
          </Tip>
          <div className="h-5 w-px bg-border" />

          <Tip
            label="Add"
            hint="Allow users to add child nodes via the + button on hover."
          >
            <Switch
              checked={config.allowAdd !== false}
              onCheckedChange={(c) => setConfigOverride({ allowAdd: c })}
            />
          </Tip>
          <Tip
            label="Edit"
            hint="Allow inline rename of a node via the pencil button on hover."
          >
            <Switch
              checked={config.allowEdit !== false}
              onCheckedChange={(c) => setConfigOverride({ allowEdit: c })}
            />
          </Tip>
          <Tip
            label="Delete"
            hint="Allow removing a node (and its subtree) via the trash button on hover."
          >
            <Switch
              checked={config.allowDelete !== false}
              onCheckedChange={(c) => setConfigOverride({ allowDelete: c })}
            />
          </Tip>

          <div className="h-5 w-px bg-border" />

          {/* Global drop-mode toggles — apply to whole flow. Per-node overrides live in the properties panel. */}
          {(["child", "before", "after"] as const).map((k) => (
            <Tip
              key={k}
              label={`Drop ${k}`}
              hint={
                k === "child"
                  ? "Allow dropping a dragged node INTO another node (becomes its child)."
                  : k === "before"
                    ? "Allow dropping a dragged node BEFORE another node (sibling, lower index)."
                    : "Allow dropping a dragged node AFTER another node (sibling, higher index)."
              }
            >
              <Switch
                checked={(config.dragModes?.[k] ?? true) !== false}
                onCheckedChange={(c) =>
                  setConfigOverride({
                    dragModes: { ...(config.dragModes ?? {}), [k]: c },
                  })
                }
              />
            </Tip>
          ))}

          <div className="h-5 w-px bg-border" />

          <Tip
            label="Toolbar"
            hint="Show the search / sort / filter / tags toolbar above the canvas in Preview."
          >
            <Switch
              checked={config.showToolbar !== false}
              onCheckedChange={(c) => setConfigOverride({ showToolbar: c })}
            />
          </Tip>
          <Tip
            label="Read-only flow"
            hint="Hide every interactive affordance. Same behaviour the Preview tab shows by default."
          >
            <Switch
              checked={config.readOnly === true}
              onCheckedChange={(c) => setConfigOverride({ readOnly: c })}
            />
          </Tip>

          <div className="ml-auto">
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={onResetTree}
                  className="h-7 gap-1.5"
                >
                  <RotateCcw className="h-3 w-3" /> Reset
                </Button>
              </TooltipTrigger>
              <TooltipContent side="bottom" className="text-xs">
                Reload the template&apos;s nodes — discards node edits. Settings are
                reset from the changes panel in Preview.
              </TooltipContent>
            </Tooltip>
          </div>
        </CardContent>
      </Card>
    </TooltipProvider>
  );
}

/** Labelled tooltip wrapper for the toolbar's compact switches. */
function Tip({
  label,
  hint,
  children,
}: {
  label: string;
  hint: string;
  children: React.ReactNode;
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <label className="flex items-center gap-1.5 text-xs cursor-help">
          {children}
          <span>{label}</span>
        </label>
      </TooltipTrigger>
      <TooltipContent side="bottom" className="max-w-xs text-xs leading-snug">
        {hint}
      </TooltipContent>
    </Tooltip>
  );
}
