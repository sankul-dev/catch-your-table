import { Ionicons } from "@expo/vector-icons";
import { Tabs } from "expo-router/tabs";
import type { ComponentProps } from "react";
import type { ColorValue } from "react-native";
import { colors } from "@/lib/theme";

type IconName = ComponentProps<typeof Ionicons>["name"];

function icon(name: IconName) {
  function TabIcon({ color, size }: { color: ColorValue; size: number }) {
    return <Ionicons name={name} color={color as string} size={size} />;
  }
  return TabIcon;
}

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: colors.brandMid,
        tabBarInactiveTintColor: "#94a3b8",
        tabBarStyle: { backgroundColor: colors.white, borderTopColor: colors.line },
        tabBarLabelStyle: { fontSize: 11, fontWeight: "600" },
        headerTitleStyle: { fontWeight: "800", color: colors.text },
        headerStyle: { backgroundColor: colors.white },
        sceneStyle: { backgroundColor: colors.sand },
      }}
    >
      <Tabs.Screen name="index" options={{ title: "Venues", headerShown: false, tabBarIcon: icon("location-outline") }} />
      <Tabs.Screen name="games" options={{ title: "Games", tabBarIcon: icon("people-outline") }} />
      <Tabs.Screen name="coaches" options={{ title: "Coaches", tabBarIcon: icon("school-outline") }} />
      <Tabs.Screen name="bookings" options={{ title: "Bookings", headerTitle: "My bookings", tabBarIcon: icon("calendar-outline") }} />
      <Tabs.Screen name="account" options={{ title: "Account", tabBarIcon: icon("person-outline") }} />
    </Tabs>
  );
}
