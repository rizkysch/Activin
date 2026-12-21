import type { Href } from "expo-router";

type NotificationData = Record<string, unknown>;

/** Routes supported notification payloads; unknown or incomplete destinations are ignored. */
export function routeToMissionScreen(data: NotificationData | undefined, router: { push: (href: Href) => void }): boolean {
  if (!data) return false;
  const screen = data.screen;
  const activityId = data.activityId ?? data.missionId;

  if ((screen === "activity" || screen === "mission") && (typeof activityId === "string" || typeof activityId === "number")) {
    const id = String(activityId).trim();
    if (!id || !/^\d+$/.test(id)) return false;
    router.push({ pathname: "/activity/[id]", params: { id } });
    return true;
  }

  if (screen === "home") {
    router.push("/" as Href);
    return true;
  }

  return false;
}
