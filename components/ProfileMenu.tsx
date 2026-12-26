import { useState } from "react";
import { Platform, Pressable, StyleSheet, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import Constants from "expo-constants";
import { router, type Href } from "expo-router";
import { HomeSheet } from "./DiscoveryControls";
import InterestPicker from "./InterestPicker";
import NotificationPreferences from "./NotificationPreferences";
import { AppText } from "./ui";
import { colors, space } from "./ui/theme";

type Panel = "Minat saya" | "Notifikasi" | "Perangkat saya" | "Tentang Activin";

export function MenuRow({ icon, label, onPress, disabled }: {
  icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void; disabled?: boolean;
}) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} disabled={disabled}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.background }]}>
      <Ionicons name={icon} size={22} color={colors.muted} />
      <AppText style={{ flex: 1 }}>{label}</AppText>
      <Ionicons name="chevron-forward" size={17} color={colors.secondary} />
    </Pressable>
  );
}

export function DevelopmentMenu() {
  return (
    <View style={styles.group}>
      <AppText variant="label" tone="muted">Pengembangan</AppText>
      <MenuRow icon="flask-outline" label="Lab Perangkat dan praktikum" onPress={() => router.push("/device-lab")} />
    </View>
  );
}

export default function ProfileMenu({ userId, access, retry, disabled }: {
  userId: string; access: string; retry: () => void; disabled: boolean;
}) {
  const [panel, setPanel] = useState<Panel | null>(null);
  const close = () => setPanel(null);
  const mobile = Platform.OS === "android" || Platform.OS === "ios";
  return (
    <>
      <View style={{ marginTop: space.xxl }}>
        <AppText variant="label" tone="muted">Pengaturan</AppText>
        <MenuRow icon="heart-outline" label="Minat saya" onPress={() => setPanel("Minat saya")} />
        {mobile && <>
          <MenuRow icon="notifications-outline" label="Notifikasi" onPress={() => setPanel("Notifikasi")} />
          <MenuRow icon="phone-portrait-outline" label="Perangkat saya" onPress={() => setPanel("Perangkat saya")} />
        </>}
      </View>
      {access === "admin" ? (
        <View style={styles.group}>
          <AppText variant="label" tone="muted">Administrator</AppText>
          <MenuRow icon="shield-checkmark-outline" label="Panel Admin" disabled={disabled}
            onPress={() => router.push("/admin" as Href)} />
        </View>
      ) : access === "error" ? (
        <MenuRow icon="refresh-outline" label="Peran akun gagal dimuat. Coba lagi" onPress={retry} />
      ) : null}
      <DevelopmentMenu />
      <MenuRow icon="information-circle-outline" label="Tentang Activin" onPress={() => setPanel("Tentang Activin")} />
      {panel === "Minat saya" && <HomeSheet title={panel} onClose={close}>
        <InterestPicker userId={userId} />
      </HomeSheet>}
      {mobile && <NotificationPreferences userId={userId} onClose={close}
        panel={panel === "Notifikasi" || panel === "Perangkat saya" ? panel : null} />}
      {panel === "Tentang Activin" && <HomeSheet title={panel} onClose={close}>
        <AppText>Temukan kegiatan di sekitarmu, bergabung dengan komunitas, atau buat kegiatan sendiri.</AppText>
        {!!Constants.expoConfig?.version && <AppText variant="detail" tone="muted">Versi {Constants.expoConfig.version}</AppText>}
      </HomeSheet>}
    </>
  );
}

const styles = StyleSheet.create({
  group: { marginTop: space.sm, paddingTop: space.lg, borderTopWidth: 1, borderColor: colors.border },
  row: { minHeight: 56, paddingVertical: space.sm, flexDirection: "row", alignItems: "center", gap: space.md },
});
