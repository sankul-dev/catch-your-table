import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import type { ComponentProps, ReactNode } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View, type StyleProp, type TextInputProps, type ViewStyle } from "react-native";
import { colors, radius } from "@/lib/theme";

type Variant = "primary" | "secondary" | "amber" | "danger" | "ghost";

export function Button({
  title,
  onPress,
  variant = "primary",
  loading = false,
  disabled = false,
  icon,
  style,
}: {
  title: string;
  onPress?: () => void;
  variant?: Variant;
  loading?: boolean;
  disabled?: boolean;
  icon?: ComponentProps<typeof Ionicons>["name"];
  style?: StyleProp<ViewStyle>;
}) {
  const v = buttonVariants[variant];
  const off = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: off, busy: loading }}
      onPress={off ? undefined : onPress}
      style={({ pressed }) => [styles.button, { backgroundColor: v.bg, borderColor: v.border }, pressed && !off && { opacity: 0.85 }, off && { opacity: 0.55 }, style]}
    >
      {loading ? <ActivityIndicator color={v.fg} /> : icon ? <Ionicons name={icon} size={18} color={v.fg} /> : null}
      <Text style={[styles.buttonText, { color: v.fg }]}>{title}</Text>
    </Pressable>
  );
}

const buttonVariants: Record<Variant, { bg: string; fg: string; border: string }> = {
  primary: { bg: colors.brandMid, fg: colors.white, border: colors.brandMid },
  secondary: { bg: colors.white, fg: colors.text, border: "#cbd5e1" },
  amber: { bg: colors.amber, fg: colors.brandDark, border: colors.amber },
  danger: { bg: colors.white, fg: colors.danger, border: "#fecaca" },
  ghost: { bg: "transparent", fg: colors.brandMid, border: "transparent" },
};

export function Field({ label, error, hint, ...props }: TextInputProps & { label: string; error?: string; hint?: string }) {
  return (
    <View style={{ marginBottom: 14 }}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        placeholderTextColor="#94a3b8"
        accessibilityLabel={label}
        {...props}
        style={[styles.input, props.multiline && { minHeight: 110, textAlignVertical: "top", paddingTop: 12 }, error ? { borderColor: colors.danger } : null, props.style]}
      />
      {error ? <Text style={styles.error}>{error}</Text> : hint ? <Text style={styles.hint}>{hint}</Text> : null}
    </View>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function Chip({ label, active = false, onPress }: { label: string; active?: boolean; onPress?: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={[styles.chip, active && { backgroundColor: colors.brandMid, borderColor: colors.brandMid }]}
    >
      <Text style={[styles.chipText, active && { color: colors.white }]}>{label}</Text>
    </Pressable>
  );
}

export function Tag({ label, tone = "brand" }: { label: string; tone?: "brand" | "amber" | "muted" | "success" | "danger" | "warn" }) {
  const t = {
    brand: [colors.brandSoft, colors.brandMid],
    amber: ["#fbeee3", "#9a4f1c"],
    muted: ["#f1f5f9", colors.muted],
    success: [colors.successSoft, colors.success],
    danger: [colors.dangerSoft, colors.danger],
    warn: [colors.warnSoft, colors.warn],
  }[tone];
  return (
    <View style={[styles.tag, { backgroundColor: t[0] }]}>
      <Text style={[styles.tagText, { color: t[1] }]}>{label}</Text>
    </View>
  );
}

export function Loading({ label = "Loading…" }: { label?: string }) {
  return (
    <View style={styles.center} accessibilityLiveRegion="polite">
      <ActivityIndicator color={colors.brandMid} size="large" />
      <Text style={[styles.hint, { marginTop: 10 }]}>{label}</Text>
    </View>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <View style={styles.center}>
      <Ionicons name="cloud-offline-outline" size={40} color={colors.muted} />
      <Text style={[styles.body, { textAlign: "center", marginVertical: 12 }]}>{message}</Text>
      {onRetry ? <Button title="Try again" variant="secondary" onPress={onRetry} /> : null}
    </View>
  );
}

export function Empty({ icon, title, body, action }: { icon: ComponentProps<typeof Ionicons>["name"]; title: string; body?: string; action?: ReactNode }) {
  return (
    <View style={styles.center}>
      <View style={styles.emptyIcon}>
        <Ionicons name={icon} size={28} color={colors.brandMid} />
      </View>
      <Text style={styles.h3}>{title}</Text>
      {body ? <Text style={[styles.hint, { textAlign: "center", marginTop: 6, marginBottom: 14, fontSize: 14 }]}>{body}</Text> : null}
      {action}
    </View>
  );
}

export function Notice({ tone = "info", children }: { tone?: "info" | "error" | "success" | "warn"; children: ReactNode }) {
  const t = {
    info: [colors.brandSoft, colors.brandMid, "information-circle-outline"],
    error: [colors.dangerSoft, colors.danger, "alert-circle-outline"],
    success: [colors.successSoft, colors.success, "checkmark-circle-outline"],
    warn: [colors.warnSoft, colors.warn, "time-outline"],
  }[tone] as [string, string, ComponentProps<typeof Ionicons>["name"]];
  return (
    <View style={[styles.notice, { backgroundColor: t[0] }]} accessibilityLiveRegion="polite">
      <Ionicons name={t[2]} size={18} color={t[1]} style={{ marginTop: 1 }} />
      <Text style={[styles.body, { color: t[1], flex: 1 }]}>{children}</Text>
    </View>
  );
}

export function SignInPrompt({ title, body }: { title: string; body: string }) {
  return (
    <Empty
      icon="person-circle-outline"
      title={title}
      body={body}
      action={
        <View style={{ gap: 10, alignSelf: "stretch", paddingHorizontal: 24 }}>
          <Button title="Sign in" onPress={() => router.push("/login")} />
          <Button title="Create a free account" variant="secondary" onPress={() => router.push("/register")} />
        </View>
      }
    />
  );
}

export const styles = StyleSheet.create({
  button: { minHeight: 48, borderRadius: radius.md, borderWidth: 1, paddingHorizontal: 18, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  buttonText: { fontSize: 15, fontWeight: "700" },
  label: { fontSize: 14, fontWeight: "600", color: "#334155", marginBottom: 6 },
  input: { minHeight: 48, borderWidth: 1, borderColor: "#cbd5e1", borderRadius: radius.md, backgroundColor: colors.white, paddingHorizontal: 14, fontSize: 15, color: colors.text },
  error: { color: colors.danger, fontSize: 13, marginTop: 5 },
  hint: { color: colors.muted, fontSize: 13 },
  card: { backgroundColor: colors.white, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.line, padding: 16 },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, borderWidth: 1, borderColor: "#cbd5e1", backgroundColor: colors.white },
  chipText: { fontSize: 14, fontWeight: "600", color: "#334155" },
  tag: { paddingHorizontal: 9, paddingVertical: 3, borderRadius: 999, alignSelf: "flex-start" },
  tagText: { fontSize: 12, fontWeight: "600" },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 28 },
  emptyIcon: { width: 60, height: 60, borderRadius: 30, backgroundColor: colors.brandSoft, alignItems: "center", justifyContent: "center", marginBottom: 12 },
  notice: { flexDirection: "row", gap: 8, padding: 12, borderRadius: radius.md, marginBottom: 12 },
  h1: { fontSize: 26, fontWeight: "800", color: colors.text, letterSpacing: -0.5 },
  h2: { fontSize: 20, fontWeight: "800", color: colors.text },
  h3: { fontSize: 17, fontWeight: "700", color: colors.text },
  body: { fontSize: 15, color: "#334155", lineHeight: 22 },
});
