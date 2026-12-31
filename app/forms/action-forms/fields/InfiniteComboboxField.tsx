import { useState, useMemo } from "react";
import { Check, ChevronsUpDown, Loader2 } from "lucide-react";

import { cn } from "@/lib/utils";
import type { InfiniteComboboxFieldConfig } from "@/forms/types/types";
import { mergeGhostOptionForSingle } from "@/forms/utils/watchPopulate";

import { useActionFormContext } from "../ActionFormContext";
import { useFormDirection } from "../../FormDirection";
import { getExtraKeyValues } from "../../utils/fieldExtraKeys";
import { useInfiniteOptions } from "../../hooks/useInfiniteOptions";

import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { FieldDescription, FieldError, FieldLabel, useFieldA11y } from "@/components/ui/form-primitives";

export function InfiniteComboboxField({
  config,
}: {
  config: InfiniteComboboxFieldConfig;
}) {
  const { values, errors, setValue } = useActionFormContext();
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<{ value: string; label: string } | null>(null);
  const v = values[config.name] as string;
  const dir = useFormDirection();
  const a11y = useFieldA11y({ invalid: !!errors[config.name]?.length, required: config.required });

  const {
    options,
    isLoading: loading,
    isFetchingNextPage,
    searchTerm: search,
    setSearchTerm: setSearch,
    sentinelRef,
  } = useInfiniteOptions({
    apiConfig: config.apiConfig,
    pageSize: config.apiConfig?.pageSize,
  });

  const optionsForSelect = useMemo(
    () => mergeGhostOptionForSingle(options, v),
    [options, v],
  );

  const selectedLabel = v
    ? options.find((o) => o.value === v)?.label ??
      (picked?.value === v ? picked.label : String(v))
    : "";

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
            disabled={config.disabled}
          >
            {v
              ? selectedLabel || String(v)
              : config.placeholder || "Select an option"}
            <ChevronsUpDown className="ms-2 h-4 w-4 shrink-0 opacity-50" />
          </Button>
        </PopoverTrigger>
        <PopoverContent dir={dir} className="w-full p-0" align="start">
          <Command shouldFilter={false}>
            <CommandInput
              placeholder={config.searchPlaceholder || "Search..."}
              value={search}
              onValueChange={setSearch}
            />
            <CommandList>
              <CommandEmpty>
                {loading && optionsForSelect.length === 0 ? (
                  <Loader2 className="h-4 w-4 animate-spin mx-auto" />
                ) : (
                  config.emptyMessage || "No option found."
                )}
              </CommandEmpty>
              <CommandGroup>
                {optionsForSelect.map((o) => (
                  <CommandItem
                    key={o.value}
                    value={o.value}
                    onSelect={() => {
                      setValue(config.name, o.value);
                      setPicked({ value: o.value, label: o.label });
                      const extras = getExtraKeyValues(config.name, o);
                      Object.entries(extras).forEach(([k, val]) => setValue(k, val));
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
              <div
                ref={sentinelRef}
                className="h-6 flex items-center justify-center"
              >
                {isFetchingNextPage && (
                  <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                )}
              </div>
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
