import { X } from "lucide-react";
import { useState } from "react";

import { cn } from "@/lib/utils";
import { useActionFormContext } from "../ActionFormContext";
import { useFormDirection } from "../../FormDirection";
import type { MultiselectFieldConfig } from "@/forms/types/types";

import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { FieldDescription, FieldError, FieldLabel, useFieldA11y } from "@/components/ui/form-primitives";

export function MultiselectField({
  config,
}: {
  config: MultiselectFieldConfig;
}) {
  const { values, errors, setValue } = useActionFormContext();
  const [open, setOpen] = useState(false);
  const selected: string[] = (values[config.name] as string[]) || [];
  const dir = useFormDirection();
  const a11y = useFieldA11y({ invalid: !!errors[config.name]?.length, required: config.required });
  const listId = `${a11y.controlId}-list`;
  const toggle = (v: string) => {
    const nv = selected.includes(v)
      ? selected.filter((x) => x !== v)
      : [...selected, v];
    if (config.maxItems && nv.length > config.maxItems) return;
    setValue(config.name, nv);
  };
  const remove = (v: string) =>
    setValue(
      config.name,
      selected.filter((x) => x !== v),
    );
  return (
    <div className={cn("flex flex-col space-y-2", config.className)}>
      {config.label && (
        <FieldLabel htmlFor={a11y.controlId} required={config.required}>
          {config.label}
        </FieldLabel>
      )}
      <Popover open={open} onOpenChange={(o) => setOpen(o && !config.disabled)}>
        <PopoverTrigger asChild>
          <div
            {...a11y.controlProps}
            role="combobox"
            aria-controls={listId}
            aria-expanded={open}
            aria-haspopup="listbox"
            aria-disabled={config.disabled || undefined}
            tabIndex={config.disabled ? -1 : 0}
            onKeyDown={(e) => {
              // Ignore keys bubbling up from the remove buttons inside.
              if (config.disabled || e.target !== e.currentTarget) return;
              if (e.key === "Enter" || e.key === " " || e.key === "ArrowDown") {
                e.preventDefault();
                setOpen(true);
              }
            }}
            className={cn(
              buttonVariants({ variant: "outline" }),
              "w-full min-h-10 h-auto justify-start cursor-pointer",
              !selected.length && "text-muted-foreground",
              config.disabled && "pointer-events-none opacity-50",
            )}
          >
            {selected.length > 0 ? (
              <div className="flex flex-wrap gap-1">
                {selected.map((v) => {
                  const label = config.options.find((o) => o.value === v)?.label || v;
                  return (
                    <Badge key={v} variant="secondary" className="me-1">
                      {label}
                      <button
                        type="button"
                        aria-label={`Remove ${label}`}
                        disabled={config.disabled}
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
                          if (!config.disabled) remove(v);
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
        </PopoverTrigger>
        <PopoverContent id={listId} dir={dir} className="w-full p-2" align="start">
          <div className="space-y-2">
            {config.options.map((o) => (
              <div
                key={o.value}
                className={cn(
                  "flex items-center space-x-2 p-2 rounded-md hover:bg-accent cursor-pointer",
                  o.disabled && "opacity-50",
                )}
                onClick={() => !o.disabled && toggle(o.value)}
              >
                <Checkbox
                  checked={selected.includes(o.value)}
                  disabled={o.disabled}
                  onCheckedChange={() => toggle(o.value)}
                />
                <span className="text-sm">{o.label}</span>
              </div>
            ))}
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
