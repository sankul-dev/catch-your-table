import { Ionicons } from "@expo/vector-icons";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import Constants from "expo-constants";
import { Image } from "expo-image";
import { useState } from "react";
import { Alert, Linking, Pressable, ScrollView, Text, View } from "react-native";
import { Button, Card, Field, Loading, Notice, SignInPrompt, styles as ui, Tag } from "@/components/ui";
import { api, errorMessage, fieldErrors } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { SITE_URL, imageUrl } from "@/lib/config";
import { shortDate } from "@/lib/format";
import { colors } from "@/lib/theme";
import type { CoachRequestView, PublicUser } from "@/lib/types";

const LINKS: { label: string; path: string; icon: React.ComponentProps<typeof Ionicons>["name"] }[] = [
  { label: "Help and contact", path: "/contact", icon: "chatbubble-ellipses-outline" },
  { label: "FAQs", path: "/faq", icon: "help-circle-outline" },
  { label: "Cancellation and refunds", path: "/refund-policy", icon: "receipt-outline" },
  { label: "Terms of service", path: "/terms", icon: "document-text-outline" },
  { label: "Privacy policy", path: "/privacy", icon: "shield-checkmark-outline" },
];

export default function AccountScreen() {
  const { user, ready, signOut } = useAuth();
  if (!ready) return <Loading />;
  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 16, flexGrow: 1 }}>
      {user ? (
        <>
          <Profile user={user} />
          {user.role !== "PLAYER" ? (
            <Notice>
              {user.role === "OWNER" ? "Manage your venues, calendar and earnings" : "Admin tools are available"} on the website at catch-your-table.vercel.app.
            </Notice>
          ) : null}
          <CoachRequests />
        </>
      ) : (
        <View style={{ minHeight: 320 }}>
          <SignInPrompt title="Welcome to Catch Your Table" body="Sign in to book courts, join games and message coaches." />
        </View>
      )}
      <Card style={{ padding: 0 }}>
        {LINKS.map((l, i) => (
          <Pressable
            key={l.path}
            accessibilityRole="link"
            onPress={() => void Linking.openURL(`${SITE_URL}${l.path}`)}
            style={({ pressed }) => [{ flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderTopWidth: i ? 1 : 0, borderTopColor: colors.line }, pressed && { backgroundColor: colors.sand }]}
          >
            <Ionicons name={l.icon} size={20} color={colors.brandMid} />
            <Text style={[ui.body, { flex: 1 }]}>{l.label}</Text>
            <Ionicons name="open-outline" size={16} color="#94a3b8" />
          </Pressable>
        ))}
      </Card>
      {user ? (
        <Button
          title="Sign out"
          variant="danger"
          icon="log-out-outline"
          onPress={() =>
            Alert.alert("Sign out?", "You can sign back in any time.", [
              { text: "Stay signed in", style: "cancel" },
              { text: "Sign out", style: "destructive", onPress: () => void signOut() },
            ])
          }
        />
      ) : null}
      <View style={{ alignItems: "center", gap: 6, marginTop: 4 }}>
        <Image source={require("../../../assets/logo-96.png")} style={{ width: 40, height: 40 }} accessibilityIgnoresInvertColors />
        <Text style={ui.hint}>Catch Your Table · version {Constants.expoConfig?.version ?? "1.0.0"}</Text>
      </View>
    </ScrollView>
  );
}

function Profile({ user }: { user: PublicUser }) {
  const { setUser } = useAuth();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(user.name);
  const [phone, setPhone] = useState(user.phone?.replace(/^\+91/, "") ?? "");
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  const startEditing = () => {
    setName(user.name);
    setPhone(user.phone?.replace(/^\+91/, "") ?? "");
    setErrors({});
    setNotice(null);
    setEditing(true);
  };

  const save = async () => {
    setSaving(true);
    setErrors({});
    setNotice(null);
    try {
      const res = await api.patch<{ user: PublicUser }>("/auth/me", { name: name.trim(), phone: phone.trim() ? phone.trim() : null });
      setUser(res.user);
      setEditing(false);
      setNotice({ tone: "success", text: "Profile saved." });
    } catch (err) {
      setErrors(fieldErrors(err));
      if (!Object.keys(fieldErrors(err)).length) setNotice({ tone: "error", text: errorMessage(err) });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card style={{ gap: 12 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        {user.avatarUrl ? (
          <Image source={{ uri: imageUrl(user.avatarUrl) }} style={{ width: 56, height: 56, borderRadius: 28 }} accessibilityLabel={user.name} />
        ) : (
          <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: colors.brand, alignItems: "center", justifyContent: "center" }}>
            <Text style={{ color: colors.white, fontWeight: "800", fontSize: 20 }}>{user.name.slice(0, 1).toUpperCase()}</Text>
          </View>
        )}
        <View style={{ flex: 1 }}>
          <Text style={ui.h2}>{user.name}</Text>
          <Text style={ui.hint}>{user.email}</Text>
          {user.phone ? <Text style={ui.hint}>{user.phone}</Text> : null}
        </View>
      </View>
      {notice ? <Notice tone={notice.tone}>{notice.text}</Notice> : null}
      {editing ? (
        <View>
          <Field label="Name" value={name} onChangeText={setName} autoComplete="name" error={errors.name} />
          <Field
            label="Mobile number"
            value={phone}
            onChangeText={setPhone}
            keyboardType="phone-pad"
            autoComplete="tel"
            placeholder="10-digit mobile number"
            error={errors.phone}
            hint="Venues use this to reach you about your booking."
          />
          <View style={{ flexDirection: "row", gap: 10 }}>
            <Button title="Cancel" variant="secondary" onPress={() => setEditing(false)} style={{ flex: 1 }} />
            <Button title="Save" onPress={() => void save()} loading={saving} style={{ flex: 1 }} />
          </View>
        </View>
      ) : (
        <Button title="Edit profile" variant="secondary" icon="create-outline" onPress={startEditing} />
      )}
    </Card>
  );
}

function CoachRequests() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["coach-requests"], queryFn: () => api.get<{ requests: CoachRequestView[] }>("/coaches/me/sent"), select: (d) => d.requests });
  if (!q.data?.length) return null;

  const cancel = async (id: string) => {
    try {
      await api.patch(`/coaches/requests/${id}`, { status: "CANCELLED" });
      void qc.invalidateQueries({ queryKey: ["coach-requests"] });
    } catch (err) {
      Alert.alert("Couldn't cancel", errorMessage(err));
    }
  };

  return (
    <View style={{ gap: 10 }}>
      <Text style={ui.h2}>Coaching requests</Text>
      {q.data.map((r) => (
        <Card key={r.id} style={{ gap: 6 }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <Text style={ui.h3}>{r.coach.name}</Text>
            <Tag
              label={{ PENDING: "Waiting for reply", ACCEPTED: "Accepted", DECLINED: "Declined", CANCELLED: "Cancelled" }[r.status]}
              tone={r.status === "ACCEPTED" ? "success" : r.status === "PENDING" ? "warn" : "muted"}
            />
          </View>
          <Text style={ui.body} numberOfLines={3}>
            {r.message}
          </Text>
          <Text style={ui.hint}>Sent {shortDate(r.createdAt)}</Text>
          {r.status === "ACCEPTED" && (r.coach.phone || r.coach.email) ? (
            <View style={{ flexDirection: "row", gap: 10, marginTop: 4 }}>
              {r.coach.phone ? <Button title="Call" icon="call-outline" variant="secondary" onPress={() => void Linking.openURL(`tel:${r.coach.phone}`)} style={{ flex: 1 }} /> : null}
              {r.coach.email ? <Button title="Email" icon="mail-outline" variant="secondary" onPress={() => void Linking.openURL(`mailto:${r.coach.email}`)} style={{ flex: 1 }} /> : null}
            </View>
          ) : null}
          {r.status === "PENDING" ? <Button title="Cancel request" variant="ghost" onPress={() => void cancel(r.id)} /> : null}
        </Card>
      ))}
    </View>
  );
}
