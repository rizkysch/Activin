import type { Activity } from "../types/activity";
import { calculateDistanceKm, parseActivityDateTime, type Coordinates } from "./deviceAccess";

export const nearbyKm = 10;
export type DiscoveryItem = Activity & { distanceKm?: number; recommended: boolean };

export function discover(activities: Activity[], filters: {
  search: string;
  category: string;
  interests?: readonly string[];
  location: Coordinates | null;
  weekend: boolean;
  available: boolean;
}, now = new Date()): DiscoveryItem[] {
  const query = filters.search.trim().toLowerCase();
  const saturday = new Date(now);
  saturday.setHours(0, 0, 0, 0);
  saturday.setDate(saturday.getDate() + (now.getDay() === 0 ? -1 : 6 - now.getDay()));
  const monday = new Date(saturday);
  monday.setDate(monday.getDate() + 2);
  const results: (DiscoveryItem & { starts: number })[] = [];

  for (const item of activities) {
    if (filters.category !== "All" && filters.category !== item.category) continue;
    if (query && ![item.title, item.location, item.category].join(" ").toLowerCase().includes(query)) continue;
    const date = parseActivityDateTime(item.date, item.time);
    const upcoming = !!date && date >= now;
    const open = upcoming && item.participants < item.maxParticipants &&
      (item.status === undefined || item.status === "approved");
    if (filters.available && !open) continue;
    if (filters.weekend && (!date || !upcoming || date < saturday || date >= monday)) continue;

    let distanceKm: number | undefined;
    if (filters.location) {
      const { latitude, longitude } = item;
      if (latitude == null || longitude == null || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) continue;
      distanceKm = calculateDistanceKm(filters.location, { latitude, longitude, accuracy: null });
      if (!Number.isFinite(distanceKm) || distanceKm > nearbyKm) continue;
    }
    const recommended = open && !!filters.interests?.includes(item.category);
    results.push({ ...item, recommended, distanceKm, starts: date?.getTime() ?? Infinity });
  }
  return results.sort((a, b) => Number(b.recommended) - Number(a.recommended)
    || (a.distanceKm ?? 0) - (b.distanceKm ?? 0)
    || (a.recommended ? a.starts - b.starts : 0));
}
