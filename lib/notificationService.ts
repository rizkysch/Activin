import Constants, { ExecutionEnvironment } from "expo-constants";
import * as Device from "expo-device";
import { AndroidImportance } from "expo-notifications";
import * as Notifications from "expo-notifications";
import { Alert, Platform } from "react-native";

export async function registerForPushNotificationsAsync(): Promise<string | null> {
  if (Platform.OS === "web") {
    Alert.alert(
      "Platform tidak didukung",
      "Pendaftaran push notification tersedia di Android dan iOS.",
    );
    return null;
  }

  if (!Device.isDevice) {
    Alert.alert(
      "Perangkat tidak didukung",
      "Gunakan perangkat fisik untuk mendaftarkan Expo Push Token.",
    );
    return null;
  }

  if (
    Platform.OS === "android" &&
    Constants.executionEnvironment === ExecutionEnvironment.StoreClient
  ) {
    Alert.alert(
      "Development build diperlukan",
      "Push remote Android tidak tersedia di Expo Go. Notifikasi lokal tetap bisa digunakan.",
    );
    return null;
  }

  try {
    if (Platform.OS === "android") {
      await Notifications.setNotificationChannelAsync("default", {
        name: "default",
        importance: AndroidImportance.MAX,
        vibrationPattern: [0, 250, 250, 250],
        sound: "default",
      });
    }

    const currentPermission = await Notifications.getPermissionsAsync();
    const permission = currentPermission.granted
      ? currentPermission
      : await Notifications.requestPermissionsAsync();

    if (!permission.granted) {
      Alert.alert(
        "Izin notifikasi ditolak",
        permission.canAskAgain
          ? "Izinkan notifikasi untuk mendapatkan Expo Push Token."
          : "Aktifkan notifikasi Activin melalui Pengaturan perangkat.",
      );
      return null;
    }

    const projectId =
      Constants?.expoConfig?.extra?.eas?.projectId ??
      Constants?.easConfig?.projectId;

    if (!projectId) {
      throw new Error("EAS projectId tidak ditemukan pada konfigurasi aplikasi.");
    }

    const pushTokenData = await Notifications.getExpoPushTokenAsync({ projectId });
    return pushTokenData.data;
  } catch (error) {
    Alert.alert(
      "Gagal mendaftar push notification",
      error instanceof Error
        ? error.message
        : "Terjadi kesalahan saat mengambil Expo Push Token.",
    );
    return null;
  }
}
