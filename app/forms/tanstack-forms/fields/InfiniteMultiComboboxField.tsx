import { useStore, type AnyFieldApi } from "@tanstack/react-form";
import { useEffect, useMemo, useState } from "react";
import { Check, ChevronsUpDown, Loader2, X } from "lucide-react";

import { cn } from "@/lib/utils";
import { getExtraKeyValuesFromOptions } from "../../utils/fieldExtraKeys";
import {
  useInfiniteOptions,
  type InfiniteOption,
} from "@/forms/hooks/useInfiniteOptions";
import type { InfiniteMultiComboboxFieldConfig } from "@/forms/types/types";
import { mergeGhostOptionsForMultiValues } from "../../utils/watchPopulate";
import { useTanstackFormContext } from "../TanstackFormContext";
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
import { FieldDescription, FieldError, FieldLabel, normalizeFieldErrors, useFieldA11y } from "@/components/ui/form-primitives";

export function InfiniteMultiComboboxField({
  config,
}: {
  config: InfiniteMultiComboboxFieldConfig;
}) {
  const { form, values } = useTanstackFormContext();
  const [open, setOpen] = useState(false);
  const fieldErrors = useStore(form.store, (s) => s.fieldMeta[config.name]?.errors);
  const dir = useFormDirection();
  const a11y = useFieldA11y({ invalid: normalizeFieldErrors(fieldErrors).length > 0, required: config.required });
  const [selMap, setSelMap] = useState<Map<string, InfiniteOption>>(new Map());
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
  const selectedValues = useStore(form.store, (s) => (s.values[config.name] as string[]) || []);
  // value → full option (incl. `_raw`) for every selected item, so labels and
  // `${name}__${key}` extras survive a search that drops it from the page.
  // Seeded from each loaded page; updated on select / remove.
  useEffect(() => {
    setSelMap((prev) => {
      let next: Map<string, InfiniteOption> | null = null;
      for (const o of options) {
        if (!selectedValues.includes(o.value) || prev.has(o.value)) continue;
        next ??= new Map(prev);
        next.set(o.value, o);
      }
      return next ?? prev;
    });
  }, [options, selectedValues]);
  const optionsForList = useMemo(
    () => mergeGhostOptionsForMultiValues(options, selectedValues),
    [options, selectedValues],
  );
  return (
    <form.Field name={config.name}>
      {(field: AnyFieldApi) => {
        const selected: string[] = field.state.value || [];
        // Extras come from the remembered full options, not the current page
        // (a ghost option carries no `_raw`).
        const applyExtrasFromValues = (
          nextValues: string[],
          nm: Map<string, InfiniteOption>,
        ) => {
          const selectedOptions = nextValues
            .map((v) => nm.get(v) ?? options.find((o) => o.value === v))
            .filter((o): o is InfiniteOption => !!o);
          const extras = getExtraKeyValuesFromOptions(config.name, selectedOptions);
          const prefix = `${config.name}__`;
          const stale = new Set([
            ...Object.keys(values).filter((k) => k.startsWith(prefix)),
            ...(config.apiConfig?.responseMapping?.extraKeys || []).map((k) => prefix + k),
          ]);
          stale.forEach((k) => {
            if (!(k in extras)) form.setFieldValue(k, "");
          });
          Object.entries(extras).forEach(([k, v]) => {
            form.setFieldValue(k, v);
          });
        };
        const toggle = (o: InfiniteOption) => {
          const nv = selected.includes(o.value)
            ? selected.filter((v) => v !== o.value)
            : [...selected, o.value];
          if (config.maxItems && nv.length > config.maxItems) return;
          field.handleChange(nv);
          const nm = new Map(selMap);
          if (selected.includes(o.value)) nm.delete(o.value);
          else nm.set(o.value, o);
          setSelMap(nm);
          applyExtrasFromValues(nv, nm);
        };
        const remove = (v: string) => {
          const nv = selected.filter((x) => x !== v);
          field.handleChange(nv);
          const nm = new Map(selMap);
          nm.delete(v);
          setSelMap(nm);
          applyExtrasFromValues(nv, nm);
        };
        const getLabel = (v: string) =>
          selMap.get(v)?.label || optionsForList.find((o) => o.value === v)?.label || v;
        return (
          <div className={cn("flex flex-col space-y-2", config.className)}>
            {config.label && (
              <FieldLabel htmlFor={a11y.controlId} required={config.required}>
                {config.label}
              </FieldLabel>
            )}
            <Popover open={open} onOpenChange={(next) => setOpen(config.disabled ? false : next)}>
              <PopoverTrigger asChild>
                {/* A div, not a <button>: the remove controls below are real buttons and
                    must not be nested inside another button (invalid HTML). */}
                <div
                  {...a11y.controlProps}
                  role="combobox"
                  aria-expanded={open}
                  aria-haspopup="listbox"
                  aria-controls={`${a11y.controlId}-popup`}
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
                    !selected.length && "text-muted-foreground",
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
                            disabled={config.disabled}
                            className="ms-1 rounded-full disabled:pointer-events-none"
                            onPointerDown={(e) => e.stopPropagation()}
                            onMouseDown={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                            }}
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              if (config.disabled) return;
                              remove(v);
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
              <PopoverContent id={`${a11y.controlId}-popup`} dir={dir} className="w-full p-0" align="start">
                <Command shouldFilter={false}>
                  <CommandInput
                    placeholder={config.searchPlaceholder || "Search..."}
                    value={searchTerm}
                    onValueChange={setSearchTerm}
                  />
                  <CommandList className="max-h-[300px] overflow-y-auto">
                    <CommandEmpty>
                      {isLoading && optionsForList.length === 0 ? (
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
                    </CommandGroup>
                  </CommandList>
                </Command>
              </PopoverContent>
            </Popover>
            {config.description && (
              <FieldDescription>{config.description}</FieldDescription>
            )}
            <FieldError id={a11y.errorId} error={field.state.meta.errors} />
          </div>
        );
      }}
    </form.Field>
  );
}
