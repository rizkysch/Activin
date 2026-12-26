import Ionicons from "@expo/vector-icons/Ionicons";
import { type ComponentRef, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Alert, Image, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import AdminGuard from "../components/AdminGuard";
import { AppText, Button } from "../components/ui";
import { colors, layout, radius, space } from "../components/ui/theme";
import { useAuth } from "../contexts/AuthContext";
import {
  fetchActivitiesForModeration, moderateActivity, moderationPageSize, statusLabels,
  type ActivityFilter, type ModerationActivity, type ReviewAction,
} from "../data/moderation";

const decisions = {
  approve: { label: "Setujui", result: "disetujui", detail: "Kegiatan akan tampil di katalog. Notifikasi dapat dikirim kepada pengguna yang sesuai." },
  reject: { label: "Tolak", result: "ditolak", detail: "Pengajuan ditandai ditolak dan tidak tampil di katalog." },
  delete: { label: "Hapus", result: "disembunyikan", detail: "Kegiatan disembunyikan dari katalog dan daftar pengguna. Data tetap disimpan." },
};
const filters = ["pending", "approved", "rejected", "all"] as const;

export default function ModerationScreen() {
  const { user } = useAuth();
  const { status } = useLocalSearchParams<{ status?: string }>();
  const [filter, setFilter] = useState<ActivityFilter>(filters.find(value => value === status) ?? "pending");
  const [page, setPage] = useState(0);
  return (
    <AdminGuard>
      {user && <ModerationList key={user.id} reviewer={user.id} filter={filter} page={page}
        setFilter={setFilter} setPage={setPage} />}
    </AdminGuard>
  );
}

type DashboardProps = {
  reviewer: string;
  filter: ActivityFilter;
  page: number;
  setFilter: (filter: ActivityFilter) => void;
  setPage: (page: number) => void;
};

function ModerationList({ reviewer, filter, page, setFilter, setPage }: DashboardProps) {
  const insets = useSafeAreaInsets();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const locked = useRef(false);
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<Awaited<ReturnType<typeof fetchActivitiesForModeration>>>();
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
  const disabled = !!busy || loading;

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    scroll.current?.scrollTo({ y: 0, animated: false });
    void fetchActivitiesForModeration(filter, page).then(response => {
      if (!active) return;
      if (page && !response.items.length) {
        setPage(0);
        return;
      }
      setResult(response);
    }).catch(() => {
      if (!active) return;
      setResult(undefined);
      setError("Daftar gagal dimuat. Periksa koneksi lalu ketuk Muat ulang.");
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [filter, page, revision, setPage]);

  async function runAction(item: ModerationActivity, action: ReviewAction) {
    if (locked.current) return;
    locked.current = true;
    setBusy(`${item.id}:${action}`);
    setFeedback("");
    try {
      await moderateActivity(item, action, reviewer);
      setFeedback(`“${item.title}” berhasil ${decisions[action].result}.`);
    } catch (reason) {
      setFeedback(reason instanceof Error ? reason.message : "Periksa kembali status kegiatan.");
    } finally {
      locked.current = false;
      setBusy("");
      setLoading(true);
      setRevision(n => n + 1);
    }
  }

  function confirm(item: ModerationActivity, action: ReviewAction) {
    const decision = decisions[action];
    Alert.alert(`${decision.label} aktivitas?`, `“${item.title}”\n\n${decision.detail}`, [
      { text: "Batal", style: "cancel" },
      { text: decision.label, style: action === "delete" ? "destructive" : "default",
        onPress: () => void runAction(item, action) },
    ]);
  }

  const pages = result ? Math.ceil(result.counts[filter] / moderationPageSize) : 0;
  return (
    <ScrollView ref={scroll} style={{ flex: 1, backgroundColor: colors.surface }}
      contentContainerStyle={[styles.content, { paddingBottom: layout.tabBarHeight + insets.bottom + space.xxl }]}>
      <View style={styles.row}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flex: 1 }}
          contentContainerStyle={{ gap: space.lg }}>
          {filters.map(option => {
            const selected = filter === option;
            return (
              <Pressable key={option} disabled={disabled} accessibilityRole="tab"
                accessibilityState={{ selected, disabled }} style={[styles.tab, selected && { borderColor: colors.primary }]}
                onPress={() => { setFilter(option); setPage(0); setFeedback(""); }}>
                <AppText variant="label" tone={selected ? "pressed" : "muted"}>
                  {option === "all" ? "Semua" : statusLabels[option]} · {result?.counts[option] ?? "–"}
                </AppText>
              </Pressable>
            );
          })}
        </ScrollView>
        <Pressable disabled={disabled} accessibilityRole="button" accessibilityLabel="Muat ulang"
          onPress={() => { setFeedback(""); setRevision(n => n + 1); }} style={styles.refresh}>
          {loading ? <ActivityIndicator color={colors.primary} /> : <Ionicons name="refresh" size={21} color={colors.primary} />}
        </Pressable>
      </View>
      {!!feedback && <AppText accessibilityLiveRegion="polite" variant="detail" style={styles.notice}>{feedback}</AppText>}
      {!!error && <AppText accessibilityLiveRegion="polite" tone="dangerText" style={styles.notice}>{error}</AppText>}
      {!loading && result && !result.items.length && (
        <AppText tone="muted" style={styles.notice}>{filter === "pending" ? "Tidak ada pengajuan yang menunggu." : "Belum ada kegiatan pada daftar ini."}</AppText>
      )}
      {!loading && result?.items.map(item => (
        <View key={item.id} style={styles.item}>
          <Pressable accessibilityRole="button" disabled={disabled}
            onPress={() => router.push({ pathname: "/activity/[id]", params: { id: String(item.id) } })}
            style={styles.row}>
            <Image source={{ uri: item.image_url }} style={styles.cover} />
            <View style={{ flex: 1, gap: space.xs }}>
              <AppText variant="caption" tone={item.status === "approved" ? "successText" : item.status === "rejected" ? "dangerText" : "pressed"}>
                {item.category} · {statusLabels[item.status]}
              </AppText>
              <AppText variant="label">{item.title}</AppText>
              <AppText variant="detail" tone="muted">{item.date} · {item.time}</AppText>
              <AppText variant="detail" tone="muted">{item.location}</AppText>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.secondary} />
          </Pressable>
          <AppText variant="caption" tone="muted">
            {item.participants}/{item.max_participants} peserta · Dibuat {new Date(item.created_at).toLocaleDateString("id-ID")}
          </AppText>
          <View style={styles.actions}>
            {(["approve", "reject", "delete"] as const).map(action =>
              action === "delete" || item.status === "pending" ? (
                <View key={action} style={item.status === "pending" ? { flexGrow: 1 } : undefined}>
                  <Button label={decisions[action].label} variant={action === "approve" ? "primary" : action === "reject" ? "secondary" : "danger"}
                    disabled={disabled} loading={busy === `${item.id}:${action}`} onPress={() => confirm(item, action)} />
                </View>
              ) : null
            )}
          </View>
        </View>
      ))}
      {!loading && pages > 1 && (
        <View style={[styles.actions, { justifyContent: "space-between", paddingTop: space.lg }]}>
          <Button variant="secondary" disabled={disabled || !page} label="Sebelumnya" onPress={() => setPage(page - 1)} />
          <AppText variant="detail" tone="muted">{page + 1} / {pages}</AppText>
          <Button variant="secondary" disabled={disabled || page + 1 >= pages} label="Berikutnya" onPress={() => setPage(page + 1)} />
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: space.lg, maxWidth: layout.contentWidth, width: "100%", alignSelf: "center" },
  row: { flexDirection: "row", alignItems: "center", gap: space.md },
  tab: { minHeight: layout.controlHeight, justifyContent: "center", borderBottomWidth: 2, borderColor: "transparent" },
  refresh: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  item: { paddingVertical: space.xl, gap: space.md, borderBottomWidth: 1, borderColor: colors.border },
  cover: { width: 72, height: 84, backgroundColor: colors.border, borderRadius: radius.control },
  actions: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: space.sm },
  notice: { marginTop: space.lg },
});
