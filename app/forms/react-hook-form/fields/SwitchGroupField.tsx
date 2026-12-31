"use client";

import { useId } from "react";
import { useFormContext } from "react-hook-form";
import { Switch } from "@/components/ui/switch";
import {
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import type { SwitchGroupFieldConfig } from "../../types/types";
import { cn } from "@/lib/utils";

interface SwitchGroupFieldProps {
  config: SwitchGroupFieldConfig;
}

export function SwitchGroupField({ config }: SwitchGroupFieldProps) {
  const form = useFormContext();
  const labelId = `${useId()}-label`;

  return (
    <FormField
      control={form.control}
      name={config.name}
      render={({ field }) => (
        <FormItem className={cn("space-y-3", config.className)}>
          {config.label && (
            <FormLabel id={labelId}>
              {config.label}
              {config.required && <span className="text-destructive ms-1">*</span>}
            </FormLabel>
          )}
          {config.description && <FormDescription>{config.description}</FormDescription>}
          <div
            role="group"
            aria-labelledby={config.label ? labelId : undefined}
            className="space-y-3"
          >
            {config.options.map((option, index) => {
              const values = field.value || {};
              const isChecked = values[option.value] || false;
              // Each option is its own FormItem so label ↔ switch ids are unique per option.
              return (
                <FormItem
                  key={option.value}
                  className="flex flex-row items-center justify-between space-y-0 rounded-lg border border-border p-3"
                >
                  <div className="space-y-0.5">
                    <FormLabel className="font-normal cursor-pointer">
                      {option.label}
                    </FormLabel>
                    {option.description && (
                      <p className="text-xs text-muted-foreground">{option.description}</p>
                    )}
                  </div>
                  <FormControl>
                    <Switch
                      // RHF focus-on-error targets the first switch
                      ref={index === 0 ? field.ref : undefined}
                      checked={isChecked}
                      disabled={config.disabled || option.disabled}
                      onCheckedChange={(checked) => {
                        field.onChange({ ...values, [option.value]: checked });
                      }}
                    />
                  </FormControl>
                </FormItem>
              );
            })}
          </div>
          <FormMessage />
        </FormItem>
      )}
    />
  );
}
