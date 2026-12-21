import { useState } from "react";
import { Link } from "react-router-dom";
import { Alert, Field, Spinner } from "@/components/ui";
import { api } from "@/lib/api";
import { useConfig } from "@/lib/config";
import { useTitle } from "@/lib/useTitle";
import { formValues, useZodForm } from "@/lib/useZodForm";
import { forgotPasswordSchema } from "../../../shared/schemas";
import { AuthShell } from "./AuthShell";

export default function ForgotPasswordPage() {
  useTitle("Forgot password");
  const form = useZodForm(forgotPasswordSchema);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const config = useConfig();
  const emailOff = config.data?.emailEnabled === false;

  return (
    <AuthShell
      title="Reset your password"
      subtitle="Enter your account email and we'll send you a reset link."
      footer={
        <Link to="/login" className="font-semibold text-brand-700 hover:underline">
          Back to sign in
        </Link>
      }
    >
      {emailOff ? (
        <Alert kind="info">
          Password reset emails aren't available yet. Please{" "}
          <Link to="/contact" className="font-semibold underline">
            contact us
          </Link>{" "}
          and we'll help you get back in.
        </Alert>
      ) : sentTo ? (
        <Alert kind="success">
          If an account exists for <strong>{sentTo}</strong>, a reset link is on its way. It expires in 1 hour. Check your spam folder if you don't see it.
        </Alert>
      ) : (
        <form
          noValidate
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            void form.submit(formValues(e.currentTarget), async (data) => {
              await api.post("/auth/forgot-password", data);
              setSentTo(data.email);
            });
          }}
        >
          {form.formError && <Alert>{form.formError}</Alert>}
          <Field label="Email" name="email" type="email" autoComplete="email" required error={form.fieldErrors.email} />
          <button type="submit" className="btn-primary w-full py-3" disabled={form.submitting}>
            {form.submitting && <Spinner className="h-4 w-4" />} Send reset link
          </button>
        </form>
      )}
    </AuthShell>
  );
}
