import Constants from "expo-constants";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";

export async function registerForExpoPushToken(): Promise<string> {
  if (!Device.isDevice) {
    throw new Error("Push notification perlu diuji pada HP fisik, bukan simulator atau web.");
  }
  if (Platform.OS !== "android" && Platform.OS !== "ios") {
    throw new Error("Push notification hanya didukung pada Android dan iOS.");
  }

  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync("default", {
      name: "Notifikasi Activin",
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: "#2f80ed",
    });
  }

  const existing = await Notifications.getPermissionsAsync();
  const permission = existing.granted ? existing : await Notifications.requestPermissionsAsync();
  if (!permission.granted) {
    throw new Error(
      permission.canAskAgain
        ? "Izin notifikasi belum diberikan. Izinkan Activin lalu coba lagi."
        : "Izin notifikasi ditolak permanen. Aktifkan melalui pengaturan aplikasi di HP.",
    );
  }

  const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
  if (!projectId) {
    throw new Error("Project ID EAS belum ada. Jalankan eas init dan tambahkan projectId ke konfigurasi Expo.");
  }

  try {
    const token = await Notifications.getExpoPushTokenAsync({ projectId });
    return token.data;
  } catch (error) {
    const reason = error instanceof Error ? error.message : "Kesalahan tidak diketahui.";
    throw new Error(`Expo Push Token gagal diperoleh: ${reason}`);
  }
}

export async function sendExpoPushTest(token: string): Promise<string> {
  const response = await fetch("https://exp.host/--/api/v2/push/send", {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Accept-encoding": "gzip, deflate",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      to: token,
      title: "Push dari Activin",
      body: "Remote push berhasil dikirim melalui Expo Push Service.",
      sound: "default",
      channelId: "default",
      data: { source: "activin-push-demo", screen: "home" },
    }),
  });

  if (!response.ok) {
    throw new Error(`Expo Push Service memberi respons HTTP ${response.status}.`);
  }
  const result = await response.json() as {
    data?: { status?: string; message?: string } | Array<{ status?: string; message?: string }>;
  };
  const first = Array.isArray(result.data) ? result.data[0] : result.data;
  if (first?.status === "error") {
    throw new Error(first.message ?? "Expo Push Service menolak pesan.");
  }
  return "Permintaan push diterima Expo Push Service. Periksa notifikasi di HP.";
}
