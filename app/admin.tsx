import Ionicons from "@expo/vector-icons/Ionicons";
import { useEffect, useState } from "react";
import { ActivityIndicator, Image, Pressable, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { router, type Href } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import AdminGuard from "../components/AdminGuard";
import AdminAnnouncement from "../components/AdminAnnouncement";
import ExpoPushPanel from "../components/ExpoPushPanel";
import { AdminMenuItem } from "../components/AdminPushUI";
import { AppText, Button } from "../components/ui";
import { colors, layout, radius, space } from "../components/ui/theme";
import { useAuth } from "../contexts/AuthContext";
import { fetchActivitiesForModeration, statusLabels, type ReviewStatus } from "../data/moderation";

export default function AdminScreen() {
  const { user } = useAuth();
  return <AdminGuard>{user && <AdminDashboard key={user.id} />}</AdminGuard>;
}

function openModeration(status: ReviewStatus = "pending") {
  router.push({ pathname: "/admin-moderation", params: { status } } as Href);
}

function AdminDashboard() {
  const insets = useSafeAreaInsets();
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<Awaited<ReturnType<typeof fetchActivitiesForModeration>>>();
  const [loading, setLoading] = useState(true);
  const reload = () => setRevision(n => n + 1);

  useEffect(() => {
    let active = true;
    setLoading(true);
    void fetchActivitiesForModeration("pending", 0).then(data => {
      if (active) setResult(data);
    }).catch(() => { if (active) setResult(undefined); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [revision]);

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.surface }}
      refreshControl={<RefreshControl refreshing={loading && !!result} onRefresh={reload} />}
      contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + layout.tabBarHeight + space.xxl }]}>
      <View style={styles.heading}>
        <AppText variant="section" accessibilityRole="header">Ringkasan</AppText>
        <Pressable disabled={loading} accessibilityRole="button" accessibilityLabel="Muat ulang" style={styles.refresh} onPress={reload}>
          {loading ? <ActivityIndicator color={colors.primary} /> : <Ionicons name="refresh-outline" size={22} color={colors.primary} />}
        </Pressable>
      </View>
      {result ? (
        <View style={styles.stats}>
          {(["pending", "approved", "rejected"] as const).map((status, index) => (
            <Pressable key={status} accessibilityRole="button" onPress={() => openModeration(status)}
              style={({ pressed }) => [styles.stat, index > 0 && styles.divider, pressed && { backgroundColor: colors.tint }]}>
              <AppText variant="title" tone={status === "pending" ? "pressed" : "text"}>{result.counts[status]}</AppText>
              <AppText variant="caption" tone="muted" style={{ textAlign: "center" }}>{statusLabels[status]}</AppText>
            </Pressable>
          ))}
        </View>
      ) : !loading && <Button variant="secondary" label="Ringkasan gagal dimuat. Coba lagi" onPress={reload} />}

      <AppText variant="section" accessibilityRole="header" style={{ marginTop: space.xxl }}>Kelola</AppText>
      <AdminMenuItem icon="clipboard-outline" label="Moderasi aktivitas"
        detail="Tinjau pengajuan dan kelola kegiatan" onPress={() => openModeration()} />
      <ExpoPushPanel />
      <AdminAnnouncement />

      {result && <>
        <View style={[styles.heading, { marginTop: space.lg }]}>
          <AppText variant="section" accessibilityRole="header" style={{ flex: 1 }}>Pengajuan terbaru</AppText>
          <Pressable accessibilityRole="button" style={{ justifyContent: "center", minHeight: layout.controlHeight }}
            onPress={() => openModeration()}>
            <AppText variant="detail" tone="pressed">Lihat semua</AppText>
          </Pressable>
        </View>
        {!result.items.length && <AppText variant="detail" tone="muted">Semua pengajuan sudah ditinjau.</AppText>}
        {result.items.slice(0, 3).map(item => (
          <Pressable key={item.id} accessibilityRole="button" style={styles.item}
            onPress={() => router.push({ pathname: "/activity/[id]", params: { id: String(item.id) } })}>
            <Image source={{ uri: item.image_url }} style={styles.photo} />
            <View style={{ flex: 1, gap: space.xs }}>
              <AppText variant="label" numberOfLines={2}>{item.title}</AppText>
              <AppText variant="detail" tone="muted">{item.category} · Menunggu</AppText>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.secondary} />
          </Pressable>
        ))}
      </>}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { width: "100%", maxWidth: layout.contentWidth, alignSelf: "center", paddingHorizontal: space.xl },
  heading: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space.sm },
  refresh: { alignItems: "center", justifyContent: "center", width: layout.controlHeight, height: layout.controlHeight },
  stats: { flexDirection: "row", paddingVertical: space.lg, borderBottomWidth: 1, borderColor: colors.border },
  stat: { flex: 1, alignItems: "center", gap: space.xs },
  divider: { borderLeftWidth: 1, borderColor: colors.border },
  item: { flexDirection: "row", alignItems: "center", paddingVertical: space.md, gap: space.md },
  photo: { width: 60, height: 60, borderRadius: radius.control, backgroundColor: colors.border },
});
