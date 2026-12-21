import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Alert, Field, Spinner } from "@/components/ui";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { formatDate } from "@/lib/format";
import { useTitle } from "@/lib/useTitle";
import { formValues, useZodForm } from "@/lib/useZodForm";
import { changePasswordSchema, updateProfileSchema } from "../../shared/schemas";
import type { PublicUser } from "../../shared/types";

export default function AccountPage() {
  useTitle("Account settings");
  const { user, setUser } = useAuth();
  const [params] = useSearchParams();
  const profile = useZodForm(updateProfileSchema);
  const password = useZodForm(changePasswordSchema);
  const [profileSaved, setProfileSaved] = useState(false);
  const [passwordSaved, setPasswordSaved] = useState(params.get("reset") === "1");

  if (!user) return null;
  const roleLabel = { PLAYER: "Player", OWNER: "Venue owner", ADMIN: "Administrator" }[user.role];

  return (
    <div className="container-page max-w-3xl py-10">
      <h1 className="text-3xl font-extrabold tracking-tight text-slate-900">Account settings</h1>
      <p className="mt-1 text-slate-600">
        {roleLabel} account · member since {formatDate(user.createdAt)}
      </p>

      <section className="card mt-8 p-6" aria-labelledby="profile-h">
        <h2 id="profile-h" className="text-lg font-bold text-slate-900">
          Profile
        </h2>
        <form
          noValidate
          className="mt-5 grid gap-4 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            setProfileSaved(false);
            const v = formValues(e.currentTarget);
            void profile.submit({ name: v.name, phone: v.phone?.trim() ? v.phone : null }, async (data) => {
              const res = await api.patch<{ user: PublicUser }>("/auth/me", data);
              setUser(res.user);
              setProfileSaved(true);
            });
          }}
        >
          {profile.formError && (
            <div className="sm:col-span-2">
              <Alert>{profile.formError}</Alert>
            </div>
          )}
          {profileSaved && (
            <div className="sm:col-span-2">
              <Alert kind="success">Profile saved.</Alert>
            </div>
          )}
          <Field label="Full name" name="name" defaultValue={user.name} autoComplete="name" error={profile.fieldErrors.name} />
          <Field
            label="Mobile number"
            name="phone"
            type="tel"
            defaultValue={user.phone ?? ""}
            placeholder="98765 43210"
            autoComplete="tel-national"
            hint="Venues use this to reach you about a booking."
            error={profile.fieldErrors.phone}
          />
          <Field label="Email" value={user.email} disabled readOnly className="sm:col-span-2" hint="Contact support to change your email." />
          <div className="sm:col-span-2">
            <button type="submit" className="btn-primary" disabled={profile.submitting}>
              {profile.submitting && <Spinner className="h-4 w-4" />} Save profile
            </button>
          </div>
        </form>
      </section>

      <section className="card mt-6 p-6" aria-labelledby="pw-h">
        <h2 id="pw-h" className="text-lg font-bold text-slate-900">
          Password
        </h2>
        {!user.hasPassword ? (
          <p className="mt-3 text-sm text-slate-600">
            You sign in with Google, so there's no password on this account. To add one, use{" "}
            <a href="/forgot-password" className="font-semibold text-brand-700 underline">
              reset password
            </a>{" "}
            with your email.
          </p>
        ) : (
          <form
            noValidate
            className="mt-5 grid gap-4 sm:grid-cols-2"
            onSubmit={(e) => {
              e.preventDefault();
              setPasswordSaved(false);
              const formEl = e.currentTarget;
              void password.submit(formValues(formEl), async (data) => {
                const res = await api.post<{ user: PublicUser }>("/auth/change-password", data);
                setUser(res.user);
                setPasswordSaved(true);
                formEl.reset();
              });
            }}
          >
            {password.formError && (
              <div className="sm:col-span-2">
                <Alert>{password.formError}</Alert>
              </div>
            )}
            {passwordSaved && (
              <div className="sm:col-span-2">
                <Alert kind="success">Password updated. Other devices have been signed out.</Alert>
              </div>
            )}
            <Field
              label="Current password"
              name="currentPassword"
              type="password"
              autoComplete="current-password"
              error={password.fieldErrors.currentPassword}
            />
            <Field
              label="New password"
              name="newPassword"
              type="password"
              autoComplete="new-password"
              hint="At least 8 characters, with a letter and a number."
              error={password.fieldErrors.newPassword}
            />
            <div className="sm:col-span-2">
              <button type="submit" className="btn-primary" disabled={password.submitting}>
                {password.submitting && <Spinner className="h-4 w-4" />} Update password
              </button>
            </div>
          </form>
        )}
      </section>
    </div>
  );
}
