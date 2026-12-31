"use client";

import { useId, useState, useMemo } from "react";
import { useFormContext } from "react-hook-form";
import { Check, ChevronsUpDown, Loader2, X } from "lucide-react";

import { cn } from "@/lib/utils";
import type { AsyncMultiselectFieldConfig } from "../../types/types";
import { useFormDirection } from "../../FormDirection";
import { getExtraKeyValuesFromOptions } from "../../utils/fieldExtraKeys";
import { useAsyncOptions, type InfiniteOption } from "../../hooks/useInfiniteOptions";

import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { buttonVariants } from "@/components/ui/button";
import {
  FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage,
} from "@/components/ui/form";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

interface AsyncMultiSelectFieldProps {
  config: AsyncMultiselectFieldConfig;
}

export function AsyncMultiSelectField({ config }: AsyncMultiSelectFieldProps) {
  const dir = useFormDirection();
  const form = useFormContext();
  const [open, setOpen] = useState(false);
  const listId = useId();
  const [searchTerm, setSearchTerm] = useState("");

  const { options, isLoading, filterOptions } = useAsyncOptions({
    apiConfig: config.apiConfig,
    initialOptions: config.options,
  });

  const filteredOptions = useMemo(() => filterOptions(searchTerm), [filterOptions, searchTerm]);

  return (
    <FormField
      control={form.control}
      name={config.name}
      render={({ field }) => {
        const selectedValues = (field.value as string[]) || [];

        const toggleOption = (option: InfiniteOption) => {
          const newValues = selectedValues.includes(option.value)
            ? selectedValues.filter((v) => v !== option.value)
            : [...selectedValues, option.value];
          if (config.maxItems && newValues.length > config.maxItems) return;
          field.onChange(newValues);
          const selectedOpts = options.filter((o) => newValues.includes(o.value));
          const extras = getExtraKeyValuesFromOptions(config.name, selectedOpts);
          Object.entries(extras).forEach(([k, v]) => form.setValue(k, v, { shouldDirty: false }));
          for (const key of config.apiConfig?.responseMapping?.extraKeys || []) {
            const synthetic = `${config.name}__${key}`;
            if (!(synthetic in extras)) form.setValue(synthetic, "", { shouldDirty: false });
          }
        };

        const removeValue = (value: string) => {
          const newValues = selectedValues.filter((v) => v !== value);
          field.onChange(newValues);
          const selectedOpts = options.filter((o) => newValues.includes(o.value));
          const extras = getExtraKeyValuesFromOptions(config.name, selectedOpts);
          Object.entries(extras).forEach(([k, v]) => form.setValue(k, v, { shouldDirty: false }));
          for (const key of config.apiConfig?.responseMapping?.extraKeys || []) {
            const synthetic = `${config.name}__${key}`;
            if (!(synthetic in extras)) form.setValue(synthetic, "", { shouldDirty: false });
          }
        };

        const getLabel = (value: string) => options.find((o) => o.value === value)?.label || value;

        const disabled = config.disabled || isLoading;

        return (
          <FormItem className={cn("flex flex-col", config.className)}>
            {config.label && (
              <FormLabel>
                {config.label}
                {config.required && <span className="text-destructive ms-1">*</span>}
              </FormLabel>
            )}
            <Popover open={open} onOpenChange={(next) => setOpen(disabled ? false : next)}>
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
                    aria-disabled={disabled || undefined}
                    tabIndex={disabled ? -1 : 0}
                    onKeyDown={(e) => {
                      if (e.target !== e.currentTarget || disabled) return;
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
                      {isLoading ? (
                        <div className="flex items-center gap-2">
                          <Loader2 className="h-4 w-4 animate-spin" />
                          <span>Loading...</span>
                        </div>
                      ) : selectedValues.length > 0 ? (
                        selectedValues.map((value) => (
                          <Badge key={value} variant="secondary" className="me-1">
                            {getLabel(value)}
                            <button
                              type="button"
                              aria-label={`Remove ${getLabel(value)}`}
                              disabled={disabled}
                              className="ms-1 rounded-full outline-none focus:ring-2 focus:ring-ring disabled:pointer-events-none"
                              onPointerDown={(e) => e.stopPropagation()}
                              onMouseDown={(e) => { e.preventDefault(); e.stopPropagation(); }}
                              onClick={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                if (disabled) return;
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
                <div className="p-2 border-b border-border">
                  <Input placeholder="Search..." value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} className="h-8" />
                </div>
                <div className="max-h-[300px] overflow-y-auto p-1">
                  {filteredOptions.length === 0 ? (
                    <div className="py-6 text-center text-sm text-muted-foreground">No options found</div>
                  ) : (
                    filteredOptions.map((option) => (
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
                    ))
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
