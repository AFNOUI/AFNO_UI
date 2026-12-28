import { useStore, type AnyFieldApi } from "@tanstack/react-form";
import { cn } from "@/lib/utils";
import type { SelectFieldConfig } from "@/forms/types/types";
import { useTanstackFormContext } from "../TanstackFormContext";
import { useFormDirection } from "../../FormDirection";

import {
  Select,
  SelectItem,
  SelectValue,
  SelectContent,
  SelectTrigger,
} from "@/components/ui/select";
import { FieldDescription, FieldError, FieldLabel, normalizeFieldErrors, useFieldA11y } from "@/components/ui/form-primitives";

export function SelectField({ config }: { config: SelectFieldConfig }) {
  const { form } = useTanstackFormContext();
  const fieldErrors = useStore(form.store, (s) => s.fieldMeta[config.name]?.errors);
  const dir = useFormDirection();
  const a11y = useFieldA11y({ invalid: normalizeFieldErrors(fieldErrors).length > 0, required: config.required });
  return (
    <form.Field name={config.name}>
      {(field: AnyFieldApi) => (
        <div className={cn("space-y-2", config.className)}>
          {config.label && (
            <FieldLabel htmlFor={a11y.controlId} required={config.required}>
              {config.label}
            </FieldLabel>
          )}
          <Select
            dir={dir}
            onValueChange={(v) => field.handleChange(v)}
            value={field.state.value}
            disabled={config.disabled}
          >
            <SelectTrigger {...a11y.controlProps}>
              <SelectValue
                placeholder={config.placeholder || "Select an option"}
              />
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
          <FieldError id={a11y.errorId} error={field.state.meta.errors} />
        </div>
      )}
    </form.Field>
  );
}
