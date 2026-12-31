"use client";
  
import { useFormContext } from "react-hook-form";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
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
import type { MultiselectFieldConfig } from "../../types/types";
import { useFormDirection } from "../../FormDirection";
import { useId, useState } from "react";

interface MultiselectFieldProps {
  config: MultiselectFieldConfig;
}

export function MultiselectField({ config }: MultiselectFieldProps) {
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
                      "w-full min-h-10 h-auto justify-start cursor-pointer",
                      "aria-disabled:pointer-events-none aria-disabled:opacity-50",
                      !selectedValues.length && "text-muted-foreground"
                    )}
                  >
                    {selectedValues.length > 0 ? (
                      <div className="flex flex-wrap gap-1">
                        {selectedValues.map((value) => {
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
                        })}
                      </div>
                    ) : (
                      config.placeholder || "Select options"
                    )}
                  </div>
                </FormControl>
              </PopoverTrigger>
              <PopoverContent id={listId} dir={dir} className="w-full p-2" align="start">
                <div className="space-y-2">
                  {config.options.map((option) => (
                    <div
                      key={option.value}
                      className={cn(
                        "flex items-center gap-x-2 p-2 rounded-md hover:bg-accent cursor-pointer",
                        option.disabled && "opacity-50 cursor-not-allowed"
                      )}
                      onClick={() => !option.disabled && toggleOption(option.value)}
                    >
                      <Checkbox
                        checked={selectedValues.includes(option.value)}
                        disabled={option.disabled}
                        onCheckedChange={() => toggleOption(option.value)}
                      />
                      <span className="text-sm">{option.label}</span>
                    </div>
                  ))}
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
