import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Alert, Linking, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from "react-native";
import { Camera, Map as MapLibre, Marker, type CameraRef } from "@maplibre/maplibre-react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useFocusEffect } from "expo-router";
import { fetchActivities } from "../data/activity";
import type { Activity } from "../types/activity";
import { getCurrentCoordinates } from "../lib/deviceAccess";

import MapActivityPreview from "../components/MapActivityPreview";
import { AppText } from "../components/ui";
import { colors, layout, radius, space } from "../components/ui/theme";

function categoryIcon(category: string) {
  switch (category) {
    case "Movie": return "film-outline";
    case "Sport": return "football-outline";
    case "Game": return "game-controller-outline";
    case "Workshop": return "construct-outline";
    default: return "location";
  }
}

const openFreeMapStyle = "https://tiles.openfreemap.org/styles/liberty";
const malangCenter: [number, number] = [112.6326, -7.9666];

type Point = [number, number];
type Place = { center: Point; items: Activity[] };

function groupActivities(activities: Activity[]) {
  const places = new Map<string, Place>();
  const unique = new Map(activities.map(item => [item.id, item]));
  let missing = 0;
  for (const item of unique.values()) {
    const { longitude, latitude } = item;
    if (longitude == null || latitude == null ||
        !Number.isFinite(longitude) || !Number.isFinite(latitude) ||
        Math.abs(longitude) > 180 || Math.abs(latitude) > 90) {
      missing++;
      continue;
    }
    const key = `${longitude},${latitude}`;
    const place = places.get(key);
    if (place) place.items.push(item);
    else places.set(key, { center: [longitude, latitude], items: [item] });
  }
  return { places: Array.from(places.values()), count: unique.size - missing, missing };
}

export default function ActivityMapScreen() {
  const insets = useSafeAreaInsets();
  const camera = useRef<CameraRef>(null);
  const [activities, setActivities] = useState<Activity[]>([]);
  const [loading, setLoading] = useState(true);
  const [dataError, setDataError] = useState(false);
  const [reload, setReload] = useState(0);
  const [mapStatus, setMapStatus] = useState<"loading" | "ready" | "failed">("loading");
  const [mapKey, setMapKey] = useState(0);
  const [userLocation, setUserLocation] = useState<Point | null>(null);
  const [locating, setLocating] = useState(false);
  const [selected, setSelected] = useState<Place | null>(null);
  const [index, setIndex] = useState(0);
  const [focus, setFocus] = useState<{ center: Point; zoom?: number } | null>(null);
  const activity = selected?.items[index];
  const { places, count, missing } = useMemo(() => groupActivities(activities), [activities]);

  useFocusEffect(useCallback(() => {
    let active = true;
    setSelected(null);
    setActivities([]);
    setLoading(true);
    setDataError(false);
    void fetchActivities()
      .then(items => { if (active) setActivities(items); })
      .catch(() => { if (active) setDataError(true); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [reload]));

  useEffect(() => {
    if (mapStatus !== "ready") return;
    if (focus) {
      camera.current?.easeTo({ ...focus, duration: 450 });
    } else if (places.length === 1) {
      camera.current?.easeTo({ center: places[0].center, zoom: 13 });
    } else if (places.length > 1) {
      const x = places.map(p => p.center[0]);
      const y = places.map(p => p.center[1]);
      camera.current?.fitBounds([Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)], {
        padding: { top: 44, bottom: 44, left: 36, right: 36 }, duration: 500,
      });
    }
  }, [mapStatus, places, focus]);

  async function locate() {
    setLocating(true);
    try {
      const point = await getCurrentCoordinates();
      const center: Point = [point.longitude, point.latitude];
      setSelected(null);
      setUserLocation(center);
      setFocus({ center, zoom: 14 });
    } catch (error) {
      setUserLocation(null);
      Alert.alert("Lokasi saya tidak tersedia", [
        error instanceof Error ? error.message : "Periksa izin lokasi dan GPS.",
        "Peta aktivitas tetap bisa digunakan tanpa lokasi Anda.",
      ].join("\n\n"));
    } finally {
      setLocating(false);
    }
  }

  const { width, height, fontScale } = useWindowDimensions();
  const side = width > height && width >= 640;
  const compact = width / fontScale < 365;
  const summary = activities.length ? `${count} aktivitas · ${places.length} titik` : "Belum ada aktivitas";

  return (
    <View style={[styles.screen, {
      paddingBottom: insets.bottom + layout.tabBarHeight, paddingLeft: insets.left, paddingRight: insets.right,
    }]}>
      <View style={styles.toolbar}>
        <View style={{ flex: 1 }}>
          {loading ? <AppText variant="detail" tone="muted">Memuat aktivitas…</AppText> : dataError ? (
            <Pressable accessibilityRole="button" style={styles.action} onPress={() => setReload(n => n + 1)}>
              <AppText variant="detail" tone="pressed">Aktivitas gagal dimuat. Coba lagi</AppText>
            </Pressable>
          ) : (
            <>
              <AppText variant="label">{summary}</AppText>
              {missing > 0 && <AppText variant="caption" tone="muted">
                {missing} aktivitas tanpa koordinat valid tidak tampil
              </AppText>}
            </>
          )}
        </View>
        {!!focus && !selected && places.length > 0 && (
          <Pressable accessibilityRole="button" accessibilityLabel="Tampilkan semua titik"
            style={styles.action} onPress={() => setFocus(null)}>
            <Ionicons name="expand-outline" size={21} color={colors.text} />
            {!compact && <AppText variant="detail">Semua</AppText>}
          </Pressable>
        )}
        <Pressable accessibilityRole="button" accessibilityLabel="Lokasi saya" accessibilityState={{ busy: locating }}
          disabled={locating} onPress={locate} style={({ pressed }) => [styles.action, styles.locate,
            pressed && { backgroundColor: colors.border }]}>
          {locating ? <ActivityIndicator color={colors.primary} /> : <Ionicons name="locate" size={21} color={colors.primary} />}
          {!compact && <AppText variant="detail" tone="pressed">{locating ? "Mencari…" : "Lokasi saya"}</AppText>}
        </Pressable>
      </View>

      <View style={[styles.body, side && { flexDirection: "row" }]}>
        <View style={styles.map}>
          <MapLibre
            key={mapKey}
            mapStyle={openFreeMapStyle}
            style={{ flex: 1 }}
            attribution
            onDidFinishLoadingMap={() => setMapStatus("ready")}
            onDidFailLoadingMap={() => setMapStatus("failed")}
          >
            <Camera ref={camera} initialViewState={{ center: malangCenter, zoom: 12 }} />
            {userLocation && (
              <Marker id="activin-user-location" lngLat={userLocation}>
                <View style={styles.dot} accessibilityLabel="Posisi Anda" />
              </Marker>
            )}
            {places.map(place => (
              <Marker
                key={place.items[0].id}
                id={`activity-${place.items[0].id}`}
                lngLat={place.center}
                onPress={() => {
                  setIndex(0);
                  setSelected(place);
                  setFocus({ center: place.center });
                }}
              >
                <View style={[styles.pin, selected === place && styles.selectedPin]}
                  accessibilityLabel={place.items.length > 1 ? `${place.items.length} aktivitas` : place.items[0].title}>
                  {place.items.length > 1 ? (
                    <AppText variant="label" tone="surface" maxFontSizeMultiplier={1.3}>{place.items.length}</AppText>
                  ) : (
                    <Ionicons name={categoryIcon(place.items[0].category)} size={20} color={colors.surface} />
                  )}
                </View>
              </Marker>
            ))}
          </MapLibre>
          {mapStatus !== "ready" && (
            <View style={styles.banner}>
              {mapStatus === "loading" ? (
                <View style={styles.action}>
                  <ActivityIndicator color={colors.primary} />
                  <AppText variant="detail" tone="muted">Memuat peta…</AppText>
                </View>
              ) : (
                <Pressable accessibilityRole="button" style={styles.action} onPress={() => {
                  setMapStatus("loading");
                  setMapKey(n => n + 1);
                }}>
                  <AppText variant="detail" tone="pressed">Peta gagal dimuat. Periksa internet dan coba lagi.</AppText>
                </Pressable>
              )}
            </View>
          )}
          <AppText variant="caption" tone="muted" style={styles.credit}>
            <AppText variant="caption" tone="muted" accessibilityRole="link" onPress={() => Linking.openURL("https://openfreemap.org/")}>OpenFreeMap</AppText>
            {" · "}
            <AppText variant="caption" tone="muted" accessibilityRole="link" onPress={() => Linking.openURL("https://openmaptiles.org/")}>© OpenMapTiles</AppText>
            {" · "}
            <AppText variant="caption" tone="muted" accessibilityRole="link" onPress={() => Linking.openURL("https://www.openstreetmap.org/copyright")}>Data © OpenStreetMap</AppText>
          </AppText>
        </View>
        {selected && activity && (
          <MapActivityPreview key={activity.id} activity={activity} index={index} total={selected.items.length}
            side={side} onNext={() => setIndex((index + 1) % selected.items.length)} onClose={() => setSelected(null)} />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.surface },
  toolbar: {
    flexDirection: "row", alignItems: "center", gap: space.sm, paddingHorizontal: space.lg, paddingBottom: space.sm,
    width: "100%", maxWidth: layout.contentWidth, alignSelf: "center",
  },
  action: {
    flexDirection: "row", alignItems: "center", justifyContent: "center", gap: space.xs,
    minWidth: 44, minHeight: 44,
  },
  locate: { paddingHorizontal: space.sm, borderRadius: radius.control, backgroundColor: colors.tint },
  body: { flex: 1 },
  map: { flex: 1, backgroundColor: colors.border },
  pin: {
    alignItems: "center", justifyContent: "center", backgroundColor: colors.text, paddingHorizontal: space.sm,
    borderColor: colors.surface, borderWidth: 2, borderRadius: 24, minWidth: 42, height: 42,
  },
  selectedPin: { backgroundColor: colors.primary, borderWidth: 3 },
  dot: { backgroundColor: colors.primary, borderColor: colors.surface, borderRadius: 12, borderWidth: 3, height: 22, width: 22 },
  banner: {
    position: "absolute", top: space.md, left: space.md, right: space.md, paddingHorizontal: space.md,
    backgroundColor: colors.surface, borderRadius: radius.control,
  },
  credit: { textAlign: "center", paddingVertical: space.xs, backgroundColor: colors.surface },
});
