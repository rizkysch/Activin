//SAHRIEL CAHYA ALFAREZI
//202410370110153
import { type ComponentRef, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AppState,
  ActivityIndicator,
  Dimensions,
  Keyboard,
  StyleSheet,
  useWindowDimensions,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  View,
} from "react-native";
import { Stack, router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { isSupabaseConfigured } from "../lib/supabase";
import Ionicons from "@expo/vector-icons/Ionicons";
import ActivityForm from "../components/ActivityForm";
import ActivityCard from "../components/ActivityCard";
import { fetchActivities } from "../data/activity";
import { fetchMalangWeather } from "../data/weather";
import { Activity } from "../types/activity";
import { Weather } from "../types/weather";
import { Coordinates, getCurrentCoordinates } from "../lib/deviceAccess";
import { BlurTargetView } from "expo-blur";

import { useAuth } from "../contexts/AuthContext";
import { useInterests } from "../lib/interests";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppText, Button, Notice } from "../components/ui";
import { colors, layout, space } from "../components/ui/theme";
import { DiscoveryControls, HomeSheet, WeatherSummary } from "../components/DiscoveryControls";
import { discover, nearbyKm, type DiscoveryItem } from "../lib/discovery";

export default function Index() {
  const { create } = useLocalSearchParams<{ create?: string }>();
  const [creating, setCreating] = useState(false);
  const { user, isLoading: checkingSession } = useAuth();
  const { values: interests, failed: interestsFailed } = useInterests(user?.id);
  const [weekend, setWeekend] = useState(false);
  const [available, setAvailable] = useState(false);
  const [discoveryTime, setDiscoveryTime] = useState(() => new Date());
  useFocusEffect(useCallback(() => {
    const refreshTime = () => setDiscoveryTime(new Date());
    refreshTime();
    const timer = setInterval(refreshTime, 60_000);
    const subscription = AppState.addEventListener("change", state => {
      if (state === "active") refreshTime();
    });
    return () => {
      clearInterval(timer);
      subscription.remove();
    };
  }, []));
  const [nearby, setNearby] = useState<Coordinates | null>(null);
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState("");
  const locationRequest = useRef(0);
  useEffect(() => {
    setNearby(null);
    setLocating(false);
    setLocationError("");
    return () => { locationRequest.current++; };
  }, [user?.id]);

  async function toggleNearby() {
    setLocationError("");
    if (nearby) {
      setNearby(null);
      return;
    }
    const request = ++locationRequest.current;
    setLocating(true);
    try {
      const point = await getCurrentCoordinates();
      if (request === locationRequest.current) setNearby(point);
    } catch (error) {
      if (request === locationRequest.current) {
        setLocationError(error instanceof Error ? error.message : "Lokasi belum tersedia. Periksa izin lokasi.");
      }
    } finally {
      if (request === locationRequest.current) setLocating(false);
    }
  }
  const blurTargetRef = useRef<ComponentRef<typeof View> | null>(null);
  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [activities, setActivities] = useState<Activity[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isReloadingActivities, setIsReloadingActivities] = useState(false);
  const [activityReloadError, setActivityReloadError] = useState<string | null>(
    null,
  );
  useEffect(() => {
    if (create !== "1" || checkingSession) return;
    router.setParams({ create: "" });
    if (isSupabaseConfigured && !user) {
      router.push("/auth");
      return;
    }
    setCreating(true);
  }, [create, user, checkingSession]);
  const [weather, setWeather] = useState<Weather | null>(null);
  const [weatherError, setWeatherError] = useState<string | null>(null);
  const [weatherReloadKey, setWeatherReloadKey] = useState(0);
  const [isRefreshingWeather, setIsRefreshingWeather] = useState(false);

  useFocusEffect(useCallback(() => {
    let isMounted = true;

    const loadActivities = async () => {
      try {
        const loadedActivities = await fetchActivities();
        if (isMounted) {
          setActivities(loadedActivities);
          setActivityReloadError(null);
        }
      } catch (error) {
        if (isMounted) {
          setActivityReloadError(
            error instanceof Error ? error.message : "Gagal memuat aktivitas.",
          );
        }
      } finally {
        if (isMounted) setIsLoading(false);
      }
    };

    void loadActivities();

    return () => {
      isMounted = false;
    };
  }, []));

  const handleReloadActivities = async () => {
    setIsReloadingActivities(true);
    setActivityReloadError(null);
    try {
      setActivities(await fetchActivities());
    } catch (error) {
      setActivityReloadError(
        error instanceof Error
          ? error.message
          : "Gagal memuat ulang aktivitas.",
      );
    } finally {
      setIsReloadingActivities(false);
    }
  };

  useEffect(() => {
    let isMounted = true;
    let isRequestInProgress = false;

    const loadWeather = async () => {
      if (isRequestInProgress) {
        return;
      }

      isRequestInProgress = true;
      setIsRefreshingWeather(true);
      try {
        const currentWeather = await fetchMalangWeather();
        if (isMounted) {
          setWeather(currentWeather);
          setWeatherError(null);
        }
      } catch (error) {
        if (isMounted) {
          setWeatherError(
            error instanceof Error
              ? error.message
              : "Tidak dapat mengambil data cuaca.",
          );
        }
      } finally {
        isRequestInProgress = false;
        if (isMounted) {
          setIsRefreshingWeather(false);
        }
      }
    };

    void loadWeather();
    const refreshInterval = setInterval(() => {
      void loadWeather();
    }, 15 * 60 * 1000);

    let previousAppState = AppState.currentState ?? "active";
    const appStateSubscription = AppState.addEventListener(
      "change",
      (nextAppState) => {
        if (
          previousAppState.match(/inactive|background/) &&
          nextAppState === "active"
        ) {
          void loadWeather();
        }
        previousAppState = nextAppState;
      },
    );

    return () => {
      isMounted = false;
      clearInterval(refreshInterval);
      appStateSubscription.remove();
    };
  }, [weatherReloadKey]);

  const categories = [
    "All",
    ...new Set(activities.map((activity) => activity.category)),
  ];

  const filteredActivities = useMemo(() => discover(activities, {
    search, category: selectedCategory, interests, location: nearby, weekend, available,
  }, discoveryTime), [activities, search, selectedCategory, interests, nearby, weekend, available, discoveryTime]);
  const filters = [
    { label: locating ? "Mencari lokasi…" : "Dekat saya", hint: `Dalam radius ${nearbyKm} km dari lokasi terakhir`, active: !!nearby, press: toggleNearby, disabled: locating },
    { label: "Akhir pekan", hint: "Sabtu dan Minggu terdekat", active: weekend, press: () => setWeekend(!weekend) },
    { label: "Masih tersedia", hint: "Belum dimulai dan masih ada tempat", active: available, press: () => setAvailable(!available) },
  ];

  const insets = useSafeAreaInsets();
  const { width, fontScale } = useWindowDimensions();
  const [weatherOpen, setWeatherOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const filtered = !!search.trim() || selectedCategory !== "All" || filters.some(filter => filter.active);
  const recommended = !filtered && !isLoading && !interestsFailed && interests?.length
    ? filteredActivities.slice(0, 5).filter(item => item.recommended) : [];
  const heroCount = filtered || isLoading || expanded ? 0 : (recommended.length || Math.min(1, filteredActivities.length));
  const highlights = filteredActivities.slice(0, heroCount);
  const grid = filteredActivities.slice(heroCount);
  const contentWidth = Math.min(width, layout.contentWidth) - space.lg * 2;
  const slideWidth = highlights.length > 1 ? Math.min(412, Math.round(contentWidth * 0.9)) : contentWidth;
  const columns = contentWidth / fontScale < 300 ? 1 : 2;
  const list = useRef<FlatList<DiscoveryItem>>(null);
  useEffect(() => {
    list.current?.scrollToOffset({ offset: 0, animated: false });
  }, [search, selectedCategory, nearby, weekend, available, expanded]);

  function refresh() {
    if (!isReloadingActivities) void handleReloadActivities();
    if (!isRefreshingWeather) setWeatherReloadKey(key => key + 1);
  }

  const controls = (
    <DiscoveryControls search={search} setSearch={setSearch} categories={categories}
      category={selectedCategory} setCategory={setSelectedCategory} filters={filters}
      locationError={locationError} total={filteredActivities.length} />
  );
  // The Android keyboard resizes the window. Keep the same search input mounted while typing.
  const pinControls = Dimensions.get("screen").height / fontScale >= 620;

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <Stack.Screen options={{
        title: "Activin",
        headerRight: () => <WeatherSummary weather={weather} error={weatherError}
          onPress={() => { Keyboard.dismiss(); setWeatherOpen(true); }} />,
      }} />
      <BlurTargetView ref={blurTargetRef} style={{ flex: 1 }}>
        {pinControls && <View style={styles.pinned}>{controls}</View>}
        <FlatList
          ref={list}
          key={columns}
          style={styles.list}
          contentContainerStyle={{ flexGrow: 1, paddingHorizontal: space.lg, paddingBottom: 112 + insets.bottom }}
          numColumns={columns}
          columnWrapperStyle={columns === 2 ? { gap: space.md } : undefined}
          data={isLoading ? [] : grid}
          keyExtractor={item => String(item.id)}
          onRefresh={refresh}
          refreshing={isReloadingActivities}
          renderItem={({ item }) => (
            <View style={{ width: columns === 1 ? contentWidth : (contentWidth - space.md) / 2 }}>
              <ActivityCard activity={item} recommended={item.recommended} distanceKm={item.distanceKm} />
            </View>
          )}
          ListHeaderComponent={
            <View>
              {!pinControls && <View style={{ marginHorizontal: -space.lg }}>{controls}</View>}
              {!!activityReloadError && !!filteredActivities.length &&
                <Notice error message={activityReloadError} />}
              {interestsFailed ? <AppText variant="detail" tone="muted" style={styles.hint}>
                Minat gagal dimuat. Menampilkan katalog umum.
              </AppText> : user && interests?.length === 0 && !filtered ? (
                <Pressable accessibilityRole="button" onPress={() => router.push("/auth")} style={styles.hint}>
                  <AppText variant="detail" tone="pressed">Pilih minat di Profil untuk mendapat rekomendasi</AppText>
                </Pressable>
              ) : null}
              {!!highlights.length && <>
                <View style={styles.heading}>
                  <AppText variant="section" accessibilityRole="header" style={{ flex: 1 }}>
                    {recommended.length ? "Untuk kamu" : "Jelajahi aktivitas"}
                  </AppText>
                  <Pressable accessibilityRole="button" style={styles.link} onPress={() => setExpanded(true)}>
                    <AppText variant="detail" tone="pressed">Lihat semua ({filteredActivities.length})</AppText>
                  </Pressable>
                </View>
                <ScrollView horizontal showsHorizontalScrollIndicator={false}
                  key={highlights[0].id} contentContainerStyle={{ gap: space.md }}
                  snapToInterval={slideWidth + space.md} decelerationRate="fast" keyboardShouldPersistTaps="handled">
                  {highlights.map(item => (
                    <View key={item.id} style={{ width: slideWidth }}>
                      <ActivityCard featured activity={item} recommended={item.recommended} distanceKm={item.distanceKm} />
                    </View>
                  ))}
                </ScrollView>
              </>}
              {!isLoading && (!!grid.length || filtered) && (
                <View style={[styles.heading, !!highlights.length && styles.divider]}>
                  <AppText variant="section" accessibilityRole="header" style={{ flex: 1 }}>
                    {filtered ? `Hasil (${filteredActivities.length})` : highlights.length ? "Aktivitas lainnya" : "Semua aktivitas"}
                  </AppText>
                  {expanded && !filtered && <Pressable accessibilityRole="button" style={styles.link} onPress={() => setExpanded(false)}>
                    <AppText variant="detail" tone="pressed">Kembali</AppText>
                  </Pressable>}
                </View>
              )}
            </View>
          }
          ListEmptyComponent={highlights.length ? undefined : (
            <View style={styles.empty}>
              {isLoading ? <ActivityIndicator color={colors.primary} /> :
                <Ionicons name={activityReloadError ? "cloud-offline-outline" : "search-outline"} size={30} color={colors.secondary} />}
              <AppText variant="label">{isLoading ? "Memuat aktivitas…" :
                activityReloadError ? "Aktivitas gagal dimuat" : "Aktivitas tidak ditemukan"}</AppText>
              {!isLoading && <AppText variant="detail" tone="muted" style={{ textAlign: "center" }}>
                {activityReloadError || (nearby ? `Hanya kegiatan dengan koordinat dalam radius ${nearbyKm} km yang muncul. Coba nonaktifkan Dekat saya.`
                  : "Coba ubah pencarian, kategori, atau filter.")}
              </AppText>}
              {!isLoading && !!activityReloadError && <Button label="Coba lagi" loading={isReloadingActivities}
                onPress={() => void handleReloadActivities()} />}
            </View>
          )}
          ListFooterComponent={Platform.OS === "web" || (!!activityReloadError && !!filteredActivities.length) ?
            <Button variant="secondary" label="Muat ulang aktivitas" loading={isReloadingActivities} onPress={refresh} /> : undefined}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}
        />
      </BlurTargetView>
      {weatherOpen && <HomeSheet title="Cuaca Malang" onClose={() => setWeatherOpen(false)}>
        {weather && <>
          <AppText variant="title">{weather.temperature}°C · {weather.description}</AppText>
          <AppText variant="detail" tone="muted">Terasa {weather.feelsLike}°C · Kelembapan {weather.humidity}% · Angin {weather.windSpeed} km/jam</AppText>
        </>}
        {weatherError && <Notice error message={(weather ? "Menampilkan data terakhir. " : "") + weatherError} />}
        <AppText variant="detail" tone="muted">Diperbarui otomatis tiap 15 menit.</AppText>
        <Button label="Perbarui cuaca" loading={isRefreshingWeather} onPress={() => setWeatherReloadKey(key => key + 1)} />
      </HomeSheet>}
      {creating && (
        <ActivityForm blurTargetRef={blurTargetRef} onClose={() => setCreating(false)}
          onCreated={activity => {
            if (!isSupabaseConfigured) setActivities(current => [activity, ...current]);
            setSelectedCategory("All");
            setSearch("");
          }} />
      )}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  pinned: { width: "100%", maxWidth: layout.contentWidth, alignSelf: "center" },
  list: { flex: 1, width: "100%", maxWidth: layout.contentWidth, alignSelf: "center", backgroundColor: colors.surface },
  heading: { flexDirection: "row", alignItems: "center", minHeight: 60, gap: space.sm },
  divider: { borderTopWidth: 1, borderTopColor: colors.border },
  link: { minHeight: layout.controlHeight, justifyContent: "center" },
  hint: { paddingTop: space.lg, paddingBottom: space.xs },
  empty: { paddingVertical: space.section, paddingHorizontal: space.lg, alignItems: "center", gap: space.md },
});
