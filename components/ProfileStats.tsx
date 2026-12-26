import { useCallback, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, View } from "react-native";
import { useFocusEffect } from "expo-router";
import { getSupabaseClient } from "../lib/supabase";
import { AppText } from "./ui";
import { colors, layout, space } from "./ui/theme";

async function loadStats(owner: string) {
  const client = getSupabaseClient();
  const options = { count: "exact", head: true } as const;
  const [joined, hosted, pending] = await Promise.all([
    client.from("activities").select("id,activity_memberships!inner(user_id)", options)
      .eq("activity_memberships.user_id", owner).eq("status", "approved"),
    client.from("activities").select("id", options).eq("created_by", owner).neq("status", "deleted"),
    client.from("activities").select("id", options).eq("created_by", owner).eq("status", "pending"),
  ]);
  if (joined.error || hosted.error || pending.error ||
      joined.count == null || hosted.count == null || pending.count == null) throw new Error();
  return { Diikuti: joined.count, Dibuat: hosted.count, Menunggu: pending.count };
}

export default function ProfileStats({ userId }: { userId: string }) {
  const [stats, setStats] = useState<Awaited<ReturnType<typeof loadStats>> | null>();
  const [revision, setRevision] = useState(0);
  useFocusEffect(useCallback(() => {
    let active = true;
    void loadStats(userId).then(value => { if (active) setStats(value); })
      .catch(() => { if (active) setStats(null); });
    return () => { active = false; };
  }, [userId, revision]));

  return (
    <View style={styles.strip}>
      {stats === undefined ? <ActivityIndicator color={colors.primary} /> : stats === null ? (
        <Pressable accessibilityRole="button" style={styles.retry}
          onPress={() => { setStats(undefined); setRevision(n => n + 1); }}>
          <AppText variant="detail" tone="pressed">Statistik gagal dimuat. Coba lagi</AppText>
        </Pressable>
      ) : Object.entries(stats).map(([label, count], index) => (
        <View key={label} style={[styles.stat, index > 0 && styles.divider]} accessible
          accessibilityLabel={label === "Menunggu" ? `${count} kegiatan menunggu persetujuan admin` : `${label} ${count}`}>
          <AppText variant="section">{count}</AppText>
          <AppText variant="caption" tone="muted" style={{ textAlign: "center" }}>{label}</AppText>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  strip: {
    flexDirection: "row", alignItems: "center", justifyContent: "center", minHeight: 80,
    borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.border, marginTop: space.xxl, paddingVertical: space.sm,
  },
  stat: { flex: 1, alignItems: "center", gap: space.xs },
  divider: { borderLeftWidth: 1, borderColor: colors.border },
  retry: { justifyContent: "center", minHeight: layout.controlHeight },
});
