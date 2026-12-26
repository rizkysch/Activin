import { useCallback, useRef, useState } from "react";
import { ActivityIndicator, AppState, Clipboard, Platform, StyleSheet, Text, View } from "react-native";
import { AppText, Button } from "./ui";
import { colors, radius, space } from "./ui/theme";
import { useFocusEffect } from "expo-router";
import { getFirebaseDeviceToken, registerForExpoPushToken } from "../lib/pushNotifications";

type Kind = "Firebase (FCM)" | "Expo";
const kinds: Kind[] = Platform.OS === "android" ? ["Firebase (FCM)", "Expo"] : ["Expo"];

export default function DeviceTokenCard({ disabled, enabled }: { disabled: boolean; enabled: boolean }) {
  const [token, setToken] = useState<{ kind: Kind; value: string }>();
  const [visible, setVisible] = useState(false);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const request = useRef(0);

  useFocusEffect(useCallback(() => {
    function clear() {
      request.current++;
      setToken(undefined);
      setLoading(false);
      setVisible(false);
      setMessage("");
    }
    const listener = AppState.addEventListener("change", state => {
      if (state === "background") clear();
    });
    return () => { listener.remove(); clear(); };
  }, [enabled]));

  async function load(kind: Kind) {
    const id = ++request.current;
    setLoading(true);
    setVisible(false);
    setToken(undefined);
    setMessage("");
    try {
      const value = await (kind === "Expo" ? registerForExpoPushToken() : getFirebaseDeviceToken());
      if (id === request.current) setToken({ kind, value });
    } catch (error) {
      if (id === request.current) setMessage(error instanceof Error ? error.message : "Token gagal diperoleh.");
    } finally {
      if (id === request.current) setLoading(false);
    }
  }

  function copy() {
    if (!token) return;
    try {
      Clipboard.setString(token.value);
      setVisible(false);
      setMessage(token.kind === "Expo"
        ? "Token disalin. Tempel di Panel Admin → Expo Push."
        : "Token disalin. Tempel di Panel Admin → Pengumuman komunitas → Satu perangkat.");
    } catch {
      setMessage("Tampilkan token lalu tekan lama untuk menyalinnya.");
    }
  }

  return (
    <View style={styles.section}>
      <AppText variant="label">Token perangkat</AppText>
      <AppText variant="detail" tone="muted">{enabled
        ? "Jika token berubah, sinkronkan ulang perangkat sebelum mengirim dari Panel Admin."
        : "Untuk menerima pesan admin, aktifkan Notifikasi komunitas di Profil → Notifikasi. Mengambil token saja tidak mengaktifkannya."}</AppText>
      <View style={styles.row}>
        {kinds.map(kind => (
          <View key={kind} style={{ flexGrow: 1 }}>
            <Button variant="secondary" disabled={disabled || loading} label={`Ambil ${kind}`} onPress={() => void load(kind)} />
          </View>
        ))}
      </View>
      {loading && <ActivityIndicator color={colors.primary} />}
      {token && <>
        <AppText variant="detail" tone="muted">Token {token.kind} · Bagikan hanya kepada admin tepercaya.</AppText>
        <Text selectable={visible} style={styles.token}>{visible ? token.value : "••••••••" + token.value.slice(-6)}</Text>
        <View style={styles.row}>
          <Button variant="secondary" label={visible ? "Sembunyikan" : "Tampilkan"} onPress={() => setVisible(!visible)} />
          <Button label="Salin token" onPress={copy} />
        </View>
      </>}
      {!!message && <AppText accessibilityLiveRegion="polite" variant="detail" tone="muted">{message}</AppText>}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { borderTopWidth: 1, borderColor: colors.border, paddingTop: space.lg, gap: space.md },
  row: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  token: { fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace", fontSize: 13, color: colors.text,
    backgroundColor: colors.background, padding: space.md, borderRadius: radius.small },
});
