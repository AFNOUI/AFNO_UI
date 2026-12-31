import { useState, useMemo } from "react";
import { Check, ChevronsUpDown, X, Loader2 } from "lucide-react";

import type { AsyncMultiComboboxFieldConfig } from "@/forms/types/types";
import { mergeGhostOptionsForMultiValues } from "@/forms/utils/watchPopulate";
import { cn } from "@/lib/utils";
import { getExtraKeyValuesFromOptions } from "../../utils/fieldExtraKeys";
import { useAsyncOptions } from "../../hooks/useInfiniteOptions";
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

export function AsyncMultiComboboxField({
  config,
}: {
  config: AsyncMultiComboboxFieldConfig;
}) {
  const { values, errors, setValue } = useActionFormContext();
  const [open, setOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const { options, isLoading: loading } = useAsyncOptions({
    apiConfig: config.apiConfig,
    initialOptions: config.options,
  });
  const selected: string[] = (values[config.name] as string[]) || [];
  const isDisabled = !!(config.disabled || loading);
  const dir = useFormDirection();
  const a11y = useFieldA11y({ invalid: !!errors[config.name]?.length, required: config.required });
  const listId = `${a11y.controlId}-list`;
  const optionsWithGhosts = useMemo(
    () => mergeGhostOptionsForMultiValues(options, selected),
    [options, selected],
  );
  const filteredOptions = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    if (!term) return optionsWithGhosts;
    return optionsWithGhosts.filter(
      (o) =>
        o.label.toLowerCase().includes(term) ||
        o.value.toLowerCase().includes(term),
    );
  }, [optionsWithGhosts, searchTerm]);
  const applyExtrasFromValues = (nextValues: string[]) => {
    const selectedOptions = mergeGhostOptionsForMultiValues(options, nextValues).filter(
      (o) => nextValues.includes(o.value),
    );
    const extras = getExtraKeyValuesFromOptions(config.name, selectedOptions);
    const prefix = `${config.name}__`;
    Object.keys(values).forEach((k) => {
      if (k.startsWith(prefix) && !(k in extras)) setValue(k, "");
    });
    Object.entries(extras).forEach(([k, val]) => setValue(k, val));
  };

  const toggle = (v: string) => {
    const nv = selected.includes(v)
      ? selected.filter((x) => x !== v)
      : [...selected, v];
    if (config.maxItems && nv.length > config.maxItems) return;
    setValue(config.name, nv);
    applyExtrasFromValues(nv);
  };
  const remove = (v: string) => {
    const nv = selected.filter((x) => x !== v);
    setValue(config.name, nv);
    applyExtrasFromValues(nv);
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
              {loading ? (
                <>
                  <Loader2 className="me-2 h-4 w-4 animate-spin" />
                  Loading...
                </>
              ) : selected.length > 0 ? (
                selected.map((v) => {
                  const label = optionsWithGhosts.find((o) => o.value === v)?.label || v;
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
              value={searchTerm}
              onValueChange={setSearchTerm}
            />
            <CommandList className="max-h-[300px]">
              <CommandEmpty>
                {config.emptyMessage || "No option found."}
              </CommandEmpty>
              <CommandGroup>
                {filteredOptions.map((o) => (
                  <CommandItem
                    key={o.value}
                    value={o.value}
                    onSelect={() => toggle(o.value)}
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
      <FieldError id={a11y.errorId} error={errors[config.name]} />
    </div>
  );
}
