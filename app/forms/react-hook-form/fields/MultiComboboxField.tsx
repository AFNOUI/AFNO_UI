"use client";

import { useId, useState } from "react";
import { useFormContext } from "react-hook-form";
import { Check, ChevronsUpDown, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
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
import {
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import type { MultiComboboxFieldConfig } from "../../types/types";
import { useFormDirection } from "../../FormDirection";

interface MultiComboboxFieldProps {
  config: MultiComboboxFieldConfig;
}

export function MultiComboboxField({ config }: MultiComboboxFieldProps) {
  const dir = useFormDirection();
  const form = useFormContext();
  const [open, setOpen] = useState(false);
  const listId = useId();

  return (
    <FormField
      control={form.control}
      name={config.name}
      render={({ field }) => {
        const selectedValues = (field.value as string[]) || [];

        const toggleOption = (value: string) => {
          const newValues = selectedValues.includes(value)
            ? selectedValues.filter((v) => v !== value)
            : [...selectedValues, value];

          if (config.maxItems && newValues.length > config.maxItems) {
            return;
          }

          field.onChange(newValues);
        };

        const removeValue = (value: string) => {
          field.onChange(selectedValues.filter((v) => v !== value));
        };

        return (
          <FormItem className={cn("flex flex-col", config.className)}>
            {config.label && <FormLabel>{config.label}{config.required && <span className="text-destructive ms-1">*</span>}</FormLabel>}
            <Popover open={open} onOpenChange={(next) => setOpen(config.disabled ? false : next)}>
              <PopoverTrigger asChild>
                <FormControl>
                  {/* A div, not a <button>: the remove controls below are real buttons and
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
                      !selectedValues.length && "text-muted-foreground"
                    )}
                  >
                    <div className="flex flex-wrap gap-1 flex-1">
                      {selectedValues.length > 0 ? (
                        selectedValues.map((value) => {
                          const option = config.options.find((o) => o.value === value);
                          const label = option?.label || value;
                          return (
                            <Badge
                              key={value}
                              variant="secondary"
                              className="me-1"
                            >
                              {label}
                              <button
                                type="button"
                                aria-label={`Remove ${label}`}
                                disabled={config.disabled}
                                className="ms-1 rounded-full outline-none focus:ring-2 focus:ring-ring disabled:pointer-events-none"
                                onPointerDown={(e) => e.stopPropagation()}
                                onMouseDown={(e) => {
                                  e.preventDefault();
                                  e.stopPropagation();
                                }}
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
                          );
                        })
                      ) : (
                        <span>{config.placeholder || "Select options"}</span>
                      )}
                    </div>
                    <ChevronsUpDown className="ms-2 h-4 w-4 shrink-0 opacity-50" />
                  </div>
                </FormControl>
              </PopoverTrigger>
              <PopoverContent id={listId} dir={dir} className="w-full p-0" align="start">
                <Command>
                  <CommandInput placeholder={config.searchPlaceholder || "Search..."} />
                  <CommandList>
                    <CommandEmpty>{config.emptyMessage || "No option found."}</CommandEmpty>
                    <CommandGroup>
                      {config.options.map((option) => (
                        <CommandItem
                          key={option.value}
                          value={option.value}
                          keywords={[option.label]}
                          onSelect={() => toggleOption(option.value)}
                          disabled={option.disabled}
                        >
                          <Check
                            className={cn(
                              "me-2 h-4 w-4",
                              selectedValues.includes(option.value) ? "opacity-100" : "opacity-0"
                            )}
                          />
                          {option.label}
                        </CommandItem>
                      ))}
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
