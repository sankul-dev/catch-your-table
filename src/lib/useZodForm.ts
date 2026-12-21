import { useState } from "react";
import type { ZodType } from "zod";
import { ApiError, errorMessage } from "./api";

/** Small form helper: validates with the shared zod schema and maps API field errors. */
export function useZodForm<T>(schema: ZodType<T>) {
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function submit(raw: unknown, action: (data: T) => Promise<void>) {
    setFormError(null);
    const parsed = schema.safeParse(raw);
    if (!parsed.success) {
      const errs: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const k = issue.path.join(".");
        if (!errs[k]) errs[k] = issue.message;
      }
      setFieldErrors(errs);
      return;
    }
    setFieldErrors({});
    setSubmitting(true);
    try {
      await action(parsed.data);
    } catch (err) {
      if (err instanceof ApiError && Object.keys(err.fields).length) setFieldErrors(err.fields);
      setFormError(errorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  return { fieldErrors, formError, submitting, submit, setFormError };
}

export function formValues(form: HTMLFormElement): Record<string, string> {
  return Object.fromEntries(Array.from(new FormData(form).entries()).map(([k, v]) => [k, String(v)]));
}
