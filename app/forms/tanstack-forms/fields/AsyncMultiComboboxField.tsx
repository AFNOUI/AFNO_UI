import { useStore, type AnyFieldApi } from "@tanstack/react-form";
import { useState, useMemo } from "react";
import { Check, ChevronsUpDown, Loader2, X } from "lucide-react";

import { cn } from "@/lib/utils";
import { getExtraKeyValuesFromOptions } from "../../utils/fieldExtraKeys";
import {
  useAsyncOptions,
  type InfiniteOption,
} from "../../hooks/useInfiniteOptions";
import { useTanstackFormContext } from "../TanstackFormContext";
import { useFormDirection } from "../../FormDirection";
import type { AsyncMultiComboboxFieldConfig } from "@/forms/types/types";
import { mergeGhostOptionsForMultiValues } from "../../utils/watchPopulate";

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


export function AsyncMultiComboboxField({
  config,
}: {
  config: AsyncMultiComboboxFieldConfig;
}) {
  const { form, values } = useTanstackFormContext();
  const [open, setOpen] = useState(false);
  const fieldErrors = useStore(form.store, (s) => s.fieldMeta[config.name]?.errors);
  const dir = useFormDirection();
  const a11y = useFieldA11y({ invalid: normalizeFieldErrors(fieldErrors).length > 0, required: config.required });
  const [searchTerm, setSearchTerm] = useState("");
  const selectedValues = useStore(form.store, (s) => (s.values[config.name] as string[]) || []);
  const { options, isLoading } = useAsyncOptions({
    apiConfig: config.apiConfig,
    initialOptions: config.options,
  });
  const optionsWithGhosts = useMemo(
    () => mergeGhostOptionsForMultiValues(options, selectedValues),
    [options, selectedValues],
  );
  const filtered = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    if (!term) return optionsWithGhosts;
    return optionsWithGhosts.filter(
      (o) =>
        o.label.toLowerCase().includes(term) ||
        o.value.toLowerCase().includes(term),
    );
  }, [optionsWithGhosts, searchTerm]);
  const isDisabled = config.disabled || isLoading;

  return (
    <form.Field name={config.name}>
      {(field: AnyFieldApi) => {
        const selected: string[] = field.state.value || [];
        const applyExtrasFromValues = (nextValues: string[]) => {
          const selectedOptions = mergeGhostOptionsForMultiValues(
            options,
            nextValues,
          ).filter((o) => nextValues.includes(o.value));
          const extras = getExtraKeyValuesFromOptions(config.name, selectedOptions);
          const prefix = `${config.name}__`;
          Object.keys(values).forEach((k) => {
            if (k.startsWith(prefix) && !(k in extras)) {
              form.setFieldValue(k, "");
            }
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
          applyExtrasFromValues(nv);
        };
        const remove = (v: string) => {
          const nv = selected.filter((x) => x !== v);
          field.handleChange(nv);
          applyExtrasFromValues(nv);
        };
        const getLabel = (v: string) =>
          optionsWithGhosts.find((o) => o.value === v)?.label || v;
        return (
          <div className={cn("flex flex-col space-y-2", config.className)}>
            {config.label && (
              <FieldLabel htmlFor={a11y.controlId} required={config.required}>
                {config.label}
              </FieldLabel>
            )}
            <Popover open={open} onOpenChange={(next) => setOpen(isDisabled ? false : next)}>
              <PopoverTrigger asChild>
                {/* A div, not a <button>: the remove controls below are real buttons and
                    must not be nested inside another button (invalid HTML). */}
                <div
                  {...a11y.controlProps}
                  role="combobox"
                  aria-expanded={open}
                  aria-haspopup="listbox"
                  aria-controls={`${a11y.controlId}-popup`}
                  aria-disabled={isDisabled || undefined}
                  tabIndex={isDisabled ? -1 : 0}
                  onKeyDown={(e) => {
                    if (e.target !== e.currentTarget || isDisabled) return;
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
                    {isLoading ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin me-2" />
                        Loading...
                      </>
                    ) : selected.length > 0 ? (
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
                  <CommandList className="max-h-[300px]">
                    <CommandEmpty>
                      {config.emptyMessage || "No option found."}
                    </CommandEmpty>
                    <CommandGroup>
                      {filtered.map((o) => (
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
