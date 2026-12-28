import { useEffect, useId, useMemo, useState } from "react";
import { useFormContext } from "react-hook-form";
import { Check, ChevronsUpDown, Loader2, X } from "lucide-react";

import { cn } from "@/lib/utils";
import type { InfiniteMultiselectFieldConfig } from "../../types/types";
import { useFormDirection } from "../../FormDirection";
import { getExtraKeyValuesFromOptions } from "../../utils/fieldExtraKeys";
import { useInfiniteOptions, type InfiniteOption } from "../../hooks/useInfiniteOptions";

import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

interface InfiniteMultiSelectFieldProps {
  config: InfiniteMultiselectFieldConfig;
}

export function InfiniteMultiSelectField({ config }: InfiniteMultiSelectFieldProps) {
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

        const applyExtras = (newValues: string[], known: Map<string, InfiniteOption>) => {
          const selectedOpts = newValues
            .map((v) => known.get(v) ?? options.find((o) => o.value === v))
            .filter((o): o is InfiniteOption => !!o);
          const extras = getExtraKeyValuesFromOptions(config.name, selectedOpts);
          Object.entries(extras).forEach(([k, v]) => form.setValue(k, v, { shouldDirty: false }));
          for (const key of config.apiConfig?.responseMapping?.extraKeys || []) {
            const synthetic = `${config.name}__${key}`;
            if (!(synthetic in extras)) form.setValue(synthetic, "", { shouldDirty: false });
          }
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
          applyExtras(newValues, newSelected);
          setSelectedOptions(newSelected);
        };

        const removeValue = (value: string) => {
          const newValues = selectedValues.filter((v) => v !== value);
          const newSelected = new Map(selectedOptions);
          newSelected.delete(value);
          field.onChange(newValues);
          applyExtras(newValues, newSelected);
          setSelectedOptions(newSelected);
        };

        const getLabel = (value: string) =>
          selectedOptions.get(value)?.label || options.find((o) => o.value === value)?.label || value;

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
                <div className="p-2 border-b border-border" onPointerDown={(e) => e.stopPropagation()}>
                  <Input
                    autoFocus
                    className="h-8"
                    value={searchTerm}
                    placeholder="Search..."
                    onKeyDown={(e) => e.stopPropagation()}
                    onChange={(e) => setSearchTerm(e.target.value)}
                  />
                </div>
                <div className="max-h-[300px] overflow-y-auto">
                  {options.length === 0 && isLoading ? (
                    <div className="flex items-center justify-center py-6"><Loader2 className="h-4 w-4 animate-spin" /></div>
                  ) : options.length === 0 ? (
                    <div className="py-6 text-center text-sm text-muted-foreground">No options found</div>
                  ) : (
                    <div className="p-1">
                      {options.map((option) => (
                        <button
                          key={option.value}
                          type="button"
                          onClick={() => toggleOption(option)}
                          disabled={option.disabled}
                          className={cn("w-full flex items-center px-2 py-1.5 text-sm rounded-sm hover:bg-accent hover:text-accent-foreground", option.disabled && "opacity-50 cursor-not-allowed")}
                        >
                          <Check className={cn("me-2 h-4 w-4", selectedValues.includes(option.value) ? "opacity-100" : "opacity-0")} />
                          {option.label}
                        </button>
                      ))}
                      {hasMore && (
                        <div ref={sentinelRef} className="flex items-center justify-center py-2">
                          {isFetchingNextPage ? <Loader2 className="h-4 w-4 animate-spin" /> : <span className="text-xs text-muted-foreground">Scroll for more</span>}
                        </div>
                      )}
                    </div>
                  )}
                </div>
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
