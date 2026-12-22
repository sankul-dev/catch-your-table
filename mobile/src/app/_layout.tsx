import { PersistQueryClientProvider } from "@tanstack/react-query-persist-client";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { OfflineBar } from "@/components/OfflineBar";
import { AuthProvider } from "@/lib/auth";
import { createQueryClient, KeepOfflineCopy, persistOptions, watchConnection } from "@/lib/offline";
import { colors } from "@/lib/theme";

export default function RootLayout() {
  const [client] = useState(createQueryClient);
  useEffect(() => watchConnection(), []);
  return (
    <SafeAreaProvider>
      <PersistQueryClientProvider client={client} persistOptions={persistOptions}>
        <KeepOfflineCopy />
        <AuthProvider>
          <StatusBar style="dark" />
          <Stack
            screenOptions={{
              headerTintColor: colors.brand,
              headerTitleStyle: { fontWeight: "700", color: colors.text },
              headerStyle: { backgroundColor: colors.white },
              contentStyle: { backgroundColor: colors.sand },
              headerBackButtonDisplayMode: "minimal",
            }}
          >
            <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
            <Stack.Screen name="venue/[slug]" options={{ title: "" }} />
            <Stack.Screen name="place/[city]/[slug]" options={{ title: "" }} />
            <Stack.Screen name="checkout/[id]" options={{ title: "Checkout" }} />
            <Stack.Screen name="booking/[id]" options={{ title: "Booking" }} />
            <Stack.Screen name="game/[id]" options={{ title: "Game" }} />
            <Stack.Screen name="coach/[slug]" options={{ title: "Coach" }} />
            <Stack.Screen name="login" options={{ title: "Sign in", presentation: "modal" }} />
            <Stack.Screen name="register" options={{ title: "Create account", presentation: "modal" }} />
            <Stack.Screen name="forgot-password" options={{ title: "Reset password", presentation: "modal" }} />
          </Stack>
          <OfflineBar />
        </AuthProvider>
      </PersistQueryClientProvider>
    </SafeAreaProvider>
  );
}
