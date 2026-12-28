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
import type { AsyncMultiselectFieldConfig } from "@/forms/types/types";

import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { buttonVariants } from "@/components/ui/button";
import { FieldDescription, FieldError, FieldLabel, normalizeFieldErrors, useFieldA11y } from "@/components/ui/form-primitives";

export function AsyncMultiSelectField({
  config,
}: {
  config: AsyncMultiselectFieldConfig;
}) {
  const { form } = useTanstackFormContext();
  const [open, setOpen] = useState(false);
  const fieldErrors = useStore(form.store, (s) => s.fieldMeta[config.name]?.errors);
  const dir = useFormDirection();
  const a11y = useFieldA11y({ invalid: normalizeFieldErrors(fieldErrors).length > 0, required: config.required });
  const [searchTerm, setSearchTerm] = useState("");
  const { options, isLoading, filterOptions } = useAsyncOptions({
    apiConfig: config.apiConfig,
    initialOptions: config.options,
  });
  const filtered = useMemo(
    () => filterOptions(searchTerm),
    [filterOptions, searchTerm],
  );
  const isDisabled = config.disabled || isLoading;
  return (
    <form.Field name={config.name}>
      {(field: AnyFieldApi) => {
        const selected: string[] = field.state.value || [];
        const toggle = (o: InfiniteOption) => {
          const nv = selected.includes(o.value)
            ? selected.filter((v) => v !== o.value)
            : [...selected, o.value];
          if (config.maxItems && nv.length > config.maxItems) return;
          field.handleChange(nv);
          const selectedOpts = options.filter((x) => nv.includes(x.value));
          const extras = getExtraKeyValuesFromOptions(config.name, selectedOpts);
          Object.entries(extras).forEach(([k, v]) => form.setFieldValue(k, v));
          for (const key of config.apiConfig?.responseMapping?.extraKeys || []) {
            const synthetic = `${config.name}__${key}`;
            if (!(synthetic in extras)) form.setFieldValue(synthetic, "");
          }
        };
        const remove = (v: string) => {
          const nv = selected.filter((x) => x !== v);
          field.handleChange(nv);
          const selectedOpts = options.filter((x) => nv.includes(x.value));
          const extras = getExtraKeyValuesFromOptions(config.name, selectedOpts);
          Object.entries(extras).forEach(([k, val]) => form.setFieldValue(k, val));
          for (const key of config.apiConfig?.responseMapping?.extraKeys || []) {
            const synthetic = `${config.name}__${key}`;
            if (!(synthetic in extras)) form.setFieldValue(synthetic, "");
          }
        };
        const getLabel = (v: string) =>
          options.find((o) => o.value === v)?.label || v;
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
                <div className="p-2 border-b border-border">
                  <Input
                    placeholder="Search..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="h-8"
                  />
                </div>
                <div className="max-h-[300px] overflow-y-auto p-1">
                  {filtered.length === 0 ? (
                    <div className="py-6 text-center text-sm text-muted-foreground">
                      No options found
                    </div>
                  ) : (
                    filtered.map((o) => (
                      <button
                        key={o.value}
                        type="button"
                        onClick={() => toggle(o)}
                        disabled={o.disabled}
                        className={cn(
                          "w-full flex items-center px-2 py-1.5 text-sm rounded-sm hover:bg-accent",
                          o.disabled && "opacity-50",
                        )}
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
                      </button>
                    ))
                  )}
                </div>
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
