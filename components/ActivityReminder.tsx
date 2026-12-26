import Ionicons from "@expo/vector-icons/Ionicons";
import { useFocusEffect } from "expo-router";
import * as Notifications from "expo-notifications";
import { useCallback, useRef, useState } from "react";
import { ActivityIndicator, AppState, Platform, Pressable, StyleSheet, View } from "react-native";
import {
  cancelActivityReminder, getActivityReminder, parseActivityDateTime, scheduleActivityReminder, type ReminderTime,
} from "../lib/deviceAccess";
import type { Activity } from "../types/activity";
import { HomeSheet } from "./DiscoveryControls";
import { AppText, Button } from "./ui";
import { colors, radius, space } from "./ui/theme";

type Reminder = Awaited<ReturnType<typeof getActivityReminder>>;
const choices = [60, 30, 15, 5] as const;

export default function ActivityReminder({ activity, disabled }: { activity: Activity; disabled: boolean }) {
  const [open, setOpen] = useState(false);
  const [reminder, setReminder] = useState<Reminder>();
  const [message, setMessage] = useState("");
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const version = useRef(0);
  const supported = Platform.OS === "ios" || Platform.OS === "android";
  const start = parseActivityDateTime(activity.date, activity.time);

  const refresh = useCallback(async () => {
    if (!supported) return;
    const request = ++version.current;
    try {
      const pending = await getActivityReminder(activity.id);
      if (version.current === request) {
        setReminder(pending);
        setFailed(false);
      }
    } catch {
      if (version.current === request) setFailed(true);
    }
  }, [activity.id, supported]);

  useFocusEffect(useCallback(() => {
    if (!supported) return;
    void refresh();
    const app = AppState.addEventListener("change", state => {
      if (state === "active") void refresh();
    });
    const received = Notifications.addNotificationReceivedListener(notification => {
      if (notification.request.content.data?.activityId === activity.id) void refresh();
    });
    return () => { version.current++; app.remove(); received.remove(); };
  }, [activity.id, refresh, supported]));

  async function change(time: ReminderTime | "cancel") {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setMessage("");
    try {
      if (time === "cancel") {
        const removed = await cancelActivityReminder(activity.id);
        setMessage(removed ? "Pengingat dibatalkan." : "Tidak ada pengingat yang masih terjadwal.");
      } else {
        await scheduleActivityReminder(activity, time);
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Pengingat gagal diperbarui.");
    } finally {
      await refresh();
      lock.current = false;
      setBusy(false);
    }
  }

  const active = !!reminder && !failed;
  const label = active ? "Pengingat aktif" : "Pengingat";
  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled}
        style={({ pressed }) => [styles.tool, pressed && { backgroundColor: colors.tint }, disabled && { opacity: 0.5 }]}
        onPress={() => { setMessage(""); setOpen(true); void refresh(); }}>
        <Ionicons name={active ? "notifications" : "notifications-outline"} size={22} color={colors.primary} />
        <AppText variant="detail" tone={active ? "pressed" : "text"} style={{ textAlign: "center" }}>{label}</AppText>
      </Pressable>
      {open && <HomeSheet title="Pengingat" onClose={() => { if (!lock.current) setOpen(false); }}>
        <AppText variant="label">{activity.title}</AppText>
        <AppText variant="detail" tone="muted">{activity.date} · {activity.time}</AppText>
        {!!message && <AppText variant="detail" accessibilityLiveRegion="polite">{message}</AppText>}
        {!supported ? <AppText>Gunakan Activin di Android atau iOS untuk menjadwalkan pengingat.</AppText>
          : busy ? <ActivityIndicator color={colors.primary} />
          : failed ? <Button variant="secondary" label="Status gagal dimuat. Coba lagi" onPress={() => void refresh()} />
          : reminder === undefined ? <ActivityIndicator color={colors.primary} />
          : reminder ? <>
            <View style={styles.status}>
              <AppText variant="label" tone="successText" accessibilityLiveRegion="polite">
                {reminder.test ? "Uji pengingat terjadwal" : "Pengingat aktif di HP ini"}
              </AppText>
              <AppText variant="detail">{reminder.at ? new Date(reminder.at).toLocaleString("id-ID", {
                day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", second: reminder.test ? "2-digit" : undefined,
              }) : "1 jam sebelum kegiatan"}</AppText>
            </View>
            <Button label="Batalkan pengingat" variant="danger" onPress={() => void change("cancel")} />
          </> : <>
            <AppText variant="detail" tone="muted">Pilih kapan HP ini mengingatkan Anda sebelum kegiatan dimulai.</AppText>
            {choices.map(minutes => (
              <Button key={minutes} label={minutes === 60 ? "1 jam sebelumnya" : `${minutes} menit sebelumnya`}
                variant="secondary" disabled={!start || start.getTime() - minutes * 60_000 <= Date.now()}
                onPress={() => void change(minutes)} />
            ))}
            {(!start || start.getTime() - 5 * 60_000 <= Date.now()) &&
              <AppText variant="detail" tone="muted">{start ? "Waktu pengingat sudah lewat." : "Jadwal kegiatan tidak valid."}</AppText>}
            <Button label="Uji pengingat 10 detik lagi" onPress={() => void change("test")} />
          </>}
      </HomeSheet>}
    </>
  );
}

const styles = StyleSheet.create({
  tool: { flex: 1, minWidth: 88, paddingVertical: space.lg, alignItems: "center", gap: space.sm },
  status: { backgroundColor: colors.successSurface, padding: space.lg, gap: space.xs, borderRadius: radius.control },
});
