import { useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { AppText, Button } from "./ui";
import { colors, space } from "./ui/theme";
import { interestCategories, type Interest, useInterests } from "../lib/interests";
import { getSupabaseClient } from "../lib/supabase";

export default function InterestPicker({ userId }: { userId: string }) {
  const { values, failed, reload } = useInterests(userId);
  const [saving, setSaving] = useState<Interest | null>(null);
  const [message, setMessage] = useState("");

  async function toggle(category: Interest) {
    if (saving || !values || failed) return;
    setSaving(category);
    setMessage("");
    try {
      const table = getSupabaseClient().from("user_activity_interests");
      const { error } = values.includes(category)
        ? await table.delete().eq("user_id", userId).eq("category", category)
        : await table.upsert({ user_id: userId, category }, { ignoreDuplicates: true });
      if (error) throw error;
      setMessage("Minat tersimpan.");
    } catch {
      setMessage("Perubahan belum terkonfirmasi. Periksa pilihan Anda dan coba lagi.");
    } finally {
      setSaving(null);
      reload();
    }
  }

  return (
    <View style={{ gap: space.md }}>
      <AppText variant="detail" tone="muted">Pilih kegiatan yang ingin diutamakan di Beranda. Pilihan tersimpan otomatis.</AppText>
      {failed ? (
        <Button variant="secondary" label="Minat gagal dimuat. Coba lagi" onPress={reload} />
      ) : !values ? <ActivityIndicator color={colors.primary} /> : (
        <View>
          {interestCategories.map(category => {
            const checked = values.includes(category);
            return (
              <Pressable key={category} accessibilityRole="checkbox" accessibilityState={{ checked, disabled: !!saving }}
                disabled={!!saving} onPress={() => void toggle(category)} style={styles.row}>
                <AppText>{category}</AppText>
                {saving === category ? <ActivityIndicator color={colors.primary} /> :
                  <Ionicons name={checked ? "checkbox" : "square-outline"} size={24} color={checked ? colors.primary : colors.secondary} />}
              </Pressable>
            );
          })}
        </View>
      )}
      {!!message && <AppText accessibilityLiveRegion="polite" tone="muted" variant="detail">{message}</AppText>}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row", minHeight: 56, alignItems: "center", justifyContent: "space-between",
    borderBottomWidth: 1, borderColor: colors.border,
  },
});
