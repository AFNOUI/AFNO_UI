import { useCallback, useEffect, useMemo, useRef } from "react";
import { AlertTriangle } from "lucide-react";

import type {
  FieldOption,
  FormFieldConfig,
} from "../types/types";
import { resetFieldValueForConfig, resolveWatchPopulateValue } from "../utils/watchPopulate";
import {
  hasDependentApiConfig,
  hasOptions,
  hasWatchValue,
} from "../utils/formFieldGuards";
import { useTanstackFormContext } from "./TanstackFormContext";

import { Alert, AlertDescription } from "@/components/ui/alert";

import {
  TextField,
  FileField,
  DateField,
  RadioField,
  EmptyField,
  SelectField,
  SwitchField,
  PreviewField,
  TextareaField,
  CheckboxField,
  ComboboxField,
  MultiselectField,
  SwitchGroupField,
  AsyncSelectField,
  MultiComboboxField,
  CheckboxGroupField,
  AsyncComboboxField,
  InfiniteSelectField,
  AsyncMultiSelectField,
  InfiniteComboboxField,
  AsyncMultiComboboxField,
  InfiniteMultiSelectField,
  InfiniteMultiComboboxField,
} from "./fields";
import { FormFieldErrorBoundary, validateFieldConfig } from "../FormFieldErrorBoundary";

interface TanstackFormFieldProps {
  config: FormFieldConfig;
}

export function TanstackFormField({ config }: TanstackFormFieldProps) {
  const validationError = validateFieldConfig(config);
  const { form, values } = useTanstackFormContext();

  // Watch values for conditions, auto-populate, dependent options
  const conditionFieldName = config.condition?.field || "";
  const watchFieldName = config.watchConfig?.watchField || "";
  const depFieldName = config.dependentOptions?.watchField || "";
  const depApiWatchField = hasDependentApiConfig(config)
    ? config.dependentApiConfig?.watchField || ""
    : "";

  const conditionValue = conditionFieldName
    ? values[conditionFieldName]
    : undefined;
  const watchedValue = watchFieldName ? values[watchFieldName] : undefined;
  const depValue = depFieldName ? values[depFieldName] : undefined;
  const depApiWatchValue = depApiWatchField
    ? values[depApiWatchField]
    : undefined;

  // Evaluate condition (before the effects, so they can skip hidden fields)
  const visible = isConditionMet(config, conditionFieldName, conditionValue);

  // Latest config without making the effects depend on its identity. Synced
  // in the first effect, so every effect below reads the current config.
  const configRef = useRef(config);
  useEffect(() => {
    configRef.current = config;
  });

  /** Reset the value and every `${name}__${extraKey}` the API mapping writes. */
  const resetField = useCallback(() => {
    const cfg = configRef.current;
    form.setFieldValue(cfg.name, resetFieldValueForConfig(cfg));
    const mapping = hasDependentApiConfig(cfg)
      ? (cfg.apiConfig ?? cfg.dependentApiConfig)?.responseMapping
      : undefined;
    for (const key of mapping?.extraKeys ?? []) form.setFieldValue(`${cfg.name}__${key}`, "");
  }, [form]);

  // Auto-populate from watched field (never while the field is hidden)
  useEffect(() => {
    if (!visible) return;
    if (!config.watchConfig || !watchFieldName) return;
    const next = resolveWatchPopulateValue(configRef.current, watchedValue, config.watchConfig);
    form.setFieldValue(config.name, next);
  }, [visible, watchedValue, watchFieldName, config.name, config.type, config.watchConfig, form]);

  // Reset only when the watched value actually changes — not on mount or on a
  // remount (wizard step / tab revisit), which would wipe initial values.
  const prevDepValue = useRef(depValue);
  useEffect(() => {
    if (Object.is(prevDepValue.current, depValue)) return;
    prevDepValue.current = depValue;
    if (!config.dependentOptions || !depFieldName) return;
    resetField();
  }, [depValue, depFieldName, config.dependentOptions, resetField]);

  // Clear field when the dependent API watch field changes (same change-only rule)
  const prevDepApiWatchValue = useRef(depApiWatchValue);
  useEffect(() => {
    if (Object.is(prevDepApiWatchValue.current, depApiWatchValue)) return;
    prevDepApiWatchValue.current = depApiWatchValue;
    const cfg = configRef.current;
    if (!hasDependentApiConfig(cfg) || !cfg.dependentApiConfig || !depApiWatchField) return;
    resetField();
  }, [depApiWatchValue, depApiWatchField, resetField]);

  // Resolve dependent options
  const resolvedConfig = useMemo((): FormFieldConfig => {
    let cfg = config;
    if (cfg.dependentOptions && hasWatchValue(depValue)) {
      const matchedOptions: FieldOption[] =
        cfg.dependentOptions.optionsMap[String(depValue)] || [];
      if (hasOptions(cfg)) cfg = { ...cfg, options: matchedOptions };
    }
    // Dynamic dependent API config
    if (
      hasDependentApiConfig(cfg) &&
      cfg.dependentApiConfig &&
      hasWatchValue(depApiWatchValue)
    ) {
      const depApi = cfg.dependentApiConfig;
      const apiConfig = {
        ...depApi,
        _watchValue: depApiWatchValue,
      };
      cfg = { ...cfg, apiConfig } as FormFieldConfig;
    }
    return cfg;
  }, [config, depValue, depApiWatchValue]);

  // Clear field value when hidden
  useEffect(() => {
    if (!visible && config.condition) resetField();
  }, [visible, config.condition, resetField]);

  if (!visible) return null;

  if (validationError) {
    return (
      <Alert variant="destructive" className="py-2">
        <AlertTriangle className="h-3.5 w-3.5" />
        <AlertDescription className="text-xs">{validationError}</AlertDescription>
      </Alert>
    );
  }

  const renderField = () => {
    try {
      switch (resolvedConfig.type) {
        case "text":
        case "email":
        case "password":
        case "tel":
        case "url":
        case "number":
          return <TextField config={resolvedConfig} />;
        case "textarea":
          return <TextareaField config={resolvedConfig} />;
        case "select":
          return <SelectField config={resolvedConfig} />;
        case "asyncselect":
          return <AsyncSelectField config={resolvedConfig} />;
        case "infiniteselect":
          return <InfiniteSelectField config={resolvedConfig} />;
        case "combobox":
          return <ComboboxField config={resolvedConfig} />;
        case "asynccombobox":
          return <AsyncComboboxField config={resolvedConfig} />;
        case "infinitecombobox":
          return <InfiniteComboboxField config={resolvedConfig} />;
        case "multiselect":
          return <MultiselectField config={resolvedConfig} />;
        case "asyncmultiselect":
          return <AsyncMultiSelectField config={resolvedConfig} />;
        case "infinitemultiselect":
          return <InfiniteMultiSelectField config={resolvedConfig} />;
        case "multicombobox":
          return <MultiComboboxField config={resolvedConfig} />;
        case "asyncmulticombobox":
          return <AsyncMultiComboboxField config={resolvedConfig} />;
        case "infinitemulticombobox":
          return <InfiniteMultiComboboxField config={resolvedConfig} />;
        case "radio":
          return <RadioField config={resolvedConfig} />;
        case "checkbox":
          return <CheckboxField config={resolvedConfig} />;
        case "checkboxgroup":
          return <CheckboxGroupField config={resolvedConfig} />;
        case "switch":
          return <SwitchField config={resolvedConfig} />;
        case "switchgroup":
          return <SwitchGroupField config={resolvedConfig} />;
        case "file":
          return <FileField config={resolvedConfig} />;
        case "date":
          return <DateField config={resolvedConfig} />;
        case "empty":
          return <EmptyField config={resolvedConfig} />;
        case "preview":
          return <PreviewField config={resolvedConfig} />;
        case "hidden":
          return null;
        default:
          return null;
      }
    } catch (e) {
      console.error(
        `[TanstackFormField] Error rendering field "${config.name}":`,
        e,
      );
      return null;
    }
  };
  return (
    <FormFieldErrorBoundary fieldName={config.name}>
      {renderField()}
    </FormFieldErrorBoundary>
  );
}

/** Whether the field's `condition` (if any) is met by the watched value. */
function isConditionMet(
  config: FormFieldConfig,
  conditionFieldName: string,
  conditionValue: unknown,
): boolean {
  if (!config.condition || !conditionFieldName) return true;
  const { operator, value } = config.condition;
  switch (operator) {
    case "equals":
      return String(conditionValue) === String(value);
    case "notEquals":
      return String(conditionValue) !== String(value);
    case "contains":
      return String(conditionValue || "").includes(value || "");
    case "notEmpty":
      return !!conditionValue && conditionValue !== "";
    case "empty":
      return !conditionValue || conditionValue === "";
    case "in":
      return (value || "")
        .split(",")
        .map((v: string) => v.trim())
        .includes(String(conditionValue));
    case "isTrue":
      return conditionValue === true || conditionValue === "true";
    case "isFalse":
      return (
        conditionValue === false ||
        conditionValue === "false" ||
        !conditionValue
      );
    default:
      return true;
  }
}
