"use client";

import { useFormContext } from "react-hook-form";
import { Checkbox } from "@/components/ui/checkbox";
import {
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import type { CheckboxFieldConfig } from "../../types/types";
import { cn } from "@/lib/utils";

interface CheckboxFieldProps {
  config: CheckboxFieldConfig;
}

export function CheckboxField({ config }: CheckboxFieldProps) {
  const form = useFormContext();

  return (
    <FormField
      control={form.control}
      name={config.name}
      render={({ field }) => (
        <FormItem className={cn("flex flex-row items-start gap-x-3 space-y-0 rounded-md border p-4", config.className)}>
          <FormControl>
            <Checkbox
              ref={field.ref}
              aria-required={config.required || undefined}
              checked={field.value}
              onCheckedChange={field.onChange}
              disabled={config.disabled}
            />
          </FormControl>
          <div className="space-y-1 leading-none">
            {(config.checkboxLabel || config.label) && (
              <FormLabel className="cursor-pointer">
                {config.checkboxLabel || config.label}
                {config.required && <span className="text-destructive ms-1">*</span>}
              </FormLabel>
            )}
            {config.description && <FormDescription>{config.description}</FormDescription>}
          </div>
          <FormMessage />
        </FormItem>
      )}
    />
  );
}
