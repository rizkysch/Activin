import { Platform, Share } from "react-native";
import Constants, { ExecutionEnvironment } from "expo-constants";
import { requireOptionalNativeModule } from "expo";
import type { DialogEventResult } from "expo-calendar/legacy";
import * as Location from "expo-location";
import * as Notifications from "expo-notifications";

export type Coordinates = {
  latitude: number;
  longitude: number;
  accuracy: number | null;
};

const monthNumbers: Record<string, number> = {
  january: 0, januari: 0,
  february: 1, februari: 1,
  march: 2, maret: 2,
  april: 3,
  may: 4, mei: 4,
  june: 5, juni: 5,
  july: 6, juli: 6,
  august: 7, agustus: 7,
  september: 8,
  october: 9, oktober: 9,
  november: 10,
  december: 11, desember: 11,
};

export function parseActivityDateTime(dateText: string, timeText: string): Date | null {
  const dateMatch = dateText.trim().match(/^(\d{1,2})\s+([a-zA-Z]+)\s+(\d{4})$/);
  const timeMatch = timeText.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!dateMatch || !timeMatch) return null;

  const month = monthNumbers[dateMatch[2].toLowerCase()];
  const day = Number(dateMatch[1]);
  const year = Number(dateMatch[3]);
  const hour = Number(timeMatch[1]);
  const minute = Number(timeMatch[2]);
  if (month === undefined || day < 1 || day > 31 || hour > 23 || minute > 59) return null;

  const result = new Date(year, month, day, hour, minute, 0, 0);
  if (result.getMonth() !== month || result.getDate() !== day) return null;
  return result;
}

export async function addActivityToCalendar(activity: {
  title: string;
  date: string;
  time: string;
  location: string;
}): Promise<DialogEventResult["action"]> {
  const startDate = parseActivityDateTime(activity.date, activity.time);
  if (!startDate) {
    throw new Error("Tanggal atau waktu aktivitas belum memakai format yang bisa disimpan.");
  }

  if (!requireOptionalNativeModule("ExpoCalendar")) {
    throw new Error(
      "Kalender belum tersedia di versi Activin ini. Pasang development build terbaru yang menyertakan expo-calendar. Fitur lain tetap bisa digunakan.",
    );
  }

  const Calendar = await import("expo-calendar/legacy");
  const result = await Calendar.createEventInCalendarAsync({
    title: activity.title,
    startDate,
    endDate: new Date(startDate.getTime() + 60 * 60 * 1000),
    location: activity.location,
  });
  return result.action;
}

export async function getCurrentCoordinates(): Promise<Coordinates> {
  const existingPermission = await Location.getForegroundPermissionsAsync();
  const permission = existingPermission.granted
    ? existingPermission
    : await Location.requestForegroundPermissionsAsync();
  if (!permission.granted) {
    throw new Error(
      permission.canAskAgain
        ? "Izin lokasi belum diberikan. Izinkan Activin mengakses lokasi saat aplikasi digunakan."
        : "Izin lokasi ditolak permanen. Buka Pengaturan perangkat > Aplikasi > Activin > Izin > Lokasi, lalu izinkan saat aplikasi digunakan.",
    );
  }

  const servicesEnabled = await Location.hasServicesEnabledAsync();
  if (!servicesEnabled) {
    throw new Error("Layanan Lokasi perangkat sedang mati. Aktifkan GPS/Lokasi, lalu coba lagi.");
  }

  let timeoutId: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timeoutId = setTimeout(
      () => reject(new Error("Lokasi belum ditemukan setelah 15 detik. Coba di luar ruangan atau pilih titik melalui pencarian alamat/koordinat manual.")),
      15_000,
    );
  });
  let position: Location.LocationObject;
  try {
    position = await Promise.race([
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
      timeout,
    ]);
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
  }
  return {
    latitude: position.coords.latitude,
    longitude: position.coords.longitude,
    accuracy: position.coords.accuracy,
  };
}

export function calculateDistanceKm(from: Coordinates, to: Coordinates): number {
  const radians = (degrees: number) => (degrees * Math.PI) / 180;
  const earthRadiusKm = 6371.0088;
  const latitudeDelta = radians(to.latitude - from.latitude);
  const longitudeDelta = radians(to.longitude - from.longitude);
  const arc =
    Math.sin(latitudeDelta / 2) ** 2 +
    Math.cos(radians(from.latitude)) *
      Math.cos(radians(to.latitude)) *
      Math.sin(longitudeDelta / 2) ** 2;
  return 2 * earthRadiusKm * Math.asin(Math.sqrt(arc));
}

function canConfigureAndroidNotificationChannels(): boolean {
  return (
    Platform.OS === "android" &&
    Constants.executionEnvironment !== ExecutionEnvironment.StoreClient
  );
}

async function requestNotificationPermission(channelId?: string): Promise<boolean> {
  const canUseChannel = canConfigureAndroidNotificationChannels();
  if (canUseChannel && channelId) {
    const channelName = channelId === "device-lab-test"
      ? "Notifikasi uji Activin"
      : channelId === "local-demo"
        ? "Demo notifikasi lokal"
        : "Pengingat aktivitas";
    await Notifications.setNotificationChannelAsync(channelId, {
      name: channelName,
      importance: channelId === "device-lab-test"
        ? Notifications.AndroidImportance.HIGH
        : Notifications.AndroidImportance.DEFAULT,
      sound: "default",
      vibrationPattern: [0, 250, 200, 250],
      lightColor: "#2f80ed",
    });
  }
  const current = await Notifications.getPermissionsAsync();
  const result = current.granted ? current : await Notifications.requestPermissionsAsync();
  if (!result.granted) {
    throw new Error(
      result.canAskAgain
        ? "Izin notifikasi belum diberikan. Izinkan Activin mengirim notifikasi, lalu coba lagi."
        : "Izin notifikasi ditolak. Buka Pengaturan perangkat > Aplikasi > Activin > Notifikasi, lalu aktifkan notifikasi.",
    );
  }
  return canUseChannel;
}

export async function scheduleTestNotification(): Promise<string> {
  // Expo Go Android SDK 58 can crash when creating notification channels.
  // Local notifications support an immediate trigger and use the runtime's fallback channel.
  await requestNotificationPermission();
  const testId = `device-lab-${Date.now()}`;
  return Notifications.scheduleNotificationAsync({
    content: {
      title: "Pengingat Activin berhasil",
      body: "Notifikasi lokal Activin berhasil dikirim ke perangkat ini.",
      sound: "default",
      data: { source: "device-lab-test", testId },
    },
    trigger: null,
  });
}

/** Sends an immediate local notification and returns its notification identifier. */
export async function sendLocalDemoNotification(): Promise<string> {
  await requestNotificationPermission("local-demo");
  return Notifications.scheduleNotificationAsync({
    content: {
      title: "Notifikasi langsung Activin",
      body: "Notifikasi lokal berhasil dikirim.",
      sound: "default",
      data: { source: "local-notification-demo", kind: "instant" },
    },
    trigger: null,
  });
}

/** Schedules a one-time local notification after the requested number of seconds. */
export async function scheduleLocalDemoNotification(seconds: number): Promise<string> {
  if (!Number.isFinite(seconds) || seconds < 1) {
    throw new Error("Waktu jadwal harus minimal 1 detik.");
  }
  await requestNotificationPermission("local-demo");
  return Notifications.scheduleNotificationAsync({
    content: {
      title: "Pengingat terjadwal Activin",
      body: `Notifikasi ini dijadwalkan ${seconds} detik sebelumnya.`,
      sound: "default",
      data: { source: "local-notification-demo", kind: "scheduled" },
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
      seconds,
      ...(canConfigureAndroidNotificationChannels() ? { channelId: "local-demo" } : {}),
    },
  });
}

/** Cancels only the scheduled notification identified by notificationId. */
export async function cancelLocalDemoNotification(notificationId: string): Promise<void> {
  await Notifications.cancelScheduledNotificationAsync(notificationId);
}

function reminderId(activityId: number) {
  return `activin-reminder-${activityId}`;
}

async function pendingReminders(activityId: number) {
  const requests = await Notifications.getAllScheduledNotificationsAsync();
  return requests.filter(({ identifier, content }) => {
    if (identifier === reminderId(activityId)) return true;
    // Older builds scheduled a random ID with only activityId in the payload.
    const data = content.data;
    return data?.activityId === activityId && Object.keys(data).length === 1 &&
      content.title?.startsWith("Pengingat aktivitas: ");
  });
}

export async function getActivityReminder(activityId: number) {
  const [request] = await pendingReminders(activityId);
  if (!request) return null;
  const at = request.content.data?.remindAt;
  return { at: typeof at === "number" ? at : null, test: request.content.data?.test === true };
}

export async function cancelActivityReminder(activityId: number) {
  const pending = await pendingReminders(activityId);
  await Promise.all(pending.map(request => Notifications.cancelScheduledNotificationAsync(request.identifier)));
  return pending.length > 0;
}

export type ReminderTime = 60 | 30 | 15 | 5 | "test";

export async function scheduleActivityReminder(activity: {
  id: number;
  title: string;
  date: string;
  time: string;
  location: string;
}, minutes: ReminderTime = 60): Promise<void> {
  const startDate = parseActivityDateTime(activity.date, activity.time);
  if (!startDate && minutes !== "test") {
    throw new Error("Tanggal atau waktu aktivitas belum memakai format yang bisa dijadwalkan.");
  }

  const scheduledAt = minutes !== "test" && startDate ? startDate.getTime() - minutes * 60_000 : null;
  if (scheduledAt !== null && scheduledAt <= Date.now()) {
    throw new Error("Waktu pengingat sudah lewat. Pilih waktu yang lebih dekat dengan kegiatan.");
  }

  if ((await pendingReminders(activity.id)).length) {
    throw new Error("Pengingat sudah aktif. Batalkan dulu untuk mengganti waktunya.");
  }
  const useDedicatedChannel = await requestNotificationPermission("activity-reminders");
  const remindAt = scheduledAt ?? Date.now() + 10_000;
  if (remindAt <= Date.now()) throw new Error("Waktu pengingat sudah lewat.");
  await Notifications.scheduleNotificationAsync({
    identifier: reminderId(activity.id),
    content: {
      title: minutes === "test" ? `Uji pengingat: ${activity.title}` : `Pengingat aktivitas: ${activity.title}`,
      body: `${activity.location} · ${activity.date} · ${activity.time}`,
      sound: "default",
      data: { screen: "activity", activityId: activity.id, kind: "activity_reminder", remindAt, test: minutes === "test" },
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date: new Date(remindAt),
      ...(useDedicatedChannel ? { channelId: "activity-reminders" } : {}),
    },
  });
}

export async function shareActivity(activity: {
  title: string;
  date: string;
  time: string;
  location: string;
  id: number;
}): Promise<void> {
  const deepLink = `activin://activity/${activity.id}`;
  const message = [
    `Yuk ikut ${activity.title}!`,
    `${activity.date} pukul ${activity.time}`,
    `Lokasi: ${activity.location}`,
    `Buka di Activin: ${deepLink}`,
  ].join("\n");
  await Share.share(
    Platform.OS === "ios" ? { message, url: deepLink } : { message },
    { dialogTitle: "Bagikan aktivitas Activin" },
  );
}
