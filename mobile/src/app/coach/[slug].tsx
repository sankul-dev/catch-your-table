import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Image } from "expo-image";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from "react-native";
import { Button, Card, ErrorState, Field, Loading, Notice, styles as ui, Tag } from "@/components/ui";
import { api, errorMessage, fieldErrors } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { initials, rupees } from "@/lib/format";
import { imageUrl } from "@/lib/config";
import { colors } from "@/lib/theme";
import type { CoachDetail } from "@/lib/types";

export default function CoachScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const { user } = useAuth();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["coach", slug, user?.id ?? null], queryFn: () => api.get<{ coach: CoachDetail }>(`/coaches/${slug}`), select: (d) => d.coach });
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  if (q.isPending) return <Loading />;
  if (q.isError) return <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} />;
  const c = q.data;

  const send = async () => {
    if (message.trim().length < 20) {
      setErrors({ message: "Write at least 20 characters so the coach knows what you need" });
      return;
    }
    setSending(true);
    setErrors({});
    setError(null);
    try {
      await api.post(`/coaches/${c.slug}/requests`, { message: message.trim() });
      setSent(true);
      setMessage("");
      void qc.invalidateQueries({ queryKey: ["coach-requests"] });
    } catch (err) {
      setErrors(fieldErrors(err));
      setError(errorMessage(err));
    } finally {
      setSending(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined} keyboardVerticalOffset={90}>
      <Stack.Screen options={{ title: c.name }} />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 14 }} keyboardShouldPersistTaps="handled">
        <View style={{ flexDirection: "row", gap: 14, alignItems: "center" }}>
          {c.photoUrl ? (
            <Image source={{ uri: imageUrl(c.photoUrl) }} accessibilityLabel={c.name} style={{ width: 72, height: 72, borderRadius: 36 }} />
          ) : (
            <View style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: colors.brandSoft, alignItems: "center", justifyContent: "center" }}>
              <Text style={{ fontWeight: "800", color: colors.brandMid, fontSize: 24 }}>{initials(c.name)}</Text>
            </View>
          )}
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={ui.h2}>{c.name}</Text>
            <Text style={ui.body}>{c.headline}</Text>
          </View>
        </View>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
          {c.sports.map((s) => (
            <Tag key={s.slug} label={s.name} />
          ))}
        </View>
        <Card style={{ flexDirection: "row", justifyContent: "space-around" }}>
          <Stat label="Per hour" value={rupees(c.hourlyRatePaise)} />
          <Stat label="Experience" value={`${c.experienceYears} yrs`} />
          <Stat label="City" value={c.city} />
        </Card>
        {c.bio ? (
          <View style={{ gap: 6 }}>
            <Text style={ui.h2}>About</Text>
            <Text style={ui.body}>{c.bio}</Text>
          </View>
        ) : null}
        {c.certifications.length ? (
          <View style={{ gap: 6 }}>
            <Text style={ui.h2}>Certifications</Text>
            {c.certifications.map((x) => (
              <Text key={x} style={ui.body}>
                • {x}
              </Text>
            ))}
          </View>
        ) : null}
        {c.isSelf ? (
          <Notice>This is your coach profile.</Notice>
        ) : (
          <Card style={{ gap: 4 }}>
            <Text style={ui.h3}>Ask {c.name.split(" ")[0]} about coaching</Text>
            <Text style={[ui.hint, { marginBottom: 10 }]}>Say what you'd like to learn and when you're free. The coach will get back to you.</Text>
            {sent ? <Notice tone="success">Request sent! You'll see the coach's reply under Account, then Coaching requests.</Notice> : null}
            {error && !errors.message ? <Notice tone="error">{error}</Notice> : null}
            {user ? (
              <>
                <Field label="Your message" value={message} onChangeText={setMessage} multiline maxLength={1000} error={errors.message} placeholder="Hi! I'm a beginner and free on weekend mornings…" />
                <Button title="Send request" onPress={() => void send()} loading={sending} />
              </>
            ) : (
              <Button title="Sign in to send a request" onPress={() => router.push("/login")} />
            )}
          </Card>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ alignItems: "center" }}>
      <Text style={{ fontSize: 17, fontWeight: "800", color: colors.text }}>{value}</Text>
      <Text style={ui.hint}>{label}</Text>
    </View>
  );
}
