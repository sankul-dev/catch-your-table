import { Ionicons } from "@expo/vector-icons";
import { Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useOnline } from "@/lib/offline";
import { colors } from "@/lib/theme";

export function OfflineBar() {
  const insets = useSafeAreaInsets();
  if (useOnline()) return null;
  return (
    <View accessibilityLiveRegion="polite" style={{ backgroundColor: colors.amber, flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 16, paddingTop: 8, paddingBottom: insets.bottom + 8 }}>
      <Ionicons name="cloud-offline-outline" size={16} color={colors.brandDark} />
      <Text style={{ flex: 1, color: colors.brandDark, fontSize: 13, fontWeight: "600" }}>You're offline. Showing saved venues. Booking needs internet.</Text>
    </View>
  );
}
