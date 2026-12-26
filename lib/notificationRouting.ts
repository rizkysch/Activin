import type { Href } from "expo-router";

type NotificationData = Record<string, unknown>;

/** Routes supported notification payloads; unknown or incomplete destinations are ignored. */
export function routeToMissionScreen(data: NotificationData | undefined, router: { push: (href: Href) => void }): boolean {
  if (!data) return false;
  const screen = data.screen;
  if (data.kind === "admin_announcement") {
    if (screen !== "home" || data.activityId !== undefined || data.missionId !== undefined) return false;
    router.push("/" as Href);
    return true;
  }
  if (data.kind === "new_activity" || data.kind === "joined_activity" || data.kind === "activity_reminder") {
    if (screen !== "activity" || typeof data.activityId !== "number" ||
        !Number.isSafeInteger(data.activityId) || data.activityId <= 0) return false;
  } else if (data.kind !== undefined) {
    return false;
  }
  const activityId = data.activityId ?? data.missionId;

  if ((screen === "activity" || screen === "mission") && (typeof activityId === "string" || typeof activityId === "number")) {
    const id = String(activityId).trim();
    if (!/^[1-9]\d*$/.test(id) || !Number.isSafeInteger(Number(id))) return false;
    router.push({ pathname: "/activity/[id]", params: { id } });
    return true;
  }

  if (screen === "home") {
    router.push("/" as Href);
    return true;
  }

  return false;
}
