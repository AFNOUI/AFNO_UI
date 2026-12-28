import { Check, ChevronsUpDown, X, Loader2 } from "lucide-react";
import { useState, useMemo } from "react";

import type { InfiniteMultiComboboxFieldConfig } from "@/forms/types/types";
import { mergeGhostOptionsForMultiValues } from "@/forms/utils/watchPopulate";
import { cn } from "@/lib/utils";
import { getExtraKeyValuesFromOptions } from "../../utils/fieldExtraKeys";
import { useInfiniteOptions, type InfiniteOption } from "../../hooks/useInfiniteOptions";
import { useActionFormContext } from "../ActionFormContext";
import { useFormDirection } from "../../FormDirection";

import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { FieldDescription, FieldError, FieldLabel, useFieldA11y } from "@/components/ui/form-primitives";

export function InfiniteMultiComboboxField({
  config,
}: {
  config: InfiniteMultiComboboxFieldConfig;
}) {
  const { values, errors, setValue } = useActionFormContext();
  const [open, setOpen] = useState(false);
  const {
    options,
    isLoading: loading,
    isFetchingNextPage,
    searchTerm: search,
    setSearchTerm: setSearch,
    sentinelRef,
  } = useInfiniteOptions({
    apiConfig: config.apiConfig,
    pageSize: config.apiConfig?.pageSize,
  });
  const selected: string[] = (values[config.name] as string[]) || [];
  const optionsForList = useMemo(
    () => mergeGhostOptionsForMultiValues(options, selected),
    [options, selected],
  );
  const isDisabled = !!config.disabled;
  const dir = useFormDirection();
  const a11y = useFieldA11y({ invalid: !!errors[config.name]?.length, required: config.required });
  const listId = `${a11y.controlId}-list`;

  // value → full option (incl. `_raw`) for every selected item, so extras
  // survive a search that drops them from the current page of options.
  const [known, setKnown] = useState<Map<string, InfiniteOption>>(() => new Map());
  // Seed the map from each loaded page (e.g. initial values arriving with data).
  const [seededFrom, setSeededFrom] = useState(options);
  if (seededFrom !== options) {
    setSeededFrom(options);
    const found = options.filter((o) => selected.includes(o.value));
    if (found.length) {
      setKnown((prev) => {
        const next = new Map(prev);
        for (const o of found) next.set(o.value, o);
        return next;
      });
    }
  }

  const applyExtrasFromValues = (nextValues: string[], nextKnown: Map<string, InfiniteOption>) => {
    const ghosts = mergeGhostOptionsForMultiValues(options, nextValues);
    const selectedOptions = nextValues
      .map((v) => nextKnown.get(v) ?? ghosts.find((o) => o.value === v))
      .filter((o): o is InfiniteOption => !!o);
    const extras = getExtraKeyValuesFromOptions(config.name, selectedOptions);
    const prefix = `${config.name}__`;
    Object.keys(values).forEach((k) => {
      if (k.startsWith(prefix) && !(k in extras)) setValue(k, "");
    });
    Object.entries(extras).forEach(([k, val]) => setValue(k, val));
  };

  const toggle = (option: InfiniteOption) => {
    const v = option.value;
    const nv = selected.includes(v)
      ? selected.filter((x) => x !== v)
      : [...selected, v];
    if (config.maxItems && nv.length > config.maxItems) return;
    const nextKnown = new Map(known);
    if (selected.includes(v)) nextKnown.delete(v);
    // A ghost option (no `_raw`) must not replace a remembered full one.
    else if (!nextKnown.has(v) || "_raw" in option) nextKnown.set(v, option);
    setKnown(nextKnown);
    setValue(config.name, nv);
    applyExtrasFromValues(nv, nextKnown);
  };
  const remove = (v: string) => {
    const nv = selected.filter((x) => x !== v);
    const nextKnown = new Map(known);
    nextKnown.delete(v);
    setKnown(nextKnown);
    setValue(config.name, nv);
    applyExtrasFromValues(nv, nextKnown);
  };

  return (
    <div className={cn("flex flex-col space-y-2", config.className)}>
      {config.label && (
        <FieldLabel htmlFor={a11y.controlId} required={config.required}>
          {config.label}
        </FieldLabel>
      )}
      <Popover open={open} onOpenChange={(o) => setOpen(o && !isDisabled)}>
        <PopoverTrigger asChild>
          <div
            {...a11y.controlProps}
            role="combobox"
            aria-controls={listId}
            aria-expanded={open}
            aria-haspopup="listbox"
            aria-disabled={isDisabled || undefined}
            tabIndex={isDisabled ? -1 : 0}
            onKeyDown={(e) => {
              // Ignore keys bubbling up from the remove buttons inside.
              if (isDisabled || e.target !== e.currentTarget) return;
              if (e.key === "Enter" || e.key === " " || e.key === "ArrowDown") {
                e.preventDefault();
                setOpen(true);
              }
            }}
            className={cn(
              buttonVariants({ variant: "outline" }),
              "w-full min-h-10 h-auto justify-between cursor-pointer",
              !selected.length && "text-muted-foreground",
              isDisabled && "pointer-events-none opacity-50",
            )}
          >
            <div className="flex flex-wrap gap-1 flex-1">
              {selected.length > 0 ? (
                selected.map((v) => {
                  const label =
                    known.get(v)?.label ||
                    optionsForList.find((o) => o.value === v)?.label ||
                    v;
                  return (
                    <Badge key={v} variant="secondary" className="me-1">
                      {label}
                      <button
                        type="button"
                        aria-label={`Remove ${label}`}
                        disabled={isDisabled}
                        className="ms-1 rounded-full disabled:pointer-events-none"
                        onPointerDown={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                        }}
                        onMouseDown={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                        }}
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          if (!isDisabled) remove(v);
                        }}
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </Badge>
                  );
                })
              ) : (
                <span>{config.placeholder || "Select options"}</span>
              )}
            </div>
            <ChevronsUpDown className="ms-2 h-4 w-4 shrink-0 opacity-50" />
          </div>
        </PopoverTrigger>
        <PopoverContent id={listId} dir={dir} className="w-full p-0" align="start">
          <Command shouldFilter={false}>
            <CommandInput
              placeholder={config.searchPlaceholder || "Search..."}
              value={search}
              onValueChange={setSearch}
            />
            <CommandList>
              <CommandEmpty>
                {loading && optionsForList.length === 0 ? (
                  <Loader2 className="h-4 w-4 animate-spin mx-auto" />
                ) : (
                  config.emptyMessage || "No option found."
                )}
              </CommandEmpty>
              <CommandGroup>
                {optionsForList.map((o) => (
                  <CommandItem
                    key={o.value}
                    value={o.value}
                    onSelect={() => toggle(o)}
                    disabled={o.disabled}
                  >
                    <Check
                      className={cn(
                        "me-2 h-4 w-4",
                        selected.includes(o.value)
                          ? "opacity-100"
                          : "opacity-0",
                      )}
                    />
                    {o.label}
                  </CommandItem>
                ))}
              </CommandGroup>
              <div
                ref={sentinelRef}
                className="h-6 flex items-center justify-center"
              >
                {isFetchingNextPage && (
                  <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                )}
              </div>
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
      {config.description && (
        <FieldDescription>{config.description}</FieldDescription>
      )}
      <FieldError id={a11y.errorId} error={errors[config.name]} />
    </div>
  );
}
