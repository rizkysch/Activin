import { Platform } from "react-native";
import { getSupabaseClient } from "./supabase";

export async function getCurrentActivityPushUserId(): Promise<string> {
  if (Platform.OS !== "ios" && Platform.OS !== "android") {
    throw new Error("Pendaftaran push hanya tersedia di iOS dan Android.");
  }

  const client = getSupabaseClient();
  const { data, error: userError } = await client.auth.getUser();
  if (userError) {
    throw new Error(`Gagal memeriksa akun: ${userError.message}`);
  }
  if (!data.user) {
    throw new Error("Masuk ke akun Activin sebelum mendaftarkan perangkat.");
  }
  return data.user.id;
}

export async function savePushTokenForUser(
  userId: string,
  expoPushToken: string,
): Promise<void> {
  if (Platform.OS !== "ios" && Platform.OS !== "android") {
    throw new Error("Pendaftaran push hanya tersedia di iOS dan Android.");
  }
  const client = getSupabaseClient();
  const { error } = await client.from("push_tokens").upsert(
    {
      user_id: userId,
      expo_push_token: expoPushToken,
      platform: Platform.OS,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id,expo_push_token" },
  );
  if (error) {
    throw new Error(`Token didapat tetapi gagal disimpan: ${error.message}`);
  }
}

export async function notifyNewActivitySubscribers(activityId: number): Promise<number> {
  const { data, error } = await getSupabaseClient().functions.invoke<unknown>(
    "notify-new-activity",
    { body: { activityId } },
  );
  if (error) {
    throw new Error(`Push aktivitas tidak terkirim: ${error.message}`);
  }
  if (
    typeof data !== "object" ||
    data === null ||
    !("sent" in data) ||
    typeof data.sent !== "number" ||
    !Number.isSafeInteger(data.sent)
  ) {
    throw new Error("Respons layanan push tidak sesuai format.");
  }
  return data.sent;
}
