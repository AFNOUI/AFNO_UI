import type {
  TextFieldConfig,
  NumberFieldConfig,
} from "@/forms/types/types";
import { cn } from "@/lib/utils";
import { useActionFormContext } from "../ActionFormContext";

import { Input } from "@/components/ui/input";
import { FieldDescription, FieldError, FieldLabel, useFieldA11y } from "@/components/ui/form-primitives";

type Config = TextFieldConfig | NumberFieldConfig;

export function TextField({ config }: { config: Config }) {
  const { values, errors, setValue } = useActionFormContext();
  const v = values[config.name];
  const e = errors[config.name];
  const isNum = config.type === "number";
  const min = isNum ? (config as NumberFieldConfig).min : undefined;
  const max = isNum ? (config as NumberFieldConfig).max : undefined;
  const a11y = useFieldA11y({ invalid: !!e?.length, required: config.required });
  return (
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
        step={isNum ? (config as NumberFieldConfig).step : undefined}
        value={String(v ?? "")}
        onChange={(ev) => {
          if (isNum) {
            const raw = ev.target.value;
            if (raw === "") {
              setValue(config.name, "");
              return;
            }
            let n = parseFloat(raw);
            if (min !== undefined && !isNaN(n) && n < min) n = min;
            if (max !== undefined && !isNaN(n) && n > max) n = max;
            setValue(config.name, isNaN(n) ? raw : String(n));
          } else setValue(config.name, ev.target.value);
        }}
      />
      {config.description && (
        <FieldDescription>{config.description}</FieldDescription>
      )}
      <FieldError id={a11y.errorId} error={e?.[0]} />
    </div>
  );
}
