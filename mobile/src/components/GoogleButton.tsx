import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { styles as ui } from "@/components/ui";
import { api, errorMessage } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { getGoogleCredential, googleSignInSupported } from "@/lib/google";
import { colors, radius } from "@/lib/theme";

/** "Continue with Google", shown only where the phone and the server both support it. */
export function GoogleButton({ onSuccess, onError }: { onSuccess: () => void; onError: (message: string | null) => void }) {
  const { googleSignIn } = useAuth();
  const [busy, setBusy] = useState(false);
  const { data: clientId } = useQuery({
    queryKey: ["config"],
    queryFn: () => api.get<{ googleClientId: string | null }>("/config"),
    select: (c) => c.googleClientId,
    enabled: googleSignInSupported,
    staleTime: Infinity,
  });
  if (!googleSignInSupported || !clientId) return null;

  const press = async () => {
    onError(null);
    setBusy(true);
    try {
      const credential = await getGoogleCredential(clientId);
      if (!credential) return;
      await googleSignIn(credential);
      onSuccess();
    } catch (err) {
      onError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View>
      <View style={styles.divider}>
        <View style={styles.line} />
        <Text style={ui.hint}>or</Text>
        <View style={styles.line} />
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled: busy, busy }}
        disabled={busy}
        onPress={() => void press()}
        style={({ pressed }) => [styles.button, pressed && { backgroundColor: "#f8f9fa" }, busy && { opacity: 0.55 }]}
      >
        {busy ? <ActivityIndicator color="#1f1f1f" /> : <GoogleLogo />}
        <Text style={styles.text}>Continue with Google</Text>
      </Pressable>
    </View>
  );
}

function GoogleLogo() {
  return (
    <Svg width={20} height={20} viewBox="0 0 48 48">
      <Path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <Path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <Path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <Path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </Svg>
  );
}

// Colours and border follow Google's sign-in button guidelines (light theme).
const styles = StyleSheet.create({
  divider: { flexDirection: "row", alignItems: "center", gap: 12, marginVertical: 14 },
  line: { flex: 1, height: 1, backgroundColor: colors.line },
  button: { minHeight: 48, borderRadius: radius.md, borderWidth: 1, borderColor: "#747775", backgroundColor: colors.white, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10 },
  text: { fontSize: 15, fontWeight: "600", color: "#1f1f1f" },
});
