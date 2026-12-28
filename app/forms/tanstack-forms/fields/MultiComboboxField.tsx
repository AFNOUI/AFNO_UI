import { useStore, type AnyFieldApi } from "@tanstack/react-form";
import { useState } from "react";
import { Check, ChevronsUpDown, X } from "lucide-react";

import { cn } from "@/lib/utils";
import { useTanstackFormContext } from "../TanstackFormContext";
import { useFormDirection } from "../../FormDirection";
import type { MultiComboboxFieldConfig } from "@/forms/types/types";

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

export function MultiComboboxField({
  config,
}: {
  config: MultiComboboxFieldConfig;
}) {
  const { form } = useTanstackFormContext();
  const [open, setOpen] = useState(false);
  const fieldErrors = useStore(form.store, (s) => s.fieldMeta[config.name]?.errors);
  const dir = useFormDirection();
  const a11y = useFieldA11y({ invalid: normalizeFieldErrors(fieldErrors).length > 0, required: config.required });
  return (
    <form.Field name={config.name}>
      {(field: AnyFieldApi) => {
        const selected: string[] = field.state.value || [];
        const toggle = (v: string) => {
          const nv = selected.includes(v)
            ? selected.filter((x) => x !== v)
            : [...selected, v];
          if (config.maxItems && nv.length > config.maxItems) return;
          field.handleChange(nv);
        };
        const remove = (v: string) =>
          field.handleChange(selected.filter((x) => x !== v));
        const getLabel = (v: string) =>
          config.options.find((o) => o.value === v)?.label || v;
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
                <Command>
                  <CommandInput
                    placeholder={config.searchPlaceholder || "Search..."}
                  />
                  <CommandList>
                    <CommandEmpty>
                      {config.emptyMessage || "No option found."}
                    </CommandEmpty>
                    <CommandGroup>
                      {config.options.map((o) => (
                        <CommandItem
                          key={o.value}
                          value={o.value}
                          keywords={[o.label]}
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
            <FieldError id={a11y.errorId} error={field.state.meta.errors} />
          </div>
        );
      }}
    </form.Field>
  );
}
