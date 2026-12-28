import { cn } from "@/lib/utils";
import { useActionFormContext } from "../ActionFormContext";
import type { SwitchGroupFieldConfig } from "@/forms/types/types";

import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { FieldDescription, FieldError, useFieldA11y } from "@/components/ui/form-primitives";

export function SwitchGroupField({
  config,
}: {
  config: SwitchGroupFieldConfig;
}) {
  const { values, errors, setValue } = useActionFormContext();
  const vals = (values[config.name] as Record<string, boolean>) || {};
  const a11y = useFieldA11y({ invalid: !!errors[config.name]?.length, required: config.required });
  const labelId = `${a11y.controlId}-label`;
  return (
    <div className={cn("space-y-3", config.className)}>
      {config.label && (
        <Label id={labelId}>
          {config.label}
          {config.required && <span className="text-destructive ms-1">*</span>}
        </Label>
      )}
      {config.description && (
        <FieldDescription>{config.description}</FieldDescription>
      )}
      <div
        id={a11y.controlId}
        role="group"
        aria-labelledby={config.label ? labelId : undefined}
        aria-describedby={a11y.controlProps["aria-describedby"]}
        className="space-y-3"
      >
        {config.options.map((o, i) => (
          <div
            key={o.value}
            className="flex flex-row items-center justify-between rounded-lg border border-border p-3"
          >
            <div className="space-y-0.5">
              <Label htmlFor={`${a11y.controlId}-${i}`} className="font-normal cursor-pointer">{o.label}</Label>
              {o.description && (
                <p className="text-xs text-muted-foreground">{o.description}</p>
              )}
            </div>
            <Switch
              id={`${a11y.controlId}-${i}`}
              checked={vals[o.value] || false}
              disabled={config.disabled || o.disabled}
              onCheckedChange={(c) =>
                setValue(config.name, { ...vals, [o.value]: c })
              }
            />
          </div>
        ))}
      </div>
      <FieldError id={a11y.errorId} error={errors[config.name]} />
    </div>
  );
}
