import { useEffect, useState } from "react";
import { Alert, Pressable, ScrollView, Text, View } from "react-native";
import * as Notifications from "expo-notifications";

const blue = "#2f80ed";

export default function NotificationRoutingScreen() {
  const [received, setReceived] = useState("Belum ada notifikasi diterima saat layar ini terbuka.");

  useEffect(() => {
    const subscription = Notifications.addNotificationReceivedListener((notification) => {
      setReceived(`${notification.request.content.title ?? "Notifikasi"} diterima. Payload: ${JSON.stringify(notification.request.content.data)}`);
    });
    return () => subscription.remove();
  }, []);

  const sendRouteDemo = async () => {
    try {
      await Notifications.scheduleNotificationAsync({
        content: {
          title: "Buka detail aktivitas",
          body: "Ketuk notifikasi ini untuk menguji routing Activin.",
          data: { screen: "activity", activityId: 1 },
        },
        trigger: null,
      });
    } catch (error) {
      Alert.alert("Gagal membuat demo", error instanceof Error ? error.message : "Coba lagi.");
    }
  };

  return (
    <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: 120 }} style={{ flex: 1, backgroundColor: "#f4f7fb" }}>
      <View style={{ alignSelf: "center", backgroundColor: "white", borderColor: "#e5eaf2", borderRadius: 18, borderWidth: 1, maxWidth: 620, padding: 20, width: "100%" }}>
        <Text style={{ color: "#142443", fontSize: 22, fontWeight: "800" }}>Receiver & Routing</Text>
        <Text style={{ color: "#68758a", lineHeight: 21, marginTop: 8 }}>
          Listener di layar ini memperlihatkan notifikasi yang diterima saat aplikasi aktif. Root layout menangani saat notifikasi ditekan, termasuk cold start.
        </Text>
        <Pressable accessibilityRole="button" onPress={() => void sendRouteDemo()} style={{ backgroundColor: blue, borderRadius: 12, marginTop: 16, padding: 14 }}>
          <Text style={{ color: "white", fontWeight: "700", textAlign: "center" }}>Kirim demo payload aktivitas</Text>
        </Pressable>
        <Text accessibilityLiveRegion="polite" style={{ color: "#142443", lineHeight: 21, marginTop: 16 }}>{received}</Text>
        <Text style={{ color: "#68758a", fontSize: 12, lineHeight: 18, marginTop: 14 }}>
          Contoh remote payload: {`{ "screen": "activity", "activityId": 1 }`}. Payload tanpa screen yang dikenali atau ID aktivitas valid tidak memicu navigasi.
        </Text>
      </View>
    </ScrollView>
  );
}
