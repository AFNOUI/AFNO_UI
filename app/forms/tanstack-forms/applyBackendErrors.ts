import type { FormConfig } from "../types/types";
import type { BackendFieldError } from "../hooks/useBackendErrors";

/**
 * Apply backend field errors to TanStack Form and return
 * the section index of the first errored field.
 */
export function applyBackendErrors(
  form: unknown,
  config: FormConfig,
  backendErrors: BackendFieldError[]
): number {
  let firstErrorSectionIndex = -1;
  const formApi = form as {
    setFieldMeta?: (name: string, updater: (prev: Record<string, unknown>) => Record<string, unknown>) => void;
  };

  for (const err of backendErrors) {
    if (typeof formApi.setFieldMeta === "function") {
      // TanStack derives `errors` from `errorMap`, so writing `errors` is lost.
      // The `onSubmit` slot shows the message, clears it as soon as the user
      // edits the field, and is recomputed on the next submit (`onServer`
      // would stick until replaced).
      formApi.setFieldMeta(err.field, (prev) => {
        const errorMap = (prev?.errorMap ?? {}) as Record<string, unknown>;
        const existing = errorMap.onSubmit;
        const messages = [
          ...(Array.isArray(existing) ? existing : existing ? [existing] : []),
          err.message,
        ];
        return {
          ...prev,
          isTouched: true,
          errorMap: { ...errorMap, onSubmit: messages.length === 1 ? messages[0] : messages.join(", ") },
        };
      });
    }

    if (firstErrorSectionIndex === -1) {
      const sectionIdx = config.sections.findIndex((s) =>
        s.fields.some((f) => f.name === err.field)
      );
      if (sectionIdx !== -1) firstErrorSectionIndex = sectionIdx;
    }
  }

  return firstErrorSectionIndex;
}
