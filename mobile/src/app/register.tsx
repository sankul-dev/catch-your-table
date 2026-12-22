import { router } from "expo-router";
import { useState } from "react";
import { Linking, Text, View } from "react-native";
import { AuthLayout } from "@/components/AuthLayout";
import { GoogleButton } from "@/components/GoogleButton";
import { Button, Field, Notice, styles as ui } from "@/components/ui";
import { errorMessage, fieldErrors } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { SITE_URL } from "@/lib/config";
import { colors } from "@/lib/theme";

export default function RegisterScreen() {
  const { register } = useAuth();
  const [name, setName] = useState("");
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
    if (name.trim().length < 2) e.name = "Name must be at least 2 characters";
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) e.email = "Enter a valid email address";
    if (password.length < 8) e.password = "Password must be at least 8 characters";
    else if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) e.password = "Use at least one letter and one number";
    setErrors(e);
    setError(null);
    if (Object.keys(e).length) return;
    setBusy(true);
    try {
      await register(name.trim(), email.trim(), password);
      done();
    } catch (err) {
      setErrors(fieldErrors(err));
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthLayout title="Create your account" subtitle="Book courts in seconds and find players near you.">
      {error ? <Notice tone="error">{error}</Notice> : null}
      <Field label="Full name" value={name} onChangeText={setName} autoComplete="name" textContentType="name" error={errors.name} />
      <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" autoComplete="email" keyboardType="email-address" textContentType="emailAddress" error={errors.email} />
      <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry autoComplete="new-password" textContentType="newPassword" error={errors.password} hint="At least 8 characters, with a letter and a number." />
      <Button title="Create account" onPress={() => void submit()} loading={busy} />
      <GoogleButton onSuccess={done} onError={setError} />
      <Text style={[ui.hint, { textAlign: "center", marginTop: 12 }]}>
        By creating an account you agree to our{" "}
        <Text style={{ color: colors.brandMid, fontWeight: "600" }} onPress={() => void Linking.openURL(`${SITE_URL}/terms`)}>
          Terms
        </Text>{" "}
        and{" "}
        <Text style={{ color: colors.brandMid, fontWeight: "600" }} onPress={() => void Linking.openURL(`${SITE_URL}/privacy`)}>
          Privacy policy
        </Text>
        .
      </Text>
      <View style={{ flexDirection: "row", justifyContent: "center", alignItems: "center", marginTop: 8 }}>
        <Text style={ui.hint}>Already have an account?</Text>
        <Button title="Sign in" variant="ghost" onPress={() => router.replace("/login")} style={{ paddingHorizontal: 6 }} />
      </View>
    </AuthLayout>
  );
}
