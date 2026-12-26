import { useCallback, useState } from "react";
import { ActivityIndicator, Platform, StyleSheet, Switch, View } from "react-native";
import { useFocusEffect } from "expo-router";
import * as Notifications from "expo-notifications";
import { HomeSheet } from "./DiscoveryControls";
import { AppText, Button } from "./ui";
import { colors, layout, space } from "./ui/theme";
import DeviceTokenCard from "./DeviceTokenCard";
import {
  communityEnabled, joinConfirmationEnabled, registerForExpoPushToken,
  enableCommunityPush, submitPushTest, checkTestReceipt,
  setJoinConfirmation, unregisterDevice,
} from "../lib/pushNotifications";

export default function NotificationPreferences({ userId, panel, onClose }: {
  userId: string; panel: "Notifikasi" | "Perangkat saya" | null; onClose: () => void;
}) {
  const [community, setCommunity] = useState(false);
  const [confirmation, setConfirmation] = useState(true);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [reload, setReload] = useState(0);
  const [ticket, setTicket] = useState("");
  const [testing, setTesting] = useState(false);
  const [testNotice, setTestNotice] = useState("");
  const supported = Platform.OS === "android" || Platform.OS === "ios";

  useFocusEffect(useCallback(() => {
    if (!supported) return;
    let active = true;
    setBusy(true);
    setError("");
    void Promise.all([communityEnabled(userId), joinConfirmationEnabled(userId), Notifications.getPermissionsAsync()])
      .then(([enabled, local, permission]) => {
        if (!active) return;
        setCommunity(enabled);
        setConfirmation(local);
        setNotice(permission.granted ? "" : "Izin notifikasi perangkat belum aktif.");
      })
      .catch(() => { if (active) setError("Pengaturan gagal dimuat. Periksa koneksi dan migrasi Tahap E."); })
      .finally(() => { if (active) setBusy(false); });
    return () => { active = false; };
  }, [userId, supported, reload]));

  async function update(type: "community" | "join", enabled: boolean) {
    if (busy) return;
    setBusy(true);
    setNotice("");
    try {
      if (type === "community") {
        if (enabled) setNotice(await enableCommunityPush(userId));
        else {
          await unregisterDevice();
          setNotice("Notifikasi komunitas dinonaktifkan.");
        }
        setCommunity(enabled);
        return;
      } else {
        if (enabled && !(await Notifications.requestPermissionsAsync()).granted) {
          throw new Error("Aktifkan izin notifikasi di pengaturan perangkat.");
        }
        await setJoinConfirmation(userId, enabled);
        setConfirmation(enabled);
      }
      setNotice("Pilihan tersimpan di perangkat ini.");
    } catch (reason) {
      setNotice(reason instanceof Error ? reason.message : "Pilihan gagal disimpan.");
    } finally {
      setBusy(false);
    }
  }

  async function testPush(check: boolean) {
    if (testing) return;
    setTesting(true);
    setTestNotice("");
    try {
      if (check) {
        setTestNotice(await checkTestReceipt(ticket));
      } else {
        setTicket("");
        const token = await registerForExpoPushToken();
        setTicket(await submitPushTest(token));
        setNotice("");
        setTestNotice("Expo menerima permintaan. Periksa notifikasi HP atau cek status pengiriman.");
      }
    } catch (reason) {
      setTestNotice(reason instanceof Error ? reason.message : "Uji push gagal. Periksa koneksi.");
    } finally {
      setTesting(false);
    }
  }

  if (!supported || !panel) return null;
  const device = panel === "Perangkat saya";
  return (
    <HomeSheet title={panel} onClose={onClose}>
      {error ? <>
        <AppText variant="detail" tone="dangerText">{error}</AppText>
        <Button label="Coba lagi" variant="secondary" onPress={() => setReload(n => n + 1)} />
      </> : device ? <>
        <AppText variant="label">{Platform.OS === "android" ? "Android" : "iOS"}</AppText>
        {!busy && <AppText variant="detail" tone="muted">
          {community ? "Perangkat terdaftar untuk notifikasi komunitas." : "Notifikasi komunitas nonaktif di perangkat ini."}
        </AppText>}
        {community && <Button label="Sinkronkan ulang perangkat" variant="secondary"
          disabled={busy || testing} onPress={() => void update("community", true)} />}
      </> : <>
        <View style={styles.row}>
          <AppText variant="label" style={{ flex: 1 }}>Notifikasi komunitas</AppText>
          <Switch accessibilityLabel="Notifikasi komunitas" disabled={busy || testing} value={community}
            trackColor={{ true: colors.primary }} onValueChange={value => void update("community", value)} />
        </View>
        <AppText variant="detail" tone="muted">Terima pengumuman admin dan aktivitas sesuai minat. Aktifkan kembali setelah keluar akun.</AppText>
        <View style={[styles.row, styles.section]}>
          <AppText variant="label" style={{ flex: 1 }}>Konfirmasi setelah bergabung</AppText>
          <Switch accessibilityLabel="Konfirmasi setelah bergabung" disabled={busy || testing} value={confirmation}
            trackColor={{ true: colors.primary }} onValueChange={value => void update("join", value)} />
        </View>
        <AppText variant="detail" tone="muted">Tampilkan notifikasi di HP ini saat Anda berhasil bergabung.</AppText>
      </>}
      {busy ? <ActivityIndicator color={colors.primary} /> : !error && !!notice &&
        <AppText accessibilityLiveRegion="polite" variant="detail" tone="muted">{notice}</AppText>}
      {device && <>
        <DeviceTokenCard disabled={busy || testing} enabled={community && !error} />
        <View style={styles.section}>
          <AppText variant="label">Uji notifikasi jarak jauh</AppText>
          <AppText variant="detail" tone="muted">Kirim satu pesan melalui Expo ke HP ini tanpa mengubah langganan komunitas.</AppText>
          <Button label="Kirim push uji ke HP ini" loading={testing} disabled={busy} onPress={() => void testPush(false)} />
          {!!testNotice && <AppText accessibilityLiveRegion="polite" variant="detail" tone="muted">{testNotice}</AppText>}
          {!!ticket && <Button variant="secondary" label="Cek status pengiriman" disabled={testing} onPress={() => void testPush(true)} />}
        </View>
      </>}
    </HomeSheet>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: space.sm, minHeight: layout.controlHeight },
  section: { borderTopWidth: 1, borderColor: colors.border, paddingTop: space.lg, gap: space.md },
});
