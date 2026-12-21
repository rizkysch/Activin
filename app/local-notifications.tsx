import { useEffect, useState } from "react";
import { Alert, Pressable, ScrollView, Text, View } from "react-native";
import * as Notifications from "expo-notifications";
import {
  cancelLocalDemoNotification,
  scheduleLocalDemoNotification,
  sendLocalDemoNotification,
} from "../lib/deviceAccess";

const colors = {
  ink: "#142443",
  blue: "#2f80ed",
  muted: "#68758a",
  border: "#e5eaf2",
  background: "#f4f7fb",
};

export default function LocalNotificationsScreen() {
  const [scheduledId, setScheduledId] = useState<string | null>(null);
  const [message, setMessage] = useState("Pilih aksi untuk mencoba notifikasi lokal.");

  useEffect(() => {
    const receivedListener = Notifications.addNotificationReceivedListener((notification) => {
      if (notification.request.content.data?.source === "local-notification-demo") {
        setMessage(`Diterima: ${notification.request.content.title ?? "Notifikasi Activin"}`);
      }
    });
    return () => receivedListener.remove();
  }, []);

  const run = async (action: () => Promise<void>) => {
    try {
      await action();
    } catch (error) {
      const detail = error instanceof Error ? error.message : "Coba lagi.";
      setMessage(`Gagal: ${detail}`);
      Alert.alert("Notifikasi tidak dapat dijalankan", detail);
    }
  };

  const sendNow = () => run(async () => {
    await sendLocalDemoNotification();
    setMessage("Notifikasi langsung dijadwalkan untuk tampil sekarang.");
  });

  const schedule = () => run(async () => {
    if (scheduledId) {
      await cancelLocalDemoNotification(scheduledId);
    }
    const id = await scheduleLocalDemoNotification(10);
    setScheduledId(id);
    setMessage("Notifikasi dijadwalkan 10 detik lagi.");
  });

  const cancel = () => run(async () => {
    if (!scheduledId) return;
    await cancelLocalDemoNotification(scheduledId);
    setScheduledId(null);
    setMessage("Jadwal notifikasi demo berhasil dibatalkan.");
  });

  const button = (label: string, onPress: () => void, disabled = false) => (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({
        backgroundColor: disabled ? "#aab6c7" : colors.blue,
        borderRadius: 12,
        marginTop: 10,
        opacity: pressed ? 0.82 : 1,
        padding: 14,
      })}
    >
      <Text style={{ color: "white", fontWeight: "700", textAlign: "center" }}>{label}</Text>
    </Pressable>
  );

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.background }} contentContainerStyle={{ padding: 18, paddingBottom: 120 }}>
      <View style={{ alignSelf: "center", backgroundColor: "white", borderColor: colors.border, borderRadius: 18, borderWidth: 1, maxWidth: 620, padding: 20, width: "100%" }}>
        <Text style={{ color: colors.ink, fontSize: 22, fontWeight: "800" }}>Notifikasi Lokal</Text>
        <Text style={{ color: colors.muted, lineHeight: 21, marginTop: 8 }}>
          Kirim notifikasi langsung atau jadwalkan notifikasi demo untuk 10 detik lagi.
        </Text>
        {button("Kirim sekarang", () => void sendNow())}
        {button("Jadwalkan 10 detik lagi", () => void schedule())}
        {button("Batalkan jadwal demo", () => void cancel(), !scheduledId)}
        <Text accessibilityLiveRegion="polite" style={{ color: colors.ink, lineHeight: 21, marginTop: 16 }}>{message}</Text>
        {scheduledId ? <Text selectable style={{ color: colors.muted, fontSize: 12, marginTop: 8 }}>notificationId: {scheduledId}</Text> : null}
      </View>
    </ScrollView>
  );
}
