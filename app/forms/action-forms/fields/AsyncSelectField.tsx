import { Loader2 } from "lucide-react";

import { cn } from "@/lib/utils";
import { getExtraKeyValues } from "../../utils/fieldExtraKeys";
import {
  mergeGhostOptionForSingle,
  optionValueKey,
  optionValuesEqual,
} from "@/forms/utils/watchPopulate";
import { useActionFormContext } from "../ActionFormContext";
import { useFormDirection } from "../../FormDirection";
import type { AsyncSelectFieldConfig } from "@/forms/types/types";
import { useAsyncOptions } from "../../hooks/useInfiniteOptions";

import {
  Select,
  SelectItem,
  SelectValue,
  SelectContent,
  SelectTrigger,
} from "@/components/ui/select";
import { FieldDescription, FieldError, FieldLabel, useFieldA11y } from "@/components/ui/form-primitives";

export function AsyncSelectField({
  config,
}: {
  config: AsyncSelectFieldConfig;
}) {
  const { values, errors, setValue } = useActionFormContext();
  const { options, isLoading } = useAsyncOptions({
    apiConfig: config.apiConfig,
    initialOptions: config.options,
  });
  const value = optionValueKey(values[config.name]);
  const matchedOption = value
    ? options.find((o) => optionValuesEqual(o.value, value))
    : undefined;
  const displayLabel = matchedOption?.label ?? value;
  const optionsForSelect = mergeGhostOptionForSingle(options, value);
  const dir = useFormDirection();
  const a11y = useFieldA11y({ invalid: !!errors[config.name]?.length, required: config.required });

  return (
    <div className={cn("space-y-2", config.className)}>
      {config.label && (
        <FieldLabel htmlFor={a11y.controlId} required={config.required}>
          {config.label}
        </FieldLabel>
      )}
      <div className="relative">
        <Select
          dir={dir}
          key={`async-select-${config.name}-${value}`}
          value={value}
          disabled={config.disabled || isLoading}
          onValueChange={(v) => {
            setValue(config.name, v);
            const opt = options.find((o) => optionValuesEqual(o.value, v));
            if (opt) {
              const extras = getExtraKeyValues(config.name, opt);
              Object.entries(extras).forEach(([k, val]) => setValue(k, val));
            }
          }}
        >
          <SelectTrigger {...a11y.controlProps} className={cn("w-full", !value && "text-muted-foreground")}>
            <SelectValue placeholder={config.placeholder || "Select an option"}>
              {value ? displayLabel : (config.placeholder || "Select an option")}
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            {optionsForSelect.map((o) => (
              <SelectItem key={o.value} value={o.value} disabled={o.disabled}>
                {o.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {isLoading && (
          <Loader2 className="absolute end-10 top-3 h-4 w-4 animate-spin text-muted-foreground" />
        )}
      </div>
      {config.description && (
        <FieldDescription>{config.description}</FieldDescription>
      )}
      <FieldError id={a11y.errorId} error={errors[config.name]} />
    </div>
  );
}
