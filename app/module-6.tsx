import { useEffect, useState } from "react";
import { ActivityIndicator, Alert, Pressable, ScrollView, Text, View } from "react-native";
import * as Notifications from "expo-notifications";
import { fetchActivities } from "../data/activity";
import type { Activity } from "../types/activity";
import { cancelLocalDemoNotification, scheduleLocalDemoNotification, sendLocalDemoNotification } from "../lib/deviceAccess";
import { registerForExpoPushToken, sendExpoPushTest } from "../lib/pushNotifications";

const palette = { ink: "#142443", blue: "#2f80ed", muted: "#68758a", border: "#e5eaf2", bg: "#f4f7fb" };

export default function Module6Screen() {
  const [activities, setActivities] = useState<Activity[]>([]);
  const [activityId, setActivityId] = useState<number | null>(null);
  const [scheduledId, setScheduledId] = useState<string | null>(null);
  const [pushToken, setPushToken] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("Memuat aktivitas Activin...");
  const [received, setReceived] = useState("Belum ada notifikasi diterima saat halaman ini terbuka.");

  useEffect(() => {
    let active = true;
    void fetchActivities().then((items) => {
      if (!active) return;
      setActivities(items);
      setActivityId(items[0]?.id ?? null);
      setStatus(items.length ? "Pilih aktivitas lalu coba notifikasi." : "Belum ada aktivitas tersedia.");
    }).catch((error: unknown) => {
      if (active) setStatus(error instanceof Error ? error.message : "Aktivitas gagal dimuat.");
    });
    const subscription = Notifications.addNotificationReceivedListener((notification) => {
      setReceived(`${notification.request.content.title ?? "Notifikasi Activin"} · ${JSON.stringify(notification.request.content.data)}`);
    });
    return () => { active = false; subscription.remove(); };
  }, []);

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    try { await action(); }
    catch (error) {
      const message = error instanceof Error ? error.message : "Aksi notifikasi gagal.";
      setStatus(message);
      Alert.alert("Notifikasi", message);
    } finally { setBusy(false); }
  };

  const scheduleReminder = () => run(async () => {
    if (scheduledId) await cancelLocalDemoNotification(scheduledId);
    const id = await scheduleLocalDemoNotification(10);
    setScheduledId(id);
    setStatus("Pengingat aktivitas dijadwalkan untuk 10 detik lagi.");
  });

  const cancelReminder = () => run(async () => {
    if (!scheduledId) return;
    await cancelLocalDemoNotification(scheduledId);
    setScheduledId(null);
    setStatus("Pengingat demo dibatalkan.");
  });

  const register = () => run(async () => {
    const token = await registerForExpoPushToken();
    setPushToken(token);
    setStatus("Perangkat siap menerima push Activin.");
  });

  const sendPush = () => run(async () => {
    if (!pushToken) throw new Error("Registrasikan perangkat terlebih dahulu.");
    if (!activityId) throw new Error("Belum ada aktivitas untuk tujuan notifikasi.");
    setStatus(await sendExpoPushTest(pushToken, activityId));
  });

  const button = (label: string, onPress: () => void, disabled = false) => (
    <Pressable accessibilityRole="button" disabled={busy || disabled} onPress={onPress} style={{ backgroundColor: busy || disabled ? "#aab6c7" : palette.blue, borderRadius: 12, marginTop: 10, padding: 13 }}>
      <Text style={{ color: "white", fontWeight: "700", textAlign: "center" }}>{label}</Text>
    </Pressable>
  );

  const card = (title: string, subtitle: string, content: React.ReactNode) => (
    <View style={{ backgroundColor: "white", borderColor: palette.border, borderRadius: 16, borderWidth: 1, marginTop: 14, padding: 16 }}>
      <Text style={{ color: palette.ink, fontSize: 17, fontWeight: "800" }}>{title}</Text>
      <Text style={{ color: palette.muted, lineHeight: 20, marginTop: 5 }}>{subtitle}</Text>
      {content}
    </View>
  );

  return (
    <ScrollView style={{ flex: 1, backgroundColor: palette.bg }} contentContainerStyle={{ alignSelf: "center", maxWidth: 680, padding: 18, paddingBottom: 120, width: "100%" }}>
      <Text style={{ color: palette.ink, fontSize: 25, fontWeight: "800" }}>Activin · Notifikasi Aktivitas</Text>
      <Text style={{ color: palette.muted, lineHeight: 21, marginTop: 5 }}>Pengingat kegiatan, kabar aktivitas, dan pintasan menuju detail acara.</Text>

      {card("Aktivitas pilihan", "Push test akan membuka detail aktivitas ini saat notifikasi ditekan.", <>
        {activities.length ? activities.slice(0, 5).map((item) => (
          <Pressable key={item.id} onPress={() => { setActivityId(item.id); setStatus(`Tujuan dipilih: ${item.title}`); }} style={{ borderColor: item.id === activityId ? palette.blue : palette.border, borderRadius: 10, borderWidth: 1, marginTop: 8, padding: 10 }}>
            <Text style={{ color: palette.ink, fontWeight: "700" }}>{item.title}</Text>
            <Text style={{ color: palette.muted, fontSize: 12, marginTop: 2 }}>{item.location} · {item.date}</Text>
          </Pressable>
        )) : <Text style={{ color: palette.muted, marginTop: 10 }}>Daftar aktivitas kosong.</Text>}
      </>)}

      {card("Pengingat di perangkat", "Coba notifikasi lokal sekarang atau jadwalkan pengingat singkat.", <>
        {button("Kirim pengingat sekarang", () => void run(async () => { await sendLocalDemoNotification(); setStatus("Pengingat aktivitas lokal dikirim."); }))}
        {button("Jadwalkan 10 detik lagi", () => void scheduleReminder())}
        {button("Batalkan pengingat demo", () => void cancelReminder(), !scheduledId)}
        {scheduledId ? <Text selectable style={{ color: palette.muted, fontSize: 12, marginTop: 8 }}>ID jadwal: {scheduledId}</Text> : null}
      </>)}

      {card("Kabar aktivitas di HP", "Registrasikan HP lalu kirim push yang menuju aktivitas pilihan.", <>
        {button("Izinkan notifikasi dan registrasikan HP", () => void register())}
        {pushToken ? <Text selectable style={{ backgroundColor: palette.bg, borderRadius: 8, color: palette.ink, fontSize: 11, marginTop: 10, padding: 10 }}>{pushToken}</Text> : null}
        {button("Kirim push aktivitas pilihan", () => void sendPush(), !pushToken || !activityId)}
      </>)}

      {busy ? <ActivityIndicator color={palette.blue} style={{ marginTop: 14 }} /> : null}
      <Text accessibilityLiveRegion="polite" style={{ color: palette.ink, lineHeight: 21, marginTop: 16 }}>Status: {status}</Text>
      <Text accessibilityLiveRegion="polite" style={{ color: palette.muted, lineHeight: 20, marginTop: 8 }}>Penerimaan foreground: {received}</Text>
      <Text style={{ color: palette.muted, fontSize: 12, lineHeight: 18, marginTop: 12 }}>Token hanya untuk pengujian privat. Ketuk push saat aplikasi di background atau tertutup untuk menguji routing payload ke detail aktivitas.</Text>
    </ScrollView>
  );
}
