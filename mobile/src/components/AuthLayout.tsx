import { Image } from "expo-image";
import type { ReactNode } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from "react-native";
import { styles as ui } from "./ui";

export function AuthLayout({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView contentContainerStyle={{ padding: 24, gap: 4 }} keyboardShouldPersistTaps="handled">
        <View style={{ alignItems: "center", marginBottom: 18 }}>
          <Image source={require("../../assets/logo-96.png")} style={{ width: 72, height: 72 }} accessibilityIgnoresInvertColors />
          <Text style={[ui.h1, { marginTop: 10, textAlign: "center" }]}>{title}</Text>
          <Text style={[ui.hint, { fontSize: 15, textAlign: "center", marginTop: 4 }]}>{subtitle}</Text>
        </View>
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
