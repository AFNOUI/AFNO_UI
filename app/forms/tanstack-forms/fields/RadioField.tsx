import { useStore, type AnyFieldApi } from "@tanstack/react-form";
import { cn } from "@/lib/utils";
import type { RadioFieldConfig } from "@/forms/types/types";
import { useTanstackFormContext } from "../TanstackFormContext";
import { useFormDirection } from "../../FormDirection";

import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { FieldDescription, FieldError, normalizeFieldErrors, useFieldA11y } from "@/components/ui/form-primitives";

export function RadioField({ config }: { config: RadioFieldConfig }) {
  const { form } = useTanstackFormContext();
  const fieldErrors = useStore(form.store, (s) => s.fieldMeta[config.name]?.errors);
  const dir = useFormDirection();
  const a11y = useFieldA11y({ invalid: normalizeFieldErrors(fieldErrors).length > 0, required: config.required });
  const labelId = `${a11y.controlId}-label`;
  const isH = config.orientation === "horizontal";
  return (
    <form.Field name={config.name}>
      {(field: AnyFieldApi) => (
        <div className={cn("space-y-3", config.className)}>
          {config.label && (
            <Label id={labelId}>
              {config.label}
              {config.required && (
                <span className="text-destructive ms-1">*</span>
              )}
            </Label>
          )}
          <RadioGroup
            {...a11y.controlProps}
            dir={dir}
            aria-labelledby={config.label ? labelId : undefined}
            onValueChange={(v) => field.handleChange(v)}
            value={field.state.value}
            className={cn(
              isH ? "flex flex-wrap gap-4" : "flex flex-col space-y-2",
            )}
            disabled={config.disabled}
          >
            {config.options.map((o, i) => (
              <div key={o.value} className="flex items-center space-x-2">
                <RadioGroupItem
                  value={o.value}
                  id={`${a11y.controlId}-${i}`}
                  disabled={o.disabled}
                />
                <Label
                  htmlFor={`${a11y.controlId}-${i}`}
                  className={cn(
                    "font-normal cursor-pointer",
                    o.disabled && "opacity-50 cursor-not-allowed",
                  )}
                >
                  {o.label}
                  {o.description && (
                    <span className="block text-xs text-muted-foreground">
                      {o.description}
                    </span>
                  )}
                </Label>
              </div>
            ))}
          </RadioGroup>
          {config.description && (
            <FieldDescription>{config.description}</FieldDescription>
          )}
          <FieldError id={a11y.errorId} error={field.state.meta.errors} />
        </div>
      )}
    </form.Field>
  );
}
