import type { AnyFieldApi } from "@tanstack/react-form";
import { format } from "date-fns";
import { useEffect, useMemo, useRef, useState } from "react";
import { useStore } from "@tanstack/react-form";
import { CalendarIcon, ChevronLeft, ChevronRight } from "lucide-react";

import { cn } from "@/lib/utils";
import type { DateFieldConfig } from "@/forms/types/types";
import { HeaderlessMonth } from "@/forms/utils/dateSerialize";
import {
  AMPM_VALUES,
  buildDateDisabler,
  generateYears,
  getDateFieldFormatString,
  HOUR_12_ITEMS,
  HOUR_24_ITEMS,
  MIN_60_ITEMS,
  MONTHS,
  stampPickedDay,
  to24Hour,
} from "@/forms/utils/dateFieldHelpers";
import { useTanstackFormContext } from "../TanstackFormContext";
import { useFormDirection } from "../../FormDirection";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { ScrollArea } from "@/components/ui/scroll-area";
import { FieldDescription, FieldError, FieldLabel, normalizeFieldErrors, useFieldA11y } from "@/components/ui/form-primitives";

function TimeScroller({
  value,
  items,
  onChange,
  label,
}: {
  value: number;
  items: readonly number[];
  onChange: (v: number) => void;
  label: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current
      ?.querySelector(`[data-value="${value}"]`)
      ?.scrollIntoView({ block: "center", behavior: "auto" });
  }, [value]);
  return (
    <div className="flex flex-col items-center">
      <span className="text-[10px] font-medium text-muted-foreground mb-1 uppercase tracking-wider">
        {label}
      </span>
      <ScrollArea className="h-[260px] w-14" ref={ref}>
        <div className="flex flex-col items-center py-2">
          {items.map((i) => (
            <button
              key={i}
              type="button"
              data-value={i}
              onClick={() => onChange(i)}
              className={cn(
                "w-10 h-8 rounded-md text-sm font-medium transition-colors flex items-center justify-center",
                i === value
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:bg-accent hover:text-accent-foreground",
              )}
            >
              {String(i).padStart(2, "0")}
            </button>
          ))}
        </div>
      </ScrollArea>
    </div>
  );
}

export function DateField({ config }: { config: DateFieldConfig }) {
  const { form } = useTanstackFormContext();
  const fieldErrors = useStore(form.store, (s) => s.fieldMeta[config.name]?.errors);
  const dir = useFormDirection();
  const a11y = useFieldA11y({ invalid: normalizeFieldErrors(fieldErrors).length > 0, required: config.required });
  const showTime = config.showTime ?? false;
  const showSeconds = showTime && (config.showSeconds ?? false);
  const timeFormat = config.timeFormat ?? "24h";
  const fromYear = config.fromYear ?? 1920;
  const toYear = config.toYear ?? 2100;
  const years = useMemo(
    () => generateYears(fromYear, toYear),
    [fromYear, toYear],
  );
  // Set when the picker first opens, never during render: reading the clock while
  // rendering breaks prerendering (Next cacheComponents).
  const [calMonth, setCalMonth] = useState<Date | null>(null);
  const shiftMonth = (next: (month: Date) => Date) => setCalMonth((prev) => next(prev ?? new Date()));

  const minDateFieldName = config.minDateField;
  const maxDateFieldName = config.maxDateField;
  const minDateFieldValue = useStore(form.store, (s) =>
    minDateFieldName ? s.values[minDateFieldName] : undefined,
  );
  const maxDateFieldValue = useStore(form.store, (s) =>
    maxDateFieldName ? s.values[maxDateFieldName] : undefined,
  );
  const minDate = useMemo(() => minDateFieldValue ? new Date(minDateFieldValue as string) : config.minDate, [minDateFieldValue, config.minDate]);
  const maxDate = useMemo(() => maxDateFieldValue ? new Date(maxDateFieldValue as string) : config.maxDate, [maxDateFieldValue, config.maxDate]);
  const disabler = useMemo(() => buildDateDisabler(config, minDate, maxDate), [config, minDate, maxDate]);

  const formatStr = useMemo(
    () => getDateFieldFormatString({ showTime, showSeconds, timeFormat }),
    [showTime, showSeconds, timeFormat],
  );

  return (
    <form.Field name={config.name}>
      {(field: AnyFieldApi) => {
        const cur = field.state.value
          ? new Date(field.state.value as string)
          : undefined;
        const hours = cur ? cur.getHours() : 0;
        const minutes = cur ? cur.getMinutes() : 0;
        const seconds = cur ? cur.getSeconds() : 0;
        const is12h = timeFormat === "12h";
        const displayHour = is12h ? hours % 12 || 12 : hours;
        const ampm: "AM" | "PM" = hours >= 12 ? "PM" : "AM";
        const viewMonth = calMonth ?? cur;
        const setTime = (h: number, m: number, s: number) => {
          const n = new Date(cur ?? new Date());
          n.setHours(h, m, s, 0);
          // No day picked yet → the base is today, which may be outside
          // min/max or otherwise disabled; never store a disabled day.
          if (disabler(n)) return;
          field.handleChange(n.toISOString());
        };
        return (
          <div className={cn("flex flex-col space-y-2", config.className)}>
            {config.label && (
              <FieldLabel htmlFor={a11y.controlId} required={config.required}>
                {config.label}
              </FieldLabel>
            )}
            <Popover onOpenChange={(open) => open && setCalMonth((m) => m ?? new Date())}>
              <PopoverTrigger asChild>
                <Button
                  {...a11y.controlProps}
                  type="button"
                  variant="outline"
                  className={cn(
                    "w-full justify-start ps-3 text-start font-normal",
                    !cur && "text-muted-foreground",
                  )}
                  disabled={config.disabled}
                >
                  <CalendarIcon className="me-2 h-4 w-4 opacity-50" />
                  {cur ? (
                    format(cur, formatStr)
                  ) : (
                    <span>
                      {config.placeholder ||
                        (showTime ? "Pick date & time" : "Pick a date")}
                    </span>
                  )}
                </Button>
              </PopoverTrigger>
              <PopoverContent dir={dir} className="w-auto p-0" align="start">
                <div className="flex">
                  <div className="flex flex-col">
                    <div className="flex items-center justify-between gap-2 px-3 pt-3 pb-1">
                      <Button
                        variant="outline"
                        size="icon"
                        className="h-8 w-8"
                        type="button"
                        aria-label="Previous month"
                        onClick={() =>
                          shiftMonth(
                            (p) => new Date(p.getFullYear(), p.getMonth() - 1),
                          )
                        }
                      >
                        <ChevronLeft className="h-4 w-4 rtl:rotate-180" />
                      </Button>
                      <div className="flex items-center gap-1">
                        <Select
                          dir={dir}
                          value={viewMonth ? String(viewMonth.getMonth()) : undefined}
                          onValueChange={(v) =>
                            shiftMonth(
                              (p) => new Date(p.getFullYear(), Number(v)),
                            )
                          }
                        >
                          <SelectTrigger className="h-8 w-[110px] text-xs">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {MONTHS.map((m, i) => (
                              <SelectItem
                                key={m}
                                value={String(i)}
                                className="text-xs"
                              >
                                {m}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <Select
                          dir={dir}
                          value={viewMonth ? String(viewMonth.getFullYear()) : undefined}
                          onValueChange={(v) =>
                            shiftMonth(
                              (p) => new Date(Number(v), p.getMonth()),
                            )
                          }
                        >
                          <SelectTrigger className="h-8 w-[80px] text-xs">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <ScrollArea className="h-[200px]">
                              {years.map((y) => (
                                <SelectItem
                                  key={y}
                                  value={String(y)}
                                  className="text-xs"
                                >
                                  {y}
                                </SelectItem>
                              ))}
                            </ScrollArea>
                          </SelectContent>
                        </Select>
                      </div>
                      <Button
                        variant="outline"
                        size="icon"
                        className="h-8 w-8"
                        type="button"
                        aria-label="Next month"
                        onClick={() =>
                          shiftMonth(
                            (p) => new Date(p.getFullYear(), p.getMonth() + 1),
                          )
                        }
                      >
                        <ChevronRight className="h-4 w-4 rtl:rotate-180" />
                      </Button>
                    </div>
                    <Calendar
                      dir={dir}
                      mode="single"
                      month={viewMonth}
                      onMonthChange={setCalMonth}
                      selected={cur}
                      onSelect={(d) => {
                        if (!d) {
                          field.handleChange("");
                          return;
                        }
                        field.handleChange(stampPickedDay(d, cur ?? new Date()).toISOString());
                      }}
                      disabled={disabler}
                      className="p-3"
                      components={{ Month: HeaderlessMonth }}
                    />
                  </div>
                  {showTime && (
                    <div className="border-s border-border flex items-stretch">
                      <div className="flex items-start gap-0 px-2 pt-3 pb-3">
                        <TimeScroller
                          value={is12h ? displayHour : hours}
                          items={is12h ? HOUR_12_ITEMS : HOUR_24_ITEMS}
                          onChange={(h) =>
                            setTime(is12h ? to24Hour(h, ampm) : h, minutes, seconds)
                          }
                          label="Hr"
                        />
                        <TimeScroller
                          value={minutes}
                          items={MIN_60_ITEMS}
                          onChange={(m) => setTime(hours, m, seconds)}
                          label="Min"
                        />
                        {showSeconds && (
                          <TimeScroller
                            value={seconds}
                            items={MIN_60_ITEMS}
                            onChange={(s) => setTime(hours, minutes, s)}
                            label="Sec"
                          />
                        )}
                        {is12h && (
                          <div className="flex flex-col items-center">
                            <span className="text-[10px] font-medium text-muted-foreground mb-1">
                              &nbsp;
                            </span>
                            <div className="flex flex-col gap-1 mt-2">
                              {AMPM_VALUES.map((v) => (
                                <button
                                  key={v}
                                  type="button"
                                  onClick={() =>
                                    setTime(to24Hour(displayHour, v), minutes, seconds)
                                  }
                                  className={cn(
                                    "px-3 py-1.5 rounded-md text-xs font-semibold",
                                    v === ampm
                                      ? "bg-primary text-primary-foreground"
                                      : "text-muted-foreground hover:bg-accent",
                                  )}
                                >
                                  {v}
                                </button>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </PopoverContent>
            </Popover>
            {config.description && (
              <FieldDescription>{config.description}</FieldDescription>
            )}
            <FieldError id={a11y.errorId} error={field.state.meta.errors} />
          </div>
        );
      }}
    </form.Field>
  );
}
