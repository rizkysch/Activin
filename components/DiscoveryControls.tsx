import { useState, type ReactNode } from "react";
import { Keyboard, Modal, Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Ionicons from "@expo/vector-icons/Ionicons";
import { AppText, Button } from "./ui";
import { colors, layout, radius, space, useTypography } from "./ui/theme";
import type { Weather } from "../types/weather";

export function HomeSheet({ title, onClose, children }: {
  title: string; onClose: () => void; children: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  return (
    <Modal transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <Pressable accessible={false} style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={[styles.sheet, { paddingBottom: insets.bottom + space.lg }]}>
          <View style={styles.row}>
            <AppText accessibilityRole="header" variant="section" style={{ flex: 1 }}>{title}</AppText>
            <Pressable accessibilityRole="button" accessibilityLabel="Tutup" style={styles.icon} onPress={onClose}>
              <Ionicons name="close" size={24} color={colors.text} />
            </Pressable>
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: space.md }}>
            {children}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

export function WeatherSummary({ weather, error, onPress }: {
  weather: Weather | null; error: string | null; onPress: () => void;
}) {
  const code = weather?.weatherCode;
  const icon = code === 0 ? "sunny-outline" : code && code >= 95 ? "thunderstorm-outline" :
    code && code >= 51 ? "rainy-outline" : "cloud-outline";
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="Detail cuaca Malang"
      accessibilityValue={{ text: weather ? `${weather.description}, ${weather.temperature} derajat` : "Cuaca Malang" }}
      onPress={onPress} style={styles.row}>
      <Ionicons name={error ? "alert-circle-outline" : icon} size={18} color={error ? colors.danger : colors.muted} />
      <AppText variant="detail" tone="muted">Malang {weather ? `· ${weather.temperature}°` : error ? "· —" : "…"}</AppText>
    </Pressable>
  );
}

type Filter = { label: string; hint: string; active: boolean; press: () => void; disabled?: boolean };

export function DiscoveryControls({ search, setSearch, category, setCategory, categories, filters,
  locationError, total }: {
  search: string; setSearch: (value: string) => void; category: string; setCategory: (value: string) => void;
  categories: string[]; filters: Filter[]; locationError: string; total: number;
}) {
  const type = useTypography();
  const [open, setOpen] = useState(false);
  const active = filters.filter(filter => filter.active);
  return (
    <View style={styles.controls}>
      <View style={styles.row}>
        <View style={styles.search}>
          <Ionicons name="search-outline" color={colors.muted} size={20} />
          <TextInput accessibilityLabel="Cari aktivitas" placeholder="Cari aktivitas atau tempat"
            placeholderTextColor={colors.secondary} value={search} onChangeText={setSearch}
            returnKeyType="search" underlineColorAndroid="transparent" style={[type.detail, styles.input]} />
          {!!search && <Pressable accessibilityRole="button" accessibilityLabel="Hapus pencarian"
            style={styles.icon} onPress={() => setSearch("")}>
            <Ionicons name="close-circle" size={20} color={colors.secondary} />
          </Pressable>}
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel={`Filter aktivitas, ${active.length} aktif`}
          onPress={() => { Keyboard.dismiss(); setOpen(true); }}
          style={[styles.icon, styles.filter, !!active.length && { backgroundColor: colors.primary }]}>
          <Ionicons name="options-outline" size={22} color={active.length ? colors.surface : colors.text} />
        </Pressable>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ gap: space.xl }} style={{ flexGrow: 0 }}>
        {categories.map(value => (
          <Pressable key={value} accessibilityRole="tab" accessibilityState={{ selected: category === value }}
            onPress={() => setCategory(value)} style={[styles.tab, category === value && { borderColor: colors.primary }]}>
            <AppText variant="label" tone={category === value ? "primary" : "muted"}>{value === "All" ? "Semua" : value}</AppText>
          </Pressable>
        ))}
      </ScrollView>
      {!!active.length && <Pressable accessibilityRole="button" onPress={() => setOpen(true)} style={styles.row}>
        <AppText variant="detail" tone="pressed" style={{ flex: 1 }}>{active.map(f => f.label).join(" · ")}</AppText>
        <AppText variant="detail" tone="pressed">Ubah</AppText>
      </Pressable>}
      {!!locationError && !open && <AppText variant="detail" tone="dangerText" accessibilityLiveRegion="polite">{locationError}</AppText>}
      {open && <HomeSheet title="Filter aktivitas" onClose={() => setOpen(false)}>
        {filters.map(filter => (
          <Pressable key={filter.hint} accessibilityRole="checkbox" accessibilityState={{ checked: filter.active, disabled: !!filter.disabled }}
            disabled={filter.disabled} onPress={filter.press} style={styles.row}>
            <View style={{ flex: 1 }}>
              <AppText variant="label">{filter.label}</AppText>
              <AppText variant="detail" tone="muted">{filter.hint}</AppText>
            </View>
            <Ionicons name={filter.active ? "checkbox" : "square-outline"} size={24}
              color={filter.active ? colors.primary : colors.secondary} />
          </Pressable>
        ))}
        {!!locationError && <AppText variant="detail" tone="dangerText" accessibilityLiveRegion="polite">{locationError}</AppText>}
        <Button label={`Lihat ${total} aktivitas`} onPress={() => setOpen(false)} />
      </HomeSheet>}
    </View>
  );
}

const styles = StyleSheet.create({
  controls: { paddingTop: space.sm, paddingHorizontal: space.lg, borderBottomWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  row: { flexDirection: "row", alignItems: "center", gap: space.sm, minHeight: layout.controlHeight },
  icon: { width: layout.controlHeight, minHeight: layout.controlHeight, alignItems: "center", justifyContent: "center" },
  filter: { borderRadius: radius.control, borderColor: colors.border, borderWidth: 1 },
  search: { flex: 1, flexDirection: "row", alignItems: "center", paddingLeft: space.md, gap: space.sm,
    borderRadius: radius.control, backgroundColor: colors.background, borderColor: colors.border, borderWidth: 1 },
  input: { flex: 1, minWidth: 0, minHeight: 46, color: colors.text, paddingVertical: space.sm },
  tab: { justifyContent: "center", minHeight: layout.controlHeight, borderBottomWidth: 2, borderColor: "transparent" },
  overlay: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(15,23,42,0.4)" },
  sheet: { maxHeight: "88%", width: "100%", maxWidth: layout.contentWidth, alignSelf: "center",
    backgroundColor: colors.surface, borderTopLeftRadius: space.xxl, borderTopRightRadius: space.xxl,
    paddingHorizontal: space.xl, paddingTop: space.sm, gap: space.md },
});
