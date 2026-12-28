import { useState, useMemo } from "react";
import { Check, ChevronsUpDown, Loader2 } from "lucide-react";

import type { AsyncComboboxFieldConfig } from "@/forms/types/types";
import { mergeGhostOptionForSingle } from "@/forms/utils/watchPopulate";
import { cn } from "@/lib/utils";
import { getExtraKeyValues } from "../../utils/fieldExtraKeys";
import { useAsyncOptions } from "../../hooks/useInfiniteOptions";
import { useActionFormContext } from "../ActionFormContext";
import { useFormDirection } from "../../FormDirection";

import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Command,
  CommandItem,
  CommandList,
  CommandEmpty,
  CommandGroup,
  CommandInput,
} from "@/components/ui/command";
import { Button } from "@/components/ui/button";
import { FieldDescription, FieldError, FieldLabel, useFieldA11y } from "@/components/ui/form-primitives";

export function AsyncComboboxField({
  config,
}: {
  config: AsyncComboboxFieldConfig;
}) {
  const { values, errors, setValue } = useActionFormContext();
  const v = values[config.name] as string | undefined;

  const [open, setOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const dir = useFormDirection();
  const a11y = useFieldA11y({ invalid: !!errors[config.name]?.length, required: config.required });
  const { options, isLoading: loading } = useAsyncOptions({
    apiConfig: config.apiConfig,
    initialOptions: config.options,
  });

  const allOptions = useMemo(
    () => mergeGhostOptionForSingle(options, v),
    [options, v],
  );
  const filteredOptions = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    if (!term) return allOptions;
    return allOptions.filter(
      (o) =>
        o.label.toLowerCase().includes(term) ||
        o.value.toLowerCase().includes(term),
    );
  }, [allOptions, searchTerm]);

  return (
    <div className={cn("flex flex-col space-y-2", config.className)}>
      {config.label && (
        <FieldLabel htmlFor={a11y.controlId} required={config.required}>
          {config.label}
        </FieldLabel>
      )}
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            {...a11y.controlProps}
            type="button"
            variant="outline"
            role="combobox"
            aria-expanded={open}
            aria-haspopup="listbox"
            className={cn(
              "w-full justify-between",
              !v && "text-muted-foreground",
            )}
            disabled={config.disabled || loading}
          >
            {loading ? (
              <>
                <Loader2 className="me-2 h-4 w-4 animate-spin" />
                Loading...
              </>
            ) : v ? (
              options.find((o) => o.value === v)?.label ?? v
            ) : (
              config.placeholder || "Select an option"
            )}
            <ChevronsUpDown className="ms-2 h-4 w-4 shrink-0 opacity-50" />
          </Button>
        </PopoverTrigger>
        <PopoverContent dir={dir} className="w-full p-0" align="start">
          <Command shouldFilter={false}>
            <CommandInput
              placeholder={config.searchPlaceholder || "Search..."}
              value={searchTerm}
              onValueChange={setSearchTerm}
            />
            <CommandList className="max-h-[300px]">
              <CommandEmpty>
                {config.emptyMessage || "No option found."}
              </CommandEmpty>
              <CommandGroup>
                {filteredOptions.map((o) => (
                  <CommandItem
                    key={o.value}
                    value={o.value}
                    onSelect={() => {
                      setValue(config.name, o.value);
                      const extras = getExtraKeyValues(config.name, o);
                      Object.entries(extras).forEach(([k, val]) => setValue(k, val));
                      // Clear configured extras the chosen option doesn't carry
                      // (a static option has no `_raw`), so none go stale.
                      for (const key of config.apiConfig?.responseMapping?.extraKeys || []) {
                        const synthetic = `${config.name}__${key}`;
                        if (!(synthetic in extras)) setValue(synthetic, "");
                      }
                      setOpen(false);
                    }}
                    disabled={o.disabled}
                  >
                    <Check
                      className={cn(
                        "me-2 h-4 w-4",
                        v === o.value ? "opacity-100" : "opacity-0",
                      )}
                    />
                    {o.label}
                  </CommandItem>
                ))}
              </CommandGroup>
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
      {config.description && (
        <FieldDescription>{config.description}</FieldDescription>
      )}
      <FieldError id={a11y.errorId} error={errors[config.name]} />
    </div>
  );
}
