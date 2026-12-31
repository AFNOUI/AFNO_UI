"use client";

import { useEffect, useId, useMemo, useState } from "react";
import { useFormContext } from "react-hook-form";
import { Check, ChevronsUpDown, Loader2, X } from "lucide-react";

import { cn } from "@/lib/utils";
import type { InfiniteMultiComboboxFieldConfig } from "../../types/types";
import { useFormDirection } from "../../FormDirection";
import { getExtraKeyValuesFromOptions } from "../../utils/fieldExtraKeys";
import { mergeGhostOptionsForMultiValues } from "../../utils/watchPopulate";
import { useInfiniteOptions, type InfiniteOption } from "../../hooks/useInfiniteOptions";
  
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import {
  FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage,
} from "@/components/ui/form";
import {
  Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList,
} from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

interface InfiniteMultiComboboxFieldProps {
  config: InfiniteMultiComboboxFieldConfig;
}

export function InfiniteMultiComboboxField({ config }: InfiniteMultiComboboxFieldProps) {
  const dir = useFormDirection();
  const form = useFormContext();
  const [open, setOpen] = useState(false);
  const listId = useId();
  // value → full option (incl. `_raw`) for every selected item. The current page only
  // holds the latest search's results, so extras and labels are built from this map.
  const [selectedOptions, setSelectedOptions] = useState<Map<string, InfiniteOption>>(() => new Map());

  const {
    options, isLoading, isFetchingNextPage, hasMore, searchTerm, setSearchTerm, sentinelRef,
  } = useInfiniteOptions({
    apiConfig: config.apiConfig,
    pageSize: config.apiConfig?.pageSize,
  });

  const watchedSelection = form.watch(config.name) as string[] | undefined;
  const currentSelection = useMemo(() => watchedSelection || [], [watchedSelection]);
  const optionsForList = useMemo(
    () => mergeGhostOptionsForMultiValues(options, currentSelection),
    [options, currentSelection],
  );

  // Seed the map as pages load, so values selected before mount / before a search keep their extras.
  useEffect(() => {
    setSelectedOptions((prev) => {
      let next: Map<string, InfiniteOption> | null = null;
      for (const o of options) {
        if (!currentSelection.includes(o.value)) continue;
        // Keep what we have unless it's a ghost (no `_raw`) and the loaded row is real.
        const known = prev.get(o.value);
        if (known === o || (known && "_raw" in known)) continue;
        next ??= new Map(prev);
        next.set(o.value, o);
      }
      return next ?? prev;
    });
  }, [options, currentSelection]);

  return (
    <FormField
      control={form.control}
      name={config.name}
      render={({ field }) => {
        const selectedValues = (field.value as string[]) || [];
        const applyExtrasFromValues = (values: string[], known: Map<string, InfiniteOption>) => {
          const selectedOpts = values
            .map((v) => known.get(v) ?? options.find((o) => o.value === v))
            .filter((o): o is InfiniteOption => !!o);
          const extras = getExtraKeyValuesFromOptions(config.name, selectedOpts);
          const current = form.getValues() as Record<string, unknown>;
          const prefix = `${config.name}__`;
          Object.keys(current).forEach((k) => {
            if (k.startsWith(prefix) && !(k in extras)) {
              form.setValue(k, "", { shouldDirty: false });
            }
          });
          Object.entries(extras).forEach(([k, v]) =>
            form.setValue(k, v, { shouldDirty: false }),
          );
        };

        const toggleOption = (option: InfiniteOption) => {
          const newValues = selectedValues.includes(option.value)
            ? selectedValues.filter((v) => v !== option.value)
            : [...selectedValues, option.value];
          if (config.maxItems && newValues.length > config.maxItems) return;
          const newSelected = new Map(selectedOptions);
          if (selectedValues.includes(option.value)) newSelected.delete(option.value);
          else newSelected.set(option.value, option);
          field.onChange(newValues);
          applyExtrasFromValues(newValues, newSelected);
          setSelectedOptions(newSelected);
        };

        const removeValue = (value: string) => {
          const newValues = selectedValues.filter((v) => v !== value);
          const newSelected = new Map(selectedOptions);
          newSelected.delete(value);
          field.onChange(newValues);
          applyExtrasFromValues(newValues, newSelected);
          setSelectedOptions(newSelected);
        };

        const getLabel = (value: string) =>
          selectedOptions.get(value)?.label ||
          optionsForList.find((o) => o.value === value)?.label ||
          value;

        return (
          <FormItem className={cn("flex flex-col", config.className)}>
            {config.label && (
              <FormLabel>
                {config.label}
                {config.required && <span className="text-destructive ms-1">*</span>}
              </FormLabel>
            )}
            <Popover open={open} onOpenChange={(next) => setOpen(config.disabled ? false : next)}>
              <PopoverTrigger asChild>
                <FormControl>
                  {/* A div, not a <button>: the remove controls inside are real buttons and
                      must not be nested inside another button (invalid HTML). */}
                  <div
                    ref={field.ref}
                    role="combobox"
                    aria-expanded={open}
                    aria-haspopup="listbox"
                    aria-controls={listId}
                    aria-required={config.required || undefined}
                    aria-disabled={config.disabled || undefined}
                    tabIndex={config.disabled ? -1 : 0}
                    onKeyDown={(e) => {
                      if (e.target !== e.currentTarget || config.disabled) return;
                      if (e.key === "Enter" || e.key === " " || e.key === "ArrowDown") {
                        e.preventDefault();
                        setOpen(true);
                      }
                    }}
                    className={cn(
                      buttonVariants({ variant: "outline" }),
                      "w-full min-h-10 h-auto justify-between cursor-pointer",
                      "aria-disabled:pointer-events-none aria-disabled:opacity-50",
                      !selectedValues.length && "text-muted-foreground",
                    )}
                  >
                    <div className="flex flex-wrap gap-1 flex-1">
                      {selectedValues.length > 0 ? (
                        selectedValues.map((value) => (
                          <Badge key={value} variant="secondary" className="me-1">
                            {getLabel(value)}
                            <button
                              type="button"
                              aria-label={`Remove ${getLabel(value)}`}
                              disabled={config.disabled}
                              className="ms-1 rounded-full outline-none focus:ring-2 focus:ring-ring disabled:pointer-events-none"
                              onPointerDown={(e) => e.stopPropagation()}
                              onMouseDown={(e) => { e.preventDefault(); e.stopPropagation(); }}
                              onClick={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                if (config.disabled) return;
                                removeValue(value);
                              }}
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </Badge>
                        ))
                      ) : (
                        <span>{config.placeholder || "Select options"}</span>
                      )}
                    </div>
                    <ChevronsUpDown className="ms-2 h-4 w-4 shrink-0 opacity-50" />
                  </div>
                </FormControl>
              </PopoverTrigger>
              <PopoverContent id={listId} dir={dir} className="w-full p-0" align="start">
                <Command shouldFilter={false}>
                  <CommandInput placeholder={config.searchPlaceholder || "Search..."} value={searchTerm} onValueChange={setSearchTerm} />
                  <CommandList className="max-h-[300px] overflow-y-auto">
                    <CommandEmpty>
                      {isLoading && optionsForList.length === 0 ? (
                        <div className="flex items-center justify-center py-6"><Loader2 className="h-4 w-4 animate-spin" /></div>
                      ) : (
                        config.emptyMessage || "No option found."
                      )}
                    </CommandEmpty>
                    <CommandGroup>
                      {optionsForList.map((option) => (
                        <CommandItem
                          key={option.value}
                          value={option.value}
                          onSelect={() => toggleOption(option)}
                          disabled={option.disabled}
                        >
                          <Check className={cn("me-2 h-4 w-4", selectedValues.includes(option.value) ? "opacity-100" : "opacity-0")} />
                          {option.label}
                        </CommandItem>
                      ))}
                      {hasMore && (
                        <div ref={sentinelRef} className="flex items-center justify-center py-2">
                          {isFetchingNextPage ? <Loader2 className="h-4 w-4 animate-spin" /> : <span className="text-xs text-muted-foreground">Scroll for more</span>}
                        </div>
                      )}
                    </CommandGroup>
                  </CommandList>
                </Command>
              </PopoverContent>
            </Popover>
            {config.description && <FormDescription>{config.description}</FormDescription>}
            <FormMessage />
          </FormItem>
        );
      }}
    />
  );
}
