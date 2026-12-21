import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Alert, Field, Spinner } from "@/components/ui";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useTitle } from "@/lib/useTitle";
import { formValues, useZodForm } from "@/lib/useZodForm";
import { resetPasswordSchema } from "../../../shared/schemas";
import type { PublicUser } from "../../../shared/types";
import { AuthShell } from "./AuthShell";

export default function ResetPasswordPage() {
  useTitle("Choose a new password");
  const [params] = useSearchParams();
  const token = params.get("token") ?? "";
  const navigate = useNavigate();
  const { setUser } = useAuth();
  const form = useZodForm(resetPasswordSchema);

  return (
    <AuthShell title="Choose a new password" subtitle="You'll be signed in straight after.">
      {!token ? (
        <Alert>
          This reset link is incomplete.{" "}
          <Link to="/forgot-password" className="font-semibold underline">
            Request a new one
          </Link>
          .
        </Alert>
      ) : (
        <form
          noValidate
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            const values = formValues(e.currentTarget);
            if (values.password !== values.confirm) {
              form.setFormError("The two passwords don't match");
              return;
            }
            void form.submit({ token, password: values.password }, async (data) => {
              const { user } = await api.post<{ user: PublicUser }>("/auth/reset-password", data);
              setUser(user);
              navigate("/account?reset=1", { replace: true });
            });
          }}
        >
          {form.formError && <Alert>{form.formError}</Alert>}
          <Field
            label="New password"
            name="password"
            type="password"
            autoComplete="new-password"
            hint="At least 8 characters, with a letter and a number."
            error={form.fieldErrors.password}
          />
          <Field label="Confirm new password" name="confirm" type="password" autoComplete="new-password" />
          <button type="submit" className="btn-primary w-full py-3" disabled={form.submitting}>
            {form.submitting && <Spinner className="h-4 w-4" />} Save new password
          </button>
        </form>
      )}
    </AuthShell>
  );
}
