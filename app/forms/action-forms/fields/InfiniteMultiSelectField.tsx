import { useState } from "react";
import { Check, ChevronsUpDown, Loader2, X } from "lucide-react";

import type { InfiniteMultiselectFieldConfig } from "@/forms/types/types";
import { cn } from "@/lib/utils";
import { useActionFormContext } from "../ActionFormContext";
import { useFormDirection } from "../../FormDirection";
import { getExtraKeyValuesFromOptions } from "../../utils/fieldExtraKeys";
import { useInfiniteOptions, type InfiniteOption } from "../../hooks/useInfiniteOptions";

import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { buttonVariants } from "@/components/ui/button";
import { FieldDescription, FieldError, FieldLabel, useFieldA11y } from "@/components/ui/form-primitives";

export function InfiniteMultiSelectField({
  config,
}: {
  config: InfiniteMultiselectFieldConfig;
}) {
  const { values, errors, setValue } = useActionFormContext();
  const [open, setOpen] = useState(false);
  // value → full option (incl. `_raw`) for every selected item, so labels and
  // extras survive a search that drops them from the current page of options.
  const [selectedOptions, setSelectedOptions] = useState<Map<string, InfiniteOption>>(() => new Map());
  const selected: string[] = (values[config.name] as string[]) || [];
  const isDisabled = !!config.disabled;
  const dir = useFormDirection();
  const a11y = useFieldA11y({ invalid: !!errors[config.name]?.length, required: config.required });
  const listId = `${a11y.controlId}-list`;
  const {
    options,
    isLoading,
    isFetchingNextPage,
    hasMore,
    searchTerm,
    setSearchTerm,
    sentinelRef,
  } = useInfiniteOptions({
    apiConfig: config.apiConfig,
    pageSize: config.apiConfig?.pageSize,
  });

  // Seed the map from each loaded page (e.g. initial values arriving with data).
  const [seededFrom, setSeededFrom] = useState(options);
  if (seededFrom !== options) {
    setSeededFrom(options);
    const found = options.filter((o) => selected.includes(o.value));
    if (found.length) {
      setSelectedOptions((prev) => {
        const next = new Map(prev);
        for (const o of found) next.set(o.value, o);
        return next;
      });
    }
  }

  const syncExtras = (newValues: string[], known: Map<string, InfiniteOption>) => {
    const selectedOpts = newValues
      .map((v) => known.get(v) ?? options.find((o) => o.value === v))
      .filter((o): o is InfiniteOption => !!o);
    const extras = getExtraKeyValuesFromOptions(config.name, selectedOpts);
    Object.entries(extras).forEach(([k, val]) => setValue(k, val));
    for (const key of config.apiConfig?.responseMapping?.extraKeys || []) {
      const synthetic = `${config.name}__${key}`;
      if (!(synthetic in extras)) setValue(synthetic, "");
    }
  };

  const toggleOption = (option: InfiniteOption) => {
    const nv = selected.includes(option.value)
      ? selected.filter((x) => x !== option.value)
      : [...selected, option.value];
    if (config.maxItems && nv.length > config.maxItems) return;
    const newSelected = new Map(selectedOptions);
    if (selected.includes(option.value)) newSelected.delete(option.value);
    else newSelected.set(option.value, option);
    setSelectedOptions(newSelected);
    setValue(config.name, nv);
    syncExtras(nv, newSelected);
  };
  const removeValue = (value: string) => {
    const nv = selected.filter((x) => x !== value);
    const newSelected = new Map(selectedOptions);
    newSelected.delete(value);
    setSelectedOptions(newSelected);
    setValue(config.name, nv);
    syncExtras(nv, newSelected);
  };
  const getLabel = (value: string) =>
    selectedOptions.get(value)?.label || options.find((o) => o.value === value)?.label || value;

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
                selected.map((v) => (
                  <Badge key={v} variant="secondary" className="me-1">
                    {getLabel(v)}
                    <button
                      type="button"
                      aria-label={`Remove ${getLabel(v)}`}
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
                        if (!isDisabled) removeValue(v);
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
        </PopoverTrigger>
        <PopoverContent id={listId} dir={dir} className="w-full p-0" align="start">
          <div className="p-2 border-b border-border">
            <Input
              placeholder="Search..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="h-8"
              autoFocus
              onKeyDown={(e) => e.stopPropagation()}
            />
          </div>
          <div className="max-h-[300px] overflow-y-auto">
            {options.length === 0 && isLoading ? (
              <div className="flex items-center justify-center py-6">
                <Loader2 className="h-4 w-4 animate-spin" />
              </div>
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
                    <Check className={cn("me-2 h-4 w-4", selected.includes(option.value) ? "opacity-100" : "opacity-0")} />
                    {option.label}
                  </button>
                ))}
                {hasMore && (
                  <div
                    ref={sentinelRef}
                    className="flex items-center justify-center py-2"
                  >
                    {isFetchingNextPage ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <span className="text-xs text-muted-foreground">
                        Scroll for more
                      </span>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </PopoverContent>
      </Popover>
      {config.description && (
        <FieldDescription>{config.description}</FieldDescription>
      )}
      <FieldError id={a11y.errorId} error={errors[config.name]} />
    </div>
  );
}
