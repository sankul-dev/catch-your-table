import { clsx } from "clsx";
import { Building2, Trophy } from "lucide-react";
import { useState } from "react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { GoogleButton } from "@/components/GoogleButton";
import { Alert, Field, Spinner } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { useTitle } from "@/lib/useTitle";
import { formValues, useZodForm } from "@/lib/useZodForm";
import { registerSchema } from "../../../shared/schemas";
import { AuthShell, safeNext } from "./AuthShell";

export default function RegisterPage() {
  useTitle("Create account");
  const { user, register } = useAuth();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [role, setRole] = useState<"PLAYER" | "OWNER">(params.get("role") === "owner" ? "OWNER" : "PLAYER");
  const form = useZodForm(registerSchema);
  const next = safeNext(params.get("next"), role === "OWNER" ? "/owner" : "/venues");

  if (user) return <Navigate to={next} replace />;

  const roles = [
    { value: "PLAYER" as const, label: "I want to play", desc: "Book courts and join games", Icon: Trophy },
    { value: "OWNER" as const, label: "I own a venue", desc: "List and manage bookings", Icon: Building2 },
  ];

  return (
    <AuthShell
      title="Create your account"
      subtitle="It's free and takes less than a minute."
      footer={
        <>
          Already have an account?{" "}
          <Link to="/login" className="font-semibold text-brand-700 hover:underline">
            Sign in
          </Link>
        </>
      }
    >
      <fieldset className="mb-5">
        <legend className="label">Account type</legend>
        <div className="grid grid-cols-2 gap-3">
          {roles.map(({ value, label, desc, Icon }) => (
            <label
              key={value}
              className={clsx(
                "cursor-pointer rounded-xl border-2 p-3 transition has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-brand-600",
                role === value ? "border-brand-600 bg-brand-50" : "border-slate-200 hover:border-slate-300",
              )}
            >
              <input type="radio" name="role-choice" value={value} checked={role === value} onChange={() => setRole(value)} className="sr-only" />
              <Icon className={clsx("mb-1.5 h-5 w-5", role === value ? "text-brand-700" : "text-slate-500")} aria-hidden="true" />
              <span className="block text-sm font-semibold text-slate-900">{label}</span>
              <span className="block text-xs text-slate-500">{desc}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <form
        noValidate
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          void form.submit({ ...formValues(e.currentTarget), role }, async (data) => {
            await register(data);
            navigate(next, { replace: true });
          });
        }}
      >
        {form.formError && <Alert>{form.formError}</Alert>}
        <Field label="Full name" name="name" autoComplete="name" required error={form.fieldErrors.name} />
        <Field label="Email" name="email" type="email" autoComplete="email" required error={form.fieldErrors.email} />
        <Field
          label="Password"
          name="password"
          type="password"
          autoComplete="new-password"
          required
          hint="At least 8 characters, with a letter and a number."
          error={form.fieldErrors.password}
        />
        <p className="text-xs text-slate-500">
          By creating an account you agree to our{" "}
          <Link to="/terms" className="underline">
            Terms
          </Link>{" "}
          and{" "}
          <Link to="/privacy" className="underline">
            Privacy Policy
          </Link>
          .
        </p>
        <button type="submit" className="btn-primary w-full py-3" disabled={form.submitting}>
          {form.submitting && <Spinner className="h-4 w-4" />} Create account
        </button>
      </form>
      <GoogleButton role={role} text="signup_with" onSuccess={() => navigate(next, { replace: true })} onError={form.setFormError} />
    </AuthShell>
  );
}
