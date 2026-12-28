import { useStore, type AnyFieldApi } from "@tanstack/react-form";
import type {
  TextFieldConfig,
  NumberFieldConfig,
} from "@/forms/types/types";
import { cn } from "@/lib/utils";
import { useTanstackFormContext } from "../TanstackFormContext";

import { Input } from "@/components/ui/input";
import { FieldDescription, FieldError, FieldLabel, normalizeFieldErrors, useFieldA11y } from "@/components/ui/form-primitives";

type Config = TextFieldConfig | NumberFieldConfig;

export function TextField({ config }: { config: Config }) {
  const { form } = useTanstackFormContext();
  const fieldErrors = useStore(form.store, (s) => s.fieldMeta[config.name]?.errors);
  const a11y = useFieldA11y({ invalid: normalizeFieldErrors(fieldErrors).length > 0, required: config.required });
  const isNumber = config.type === "number";
  const min = isNumber ? (config as NumberFieldConfig).min : undefined;
  const max = isNumber ? (config as NumberFieldConfig).max : undefined;
  const step = isNumber ? (config as NumberFieldConfig).step : undefined;

  return (
    <form.Field name={config.name}>
      {(field: AnyFieldApi) => (
        <div className={cn("space-y-2", config.className)}>
          {config.label && (
            <FieldLabel htmlFor={a11y.controlId} required={config.required}>
              {config.label}
            </FieldLabel>
          )}
          <Input
            {...a11y.controlProps}
            type={config.type}
            placeholder={config.placeholder}
            disabled={config.disabled}
            min={min}
            max={max}
            step={step}
            value={field.state.value ?? ""}
            onChange={(e) => {
              if (isNumber) {
                const raw = e.target.value;
                if (raw === "") {
                  field.handleChange("");
                  return;
                }
                let num = parseFloat(raw);
                if (min !== undefined && !isNaN(num) && num < min) num = min;
                if (max !== undefined && !isNaN(num) && num > max) num = max;
                field.handleChange(isNaN(num) ? raw : String(num));
              } else {
                field.handleChange(e.target.value);
              }
            }}
            onBlur={field.handleBlur}
          />
          {config.description && (
            <FieldDescription>{config.description}</FieldDescription>
          )}
          <FieldError id={a11y.errorId} error={field.state.meta.errors} />
        </div>
      )}
    </form.Field>
  );
}
