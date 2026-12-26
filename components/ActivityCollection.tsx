import { useCallback, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { fetchCollection, pageSize, type Collection } from "../data/activity";
import type { Activity } from "../types/activity";
import ActivityCard from "./ActivityCard";

type Props = { kind: Collection; owner: string; heading?: string };

export default function ActivityCollection({ kind, owner, heading }: Props) {
  const [page, setPage] = useState(0);
  const [refresh, setRefresh] = useState(0);
  const [result, setResult] = useState<{ items: Activity[]; total: number }>();
  const [error, setError] = useState("");
  const insets = useSafeAreaInsets();
  const reload = () => setRefresh(value => value + 1);

  useFocusEffect(useCallback(() => {
    let active = true;
    setError("");
    setResult(undefined);
    void fetchCollection(kind, owner, page).then(data => {
      if (!active) return;
      if (page && !data.items.length) setPage(0);
      else setResult(data);
    }).catch(() => {
      if (active) setError("Kegiatan gagal dimuat. Periksa koneksi Anda.");
    });
    return () => { active = false; };
  }, [kind, owner, page, refresh]));

  if (error) return (
    <View style={styles.center}>
      <Text style={styles.note}>{error}</Text>
      <Pressable accessibilityRole="button" style={styles.action} onPress={reload}>
        <Text style={styles.link}>Coba lagi</Text>
      </Pressable>
    </View>
  );
  if (!result) return <ActivityIndicator style={styles.center} color="#155abe" />;

  const hosted = kind === "hosted";
  const profile = kind === "public";
  const pages = Math.ceil(result.total / pageSize);
  return (
    <FlatList
      key={page}
      contentContainerStyle={{ padding: 16, paddingBottom: 108 + insets.bottom }}
      columnWrapperStyle={{ gap: 12 }}
      data={result.items}
      numColumns={2}
      onRefresh={reload}
      refreshing={false}
      keyExtractor={item => String(item.id)}
      renderItem={({ item }) => <ActivityCard activity={item} />}
      ListHeaderComponent={profile ? (
        <View style={styles.hero}>
          <Text style={{ color: "#a9cef9", fontSize: 12, fontWeight: "800" }}>PENYELENGGARA KEGIATAN</Text>
          <Text style={{ fontSize: 21, color: "white", fontWeight: "800" }}>{heading}</Text>
          <Text style={{ color: "#dfecff" }}>{result.total} kegiatan publik dari penyelenggara ini</Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
            {[...new Set(result.items.map(item => item.category))].map(category => (
              <Text key={category} style={{ color: "white", backgroundColor: "#2b4876", fontWeight: "600",
                borderRadius: 10, overflow: "hidden", paddingHorizontal: 10, paddingVertical: 5 }}>{category}</Text>
            ))}
          </View>
        </View>
      ) : (
        <Text style={styles.note}>
          {result.total} kegiatan · {hosted ? "Pantau status pengajuan Anda" : "Pilih kegiatan untuk mengelola keikutsertaan"}
        </Text>
      )}
      ListEmptyComponent={
        <View style={[styles.center, { paddingTop: 54 }]}>
          <Text style={styles.title}>{profile ? "Belum ada kegiatan publik" : hosted ? "Belum ada pengajuan" : "Belum mengikuti kegiatan"}</Text>
          {!profile && (
            <Pressable style={styles.action} accessibilityRole="button"
              onPress={() => router.replace(hosted ? { pathname: "/", params: { create: "1" } } : "/")}>
              <Text style={styles.link}>{hosted ? "Buat aktivitas" : "Jelajahi aktivitas"}</Text>
            </Pressable>
          )}
        </View>
      }
      ListFooterComponent={pages > 1 ? (
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <Pressable style={styles.action} accessibilityRole="button" disabled={!page} onPress={() => setPage(page - 1)}>
            <Text style={[styles.link, !page && { opacity: 0.45 }]}>Sebelumnya</Text>
          </Pressable>
          <Text>{page + 1} / {pages}</Text>
          <Pressable style={styles.action} accessibilityRole="button" disabled={page + 1 >= pages} onPress={() => setPage(page + 1)}>
            <Text style={[styles.link, page + 1 >= pages && { opacity: 0.45 }]}>Berikutnya</Text>
          </Pressable>
        </View>
      ) : undefined}
    />
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12 },
  hero: { padding: 20, backgroundColor: "#142443", borderRadius: 18, gap: 8, marginBottom: 16 },
  title: { fontSize: 18, color: "#142443", fontWeight: "700" },
  note: { fontSize: 13, color: "#52647c", marginBottom: 14, lineHeight: 19 },
  action: { padding: 13, backgroundColor: "#e4edfb", borderRadius: 14 },
  link: { color: "#155abe", fontWeight: "700" },
});
