import { Ionicons } from "@expo/vector-icons";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Linking, ScrollView, Text, View } from "react-native";
import { Button, Card, ErrorState, Loading, Notice, styles as ui, Tag } from "@/components/ui";
import { api, errorMessage } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { longDate, rupees, SKILL_LABEL, timeRange } from "@/lib/format";
import { colors } from "@/lib/theme";
import type { GameDetail } from "@/lib/types";

export default function GameScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useAuth();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["game", id, user?.id ?? null], queryFn: () => api.get<{ game: GameDetail }>(`/games/${id}`), select: (d) => d.game });
  const [busy, setBusy] = useState(false);
  const [openedAt] = useState(() => Date.now());
  const [error, setError] = useState<string | null>(null);

  if (q.isPending) return <Loading />;
  if (q.isError) return <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} />;
  const g = q.data;
  const spots = g.maxPlayers - g.playerCount;
  const started = new Date(g.startsAt).getTime() <= openedAt;

  const act = async (action: "join" | "leave") => {
    if (!user) {
      router.push("/login");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await api.post<{ game: GameDetail }>(`/games/${g.id}/${action}`);
      qc.setQueryData(["game", id, user.id], { game: res.game });
      void qc.invalidateQueries({ queryKey: ["games"] });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 14 }}>
      <View style={{ gap: 8 }}>
        <View style={{ flexDirection: "row", gap: 6, flexWrap: "wrap" }}>
          <Tag label={g.sport.name} />
          <Tag label={SKILL_LABEL[g.skillLevel]} tone="muted" />
          {g.status === "CANCELLED" ? <Tag label="Cancelled" tone="danger" /> : g.status === "FULL" ? <Tag label="Full" tone="danger" /> : null}
        </View>
        <Text style={ui.h1}>{g.title}</Text>
        <Text style={ui.hint}>Hosted by {g.hostName}</Text>
      </View>
      <Card style={{ gap: 10 }}>
        <Row icon="calendar-outline" text={`${longDate(g.startsAt)}\n${timeRange(g.startsAt, g.endsAt)}`} />
        <Row icon="location-outline" text={`${g.venue?.name ?? g.place}, ${g.city}`} />
        <Row icon="people-outline" text={`${g.playerCount} of ${g.maxPlayers} players${g.status === "OPEN" ? ` · ${spots} ${spots === 1 ? "spot" : "spots"} left` : ""}`} />
        <Row icon="wallet-outline" text={g.feePaise > 0 ? `${rupees(g.feePaise)} per player, paid to the host` : "Free to join"} />
      </Card>
      {g.description ? (
        <View style={{ gap: 6 }}>
          <Text style={ui.h2}>About this game</Text>
          <Text style={ui.body}>{g.description}</Text>
        </View>
      ) : null}
      <View style={{ gap: 8 }}>
        <Text style={ui.h2}>Players</Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
          {g.players.map((p, i) => (
            <Tag key={`${p.name}-${i}`} label={p.isHost ? `${p.name} (host)` : p.name} tone={p.isHost ? "amber" : "brand"} />
          ))}
        </View>
      </View>
      {error ? <Notice tone="error">{error}</Notice> : null}
      {g.joined && !g.isHost ? <Notice tone="success">You're in! See you there.</Notice> : null}
      {g.hostPhone && g.joined ? <Button title={`Call the host`} variant="secondary" icon="call-outline" onPress={() => void Linking.openURL(`tel:${g.hostPhone}`)} /> : null}
      {g.isHost ? (
        <Notice>You're hosting this game. Manage it from the website.</Notice>
      ) : g.status === "CANCELLED" || started ? null : g.joined ? (
        <Button title="Leave game" variant="danger" onPress={() => void act("leave")} loading={busy} />
      ) : g.status === "OPEN" ? (
        <Button title={user ? "Join game" : "Sign in to join"} onPress={() => void act("join")} loading={busy} />
      ) : null}
    </ScrollView>
  );
}

function Row({ icon, text }: { icon: React.ComponentProps<typeof Ionicons>["name"]; text: string }) {
  return (
    <View style={{ flexDirection: "row", gap: 10, alignItems: "flex-start" }}>
      <Ionicons name={icon} size={18} color={colors.brandMid} style={{ marginTop: 2 }} />
      <Text style={[ui.body, { flex: 1 }]}>{text}</Text>
    </View>
  );
}
