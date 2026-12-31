/**
 * Config-driven kanban board powered by our custom Pointer DnD library
 * (`src/components/kanban/dnd`). Three layouts: "board" | "compact" | "swimlane".
 *
 * The board mounts a single <DndProvider>, then each column / lane cell is a
 * `useDropZone`, and each rendered card wraps `useDraggable`. The provider
 * pushes hover state down so a single <DropIndicator> renders per zone — no
 * per-card flicker on pointermove.
 */
import { Plus, AlertTriangle, GripVertical } from "lucide-react";
import { type JSX, useCallback, useEffect, useMemo, useRef, useState } from "react";

import {
  DndProvider,
  useDropZone,
  useDraggable,
  useDndContext,
  DropIndicator,
  type DropResult,
} from "@/kanban/dnd";
import { cn } from "@/lib/utils";
import { runCellJs } from "@/utils/cellJsRunner";
import type {
  CardRenderer,
  KanbanCardData,
  KanbanCardField,
  KanbanColumnConfig,
  KanbanBuilderConfig,
  KanbanLoadMoreEvent,
  KanbanCardChangeEvent,
} from "@/kanban/types";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { ScrollArea, ScrollBar } from "@/components/ui/scroll-area";
import { DirectionBoundary } from "@/components/ui/direction";

import { KanbanCard } from "@/kanban/KanbanCard";
import { KanbanCardDialog } from "@/kanban/KanbanCardDialog";
import { KanbanAddCardDialog } from "@/kanban/KanbanAddCardDialog";
import { defaultRichCardRenderer } from "@/kanban/defaultCardRenderer";

interface Props {
  config: KanbanBuilderConfig;
  cards: KanbanCardData[];
  onCardsChange?: (next: KanbanCardData[]) => void;
  onLoadMore?: (event: KanbanLoadMoreEvent) => void | Promise<void>;
  /** Called when the user clicks the "+ Add card" button in a column. */
  onAddCard?: (event: { columnId: string; lane?: string }) => void;
  /**
   * Optional callback fired whenever a card changes column or position via
   * drag-and-drop. The user can use this to call a backend API (PATCH /cards/:id)
   * to persist the change. Receives the moved card plus the from/to positions.
   */
  onCardChange?: (event: KanbanCardChangeEvent) => void;
  /**
   * Optional callback fired whenever columns are reordered via column-header DnD.
   * Receives the reordered column array — the host should persist it and pass
   * the new order back in via `config.columns`.
   */
  onColumnsChange?: (next: KanbanColumnConfig[]) => void;
}

const COLUMN_ACCENT: Record<string, string> = {
  muted: "border-muted-foreground/20",
  amber: "border-amber-500/30",
  blue: "border-blue-500/30",
  purple: "border-purple-500/30",
  emerald: "border-emerald-500/30",
};

interface CardDragData extends Record<string, unknown> {
  cardId: string;
  fromColumnId: string;
  fromLane?: string;
}

function isColumnDragData(data: Record<string, unknown> | undefined): data is ColumnDragData {
  return data?.kind === "column" && typeof data.columnId === "string";
}

interface ZoneData extends Record<string, unknown> {
  columnId: string;
  lane?: string;
}

function getZoneId(columnId: string, lane?: string) {
  return lane ? `${columnId}::${lane}` : columnId;
}

export function KanbanBoard({ config, cards, onCardsChange, onCardChange, onColumnsChange, onLoadMore, onAddCard }: Props) {
  const swimlaneKey = config.swimlaneKey ?? "assignee";
  const [selectedCard, setSelectedCard] = useState<KanbanCardData | null>(null);
  const [addTarget, setAddTarget] = useState<{ columnId: string; lane?: string } | null>(null);

  const handleAddClick = useCallback((event: { columnId: string; lane?: string }) => {
    setAddTarget(event);
    onAddCard?.(event);
  }, [onAddCard]);

  const handleColumnReorder = useCallback((fromIndex: number, toIndex: number) => {
    if (!onColumnsChange || fromIndex === toIndex) return;
    const next = [...config.columns];
    const [moved] = next.splice(fromIndex, 1);
    const clamped = Math.max(0, Math.min(toIndex, next.length));
    next.splice(clamped, 0, moved);
    onColumnsChange(next);
    if (config.onColumnsChangeJs?.trim()) {
      try {
        runCellJs(config.onColumnsChangeJs, {
          row: { columns: next, fromIndex, toIndex: clamped } as unknown as Record<string, unknown>,
          value: undefined,
        });
      } catch (err) {
        console.error("[kanban] onColumnsChangeJs threw:", err);
      }
    }
  }, [config.columns, config.onColumnsChangeJs, onColumnsChange]);

  const sampleForAdd = useMemo(() => {
    if (!addTarget) return undefined;
    return cards.find((c) => c.columnId === addTarget.columnId) ?? cards[0];
  }, [addTarget, cards]);

  const handleAddSubmit = useCallback((card: KanbanCardData) => {
    if (onCardsChange) onCardsChange([...cards, card]);
  }, [cards, onCardsChange]);

  const getLaneValue = useCallback(
    (card: KanbanCardData) => String(card[swimlaneKey] ?? "—"),
    [swimlaneKey],
  );

  // O(n) bucketing of cards per column / per (column,lane) zone.
  const cardsByColumn = useMemo(() => {
    const map = new Map<string, KanbanCardData[]>();
    for (const column of config.columns) map.set(column.id, []);
    for (const card of cards) {
      const bucket = map.get(card.columnId);
      if (bucket) bucket.push(card);
    }
    return map;
  }, [cards, config.columns]);

  const cardsByZone = useMemo(() => {
    const map = new Map<string, KanbanCardData[]>();
    for (const card of cards) {
      const zoneId = getZoneId(
        card.columnId,
        config.layout === "swimlane" ? getLaneValue(card) : undefined,
      );
      const bucket = map.get(zoneId);
      if (bucket) bucket.push(card);
      else map.set(zoneId, [card]);
    }
    return map;
  }, [cards, config.layout, getLaneValue]);

  const lanes = useMemo(() => {
    if (config.layout !== "swimlane") return [] as string[];
    const set = new Set<string>();
    for (const card of cards) set.add(getLaneValue(card));
    return Array.from(set).sort();
  }, [cards, config.layout, getLaneValue]);

  /**
   * Pure reordering function. Operates on a flat array.
   * O(n) — single filter + single splice.
   */
  const moveCard = useCallback(
    (cardId: string, toColumnId: string, toLane: string | undefined, toIndex: number) => {
      if (!onCardsChange) return;
      const dragged = cards.find((c) => c.id === cardId);
      if (!dragged) return;
      const fromIndex = cards.indexOf(dragged);
      const fromColumnId = dragged.columnId;

      const currentLane = config.layout === "swimlane" ? getLaneValue(dragged) : undefined;
      const nextLane = config.layout === "swimlane" ? (toLane ?? currentLane) : undefined;

      const without = cards.filter((c) => c.id !== cardId);
      const targetIndices: number[] = [];
      for (let i = 0; i < without.length; i += 1) {
        const c = without[i];
        if (c.columnId !== toColumnId) continue;
        if (nextLane !== undefined && getLaneValue(c) !== nextLane) continue;
        targetIndices.push(i);
      }

      const clamped = Math.max(0, Math.min(toIndex, targetIndices.length));
      let insertAt = without.length;
      if (targetIndices.length > 0) {
        insertAt = clamped < targetIndices.length
          ? targetIndices[clamped]
          : targetIndices[targetIndices.length - 1] + 1;
      }

      const moved =
        config.layout === "swimlane"
          ? ({ ...dragged, columnId: toColumnId, [swimlaneKey]: nextLane } as KanbanCardData)
          : dragged.columnId === toColumnId
            ? dragged
            : { ...dragged, columnId: toColumnId };

      const next = [...without];
      next.splice(insertAt, 0, moved);

      // Skip the state update if nothing actually changed (same id, column, lane order).
      const unchanged = next.every((c, i) => {
        const orig = cards[i];
        if (!orig) return false;
        if (orig.id !== c.id || orig.columnId !== c.columnId) return false;
        return config.layout !== "swimlane" || getLaneValue(orig) === getLaneValue(c);
      });
      if (!unchanged) {
        onCardsChange(next);
        // Notify the host & run the user-defined snippet so callers can
        // persist the change (PATCH /cards/:id, etc.) with one round-trip.
        const evt: KanbanCardChangeEvent = {
          card: moved,
          fromColumnId,
          toColumnId,
          fromIndex,
          toIndex: insertAt,
          cards: next,
        };
        onCardChange?.(evt);
        if (config.onCardChangeJs?.trim()) {
          try {
            runCellJs(config.onCardChangeJs, { row: evt as unknown as Record<string, unknown>, value: undefined });
          } catch (err) {
            console.error("[kanban] onCardChangeJs threw:", err);
          }
        }
      }
    },
    [cards, config.layout, config.onCardChangeJs, getLaneValue, onCardChange, onCardsChange, swimlaneKey],
  );

  const handleDrop = useCallback((result: DropResult<CardDragData, ZoneData>) => {
    moveCard(result.item.data.cardId, result.zoneData.columnId, result.zoneData.lane, result.index);
  }, [moveCard]);

  const board = (
    <BoardInner
      config={config}
      cardsByColumn={cardsByColumn}
      cardsByZone={cardsByZone}
      lanes={lanes}
      onDrop={handleDrop}
      onCardClick={setSelectedCard}
      onLoadMore={onLoadMore}
      onAddCard={handleAddClick}
      onColumnReorder={handleColumnReorder}
    />
  );

  // Disable DnD entirely when the consumer hasn't enabled it OR didn't pass
  // an onCardsChange — there's nowhere to put the result.
  const wrapped = (
    <DirectionBoundary dir={config.direction}>
      <div className="w-full">
        {board}
      </div>
      <KanbanCardDialog
        card={selectedCard}
        action={config.cardClickAction}
        onOpenChange={(open) => { if (!open) setSelectedCard(null); }}
      />
      {addTarget && (
        <KanbanAddCardDialog
          open={!!addTarget}
          onOpenChange={(open) => { if (!open) setAddTarget(null); }}
          config={config}
          sample={sampleForAdd}
          columnId={addTarget.columnId}
          lane={addTarget.lane}
          onSubmit={handleAddSubmit}
        />
      )}
    </DirectionBoundary>
  );
  if (!config.enableDnd || !onCardsChange) return <DndProvider reduceMotion={config.reduceMotion}>{wrapped}</DndProvider>;
  return <DndProvider reduceMotion={config.reduceMotion}>{wrapped}</DndProvider>;
}

interface InnerProps {
  config: KanbanBuilderConfig;
  cardsByColumn: Map<string, KanbanCardData[]>;
  cardsByZone: Map<string, KanbanCardData[]>;
  lanes: string[];
  onDrop: (result: DropResult<CardDragData, ZoneData>) => void;
  onCardClick: (card: KanbanCardData) => void;
  onLoadMore?: (event: KanbanLoadMoreEvent) => void | Promise<void>;
  onAddCard?: (event: { columnId: string; lane?: string }) => void;
  onColumnReorder?: (fromIndex: number, toIndex: number) => void;
}

function BoardInner({ config, cardsByColumn, cardsByZone, lanes, onDrop, onCardClick, onLoadMore, onAddCard, onColumnReorder }: InnerProps) {
  const cardById = useMemo(() => {
    const map = new Map<string, KanbanCardData>();
    for (const group of cardsByColumn.values()) for (const card of group) map.set(card.id, card);
    return map;
  }, [cardsByColumn]);
  // WIP "block" mode: a full column takes no cards from other columns (reordering inside it still works).
  const wipRejects = (column: KanbanColumnConfig) => {
    if (!config.enableWipLimits || config.wipMode !== "block" || column.wipLimit === undefined) return undefined;
    const cards = cardsByColumn.get(column.id) ?? [];
    if (cards.length < column.wipLimit) return undefined;
    return (cardId: string) => !cards.some((card) => card.id === cardId);
  };
  if (config.layout === "timeline") {
    // Horizontal time-bucket timeline. Each "column" is a time slice (week,
    // sprint, quarter, …). Cards are dropped into a slice by drag-and-drop.
    return (
      <ScrollArea className="w-full">
        <div className="flex min-w-[900px] items-stretch gap-3 pb-4">
          {config.columns.map((column, idx) => {
            const cols = cardsByColumn.get(column.id) ?? [];
            const isLast = idx === config.columns.length - 1;
            return (
              <div key={column.id} className="flex w-[260px] flex-col">
                <div
                  className={cn(
                    "mb-2 flex items-center justify-between rounded-md border-s-4 bg-card px-2 py-1.5 shadow-sm",
                    COLUMN_ACCENT[column.color ?? "muted"],
                  )}
                >
                  <span className="text-xs font-semibold">{column.title}</span>
                  {config.showColumnTotals && (
                    <Badge variant="secondary" className="h-5 px-1.5 text-[10px]">
                      {cols.length}
                    </Badge>
                  )}
                </div>
                <div className="relative flex-1">
                  {!isLast && (
                    <div
                      aria-hidden="true"
                      className="absolute end-[-14px] top-6 h-0.5 w-3 bg-muted-foreground/30"
                    />
                  )}
                  <Zone
                    columnId={column.id}
                    cards={cols}
                    compact={config.compactCards}
                    visibleFields={config.visibleFields}
                    enableDnd={config.enableDnd}
                    onDrop={onDrop}
                    className="h-full min-h-[200px] space-y-2 rounded-lg border border-dashed bg-muted/20 p-2"
                    footer={config.enableAddCard ? <AddCardButton onClick={() => onAddCard?.({ columnId: column.id })} /> : null}
                    onCardClick={onCardClick}
                    reduceMotion={config.reduceMotion}
                    onLoadMore={onLoadMore}
                    infiniteScroll={config.infiniteScroll}
                    cardById={cardById}
                    renderCard={config.renderCard}
                    axis="y"
                    scrollable={config.scrollableColumns}
                    maxHeightPx={config.columnMaxHeightPx}
                  />
                </div>
              </div>
            );
          })}
        </div>
        <ScrollBar orientation="horizontal" />
      </ScrollArea>
    );
  }

  if (config.layout === "calendar") {
    // Month-style calendar. Each card is bucketed by `dueDate` into a column
    // representing a day-of-week (Mon-Sun). When dueDate is missing the card
    // sits in an "Unscheduled" pseudo-column.
    const dows = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
    return (
      <ScrollArea className="w-full">
        <div className="grid min-w-[900px] gap-2" style={{ gridTemplateColumns: "repeat(7, minmax(120px, 1fr))" }}>
          {dows.map((dow) => (
            <div key={dow} className="rounded-lg border bg-muted/20 p-2">
              <div className="mb-2 px-1 text-[10px] uppercase tracking-wider font-semibold text-muted-foreground">{dow}</div>
              <Zone
                columnId={dow}
                cards={cardsByColumn.get(dow) ?? []}
                compact
                visibleFields={config.visibleFields}
                enableDnd={config.enableDnd}
                onDrop={onDrop}
                className="min-h-[140px] space-y-1.5"
                onCardClick={onCardClick}
                reduceMotion={config.reduceMotion}
                    onLoadMore={onLoadMore}
                    infiniteScroll={config.infiniteScroll}
                    cardById={cardById}
                    renderCard={config.renderCard}
                    scrollable={config.scrollableColumns}
                    maxHeightPx={config.columnMaxHeightPx}
              />
            </div>
          ))}
        </div>
        <ScrollBar orientation="horizontal" />
      </ScrollArea>
    );
  }

  if (config.layout === "compact") {
    return (
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {config.columns.map((column) => {
          const cols = cardsByColumn.get(column.id) ?? [];
          const overWip =
            config.enableWipLimits &&
            column.wipLimit !== undefined &&
            cols.length > column.wipLimit;
          return (
            <Zone
              key={column.id}
              columnId={column.id}
              cards={cols}
              compact
              rejectsCard={wipRejects(column)}
              visibleFields={config.visibleFields}
              enableDnd={config.enableDnd}
              onDrop={onDrop}
              className={cn(
                "min-h-[160px] space-y-2 rounded-lg border bg-card p-3",
                COLUMN_ACCENT[column.color ?? "muted"],
                overWip && "border-destructive/60",
              )}
              header={
                <ColumnHeader
                  col={column}
                  count={cols.length}
                  overWip={!!overWip}
                  showWip={config.enableWipLimits}
                  showTotal={config.showColumnTotals}
                />
              }
              footer={config.enableAddCard ? <AddCardButton onClick={() => onAddCard?.({ columnId: column.id })} /> : null}
              onCardClick={onCardClick}
              reduceMotion={config.reduceMotion}
                    onLoadMore={onLoadMore}
                    infiniteScroll={config.infiniteScroll}
                    cardById={cardById}
                    renderCard={config.renderCard}
                    scrollable={config.scrollableColumns}
                    maxHeightPx={config.columnMaxHeightPx}
            />
          );
        })}
      </div>
    );
  }

  if (config.layout === "swimlane") {
    const gridColumns = `120px repeat(${config.columns.length}, minmax(180px, 1fr))`;
    return (
      <ScrollArea className="w-full">
        <div className="min-w-[900px] space-y-2 pb-2">
          <div className="grid gap-2" style={{ gridTemplateColumns: gridColumns }}>
            <div />
            {config.columns.map((column) => {
              const total = cardsByColumn.get(column.id)?.length ?? 0;
              return (
                <div key={column.id} className="flex items-center gap-2 px-2 py-1.5">
                  <span className="text-xs font-semibold">{column.title}</span>
                  {config.showColumnTotals && (
                    <Badge variant="secondary" className="h-4 px-1 text-[9px]">
                      {total}
                    </Badge>
                  )}
                </div>
              );
            })}
          </div>
          {lanes.map((lane) => (
            <div key={lane} className="grid gap-2" style={{ gridTemplateColumns: gridColumns }}>
              <div className="flex items-center gap-2 border-t border-border px-2 py-3">
                <Avatar className="h-6 w-6">
                  <AvatarFallback className="bg-primary/10 text-[9px] text-primary">
                    {lane.slice(0, 2).toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                <span className="truncate text-xs font-medium">{lane}</span>
              </div>
              {config.columns.map((column) => {
                const zoneId = getZoneId(column.id, lane);
                const zoneCards = cardsByZone.get(zoneId) ?? [];
                return (
                  <Zone
                    key={zoneId}
                    columnId={column.id}
                    lane={lane}
                    cards={zoneCards}
                    rejectsCard={wipRejects(column)}
                    compact={config.compactCards}
                    visibleFields={config.visibleFields}
                    enableDnd={config.enableDnd}
                    onDrop={onDrop}
                    className="min-h-[60px] space-y-1.5 rounded border-t border-border p-1.5"
                    onCardClick={onCardClick}
                    reduceMotion={config.reduceMotion}
                    onLoadMore={onLoadMore}
                    infiniteScroll={config.infiniteScroll}
                    cardById={cardById}
                    renderCard={config.renderCard}
                  />
                );
              })}
            </div>
          ))}
        </div>
        <ScrollBar orientation="horizontal" />
      </ScrollArea>
    );
  }

  // Default: "board"
  const columnDndEnabled = !!config.enableColumnDnd && !!onColumnReorder;
  return (
    <ScrollArea className="w-full">
      <ColumnsRow
        enabled={columnDndEnabled}
        columns={config.columns}
        onReorder={onColumnReorder}
        reduceMotion={config.reduceMotion}
      >
        {config.columns.map((column, columnIndex) => {
          const cols = cardsByColumn.get(column.id) ?? [];
          const overWip =
            config.enableWipLimits &&
            column.wipLimit !== undefined &&
            cols.length > column.wipLimit;
          return (
            <DraggableColumn
              key={column.id}
              column={column}
              index={columnIndex}
              enabled={columnDndEnabled}
              preview={
                <ColumnDragPreview
                  column={column}
                  cards={cols}
                  compact={config.compactCards}
                  visibleFields={config.visibleFields}
                  renderCard={config.renderCard}
                  overWip={!!overWip}
                  showWip={config.enableWipLimits}
                  showTotal={config.showColumnTotals}
                />
              }
              header={
                <ColumnHeader
                  col={column}
                  count={cols.length}
                  overWip={!!overWip}
                  showWip={config.enableWipLimits}
                  showTotal={config.showColumnTotals}
                  draggable={columnDndEnabled}
                />
              }
            >
              <Zone
                columnId={column.id}
                cards={cols}
                rejectsCard={wipRejects(column)}
                compact={config.compactCards}
                visibleFields={config.visibleFields}
                enableDnd={config.enableDnd}
                onDrop={onDrop}
                className={cn(
                  "min-h-[200px] space-y-2 rounded-lg border border-dashed bg-muted/30 p-2",
                  COLUMN_ACCENT[column.color ?? "muted"],
                  overWip && "border-destructive/60 bg-destructive/5",
                )}
                footer={config.enableAddCard ? <AddCardButton onClick={() => onAddCard?.({ columnId: column.id })} /> : null}
                onCardClick={onCardClick}
                reduceMotion={config.reduceMotion}
                    onLoadMore={onLoadMore}
                    infiniteScroll={config.infiniteScroll}
                    cardById={cardById}
                    renderCard={config.renderCard}
                    scrollable={config.scrollableColumns}
                    maxHeightPx={config.columnMaxHeightPx}
              />
            </DraggableColumn>
          );
        })}
      </ColumnsRow>
      <ScrollBar orientation="horizontal" />
    </ScrollArea>
  );
}

interface ZoneProps {
  columnId: string;
  lane?: string;
  cards: KanbanCardData[];
  compact?: boolean;
  visibleFields: KanbanCardField[];
  enableDnd: boolean;
  onDrop: (result: DropResult<CardDragData, ZoneData>) => void;
  className?: string;
  header?: React.ReactNode;
  footer?: React.ReactNode;
  /** Layout axis for index resolution + sibling-translation direction. */
  axis?: "x" | "y";
  /** When true, the DropIndicator/animations are disabled (reduce motion). */
  reduceMotion?: boolean;
  /** Click handler — opens the card-detail dialog. */
  onCardClick?: (card: KanbanCardData) => void;
  onLoadMore?: (event: KanbanLoadMoreEvent) => void | Promise<void>;
  infiniteScroll?: KanbanBuilderConfig["infiniteScroll"];
  cardById?: Map<string, KanbanCardData>;
  /** Constrain this zone to a fixed max-height with overflow-auto. */
  scrollable?: boolean;
  /** Max-height in px when scrollable. Defaults to 520. */
  maxHeightPx?: number;
  /** Board-wide reusable card renderer, threaded from config.renderCard. */
  renderCard?: CardRenderer;
  /** Refuses a card from another column (WIP "block" mode on a full column). */
  rejectsCard?: (cardId: string) => boolean;
}

function Zone({
  lane,
  cards,
  header,
  footer,
  compact,
  columnId,
  enableDnd,
  className,
  axis = "y",
  scrollable,
  maxHeightPx,
  visibleFields,
  infiniteScroll,
  reduceMotion = false,
  onDrop,
  onLoadMore,
  renderCard,
  onCardClick,
  rejectsCard,
}: ZoneProps) {
  const zoneId = getZoneId(columnId, lane);
  const zoneData = useMemo<ZoneData>(() => ({ columnId, lane }), [columnId, lane]);
  const loadMoreLockRef = useRef(0);
  // One request per column at a time: the time lock alone let a slow request
  // plus another scroll send a second request for the same cursor.
  const loadMoreInFlightRef = useRef(false);
  const { zoneProps, hoverIndex, isOver, slotSize, animationsEnabled } = useDropZone<ZoneData, CardDragData>({
    id: zoneId,
    data: zoneData,
    accepts: (drag) =>
      !isColumnDragData(drag.data) && typeof drag.data.cardId === "string" && !rejectsCard?.(drag.data.cardId),
    onDrop,
    disabled: !enableDnd,
    axis,
    getItemIndex: (drag) => cards.findIndex((card) => card.id === drag.data.cardId),
  });
  const { active } = useDndContext();

  const handleScroll = useCallback((event: React.UIEvent<HTMLDivElement>) => {
    if (!infiniteScroll?.enabled || !onLoadMore) return;
    const el = event.currentTarget;
    const threshold = infiniteScroll.thresholdPx ?? 96;
    if (el.scrollHeight - el.scrollTop - el.clientHeight > threshold) return;
    if (infiniteScroll.hasMoreByColumn?.[columnId] === false) return;
    if (loadMoreInFlightRef.current) return;
    const now = Date.now();
    if (now - loadMoreLockRef.current < 900) return;
    loadMoreLockRef.current = now;
    loadMoreInFlightRef.current = true;
    void Promise.resolve(onLoadMore({ columnId, lane, cursor: infiniteScroll.cursorByColumn?.[columnId] })).finally(() => {
      loadMoreInFlightRef.current = false;
    });
  }, [columnId, infiniteScroll, lane, onLoadMore]);

  // Render an inline drop indicator at the active hover index. Because the
  // drag source collapses to height 0 (DraggableCardItem handles that), the
  // surrounding cards close up naturally and the indicator opens a clean,
  // real-sized gap exactly where the card will land — no overlapping/faded
  // duplicate, no two-cards-in-the-same-row artifact.
  const items: JSX.Element[] = [];
  // `hoverIndex` excludes the dragged card; the list below still contains it.
  const sourceIdx = active ? cards.findIndex((card) => card.id === active.data.cardId) : -1;
  const showIndicatorAt =
    isOver && hoverIndex != null
      ? sourceIdx >= 0 && hoverIndex >= sourceIdx
        ? hoverIndex + 1
        : hoverIndex
      : -1;
  cards.forEach((card, idx) => {
    if (showIndicatorAt === idx) {
      items.push(
        <DropIndicator
          key={`${zoneId}-ind-${idx}`}
          axis={axis}
          size={slotSize}
          animated={animationsEnabled && !reduceMotion}
        />,
      );
    }
    items.push(
      <DraggableCardItem
        key={card.id}
        card={card}
        columnId={columnId}
        lane={lane}
        compact={!!compact}
        visibleFields={visibleFields}
        enabled={enableDnd}
        onClick={onCardClick}
        renderCard={renderCard}
      />,
    );
  });
  if (showIndicatorAt === cards.length) {
    items.push(
      <DropIndicator
        key={`${zoneId}-ind-end`}
        axis={axis}
        size={slotSize}
        animated={animationsEnabled && !reduceMotion}
      />,
    );
  }

  // The whole column is the zone, so the space below the last card drops at the end.
  return (
    <div
      {...zoneProps}
      className={cn(
        className,
        (infiniteScroll?.enabled || scrollable) && "overflow-y-auto overscroll-contain pe-1",
      )}
      style={
        infiniteScroll?.enabled || scrollable
          ? { maxHeight: maxHeightPx ?? 520 }
          : undefined
      }
      onScroll={handleScroll}
    >
      {header}
      <div
        className={cn(
          "relative",
          axis === "x" ? "flex flex-row gap-2 transition-colors" : "space-y-2 transition-colors",
          isOver && "bg-accent/30 rounded",
        )}
      >
        {items.length === 0 ? <div className="min-h-[40px]" /> : items}
      </div>
      {footer}
    </div>
  );
}

interface DraggableCardItemProps {
  card: KanbanCardData;
  columnId: string;
  lane?: string;
  compact: boolean;
  visibleFields: KanbanCardField[];
  enabled: boolean;
  onClick?: (card: KanbanCardData) => void;
  renderCard?: CardRenderer;
}

/**
 * Resolve the card body using the same 3-level priority as tables/tree:
 *   1. card.render        (per-card override)
 *   2. config.renderCard  (board-wide reusable renderer)
 *   3. built-in <KanbanCard />
 *
 * Each level may return `undefined`/`null` to fall through to the next.
 */
function ResolvedCard({
  card,
  visibleFields,
  compact,
  isDragging,
  renderCard,
}: {
  card: KanbanCardData;
  visibleFields: KanbanCardField[];
  compact: boolean;
  isDragging: boolean;
  renderCard?: CardRenderer;
}) {
  const ctx = { card, visibleFields, compact, isDragging };
  const perCard = card.render?.(ctx);
  if (perCard != null) return <>{perCard}</>;
  const reusable = renderCard?.(ctx);
  if (reusable != null) return <>{reusable}</>;
  const rich = defaultRichCardRenderer(ctx);
  if (rich != null) return <>{rich}</>;
  return <KanbanCard card={card} visibleFields={visibleFields} compact={compact} />;
}

function DraggableCardItem({
  card,
  columnId,
  lane,
  compact,
  visibleFields,
  enabled,
  onClick,
  renderCard,
}: DraggableCardItemProps) {
  const sourceRef = useRef<HTMLDivElement | null>(null);
  const { dragProps, isDragging } = useDraggable<CardDragData>({
    id: card.id,
    data: useMemo(() => ({ cardId: card.id, fromColumnId: columnId, fromLane: lane }), [card.id, columnId, lane]),
    disabled: !enabled,
    sourceRef,
    preview: () => {
      // Capture the source card's real rendered width so the drag overlay
      // matches the card exactly (not a hardcoded 260px). This mirrors the
      // Multi-list transfer variant's behavior: the ghost you see under the
      // cursor is a 1:1 replica of the source card.
      const rect = sourceRef.current?.getBoundingClientRect();
      const width = rect?.width ? Math.round(rect.width) : undefined;
      return (
        <div
          style={{ width, transform: "rotate(1.5deg)" }}
          className="pointer-events-none"
        >
          <ResolvedCard card={card} visibleFields={visibleFields} compact={compact} isDragging renderCard={renderCard} />
        </div>
      );
    },
  });

  return (
    <div
      {...dragProps}
      ref={sourceRef}
      style={{
        ...dragProps.style,
        ...(isDragging
          ? {
              // Fully remove from layout so surrounding cards close up cleanly
              // and the DropIndicator opens a real-sized gap at the target
              // position — same pattern as the Multi-list transfer variant.
              display: "none" as const,
            }
          : null),
      }}
      onClick={() => onClick?.(card)}
      className={cn(
        "select-none",
        enabled && "cursor-grab active:cursor-grabbing",
        onClick && "cursor-pointer",
      )}
    >
      <ResolvedCard card={card} visibleFields={visibleFields} compact={compact} isDragging={isDragging} renderCard={renderCard} />
    </div>
  );
}

function ColumnHeader({
  col,
  count,
  overWip,
  showWip,
  showTotal,
  draggable,
}: {
  col: KanbanColumnConfig;
  count: number;
  overWip: boolean;
  showWip: boolean;
  showTotal: boolean;
  draggable?: boolean;
}) {
  return (
    <div className="mb-2 flex items-center justify-between px-1">
      <div className="flex items-center gap-2">
        {draggable && (
          <span
            data-column-drag-handle
            className="inline-flex h-5 w-5 cursor-grab items-center justify-center rounded text-muted-foreground hover:bg-muted active:cursor-grabbing"
            aria-label="Reorder column"
          >
            <GripVertical className="h-3.5 w-3.5" />
          </span>
        )}
        <span className="text-sm font-semibold">{col.title}</span>
        {showTotal && (
          <Badge variant="secondary" className="h-5 px-1.5 text-[10px]">
            {count}
          </Badge>
        )}
        {showWip && col.wipLimit !== undefined && (
          <span
            className={cn(
              "rounded px-1.5 py-0.5 text-[10px] font-medium",
              overWip
                ? "bg-destructive/10 text-destructive"
                : "bg-muted text-muted-foreground",
            )}
          >
            {count}/{col.wipLimit}
          </span>
        )}
      </div>
      {overWip && <AlertTriangle className="h-3.5 w-3.5 text-destructive" />}
    </div>
  );
}

/* ─── Column-reorder DnD ────────────────────────────────────────────────── */

interface ColumnDragData extends Record<string, unknown> {
  kind: "column";
  columnId: string;
  fromIndex: number;
}

function ColumnsRow({
  enabled,
  columns,
  onReorder,
  reduceMotion,
  children,
}: {
  enabled: boolean;
  columns: KanbanColumnConfig[];
  onReorder?: (fromIndex: number, toIndex: number) => void;
  reduceMotion?: boolean;
  children: React.ReactNode;
}) {
  const handleDrop = useCallback((result: DropResult<ColumnDragData, Record<string, unknown>>) => {
    if (!enabled || !onReorder) return;
    onReorder(result.item.data.fromIndex, result.index);
  }, [enabled, onReorder]);

  const { zoneProps, hoverIndex, isOver, slotSize, animationsEnabled } = useDropZone<Record<string, unknown>, ColumnDragData>({
    id: "kanban-column-row",
    data: useMemo(() => ({}), []),
    accepts: (drag) => isColumnDragData(drag.data),
    onDrop: handleDrop,
    disabled: !enabled,
    axis: "x",
    getItemIndex: (drag) => columns.findIndex((c) => c.id === drag.data.columnId),
  });
  const { active } = useDndContext();

  // Follow the horizontal-pill pattern: compute the "visual" target index in
  // the original array, hide the source when target != source, and render a
  // single inline drop shadow at the target position. Result: smooth, matches
  // exactly what the user sees, no flex-1 wobble, no double-slot.
  const activeIndex = active && isColumnDragData(active.data)
    ? columns.findIndex((c) => c.id === active.data.columnId)
    : -1;
  const targetIndex = hoverIndex === null || activeIndex === -1
    ? null
    : hoverIndex > activeIndex
      ? hoverIndex + 1
      : hoverIndex;
  const showTarget = isOver && targetIndex !== null && targetIndex !== activeIndex;

  const arr = Array.isArray(children) ? (children as React.ReactNode[]) : [children];
  const items: React.ReactNode[] = [];
  arr.forEach((child, idx) => {
    if (showTarget && targetIndex === idx) {
      items.push(
        <ColumnDropSlot
          key={`col-slot-${idx}`}
          width={slotSize.width}
          height={slotSize.height}
          animated={animationsEnabled && !reduceMotion}
        />,
      );
    }
    items.push(child);
  });
  if (showTarget && targetIndex === arr.length) {
    items.push(
      <ColumnDropSlot
        key="col-slot-end"
        width={slotSize.width}
        height={slotSize.height}
        animated={animationsEnabled && !reduceMotion}
      />,
    );
  }

  return (
    <div
      {...(enabled ? zoneProps : {})}
      data-column-collapse={showTarget ? "true" : "false"}
      className="flex min-w-[900px] items-start gap-4 pb-4"
    >
      {items}
    </div>
  );
}

function DraggableColumn({
  column,
  index,
  enabled,
  preview,
  header,
  children,
}: {
  column: KanbanColumnConfig;
  index: number;
  enabled: boolean;
  preview: React.ReactNode;
  header: React.ReactNode;
  children: React.ReactNode;
}) {
  const columnRef = useRef<HTMLDivElement | null>(null);
  const { dragProps, isDragging } = useDraggable<ColumnDragData>({
    id: `column-${column.id}`,
    data: useMemo(
      () => ({ kind: "column" as const, columnId: column.id, fromIndex: index }),
      [column.id, index],
    ),
    disabled: !enabled,
    sourceRef: columnRef,
    preview: () => preview,
  });

  // Only hide the source when the row is actively showing a target slot at a
  // different index (parent sets data-column-collapse). Otherwise (drag over
  // source's own slot, or not-yet-hovering a real target) leave the source
  // visible in place — that's what the user sees in the pill variant.
  const [collapse, setCollapse] = useState(false);
  const rowRef = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (!isDragging) { setCollapse(false); return; }
    const el = columnRef.current;
    if (!el) return;
    rowRef.current = el.parentElement;
    let raf = 0;
    const tick = () => {
      const parent = rowRef.current;
      const flag = parent?.getAttribute("data-column-collapse") === "true";
      setCollapse((prev) => (prev === flag ? prev : flag));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [isDragging]);

  return (
    <div
      ref={columnRef}
      data-dnd-item={enabled ? "true" : undefined}
      data-dragging={isDragging ? "true" : "false"}
      className={cn(
        "max-w-[300px] min-w-[240px] flex-1 transition-opacity duration-150",
        collapse && "hidden",
        isDragging && !collapse && "opacity-40",
      )}
    >
      <div
        {...(enabled ? {
          onPointerDown: dragProps.onPointerDown,
          draggable: dragProps.draggable,
          style: dragProps.style,
        } : {})}
        className={cn(enabled && "cursor-grab active:cursor-grabbing")}
      >
        {header}
      </div>
      {children}
    </div>
  );
}

function ColumnDragPreview({
  column,
  cards,
  compact,
  visibleFields,
  renderCard,
  overWip,
  showWip,
  showTotal,
}: {
  column: KanbanColumnConfig;
  cards: KanbanCardData[];
  compact: boolean;
  visibleFields: KanbanCardField[];
  renderCard?: CardRenderer;
  overWip: boolean;
  showWip: boolean;
  showTotal: boolean;
}) {
  return (
    <div
      className={cn(
        "relative w-[280px] rounded-lg border bg-card p-2 shadow-2xl ring-1 ring-primary/40",
        COLUMN_ACCENT[column.color ?? "muted"],
        overWip && "border-destructive/60 bg-destructive/5",
      )}
      style={{ maxHeight: 420, overflow: "hidden" }}
    >
      <ColumnHeader
        col={column}
        count={cards.length}
        overWip={overWip}
        showWip={showWip}
        showTotal={showTotal}
      />
      <div className="space-y-2">
        {cards.slice(0, 4).map((card) => (
          <ResolvedCard
            key={card.id}
            card={card}
            visibleFields={visibleFields}
            compact={compact}
            isDragging
            renderCard={renderCard}
          />
        ))}
        {cards.length === 0 && (
          <div className="min-h-[60px] rounded-md border border-dashed border-border" />
        )}
        {cards.length > 4 && (
          <div className="px-1 py-1 text-[10px] font-medium text-muted-foreground">
            +{cards.length - 4} more
          </div>
        )}
      </div>
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-8 bg-gradient-to-t from-card to-transparent"
      />
    </div>
  );
}

function ColumnDropSlot({
  width,
  height,
  animated,
}: {
  width: number;
  height: number;
  animated: boolean;
}) {
  const w = width > 0 ? width : 260;
  const h = height > 0 ? Math.min(height, 420) : 200;
  return (
    <div
      aria-hidden="true"
      className={cn(
        "shrink-0 rounded-lg border-2 border-dashed border-primary/60 bg-primary/10 ring-1 ring-primary/20",
        animated && "animate-in fade-in zoom-in-95 duration-150",
      )}
      style={{ width: w, height: h, minWidth: w, maxWidth: w }}
    />
  );
}

function AddCardButton({ onClick }: { onClick?: () => void }) {
  return (
    <Button
      variant="ghost"
      size="sm"
      className="h-8 w-full justify-start gap-1.5 text-xs text-muted-foreground"
      onClick={onClick}
    >
      <Plus className="h-3.5 w-3.5" /> Add card
    </Button>
  );
}
