import { Platform, Share } from "react-native";
import Constants, { ExecutionEnvironment } from "expo-constants";
import { AndroidImportance } from "expo-notifications";
import * as Calendar from "expo-calendar/legacy";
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
  const normalizedDate = dateText.trim();
  const isoDateMatch = normalizedDate.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const localizedDateMatch = normalizedDate.match(
    /^(\d{1,2})\s+([\p{L}]+)\s*,?\s+(\d{4})$/u,
  );
  const numericDateMatch = normalizedDate.match(
    /^(\d{1,2})[/.](\d{1,2})[/.](\d{4})$/,
  );
  const timeMatch = timeText.trim().match(/^(\d{1,2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?$/);
  if ((!isoDateMatch && !localizedDateMatch && !numericDateMatch) || !timeMatch) {
    return null;
  }

  let year: number;
  let month: number;
  let day: number;
  if (isoDateMatch) {
    year = Number(isoDateMatch[1]);
    month = Number(isoDateMatch[2]) - 1;
    day = Number(isoDateMatch[3]);
  } else if (localizedDateMatch) {
    day = Number(localizedDateMatch[1]);
    month = monthNumbers[localizedDateMatch[2].toLowerCase()];
    year = Number(localizedDateMatch[3]);
  } else if (numericDateMatch) {
    day = Number(numericDateMatch[1]);
    month = Number(numericDateMatch[2]) - 1;
    year = Number(numericDateMatch[3]);
  } else {
    return null;
  }

  const hour = Number(timeMatch[1]);
  const minute = Number(timeMatch[2]);
  const second = Number(timeMatch[3] ?? 0);
  if (
    month < 0 ||
    month > 11 ||
    day < 1 ||
    day > 31 ||
    hour > 23 ||
    minute > 59 ||
    second > 59
  ) {
    return null;
  }

  const result = new Date(year, month, day, hour, minute, second, 0);
  if (
    result.getFullYear() !== year ||
    result.getMonth() !== month ||
    result.getDate() !== day
  ) {
    return null;
  }
  return result;
}

export async function addActivityToCalendar(activity: {
  title: string;
  date: string;
  time: string;
  location: string;
}): Promise<string> {
  const startDate = parseActivityDateTime(activity.date, activity.time);
  if (!startDate) {
    throw new Error("Tanggal atau waktu aktivitas belum memakai format yang bisa disimpan.");
  }

  const permission = await Calendar.requestCalendarPermissionsAsync();
  if (!permission.granted) {
    throw new Error(
      permission.canAskAgain
        ? "Izin kalender belum diberikan. Izinkan Activin mengakses kalender, lalu coba lagi."
        : "Izin kalender ditolak. Aktifkan akses kalender Activin melalui pengaturan perangkat.",
    );
  }

  const calendars = await Calendar.getCalendarsAsync(Calendar.EntityTypes.EVENT);
  const writableCalendars = calendars.filter((calendar) => calendar.allowsModifications);
  const calendar =
    writableCalendars.find((candidate) => candidate.isPrimary) ?? writableCalendars[0];
  if (!calendar) {
    throw new Error(
      "Tidak ditemukan kalender yang dapat ditulis. Tambahkan kalender di perangkat, lalu coba lagi.",
    );
  }

  return Calendar.createEventAsync(calendar.id, {
    title: activity.title,
    startDate,
    endDate: new Date(startDate.getTime() + 60 * 60 * 1000),
    location: activity.location,
  });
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
    const isTestChannel = channelId === "device-lab-test";
    await Notifications.setNotificationChannelAsync(channelId, {
      name: isTestChannel ? "Notifikasi uji Activin" : "Pengingat aktivitas",
      importance: isTestChannel
        ? AndroidImportance.HIGH
        : AndroidImportance.DEFAULT,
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
        ? "Izin notifikasi belum diberikan. Izinkan Activin mengirim notifikasi, lalu tekan tombol uji lagi."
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

export async function scheduleActivityReminder(activity: {
  id: number;
  title: string;
  date: string;
  time: string;
  location: string;
}): Promise<void> {
  const startDate = parseActivityDateTime(activity.date, activity.time);
  if (!startDate) {
    throw new Error(
      "Format tanggal/waktu aktivitas tidak dikenali. Gunakan tanggal DD Month YYYY, YYYY-MM-DD, atau DD/MM/YYYY dan waktu HH:mm atau HH:mm:ss.",
    );
  }

  const triggerDate = new Date(startDate.getTime() - 60 * 60 * 1000);
  if (triggerDate.getTime() <= Date.now()) {
    throw new Error("Pengingat 1 jam sebelum acara tidak dapat dijadwalkan karena waktunya sudah lewat atau terlalu dekat.");
  }

  const useDedicatedChannel = await requestNotificationPermission("activity-reminders");
  const existing = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(
    existing
      .filter((item) => item.content.data?.activityId === activity.id)
      .map((item) => Notifications.cancelScheduledNotificationAsync(item.identifier)),
  );

  await Notifications.scheduleNotificationAsync({
    content: {
      title: `Pengingat aktivitas: ${activity.title}`,
      body: `${activity.location} · ${activity.time}`,
      data: { activityId: activity.id },
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date: triggerDate,
      ...(useDedicatedChannel ? { channelId: "activity-reminders" } : {}),
    },
  });
}

export async function hasActivityReminderScheduled(activityId: number): Promise<boolean> {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  return scheduled.some((notification) => notification.content.data?.activityId === activityId);
}

export async function cancelActivityReminder(activityId: number): Promise<void> {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  const reminders = scheduled.filter(
    (notification) => notification.content.data?.activityId === activityId,
  );
  await Promise.all(
    reminders.map((notification) =>
      Notifications.cancelScheduledNotificationAsync(notification.identifier),
    ),
  );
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
