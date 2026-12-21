import { router } from "expo-router";
import { useState } from "react";
import { AuthLayout } from "@/components/AuthLayout";
import { Button, Field, Notice } from "@/components/ui";
import { api, errorMessage, fieldErrors } from "@/lib/api";

export default function ForgotPasswordScreen() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
      setErrors({ email: "Enter a valid email address" });
      return;
    }
    setBusy(true);
    setErrors({});
    setError(null);
    try {
      await api.post("/auth/forgot-password", { email: email.trim() });
      setSent(true);
    } catch (err) {
      setErrors(fieldErrors(err));
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthLayout title="Reset your password" subtitle="We'll email you a link to set a new password.">
      {sent ? (
        <>
          <Notice tone="success">If an account exists for {email.trim()}, a reset link is on its way. Open it on this phone or your computer.</Notice>
          <Button title="Back to sign in" onPress={() => router.replace("/login")} />
        </>
      ) : (
        <>
          {error ? <Notice tone="error">{error}</Notice> : null}
          <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" autoComplete="email" keyboardType="email-address" error={errors.email} returnKeyType="send" onSubmitEditing={() => void submit()} />
          <Button title="Send reset link" onPress={() => void submit()} loading={busy} />
          <Button title="Back to sign in" variant="ghost" onPress={() => router.replace("/login")} style={{ marginTop: 4 }} />
        </>
      )}
    </AuthLayout>
  );
}
