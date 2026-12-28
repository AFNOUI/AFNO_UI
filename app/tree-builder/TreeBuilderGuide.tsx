import { Card, CardContent } from "@/components/ui/card";

export function TreeBuilderGuide() {
  const sections = [
    {
      title: "Builder tab",
      body: "Pick a template in the header, edit nodes in the canvas, and tune the selected node on the right. Toggle horizontal/vertical, drag, invert axis, and position controls from the toolbar.",
    },
    {
      title: "Edge labels",
      body: "Set Edge label on a node to render text on the connector from its parent. Useful for decision branches (Good / Bad / Unknown).",
    },
    {
      title: "Child limits",
      body: "Set Max children to cap how many children a node accepts. The + Add button disables when the limit is hit.",
    },
    {
      title: "Custom node renderer",
      body: "Provide a per-node render function via `meta.render`, or a flow-wide reusable one via `config.renderNode` — like the AfnoUI DataTable column-def `cell`. When neither is set, the built-in label + description body is used.",
    },
    {
      title: "Position controls",
      body: "Enable ◀ ▶ / ▲ ▼ chevrons on each node for click-to-reorder without dragging. Great for touch and accessibility.",
    },
    {
      title: "Node actions",
      body: "Choose what happens when a user clicks a node in Preview: none, dialog, side drawer, inline panel below the flow, route navigation, or table in a dialog/panel that reuses the Data Table Builder.",
    },
    {
      title: "Preview tab",
      body: "Read-only render of the flow. Click any node to fire its action. Filter the diagram with the search/predicate toolbar above the canvas.",
    },
    {
      title: "Export tab",
      body: "Generated source for the tree as you edited it — every toolbar setting included — plus the shared engine files. Run the afnoui command or copy the files.",
    },
  ];
  return (
    <div className="grid md:grid-cols-2 gap-3">
      {sections.map((s) => (
        <Card key={s.title} className="border-border">
          <CardContent className="p-4 space-y-1">
            <h3 className="text-sm font-semibold">{s.title}</h3>
            <p className="text-xs text-muted-foreground leading-relaxed">
              {s.body}
            </p>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
