import { useState } from "react";
import { ActivityIndicator, Alert, Pressable, ScrollView, Text, View } from "react-native";
import { registerForExpoPushToken, sendExpoPushTest } from "../lib/pushNotifications";

const colors = { ink: "#142443", blue: "#2f80ed", muted: "#68758a", border: "#e5eaf2", bg: "#f4f7fb" };

export default function PushRegistrationScreen() {
  const [token, setToken] = useState<string | null>(null);
  const [busy, setBusy] = useState<"register" | "send" | null>(null);
  const [message, setMessage] = useState("Registrasi push harus dijalankan dari HP fisik.");

  const register = async () => {
    setBusy("register");
    setMessage("");
    try {
      const nextToken = await registerForExpoPushToken();
      setToken(nextToken);
      setMessage("Token diperoleh. Simpan secara privat dan jangan unggah ke publik.");
    } catch (error) {
      const detail = error instanceof Error ? error.message : "Registrasi gagal.";
      setMessage(detail);
      Alert.alert("Registrasi push gagal", detail);
    } finally {
      setBusy(null);
    }
  };

  const sendTest = async () => {
    if (!token) return;
    setBusy("send");
    setMessage("");
    try {
      setMessage(await sendExpoPushTest(token));
    } catch (error) {
      const detail = error instanceof Error ? error.message : "Pengiriman gagal.";
      setMessage(detail);
      Alert.alert("Push test gagal", detail);
    } finally {
      setBusy(null);
    }
  };

  const button = (label: string, onPress: () => void, disabled = false) => (
    <Pressable accessibilityRole="button" disabled={disabled || busy !== null} onPress={onPress} style={({ pressed }) => ({ backgroundColor: disabled ? "#aab6c7" : colors.blue, borderRadius: 12, marginTop: 10, opacity: pressed ? 0.82 : 1, padding: 14 })}>
      <Text style={{ color: "white", fontWeight: "700", textAlign: "center" }}>{label}</Text>
    </Pressable>
  );

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={{ padding: 18, paddingBottom: 120 }}>
      <View style={{ alignSelf: "center", backgroundColor: "white", borderColor: colors.border, borderRadius: 18, borderWidth: 1, maxWidth: 620, padding: 20, width: "100%" }}>
        <Text style={{ color: colors.ink, fontSize: 22, fontWeight: "800" }}>Registrasi Push</Text>
        <Text style={{ color: colors.muted, lineHeight: 21, marginTop: 8 }}>
          Minta izin, pastikan perangkat fisik, lalu ambil Expo Push Token untuk perangkat ini.
        </Text>
        {button("Minta izin dan dapatkan token", () => void register())}
        {busy ? <ActivityIndicator color={colors.blue} style={{ marginTop: 14 }} /> : null}
        {token ? <>
          <Text style={{ color: colors.ink, fontSize: 13, fontWeight: "700", marginTop: 18 }}>Expo Push Token (tekan lama untuk menyalin)</Text>
          <Text selectable style={{ backgroundColor: "#f4f7fb", borderRadius: 10, color: colors.ink, fontSize: 12, marginTop: 7, padding: 12 }}>{token}</Text>
          {button("Kirim remote push test", () => void sendTest())}
        </> : null}
        <Text accessibilityLiveRegion="polite" style={{ color: colors.ink, lineHeight: 21, marginTop: 16 }}>{message}</Text>
        <Text style={{ color: colors.muted, fontSize: 12, lineHeight: 18, marginTop: 14 }}>
          Token ini ditampilkan hanya untuk demo. Jangan menaruhnya di source control, screenshot publik, atau pesan publik. Push remote perlu development build dan konfigurasi kredensial FCM/APNs.
        </Text>
      </View>
    </ScrollView>
  );
}
