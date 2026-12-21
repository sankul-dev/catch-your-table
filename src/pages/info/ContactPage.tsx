import { Mail, MapPin } from "lucide-react";
import { useState } from "react";
import { Alert, Field, Select, Spinner, TextArea } from "@/components/ui";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { formValues, useZodForm } from "@/lib/useZodForm";
import { CONTACT_TOPICS, contactSchema } from "../../../shared/schemas";
import { InfoLayout } from "./InfoLayout";

export default function ContactPage() {
  const { user } = useAuth();
  const form = useZodForm(contactSchema);
  const [sent, setSent] = useState(false);

  return (
    <InfoLayout title="Contact us" intro="We usually reply within one working day.">
      <div className="grid gap-10 md:grid-cols-[1fr_2fr]">
        <aside className="space-y-5 text-sm text-slate-600">
          <p className="flex items-start gap-3">
            <Mail className="h-5 w-5 shrink-0 text-brand-700" aria-hidden="true" />
            <span>
              <strong className="block text-slate-900">Email</strong>
              <a href="mailto:support@catchyourtable.in" className="text-brand-700 underline">
                support@catchyourtable.in
              </a>
            </span>
          </p>
          <p className="flex items-start gap-3">
            <MapPin className="h-5 w-5 shrink-0 text-brand-700" aria-hidden="true" />
            <span>
              <strong className="block text-slate-900">Based in</strong>
              Pune, Maharashtra, India
            </span>
          </p>
          <p>For a problem with a booking, include your booking code so we can help faster.</p>
        </aside>
        <div className="card p-6">
          {sent ? (
            <Alert kind="success">Thanks! Your message has been sent. We'll reply to you by email.</Alert>
          ) : (
            <form
              noValidate
              className="grid gap-4 sm:grid-cols-2"
              onSubmit={(e) => {
                e.preventDefault();
                void form.submit(formValues(e.currentTarget), async (data) => {
                  await api.post("/contact", data);
                  setSent(true);
                });
              }}
            >
              {form.formError && (
                <div className="sm:col-span-2">
                  <Alert>{form.formError}</Alert>
                </div>
              )}
              <Field label="Your name" name="name" defaultValue={user?.name} autoComplete="name" error={form.fieldErrors.name} />
              <Field label="Email" name="email" type="email" defaultValue={user?.email} autoComplete="email" error={form.fieldErrors.email} />
              <Select label="Topic" name="topic" defaultValue="" className="sm:col-span-2" error={form.fieldErrors.topic}>
                <option value="" disabled>
                  Choose a topic
                </option>
                {CONTACT_TOPICS.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </Select>
              <TextArea label="Message" name="message" rows={6} className="sm:col-span-2" error={form.fieldErrors.message} />
              <div className="sm:col-span-2">
                <button type="submit" className="btn-primary" disabled={form.submitting}>
                  {form.submitting && <Spinner className="h-4 w-4" />} Send message
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </InfoLayout>
  );
}
