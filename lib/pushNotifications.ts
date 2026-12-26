import Constants from "expo-constants";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";
import { getSupabaseClient, isSupabaseConfigured } from "./supabase";

const deviceKey = "activin.expoToken";
const validToken = /^Expo(nent)?PushToken\[[A-Za-z0-9_-]{1,200}\]$/;

export async function joinConfirmationEnabled(userId: string) {
  return Platform.OS !== "web" && (await SecureStore.getItemAsync("activin.join." + userId)) !== "off";
}

export async function setJoinConfirmation(userId: string, enabled: boolean) {
  await SecureStore.setItemAsync("activin.join." + userId, enabled ? "on" : "off");
}

export async function communityEnabled(userId: string) {
  const token = await SecureStore.getItemAsync(deviceKey);
  if (!token) return false;
  const { data, error } = await getSupabaseClient().from("push_tokens")
    .select("community_enabled").eq("user_id", userId).eq("expo_push_token", token).maybeSingle();
  if (error) throw new Error("Pengaturan notifikasi belum tersedia. Periksa migrasi Tahap E.");
  return data?.community_enabled === true;
}

export async function unregisterDevice() {
  if (Platform.OS === "web" || !isSupabaseConfigured) return;
  const token = await SecureStore.getItemAsync(deviceKey);
  if (!token) return;
  const { error } = await getSupabaseClient().from("push_tokens").delete().eq("expo_push_token", token);
  if (error) throw new Error("Perangkat gagal dilepas dari notifikasi. Periksa koneksi dan coba lagi.");
  await SecureStore.deleteItemAsync(deviceKey);
}

// A single-device test only needs permission and Expo. Community opt-in is separate.
async function getNativeToken() {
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

  return Notifications.getDevicePushTokenAsync().catch(() => {
    throw new Error(Platform.OS === "android"
      ? "Token Firebase belum diperoleh. Gunakan APK terbaru dan periksa Google Play Services serta koneksi."
      : "Token APNs belum diperoleh. Periksa konfigurasi push dan koneksi perangkat.");
  });
}

export async function getFirebaseDeviceToken(): Promise<string> {
  if (Platform.OS !== "android") throw new Error("Token Firebase hanya tersedia di Android.");
  const { data } = await getNativeToken();
  if (typeof data !== "string" || !/^[A-Za-z0-9_:-]{20,4096}$/.test(data)) {
    throw new Error("Format token Firebase tidak valid.");
  }
  return data;
}

async function getPushRegistration() {
  const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
  if (!projectId) {
    throw new Error("Project ID EAS belum ada. Jalankan eas init dan tambahkan projectId ke konfigurasi Expo.");
  }
  const devicePushToken = await getNativeToken();
  const token = await Notifications.getExpoPushTokenAsync({ projectId, devicePushToken }).catch(() => {
    throw new Error("Token perangkat tersedia, tetapi registrasi Expo gagal. Periksa koneksi dan Project ID EAS.");
  });
  if (!validToken.test(token.data)) throw new Error("Format token Expo tidak valid.");
  return { token: token.data, native: devicePushToken.data };
}

export async function registerForExpoPushToken(): Promise<string> {
  return (await getPushRegistration()).token;
}

export async function enableCommunityPush(userId: string) {
  const { token, native } = await getPushRegistration();
  const client = getSupabaseClient();
  const { data: auth } = await client.auth.getUser();
  if (auth.user?.id !== userId) throw new Error("Sesi akun berubah. Masuk kembali.");
  const previous = await SecureStore.getItemAsync(deviceKey);
  const { error } = await client.from("push_tokens").upsert({
    user_id: userId, expo_push_token: token, platform: Platform.OS,
    updated_at: new Date().toISOString(), community_enabled: true,
  }, { onConflict: "user_id,expo_push_token" });
  if (error) throw new Error("Token Expo tersedia, tetapi pendaftaran komunitas di Supabase gagal.");
  await SecureStore.setItemAsync(deviceKey, token);
  if (previous && previous !== token) {
    await client.from("push_tokens").delete().eq("user_id", userId).eq("expo_push_token", previous);
  }
  if (Platform.OS === "android") {
    try {
      const { error: linkError } = await client.rpc("link_fcm_device", { p_expo: token, p_fcm: native });
      if (linkError) return "Push Expo aktif. Token FCM belum tertaut. Periksa migrasi admin lalu sinkronkan ulang.";
    } catch {
      return "Push Expo aktif. Sinkronkan ulang token FCM setelah koneksi pulih.";
    }
  }
  return "Perangkat terdaftar untuk pengumuman admin dan aktivitas sesuai minat.";
}

export async function submitPushTest(token: string, activityId?: number): Promise<string> {
  if (!validToken.test(token) || (activityId !== undefined && (!Number.isSafeInteger(activityId) || activityId < 1))) {
    throw new Error("Token atau ID aktivitas tidak valid.");
  }
  return sendSinglePush(token, "Push dari Activin",
    activityId ? "Ketuk untuk melihat detail aktivitas pilihanmu." : "Notifikasi uji sampai di HP ini. Ketuk untuk menjelajahi aktivitas.",
    activityId ? { source: "activin-push-demo", screen: "activity", activityId }
      : { source: "activin-push-demo", screen: "home" });
}

export function expoMessage(token: string, title: string, body: string) {
  if (!validToken.test(token.trim())) throw new Error("Salin token Expo dari Profil penerima. Token Firebase tidak berlaku di panel ini.");
  if (!title.trim() || title.trim().length > 80 || /[\r\n\t]/.test(title.trim())) {
    throw new Error("Isi judul dalam satu baris, maksimal 80 karakter.");
  }
  if (!body.trim() || body.trim().length > 400) throw new Error("Isi pesan wajib diisi, maksimal 400 karakter.");
  return { token: token.trim(), title: title.trim(), body: body.trim() };
}

export async function sendAdminExpoPush(input: ReturnType<typeof expoMessage>) {
  const { token, title, body } = expoMessage(input.token, input.title, input.body);
  // Preview only. A request ID would also enqueue a second copy in the community worker.
  const { data, error } = await getSupabaseClient().rpc("admin_custom_push", {
    p_title: title, p_body: body, p_audience: "device", p_token: token, p_request: null,
  });
  if (error?.code === "PGRST202") throw new Error("Terapkan migrasi notifikasi admin di Supabase agar penerima bisa diperiksa.");
  if (error) throw new Error("Pemeriksaan penerima gagal. Periksa akses admin dan koneksi.");
  if (data !== 1) throw new Error("Token harus cocok dengan satu perangkat aktif. Sinkronkan ulang Notifikasi komunitas di Profil penerima.");
  return sendSinglePush(token, title, body, { kind: "admin_announcement", screen: "home" });
}

async function sendSinglePush(token: string, title: string, body: string, data: Record<string, unknown>) {
  const response = await fetch("https://exp.host/--/api/v2/push/send", {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Accept-encoding": "gzip, deflate",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      to: token,
      title,
      body,
      sound: "default",
      channelId: "default",
      data,
    }),
  });

  if (!response.ok) {
    throw new Error(response.status === 401 || response.status === 403
      ? "Expo menolak akses. Jika Push Security aktif, gunakan pengiriman melalui server."
      : `Expo Push Service memberi respons HTTP ${response.status}.`);
  }
  const result = await response.json() as {
    data?: ExpoReply | ExpoReply[];
  };
  const first = Array.isArray(result.data) ? result.data[0] : result.data;
  if (first?.status !== "ok" || !first.id || !/^[a-zA-Z0-9_-]{1,128}$/.test(first.id)) {
    throw new Error(pushFailure(first));
  }
  return first.id;
}

type ExpoReply = { status?: string; id?: string; details?: { error?: string } };

function pushFailure(reply?: ExpoReply) {
  switch (reply?.details?.error) {
    case "DeviceNotRegistered": return "Token sudah tidak aktif. Daftarkan ulang perangkat.";
    case "MismatchSenderId":
    case "InvalidCredentials": return "Periksa kredensial FCM V1 atau APNs di EAS dan kecocokan proyek dengan aplikasi.";
    default: return "Expo tidak mengonfirmasi pengiriman push. Coba lagi nanti.";
  }
}

export async function checkTestReceipt(ticket: string): Promise<string> {
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(ticket)) throw new Error("Tiket tidak valid.");
  const response = await fetch("https://exp.host/--/api/v2/push/getReceipts", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ids: [ticket] }),
  });
  if (!response.ok) throw new Error("Status pengiriman gagal diperiksa.");
  const { data } = await response.json() as { data?: Record<string, ExpoReply> };
  const receipt = data?.[ticket];
  if (!receipt) return "Tanda terima belum tersedia. Periksa lagi sekitar 15 menit setelah pengiriman.";
  if (receipt.status !== "ok") throw new Error(pushFailure(receipt));
  return "Penyedia push menerima pesan. Periksa notifikasi di HP.";
}

export async function sendExpoPushTest(token: string, activityId?: number): Promise<string> {
  await submitPushTest(token, activityId);
  return "Permintaan push diterima Expo Push Service. Periksa notifikasi di HP.";
}
