import { cn } from "@/lib/utils";
import { useActionFormContext } from "../ActionFormContext";
import { useFormDirection } from "../../FormDirection";
import type { SelectFieldConfig } from "@/forms/types/types";

import {
  Select,
  SelectItem,
  SelectValue,
  SelectContent,
  SelectTrigger,
} from "@/components/ui/select";
import { FieldDescription, FieldError, FieldLabel, useFieldA11y } from "@/components/ui/form-primitives";

export function SelectField({ config }: { config: SelectFieldConfig }) {
  const { values, errors, setValue } = useActionFormContext();
  const dir = useFormDirection();
  const a11y = useFieldA11y({ invalid: !!errors[config.name]?.length, required: config.required });
  return (
    <div className={cn("space-y-2", config.className)}>
      {config.label && (
        <FieldLabel htmlFor={a11y.controlId} required={config.required}>
          {config.label}
        </FieldLabel>
      )}
      <Select
        dir={dir}
        onValueChange={(v) => setValue(config.name, v)}
        value={values[config.name] as string}
        disabled={config.disabled}
      >
        <SelectTrigger {...a11y.controlProps}>
          <SelectValue placeholder={config.placeholder || "Select an option"} />
        </SelectTrigger>
        <SelectContent>
          {config.options.map((o) => (
            <SelectItem key={o.value} value={o.value} disabled={o.disabled}>
              {o.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {config.description && (
        <FieldDescription>{config.description}</FieldDescription>
      )}
      <FieldError id={a11y.errorId} error={errors[config.name]} />
    </div>
  );
}
