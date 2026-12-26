import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, Share, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import * as Contacts from "expo-contacts";
import * as Notifications from "expo-notifications";
import { router, type Href } from "expo-router";
import { getCurrentCoordinates, scheduleTestNotification } from "../lib/deviceAccess";

type ContactRow = { fullName?: string | null; phones?: Array<{ number?: string | null }> | null };
type Feedback = { tone: "success" | "error" | "info"; message: string } | null;

const palette = { ink: "#142443", blue: "#2f80ed", muted: "#68758a", border: "#e5eaf2", bg: "#f4f7fb" };

export default function DeviceLabScreen() {
  const [busy, setBusy] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<Feedback>(null);
  const [locationText, setLocationText] = useState("");
  const [contacts, setContacts] = useState<ContactRow[]>([]);
  const [notificationReceivedAt, setNotificationReceivedAt] = useState<Date | null>(null);

  useEffect(() => {
    const subscription = Notifications.addNotificationReceivedListener((notification) => {
      if (notification.request.content.data?.source === "device-lab-test") {
        setNotificationReceivedAt(new Date());
      }
    });
    return () => subscription.remove();
  }, []);

  const run = async (key: string, action: () => Promise<string>) => {
    setBusy(key);
    setFeedback(null);
    try {
      setFeedback({ tone: "success", message: await action() });
    } catch (error) {
      setFeedback({ tone: "error", message: error instanceof Error ? error.message : "Fitur tidak dapat dijalankan." });
    } finally {
      setBusy(null);
    }
  };

  const useLocation = () => run("location", async () => {
    const point = await getCurrentCoordinates();
    const text = `${point.latitude.toFixed(6)}, ${point.longitude.toFixed(6)}${point.accuracy ? ` · akurasi ±${Math.round(point.accuracy)} m` : ""}`;
    setLocationText(text);
    return `Lokasi perangkat berhasil dibaca: ${text}`;
  });

  const notify = () => {
    setNotificationReceivedAt(null);
    return run("notification", async () => {
      await scheduleTestNotification();
      return "Notifikasi uji dikirim. Periksa banner atau pusat notifikasi perangkat.";
    });
  };

  const loadContacts = () => run("contacts", async () => {
    const permission = await Contacts.requestPermissionsAsync();
    if (!permission.granted) throw new Error("Izin kontak belum diberikan.");
    const result = await Contacts.Contact.getAllDetails([Contacts.ContactField.FULL_NAME, Contacts.ContactField.PHONES], { limit: 20, sortOrder: Contacts.ContactsSortOrder.GivenName });
    setContacts(result as ContactRow[]);
    return `${result.length} kontak dimuat untuk sesi undangan ini. Data tidak dikirim ke server Activin.`;
  });

  const invite = async (contact: ContactRow) => {
    const name = contact.fullName || "teman";
    await Share.share({ message: `Hai ${name}, yuk temukan kegiatan seru bersama di Activin!` }, { dialogTitle: `Undang ${name}` });
  };

  const button = (key: string, title: string, subtitle: string, icon: keyof typeof Ionicons.glyphMap, onPress: () => void) => (
    <Pressable accessibilityRole="button" disabled={busy !== null} onPress={onPress} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", padding: 14, marginTop: 9, borderRadius: 14, borderWidth: 1, borderColor: pressed ? palette.blue : palette.border, backgroundColor: "white", opacity: busy && busy !== key ? 0.55 : 1 })}>
      <View style={{ width: 42, height: 42, borderRadius: 13, alignItems: "center", justifyContent: "center", backgroundColor: "#eff6ff" }}><Ionicons name={icon} size={21} color={palette.blue} /></View>
      <View style={{ flex: 1, marginLeft: 12 }}><Text style={{ color: palette.ink, fontWeight: "700" }}>{title}</Text><Text style={{ marginTop: 3, color: palette.muted, fontSize: 12 }}>{subtitle}</Text></View>
      {busy === key ? <ActivityIndicator color={palette.blue} /> : <Ionicons name="chevron-forward" size={18} color={palette.muted} />}
    </Pressable>
  );

  return (
    <ScrollView style={{ flex: 1, backgroundColor: palette.bg }} contentContainerStyle={{ padding: 18, paddingBottom: 130, maxWidth: 760, width: "100%", alignSelf: "center" }}>
      <View style={{ backgroundColor: palette.ink, borderRadius: 20, padding: 20, marginBottom: 16 }}>
        <Text style={{ color: "#8fc5ff", fontSize: 12, fontWeight: "800", letterSpacing: 1.1 }}>ACTIVIN · DEVICE ACCESS</Text>
        <Text style={{ color: "white", fontSize: 23, fontWeight: "800", marginTop: 6 }}>Lab Perangkat</Text>
        <Text style={{ color: "#c1cde0", lineHeight: 20, marginTop: 7 }}>Coba integrasi perangkat satu per satu. Izin hanya diminta saat kamu memilih fitur yang membutuhkannya.</Text>
      </View>

      {feedback ? <View accessibilityLiveRegion="polite" style={{ padding: 13, borderRadius: 12, marginBottom: 14, backgroundColor: feedback.tone === "error" ? "#fef2f2" : feedback.tone === "success" ? "#ecfdf5" : "#eff6ff", borderWidth: 1, borderColor: feedback.tone === "error" ? "#fecaca" : feedback.tone === "success" ? "#bbf7d0" : "#bfdbfe" }}><Text style={{ color: feedback.tone === "error" ? "#b91c1c" : feedback.tone === "success" ? "#047857" : "#1d4ed8", lineHeight: 20 }}>{feedback.message}</Text></View> : null}

      <Text style={sectionTitle}>Praktikum</Text>
      {button("notes", "Catatan", "Kelola catatan praktikum", "create-outline", () => router.push("/notes"))}
      {button("haptics", "Getaran", "Uji respons sentuhan", "phone-portrait-outline", () => router.push("/haptics"))}
      {button("battery", "Baterai", "Lihat status daya perangkat", "battery-half-outline", () => router.push("/battery"))}
      {button("demo", "Demo Modul 5", "Kontak, berbagi dan notifikasi", "flask-outline", () => router.push("/demo"))}
      <Text style={sectionTitle}>Lokasi & aktivitas</Text>
      {button("location", "Baca lokasi saat ini", "Izin lokasi foreground · akurasi perangkat", "navigate-outline", () => void useLocation())}
      {locationText ? <Text style={{ marginTop: 8, color: palette.ink, fontSize: 12 }}>📍 {locationText}</Text> : null}
      {button("notification", "Kirim notifikasi uji", "Kirim notifikasi lokal sekarang setelah izin diberikan", "notifications-outline", () => void notify())}
      {button("local-notifications", "Demo Modul 6: notifikasi lokal", "Kirim, jadwalkan, dan batalkan satu notifikasi demo", "notifications-circle-outline", () => router.push("/local-notifications" as Href))}
      {button("push-registration", "Demo Modul 6: registrasi push", "Minta izin, dapatkan token, dan kirim remote push test", "cloud-upload-outline", () => router.push("/push-registration" as Href))}
      {button("notification-routing", "Demo Modul 6: receiver & routing", "Lihat payload dan uji navigasi dari notifikasi", "git-branch-outline", () => router.push("/notification-routing" as Href))}
      {button("module-6", "Pusat notifikasi aktivitas", "Satu halaman demo bertema Activin", "notifications-outline", () => router.push("/module-6" as Href))}
      {notificationReceivedAt ? <Text accessibilityLiveRegion="polite" style={{ marginTop: 8, color: "#047857", fontSize: 12 }}>Notifikasi diterima aplikasi pada {notificationReceivedAt.toLocaleTimeString()}.</Text> : null}

      <Text style={sectionTitle}>Undang teman</Text>
      {button("contacts", "Pilih kontak untuk undangan", "Muat maksimal 20 nama dan nomor hanya setelah izin", "people-outline", () => void loadContacts())}
      {contacts.map((contact, index) => <Pressable key={`${contact.fullName}-${index}`} onPress={() => void invite(contact).catch((error) => setFeedback({ tone: "error", message: error instanceof Error ? error.message : "Gagal membuka undangan." }))} style={{ marginTop: 8, padding: 13, borderRadius: 12, backgroundColor: "white", borderWidth: 1, borderColor: palette.border }}><Text style={{ color: palette.ink, fontWeight: "700" }}>{contact.fullName || "Kontak tanpa nama"}</Text><Text style={{ marginTop: 3, color: palette.muted, fontSize: 12 }}>{contact.phones?.[0]?.number || "Ketuk untuk berbagi undangan"}</Text></Pressable>)}

      <Pressable onPress={() => router.back()} style={{ alignItems: "center", padding: 14, marginTop: 14, borderRadius: 12, backgroundColor: "#e8edf5" }}><Text style={{ color: palette.ink, fontWeight: "700" }}>Kembali</Text></Pressable>
    </ScrollView>
  );
}

const sectionTitle = { color: "#52647c", fontSize: 13, fontWeight: "800" as const, marginTop: 10, marginBottom: 2 };
