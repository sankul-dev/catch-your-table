import { Link, Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { GoogleButton } from "@/components/GoogleButton";
import { Alert, Field, Spinner } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { useTitle } from "@/lib/useTitle";
import { formValues, useZodForm } from "@/lib/useZodForm";
import { loginSchema } from "../../../shared/schemas";
import { AuthShell, safeNext } from "./AuthShell";

export default function LoginPage() {
  useTitle("Sign in");
  const { user, login } = useAuth();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const next = safeNext(params.get("next"));
  const form = useZodForm(loginSchema);

  if (user) return <Navigate to={next} replace />;

  return (
    <AuthShell
      title="Welcome back"
      subtitle="Sign in to book venues and manage your games."
      footer={
        <>
          New here?{" "}
          <Link to={`/register${params.get("next") ? `?next=${encodeURIComponent(next)}` : ""}`} className="font-semibold text-brand-700 hover:underline">
            Create a free account
          </Link>
        </>
      }
    >
      <form
        noValidate
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          void form.submit(formValues(e.currentTarget), async (data) => {
            await login(data);
            navigate(next, { replace: true });
          });
        }}
      >
        {form.formError && <Alert>{form.formError}</Alert>}
        <Field label="Email" name="email" type="email" autoComplete="email" required error={form.fieldErrors.email} />
        <div>
          <Field label="Password" name="password" type="password" autoComplete="current-password" required error={form.fieldErrors.password} />
          <div className="mt-2 text-right">
            <Link to="/forgot-password" className="text-xs font-medium text-brand-700 hover:underline">
              Forgot password?
            </Link>
          </div>
        </div>
        <button type="submit" className="btn-primary w-full py-3" disabled={form.submitting}>
          {form.submitting && <Spinner className="h-4 w-4" />} Sign in
        </button>
      </form>
      <GoogleButton text="signin_with" onSuccess={() => navigate(next, { replace: true })} onError={form.setFormError} />
    </AuthShell>
  );
}
