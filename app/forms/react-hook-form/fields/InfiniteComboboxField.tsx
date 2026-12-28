"use client";

import { useEffect, useMemo, useState } from "react";
import { useFormContext } from "react-hook-form";
import { Check, ChevronsUpDown, Loader2 } from "lucide-react";

import { cn } from "@/lib/utils";
import { getExtraKeyValues } from "../../utils/fieldExtraKeys";
import { mergeGhostOptionForSingle } from "../../utils/watchPopulate";
import { useInfiniteOptions } from "../../hooks/useInfiniteOptions";
import type { InfiniteComboboxFieldConfig } from "../../types/types";
import { useFormDirection } from "../../FormDirection";

import {
  FormItem,
  FormLabel,
  FormField,
  FormControl,
  FormMessage,
  FormDescription,
} from "@/components/ui/form";
import {
  Command,
  CommandItem,
  CommandList,
  CommandEmpty,
  CommandGroup,
  CommandInput,
} from "@/components/ui/command";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Button } from "@/components/ui/button";

interface InfiniteComboboxFieldProps {
  config: InfiniteComboboxFieldConfig;
}

export function InfiniteComboboxField({ config }: InfiniteComboboxFieldProps) {
  const dir = useFormDirection();
  const form = useFormContext();
  const [open, setOpen] = useState(false);
  // `{ value, label }` remembered at selection time: after a search the current page no
  // longer holds the selected row, and the trigger must not fall back to the raw value.
  const [remembered, setRemembered] = useState<{ value: string; label: string } | null>(null);
  const currentValue = form.watch(config.name) as string | undefined;

  const {
    options,
    isLoading,
    isFetchingNextPage,
    hasMore,
    searchTerm,
    setSearchTerm,
    sentinelRef,
  } = useInfiniteOptions({
    apiConfig: config.apiConfig,
    pageSize: config.apiConfig?.pageSize,
  });

  const optionsForSelect = useMemo(
    () => mergeGhostOptionForSingle(options, currentValue),
    [options, currentValue],
  );

  // Remember the label whenever the selected row is on the loaded page (covers initial values).
  useEffect(() => {
    if (!currentValue) return;
    const option = options.find((opt) => opt.value === currentValue);
    if (!option) return;
    setRemembered((prev) =>
      prev?.value === option.value && prev.label === option.label
        ? prev
        : { value: option.value, label: option.label },
    );
  }, [currentValue, options]);

  const selectedLabel = currentValue
    ? options.find((opt) => opt.value === currentValue)?.label ??
      (remembered?.value === currentValue ? remembered.label : "")
    : "";

  return (
    <FormField
      control={form.control}
      name={config.name}
      render={({ field }) => (
        <FormItem className={cn("flex flex-col", config.className)}>
          {config.label && (
            <FormLabel>
              {config.label}
              {config.required && (
                <span className="text-destructive ms-1">*</span>
              )}
            </FormLabel>
          )}
          <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>
              <FormControl>
                <Button
                  ref={field.ref}
                  type="button"
                  variant="outline"
                  role="combobox"
                  aria-expanded={open}
                  aria-required={config.required || undefined}
                  className={cn(
                    "w-full justify-between",
                    !field.value && "text-muted-foreground",
                  )}
                  disabled={config.disabled}
                >
                  {field.value
                    ? selectedLabel || String(field.value)
                    : config.placeholder || "Select an option"}
                  <ChevronsUpDown className="ms-2 h-4 w-4 shrink-0 opacity-50" />
                </Button>
              </FormControl>
            </PopoverTrigger>
            <PopoverContent dir={dir} className="w-full p-0" align="start">
              <Command shouldFilter={false}>
                <CommandInput
                  placeholder={config.searchPlaceholder || "Search..."}
                  value={searchTerm}
                  onValueChange={setSearchTerm}
                />
                <CommandList className="max-h-[300px] overflow-y-auto">
                  <CommandEmpty>
                    {isLoading && optionsForSelect.length === 0 ? (
                      <div className="flex items-center justify-center py-6">
                        <Loader2 className="h-4 w-4 animate-spin" />
                      </div>
                    ) : (
                      config.emptyMessage || "No option found."
                    )}
                  </CommandEmpty>
                  <CommandGroup>
                    {optionsForSelect.map((option) => (
                      <CommandItem
                        key={option.value}
                        value={option.value}
                        onSelect={() => {
                          field.onChange(option.value);
                          setRemembered({ value: option.value, label: option.label });
                          setOpen(false);
                          const extras = getExtraKeyValues(config.name, option);
                          Object.entries(extras).forEach(([k, v]) =>
                            form.setValue(k, v, { shouldDirty: false }),
                          );
                        }}
                        disabled={option.disabled}
                      >
                        <Check
                          className={cn(
                            "me-2 h-4 w-4",
                            field.value === option.value
                              ? "opacity-100"
                              : "opacity-0",
                          )}
                        />
                        {option.label}
                      </CommandItem>
                    ))}
                    {hasMore && (
                      <div
                        ref={sentinelRef}
                        className="flex items-center justify-center py-2"
                      >
                        {isFetchingNextPage ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <span className="text-xs text-muted-foreground">
                            Scroll for more
                          </span>
                        )}
                      </div>
                    )}
                  </CommandGroup>
                </CommandList>
              </Command>
            </PopoverContent>
          </Popover>
          {config.description && (
            <FormDescription>{config.description}</FormDescription>
          )}
          <FormMessage />
        </FormItem>
      )}
    />
  );
}
