import Constants from "expo-constants";
import * as Device from "expo-device";
import { AndroidImportance } from "expo-notifications";
import * as Notifications from "expo-notifications";
import { Alert, Platform } from "react-native";

export async function registerForPushNotificationsAsync(): Promise<string | null> {
  try {
    if (!Device.isDevice) {
      Alert.alert(
        "Perangkat tidak didukung",
        "Push notification hanya dapat didaftarkan dari perangkat fisik.",
      );
      return null;
    }

    if (Platform.OS === "android") {
      await Notifications.setNotificationChannelAsync("default", {
        name: "default",
        importance: AndroidImportance.MAX,
        vibrationPattern: [0, 250, 250, 250],
        sound: "default",
      });
    }

    const currentPermission = await Notifications.getPermissionsAsync();
    const permission =
      currentPermission.status === "granted"
        ? currentPermission
        : await Notifications.requestPermissionsAsync();

    if (permission.status !== "granted") {
      Alert.alert(
        "Izin notifikasi diperlukan",
        "Izinkan notifikasi untuk mendaftarkan perangkat Activin.",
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
      "Gagal mendaftarkan push notification",
      error instanceof Error
        ? error.message
        : "Terjadi kesalahan yang tidak diketahui.",
    );
    return null;
  }
}
