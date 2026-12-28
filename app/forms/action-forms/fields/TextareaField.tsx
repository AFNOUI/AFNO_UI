import { cn } from "@/lib/utils";
import { useActionFormContext } from "../ActionFormContext";
import type { TextareaFieldConfig } from "@/forms/types/types";

import { Textarea } from "@/components/ui/textarea";
import { FieldDescription, FieldError, FieldLabel, useFieldA11y } from "@/components/ui/form-primitives";

export function TextareaField({ config }: { config: TextareaFieldConfig }) {
  const { values, errors, setValue } = useActionFormContext();
  const a11y = useFieldA11y({ invalid: !!errors[config.name]?.length, required: config.required });
  return (
    <div className={cn("space-y-2", config.className)}>
      {config.label && (
        <FieldLabel htmlFor={a11y.controlId} required={config.required}>
          {config.label}
        </FieldLabel>
      )}
      <Textarea
        {...a11y.controlProps}
        placeholder={config.placeholder}
        disabled={config.disabled}
        rows={config.rows || 4}
        value={String(values[config.name] ?? "")}
        onChange={(e) => setValue(config.name, e.target.value)}
      />
      {config.description && (
        <FieldDescription>{config.description}</FieldDescription>
      )}
      <FieldError id={a11y.errorId} error={errors[config.name]} />
    </div>
  );
}
