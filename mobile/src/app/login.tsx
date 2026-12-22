import { router } from "expo-router";
import { useState } from "react";
import { Text, View } from "react-native";
import { AuthLayout } from "@/components/AuthLayout";
import { GoogleButton } from "@/components/GoogleButton";
import { Button, Field, Notice, styles as ui } from "@/components/ui";
import { errorMessage, fieldErrors } from "@/lib/api";
import { useAuth } from "@/lib/auth";

export default function LoginScreen() {
  const { signIn } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);

  const done = () => {
    if (router.canGoBack()) router.back();
    else router.replace("/");
  };

  const submit = async () => {
    const e: Record<string, string> = {};
    if (!email.trim()) e.email = "Enter your email";
    if (!password) e.password = "Enter your password";
    setErrors(e);
    setError(null);
    if (Object.keys(e).length) return;
    setBusy(true);
    try {
      await signIn(email.trim(), password);
      done();
    } catch (err) {
      setErrors(fieldErrors(err));
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthLayout title="Welcome back" subtitle="Sign in to book venues and manage your games.">
      {error ? <Notice tone="error">{error}</Notice> : null}
      <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" autoComplete="email" keyboardType="email-address" textContentType="emailAddress" error={errors.email} returnKeyType="next" />
      <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry autoComplete="current-password" textContentType="password" error={errors.password} returnKeyType="go" onSubmitEditing={() => void submit()} />
      <Button title="Sign in" onPress={() => void submit()} loading={busy} />
      <GoogleButton onSuccess={done} onError={setError} />
      <Button title="Forgot password?" variant="ghost" onPress={() => router.replace("/forgot-password")} style={{ marginTop: 4 }} />
      <View style={{ flexDirection: "row", justifyContent: "center", alignItems: "center", marginTop: 8 }}>
        <Text style={ui.hint}>New here?</Text>
        <Button title="Create a free account" variant="ghost" onPress={() => router.replace("/register")} style={{ paddingHorizontal: 6 }} />
      </View>
    </AuthLayout>
  );
}
