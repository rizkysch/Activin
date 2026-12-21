import { Platform } from "react-native";
import { getSupabaseClient } from "./supabase";
import { registerForPushNotificationsAsync } from "./notificationService";

export type ActivityWorkflowAction =
  | "submitted"
  | "approve"
  | "reject"
  | "delete";

export interface ActivityWorkflowResult {
  sent: number;
  failed: number;
  errors?: string[];
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((message) => typeof message === "string");
}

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

export async function registerAndSavePushTokenForUser(
  userId: string,
): Promise<boolean> {
  const token = await registerForPushNotificationsAsync();
  if (!token) return false;

  await savePushTokenForUser(userId, token);
  return true;
}

async function runActivityWorkflow(
  activityId: number,
  action: ActivityWorkflowAction,
): Promise<ActivityWorkflowResult> {
  const { data, error } = await getSupabaseClient().functions.invoke<unknown>(
    "notify-new-activity",
    { body: { activityId, action } },
  );
  if (error) {
    throw new Error(`Gagal memproses aktivitas: ${error.message}`);
  }
  if (
    typeof data !== "object" ||
    data === null ||
    !("sent" in data) ||
    typeof data.sent !== "number" ||
    !Number.isSafeInteger(data.sent) ||
    !("failed" in data) ||
    typeof data.failed !== "number" ||
    !Number.isSafeInteger(data.failed)
  ) {
    throw new Error("Respons workflow aktivitas tidak sesuai format.");
  }
  let errors: string[] | undefined;
  if ("errors" in data) {
    if (!isStringArray(data.errors)) {
      throw new Error("Daftar kesalahan workflow aktivitas tidak sesuai format.");
    }
    errors = data.errors;
  }
  return {
    sent: data.sent,
    failed: data.failed,
    errors,
  };
}

export function notifyAdminsAboutActivity(
  activityId: number,
): Promise<ActivityWorkflowResult> {
  return runActivityWorkflow(activityId, "submitted");
}

export function moderateActivity(
  activityId: number,
  action: Exclude<ActivityWorkflowAction, "submitted">,
): Promise<ActivityWorkflowResult> {
  return runActivityWorkflow(activityId, action);
}
