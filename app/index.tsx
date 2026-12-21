import Ionicons from "@expo/vector-icons/Ionicons";
import DateTimePicker, { DateTimePickerAndroid } from "@react-native-community/datetimepicker";
import { BlurTargetView, BlurView } from "expo-blur";
import * as DocumentPicker from "expo-document-picker";
import * as ImageManipulator from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";
import * as Location from "expo-location";
import * as Notifications from "expo-notifications";
import { useEffect, useRef, useState, type ComponentRef } from "react";
import {
  ActivityIndicator,
  AppState,
  FlatList,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import ActivityCard from "../components/ActivityCard";
import { createActivityOnApi, fetchActivities, NewActivityInput } from "../data/activity";
import { isSupabaseConfigured } from "../lib/supabase";
import { notifyNewActivitySubscribers } from "../lib/activityPush";
import { fetchMalangWeather } from "../data/weather";
import { Coordinates, getCurrentCoordinates, parseActivityDateTime } from "../lib/deviceAccess";
import { performHapticFeedback } from "../lib/hapticsFeedback";
import { Activity } from "../types/activity";
import { Weather } from "../types/weather";

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

const suggestedCategories = ["Movie", "Sport", "Game", "Workshop"];

function coordinateLocationLabel(point: Pick<Coordinates, "latitude" | "longitude">): string {
  return `Titik lokasi ${point.latitude.toFixed(5)}, ${point.longitude.toFixed(5)}`;
}

function validateNewActivity(input: NewActivityInput): Promise<NewActivityInput> {
  if (!input.title.trim() || !input.category.trim() || !input.location.trim() || !input.date.trim() || !input.time.trim()) {
    return Promise.reject(new Error("Lengkapi judul, kategori, tanggal, dan waktu aktivitas."));
  }
  if (input.latitude == null || input.longitude == null) {
    return Promise.reject(new Error("Titik lokasi acara wajib dipilih sebelum aktivitas dibuat."));
  }
  if (!Number.isInteger(input.maxParticipants) || input.maxParticipants < 1) {
    return Promise.reject(new Error("Jumlah peserta maksimal harus berupa angka minimal 1."));
  }
  return Promise.resolve({ ...input, title: input.title.trim(), category: input.category.trim(), location: input.location.trim() });
}

async function normalizeCoverImage(uri: string, name?: string | null) {
  const image = await ImageManipulator.ImageManipulator.manipulate(uri, {
    maxWidth: 1600,
    maxHeight: 1600,
  }).renderAsync();
  const jpeg = await image.saveAsync({
    format: ImageManipulator.SaveFormat.JPEG,
    compress: 0.82,
  });
  const baseName = name?.replace(/\.[^.]+$/, "") || `cover-${Date.now()}`;
  return { uri: jpeg.uri, name: `${baseName}.jpg`, mimeType: "image/jpeg" };
}

export default function Index() {
  const insets = useSafeAreaInsets();
  const listRef = useRef<FlatList<Activity>>(null);
  const blurTargetRef = useRef<ComponentRef<typeof View>>(null);
  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [activities, setActivities] = useState<Activity[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isReloadingActivities, setIsReloadingActivities] = useState(false);
  const [activityReloadError, setActivityReloadError] = useState<string | null>(
    null,
  );
  const [newActivity, setNewActivity] = useState<NewActivityInput>({
    title: "", category: "Workshop", location: "", date: "", time: "", maxParticipants: 5,
  });
  const [coverImage, setCoverImage] = useState<{
    uri: string;
    name: string;
    mimeType: string;
  } | null>(null);
  const [isPickingCover, setIsPickingCover] = useState(false);
  const [venueCoordinates, setVenueCoordinates] = useState<Coordinates | null>(null);
  const [isGettingVenueLocation, setIsGettingVenueLocation] = useState(false);
  const [venueLocationStatus, setVenueLocationStatus] = useState<string | null>(null);
  const [venueLocationStatusIsError, setVenueLocationStatusIsError] = useState(false);
  const [venueLatitudeInput, setVenueLatitudeInput] = useState("");
  const [venueLongitudeInput, setVenueLongitudeInput] = useState("");
  const [venueAddressQuery, setVenueAddressQuery] = useState("");
  const [venueAddressResults, setVenueAddressResults] = useState<Coordinates[]>([]);
  const [isSearchingVenue, setIsSearchingVenue] = useState(false);
  const [isIOSDatePickerVisible, setIsIOSDatePickerVisible] = useState(false);
  const [isCreateFormVisible, setIsCreateFormVisible] = useState(false);
  const [isCreatingActivity, setIsCreatingActivity] = useState(false);
  const [createActivityResult, setCreateActivityResult] = useState<string | null>(null);
  const [createActivityError, setCreateActivityError] = useState<string | null>(null);
  const [weather, setWeather] = useState<Weather | null>(null);
  const [weatherError, setWeatherError] = useState<string | null>(null);
  const [weatherReloadKey, setWeatherReloadKey] = useState(0);
  const [isRefreshingWeather, setIsRefreshingWeather] = useState(false);
  const [lastNotificationId, setLastNotificationId] = useState<string | null>(null);
  const [notificationBusy, setNotificationBusy] = useState<string | null>(null);
  const [notificationFeedback, setNotificationFeedback] = useState<{
    tone: "success" | "error" | "info";
    message: string;
  } | null>(null);

  const runNotificationAction = async (
    key: string,
    action: () => Promise<string>,
  ) => {
    setNotificationBusy(key);
    setNotificationFeedback(null);
    try {
      setNotificationFeedback({ tone: "success", message: await action() });
    } catch (error) {
      setNotificationFeedback({
        tone: "error",
        message:
          error instanceof Error
            ? error.message
            : "Notifikasi tidak dapat dijalankan.",
      });
    } finally {
      setNotificationBusy(null);
    }
  };

  const ensureNotificationPermission = async () => {
    const current = await Notifications.getPermissionsAsync();
    const permission = current.granted
      ? current
      : await Notifications.requestPermissionsAsync();
    if (!permission.granted) {
      throw new Error(
        permission.canAskAgain
          ? "Izin notifikasi belum diberikan. Izinkan notifikasi Activin lalu coba lagi."
          : "Izin notifikasi ditolak. Aktifkan notifikasi Activin di pengaturan perangkat.",
      );
    }
  };

  const triggerInstantNotification = () =>
    runNotificationAction("instant", async () => {
      await ensureNotificationPermission();
      await Notifications.scheduleNotificationAsync({
        content: {
          title: "Cari kegiatan seru di Activin",
          body: "Yuk temukan aktivitas dan teman baru di sekitar Malang.",
          sound: "default",
          data: { source: "activin-home", type: "instant-activity-reminder" },
        },
        trigger: null,
      });
      return "Notifikasi Activin dikirim.";
    });

  const scheduleDelayedNotification = () =>
    runNotificationAction("schedule", async () => {
      await ensureNotificationPermission();
      const notificationId = await Notifications.scheduleNotificationAsync({
        content: {
          title: "Pengingat dari Activin",
          body: "Sudah ada aktivitas seru menantimu di sekitar Malang.",
          sound: "default",
          data: { source: "activin-home", type: "scheduled-activity-reminder" },
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
          seconds: 5,
        },
      });
      setLastNotificationId(notificationId);
      return "Pengingat aktivitas dijadwalkan dalam 5 detik.";
    });

  const cancelLastNotification = async () => {
    if (!lastNotificationId) {
      setNotificationFeedback({
        tone: "info",
        message: "Belum ada notifikasi terjadwal untuk dibatalkan.",
      });
      return;
    }
    await runNotificationAction("cancel", async () => {
      await Notifications.cancelScheduledNotificationAsync(lastNotificationId);
      setLastNotificationId(null);
      return "Notifikasi terjadwal terakhir dibatalkan.";
    });
  };

  const clearAllNotifications = () =>
    runNotificationAction("clear", async () => {
      await Promise.all([
        Notifications.cancelAllScheduledNotificationsAsync(),
        Notifications.dismissAllNotificationsAsync(),
      ]);
      setLastNotificationId(null);
      return "Semua notifikasi terjadwal dan notifikasi yang tampil telah dihapus.";
    });

  const notificationActionButton = (
    key: string,
    title: string,
    icon: keyof typeof Ionicons.glyphMap,
    onPress: () => void,
  ) => (
    <Pressable
      key={key}
      accessibilityRole="button"
      accessibilityState={{ busy: notificationBusy === key, disabled: notificationBusy !== null }}
      disabled={notificationBusy !== null}
      onPress={onPress}
      style={({ pressed }) => ({
        flexBasis: "48%",
        flexGrow: 1,
        minHeight: 48,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 7,
        paddingHorizontal: 8,
        borderRadius: 11,
        backgroundColor: pressed ? "#d8eaff" : "#eff6ff",
        opacity: notificationBusy && notificationBusy !== key ? 0.55 : 1,
      })}
    >
      {notificationBusy === key ? (
        <ActivityIndicator size="small" color="#2f80ed" />
      ) : (
        <Ionicons name={icon} size={17} color="#2f80ed" />
      )}
      <Text style={{ color: "#2f80ed", fontSize: 12, fontWeight: "700" }}>
        {title}
      </Text>
    </Pressable>
  );

  useEffect(() => {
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
  }, []);

  const handleCreateActivity = () => {
    setIsCreatingActivity(true);
    setCreateActivityError(null);
    setCreateActivityResult(null);

    // Titik venue wajib; label lokasi internal mengikuti nama alamat atau koordinat yang dipilih.
    const venueLabel = newActivity.location.trim() || (venueCoordinates ? coordinateLocationLabel(venueCoordinates) : "");
    void Promise.resolve(validateNewActivity({ ...newActivity, location: venueLabel, coverImage: coverImage ?? undefined, latitude: venueCoordinates?.latitude, longitude: venueCoordinates?.longitude }))
      .then((validInput) => createActivityOnApi(validInput))
      .then(async (createdActivity) => {
        performHapticFeedback("success");
        setActivities((current) => [createdActivity, ...current]);
        setVenueCoordinates(null);
        setVenueLatitudeInput("");
        setVenueLongitudeInput("");
        setVenueAddressQuery("");
        setVenueAddressResults([]);
        setNewActivity((current) => ({ ...current, location: "" }));
        setActivityReloadError(null);
        setSelectedCategory("All");
        setSearch("");
        let result = `Aktivitas "${createdActivity.title}" berhasil dibuat dan ditampilkan.`;
        if (isSupabaseConfigured) {
          try {
            const sent = await notifyNewActivitySubscribers(createdActivity.id);
            result += sent > 0
              ? ` Pemberitahuan diterima layanan push untuk ${sent} perangkat.`
              : " Belum ada perangkat yang mendaftar untuk pemberitahuan aktivitas baru.";
          } catch (error: unknown) {
            const reason = error instanceof Error ? error.message : "Kesalahan tidak diketahui.";
            result += ` Aktivitas tersimpan, tetapi push gagal: ${reason}`;
          }
        }
        setCreateActivityResult(result);
      })
      .catch((error: unknown) => {
        performHapticFeedback("error");
        setCreateActivityError(
          error instanceof Error ? error.message : "Gagal membuat aktivitas.",
        );
      })
      .finally(() => {
        setIsCreatingActivity(false);
      });
  };

  const handlePickCoverFromLibrary = async () => {
    setIsPickingCover(true);
    setCreateActivityError(null);
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsEditing: true,
        aspect: [16, 9],
        quality: 0.85,
      });
      if (result.canceled) return;
      const image = result.assets[0];
      setCoverImage(await normalizeCoverImage(image.uri, image.fileName));
    } catch (error) {
      setCreateActivityError(error instanceof Error ? error.message : "Gagal memilih foto.");
    } finally {
      setIsPickingCover(false);
    }
  };

  const handleCaptureCover = async () => {
    setIsPickingCover(true);
    setCreateActivityError(null);
    try {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) {
        throw new Error("Izin kamera belum diberikan. Aktifkan izin kamera Activin di pengaturan perangkat.");
      }
      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ["images"],
        allowsEditing: true,
        aspect: [16, 9],
        quality: 0.85,
      });
      if (result.canceled) return;
      const image = result.assets[0];
      setCoverImage(await normalizeCoverImage(image.uri, image.fileName));
    } catch (error) {
      setCreateActivityError(error instanceof Error ? error.message : "Gagal mengambil foto.");
    } finally {
      setIsPickingCover(false);
    }
  };

  const handleSetVenueCoordinates = async () => {
    setIsGettingVenueLocation(true);
    setVenueLocationStatus("Meminta izin lokasi dan membaca posisi perangkat…");
    setVenueLocationStatusIsError(false);
    setCreateActivityError(null);
    try {
      const coordinates = await getCurrentCoordinates();
      setVenueCoordinates(coordinates);
      setNewActivity((current) => ({ ...current, location: coordinateLocationLabel(coordinates) }));
      setVenueLatitudeInput(String(coordinates.latitude));
      setVenueLongitudeInput(String(coordinates.longitude));
      setVenueAddressResults([]);
      setVenueLocationStatus(`Titik acara berhasil diatur: ${coordinates.latitude.toFixed(5)}, ${coordinates.longitude.toFixed(5)}${coordinates.accuracy ? ` · akurasi ±${Math.round(coordinates.accuracy)} m` : ""}`);
      setCreateActivityResult(null);
    } catch (error) {
      setVenueLocationStatus(error instanceof Error ? error.message : "Gagal membaca lokasi perangkat.");
      setVenueLocationStatusIsError(true);
    } finally {
      setIsGettingVenueLocation(false);
    }
  };

  const handleSetCustomVenueCoordinates = () => {
    const latitude = Number(venueLatitudeInput.trim());
    const longitude = Number(venueLongitudeInput.trim());
    if (!venueLatitudeInput.trim() || !venueLongitudeInput.trim() || !Number.isFinite(latitude) || !Number.isFinite(longitude) || latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) {
      setCreateActivityError("Masukkan latitude antara -90 sampai 90 dan longitude antara -180 sampai 180.");
      return;
    }
    setVenueCoordinates({ latitude, longitude, accuracy: null });
    setNewActivity((current) => ({ ...current, location: coordinateLocationLabel({ latitude, longitude }) }));
    setVenueLocationStatus("Titik acara diatur dari koordinat yang dimasukkan.");
    setVenueLocationStatusIsError(false);
    setCreateActivityError(null);
    setCreateActivityResult(null);
  };

  const handleSearchVenueAddress = async () => {
    const query = venueAddressQuery.trim();
    if (!query) {
      setCreateActivityError("Masukkan nama tempat atau alamat yang ingin dicari.");
      return;
    }
    setIsSearchingVenue(true);
    setCreateActivityError(null);
    try {
      if (Platform.OS === "android") {
        const permission = await Location.requestForegroundPermissionsAsync();
        if (!permission.granted) {
          throw new Error("Izin lokasi diperlukan perangkat ini untuk mencari koordinat alamat.");
        }
      }
      const results = await Location.geocodeAsync(query);
      if (results.length === 0) {
        throw new Error("Alamat tidak ditemukan. Coba tambahkan nama kota atau masukkan koordinat secara manual.");
      }
      setVenueAddressResults(results.slice(0, 3).map((point) => ({ latitude: point.latitude, longitude: point.longitude, accuracy: null })));
    } catch (error) {
      setCreateActivityError(error instanceof Error ? error.message : "Gagal mencari alamat lokasi.");
    } finally {
      setIsSearchingVenue(false);
    }
  };

  const selectedActivityDate = () => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const selected = parseActivityDateTime(newActivity.date, newActivity.time || "12:00");
    return selected && selected >= today ? selected : today;
  };

  const saveActivityDate = (date: Date) => {
    const formattedDate = new Intl.DateTimeFormat("id-ID", {
      day: "numeric",
      month: "long",
      year: "numeric",
    }).format(date);
    setNewActivity((current) => ({ ...current, date: formattedDate }));
    setCreateActivityError(null);
    setCreateActivityResult(null);
  };

  const openActivityDatePicker = () => {
    if (Platform.OS === "android") {
      DateTimePickerAndroid.open({
        value: selectedActivityDate(),
        mode: "date",
        display: "calendar",
        minimumDate: new Date(),
        onChange: (event, selectedDate) => {
          if (event.type === "set" && selectedDate) saveActivityDate(selectedDate);
        },
      });
      return;
    }
    setIsIOSDatePickerVisible(true);
  };

  const handlePickCover = async () => {
    setIsPickingCover(true);
    setCreateActivityError(null);
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: "image/*",
        multiple: false,
        copyToCacheDirectory: true,
      });

      if (result.canceled) return;

      const image = result.assets[0];
      setCoverImage(await normalizeCoverImage(image.uri, image.name));
      setCreateActivityResult(null);
    } catch (error) {
      setCreateActivityError(
        error instanceof Error ? error.message : "Gagal memilih gambar cover.",
      );
    } finally {
      setIsPickingCover(false);
    }
  };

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

  const normalizedSearch = search.trim().toLowerCase();
  const filteredActivities = activities.filter((activity) => {
    const searchableText = `${activity.title} ${activity.location} ${activity.category}`.toLowerCase();
    const matchSearch = searchableText.includes(normalizedSearch);

    const matchCategory =
      selectedCategory === "All" ||
      activity.category === selectedCategory;

    return matchSearch && matchCategory;
  });

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <BlurTargetView ref={blurTargetRef} style={{ flex: 1 }}>
      <View style={{ zIndex: 2, width: "100%", maxWidth: 760, alignSelf: "center", paddingHorizontal: 16, paddingTop: 10, paddingBottom: 8, backgroundColor: "#f4f7fb" }}>
        <View style={{ flexDirection: "row", alignItems: "center", minHeight: 50, paddingHorizontal: 14, borderRadius: 16, backgroundColor: "white", borderWidth: 1, borderColor: "#e5eaf2", shadowColor: "#142443", shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.05, shadowRadius: 10, elevation: 2 }}>
          <Ionicons name="search" size={19} color="#2f80ed" />
          <TextInput
            accessibilityLabel="Cari aktivitas"
            placeholder="Cari aktivitas atau tempat..."
            placeholderTextColor="#9ca3af"
            value={search}
            onChangeText={setSearch}
            returnKeyType="search"
            clearButtonMode="while-editing"
            underlineColorAndroid="transparent"
            style={{ flex: 1, minWidth: 0, paddingVertical: 10, paddingHorizontal: 10, color: "#142443", fontSize: 15 }}
          />
          <Ionicons name="options-outline" size={19} color="#8794a7" />
        </View>
      </View>
      <FlatList
        ref={listRef}
        style={{ flex: 1, backgroundColor: "#f4f7fb" }}
        contentContainerStyle={{
          flexGrow: 1,
          width: "100%",
          maxWidth: 760,
          alignSelf: "center",
          paddingHorizontal: 16,
          paddingTop: 14,
          paddingBottom: 172,
        }}
        numColumns={2}
        columnWrapperStyle={{ gap: 12 }}
        data={isLoading ? [] : filteredActivities}
        keyExtractor={(activity) => activity.id.toString()}
        renderItem={({ item }) => <ActivityCard activity={item} />}
        ListHeaderComponent={
          <View>
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 14,
                marginBottom: 18,
                padding: 20,
                borderRadius: 24,
                backgroundColor: "#142443",
                overflow: "hidden",
              }}
            >
              <View style={{ flex: 1 }}>
                <View
                  style={{
                    alignSelf: "flex-start",
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 6,
                    paddingHorizontal: 10,
                    paddingVertical: 6,
                    borderRadius: 20,
                    backgroundColor: "#21385f",
                  }}
                >
                  <View
                    style={{
                      width: 6,
                      height: 6,
                      borderRadius: 3,
                      backgroundColor: "#6ee7b7",
                    }}
                  />
                  <Text
                    style={{
                      color: "#c5dcff",
                      fontSize: 10,
                      fontWeight: "800",
                      letterSpacing: 1,
                    }}
                  >
                    ACTIVIN · MALANG
                  </Text>
                </View>
                <Text
                  style={{
                    marginTop: 12,
                    color: "white",
                    fontSize: 27,
                    fontWeight: "800",
                    letterSpacing: -0.5,
                  }}
                >
                  Cari kegiatan seru
                </Text>
                <Text
                  style={{
                    maxWidth: 300,
                    marginTop: 5,
                    color: "#c1cde0",
                    fontSize: 14,
                    lineHeight: 20,
                  }}
                >
                  Temukan teman dan aktivitas baru di sekitarmu.
                </Text>
                <View
                  style={{
                    alignSelf: "flex-start",
                    marginTop: 14,
                    paddingHorizontal: 11,
                    paddingVertical: 7,
                    borderRadius: 12,
                    backgroundColor: "#21385f",
                  }}
                >
                  <Text style={{ color: "#dceaff", fontSize: 11, fontWeight: "700" }}>
                    {activities.length} aktivitas menanti
                  </Text>
                </View>
              </View>
              <View
                style={{
                  width: 58,
                  height: 58,
                  alignItems: "center",
                  justifyContent: "center",
                  borderRadius: 20,
                  backgroundColor: "#2f80ed",
                  transform: [{ rotate: "8deg" }],
                }}
              >
                <Ionicons name="sparkles" size={29} color="white" />
              </View>
            </View>
            <View
              style={{
                marginBottom: 18,
                padding: 18,
                borderRadius: 18,
                backgroundColor: "#e8f4ff",
                borderWidth: 1,
                borderColor: "#d8eaff",
              }}
            >
              <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                <View
                  style={{
                    width: 44,
                    height: 44,
                    alignItems: "center",
                    justifyContent: "center",
                    borderRadius: 15,
                    backgroundColor: "white",
                  }}
                >
                  <Ionicons
                    name={weather ? "partly-sunny-outline" : "cloud-outline"}
                    size={24}
                    color="#2f80ed"
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: "#58708f", fontSize: 13, fontWeight: "600" }}>
                    CUACA SEKARANG · {weather?.location ?? "MALANG"}
                  </Text>
                  {weather ? (
                    <Text style={{ marginTop: 3, color: "#142443", fontSize: 18, fontWeight: "700" }}>
                      {weather.description}
                    </Text>
                  ) : weatherError ? (
                    <Text style={{ marginTop: 3, color: "#b91c1c", fontWeight: "600" }}>
                      Cuaca tidak tersedia
                    </Text>
                  ) : (
                    <Text style={{ marginTop: 3, color: "#142443", fontWeight: "600" }}>
                      Memuat cuaca...
                    </Text>
                  )}
                </View>
                {weather ? (
                  <Text style={{ color: "#142443", fontSize: 26, fontWeight: "800" }}>
                    {weather.temperature}°
                  </Text>
                ) : null}
              </View>
              {weather ? (
                <>
                  <Text style={{ marginTop: 14, color: "#52647c", lineHeight: 20 }}>
                    Terasa {weather.feelsLike}°C · Kelembapan {weather.humidity}% ·
                    Angin {weather.windSpeed} km/jam
                  </Text>
                  <Text style={{ marginTop: 6, fontSize: 12, color: "#71829a" }}>
                    Diperbarui otomatis tiap 15 menit
                  </Text>
                  {weatherError ? (
                    <Text style={{ marginTop: 4, color: "#b91c1c" }}>
                      Gagal memperbarui. Menampilkan data terakhir yang berhasil:
                      {" "}{weatherError}
                    </Text>
                  ) : null}
                </>
              ) : weatherError ? (
                <View>
                  <Text style={{ marginTop: 8, color: "#b91c1c", fontSize: 12 }}>
                    {weatherError}
                  </Text>
                </View>
              ) : null}
              <Pressable
                accessibilityRole="button"
                disabled={isRefreshingWeather}
                onPress={() => setWeatherReloadKey((current) => current + 1)}
                style={{
                  alignSelf: "flex-start",
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 6,
                  marginTop: 10,
                  paddingHorizontal: 11,
                  paddingVertical: 8,
                  borderRadius: 10,
                  backgroundColor: "white",
                }}
              >
                {isRefreshingWeather ? (
                  <ActivityIndicator size="small" color="#2f80ed" />
                ) : (
                  <Ionicons name="refresh-outline" size={15} color="#2f80ed" />
                )}
                <Text style={{ color: "#2f80ed", fontSize: 12, fontWeight: "700" }}>
                  {isRefreshingWeather ? "Memperbarui..." : "Perbarui cuaca"}
                </Text>
              </Pressable>
            </View>
            <View
              style={{
                marginBottom: 18,
                padding: 18,
                borderRadius: 18,
                backgroundColor: "white",
                borderWidth: 1,
                borderColor: "#e5eaf2",
              }}
            >
              <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                <View
                  style={{
                    width: 40,
                    height: 40,
                    alignItems: "center",
                    justifyContent: "center",
                    borderRadius: 13,
                    backgroundColor: "#e8f4ff",
                  }}
                >
                  <Ionicons name="notifications-outline" size={21} color="#2f80ed" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: "#142443", fontSize: 16, fontWeight: "800" }}>
                    Pengingat aktivitas
                  </Text>
                  <Text style={{ marginTop: 3, color: "#71829a", fontSize: 12 }}>
                    Kelola notifikasi lokal Activin.
                  </Text>
                </View>
              </View>
              <Text
                selectable
                style={{ marginTop: 12, color: "#52647c", fontSize: 12, lineHeight: 18 }}
              >
                ID terjadwal terakhir: {lastNotificationId ?? "Belum ada"}
              </Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 12 }}>
                {notificationActionButton(
                  "instant",
                  "Kirim sekarang",
                  "paper-plane-outline",
                  () => void triggerInstantNotification(),
                )}
                {notificationActionButton(
                  "schedule",
                  "Jadwalkan 5 detik",
                  "time-outline",
                  () => void scheduleDelayedNotification(),
                )}
                {notificationActionButton(
                  "cancel",
                  "Batalkan terakhir",
                  "close-circle-outline",
                  () => void cancelLastNotification(),
                )}
                {notificationActionButton(
                  "clear",
                  "Hapus semua",
                  "trash-outline",
                  () => void clearAllNotifications(),
                )}
              </View>
              {notificationFeedback ? (
                <Text
                  accessibilityLiveRegion="polite"
                  style={{
                    marginTop: 10,
                    color:
                      notificationFeedback.tone === "error"
                        ? "#b91c1c"
                        : notificationFeedback.tone === "success"
                          ? "#047857"
                          : "#1d4ed8",
                    fontSize: 12,
                    lineHeight: 18,
                  }}
                >
                  {notificationFeedback.message}
                </Text>
              ) : null}
            </View>
            <Modal
              visible={isCreateFormVisible}
              transparent
              animationType="fade"
              statusBarTranslucent
              onRequestClose={() => setIsCreateFormVisible(false)}
            >
              <View style={{ flex: 1, justifyContent: "center", padding: 16 }}>
                <BlurView
                  blurTarget={blurTargetRef}
                  intensity={55}
                  tint="dark"
                  blurMethod="dimezisBlurView"
                  style={{ position: "absolute", top: 0, right: 0, bottom: 0, left: 0 }}
                />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Tutup form aktivitas"
                  onPress={() => setIsCreateFormVisible(false)}
                  style={{ position: "absolute", top: 0, right: 0, bottom: 0, left: 0, backgroundColor: "rgba(10, 20, 38, 0.22)" }}
                />
                <KeyboardAvoidingView
                  behavior={Platform.OS === "ios" ? "padding" : undefined}
                  style={{ width: "100%", maxWidth: 620, maxHeight: "90%", alignSelf: "center" }}
                >
            <View
              style={{
                padding: 18,
                borderRadius: 22,
                backgroundColor: "white",
                borderWidth: 1,
                borderColor: "#e8edf5",
                shadowColor: "#142443",
                shadowOffset: { width: 0, height: 12 },
                shadowOpacity: 0.22,
                shadowRadius: 24,
                elevation: 18,
              }}
            >
              {isCreateFormVisible ? (
                <ScrollView
                  style={{ flexShrink: 1 }}
                  contentContainerStyle={{ paddingBottom: 4 }}
                  keyboardShouldPersistTaps="handled"
                  showsVerticalScrollIndicator={false}
                >
                <View style={{ marginBottom: 12 }}>
                  <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
                    <View style={{ flex: 1, paddingRight: 12 }}>
                      <Text style={{ color: "#142443", fontSize: 21, fontWeight: "800" }}>Buat aktivitas</Text>
                      <Text style={{ marginTop: 4, color: "#71829a", fontSize: 12 }}>Lengkapi detail dan bagikan kegiatanmu.</Text>
                    </View>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Tutup form aktivitas"
                      onPress={() => setIsCreateFormVisible(false)}
                      style={{ width: 38, height: 38, alignItems: "center", justifyContent: "center", borderRadius: 13, backgroundColor: "#f1f5f9" }}
                    >
                      <Ionicons name="close" size={21} color="#52647c" />
                    </Pressable>
                  </View>
                  <Text style={{ marginBottom: 8, color: "#71829a", lineHeight: 20 }}>
                    Isi detail kegiatanmu. Kategori wajib dipilih atau diketik; cover
                    dan titik lokasi venue bersifat opsional.
                  </Text>
              {([
                ["Judul aktivitas", "Contoh: Lari pagi bersama", "title"],
              ] as const).map(([label, placeholder, field]) => (
                <TextInput
                  key={field}
                  accessibilityLabel={label}
                  placeholder={placeholder}
                  placeholderTextColor="#9ca3af"
                  value={newActivity[field]}
                  onChangeText={(value) => {
                    setNewActivity((current) => ({ ...current, [field]: value }));
                    setCreateActivityError(null);
                    setCreateActivityResult(null);
                  }}
                  style={{
                    marginTop: 8,
                    minHeight: 48,
                    paddingHorizontal: 14,
                    borderWidth: 1,
                    borderColor: "#e2e8f0",
                    borderRadius: 12,
                    backgroundColor: "#f8fafc",
                    color: "#142443",
                  }}
                />
              ))}
              <Text style={{ marginTop: 8, marginBottom: 6, color: "#52647c", fontSize: 12, fontWeight: "700" }}>Tanggal aktivitas</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Pilih tanggal aktivitas"
                onPress={openActivityDatePicker}
                style={({ pressed }) => ({ minHeight: 50, flexDirection: "row", alignItems: "center", paddingHorizontal: 14, borderWidth: 1, borderColor: pressed ? "#2f80ed" : "#e2e8f0", borderRadius: 12, backgroundColor: "#f8fafc" })}
              >
                <Ionicons name="calendar-outline" size={19} color="#2f80ed" />
                <Text style={{ flex: 1, marginLeft: 10, color: newActivity.date ? "#142443" : "#9ca3af" }}>
                  {newActivity.date || "Pilih tanggal dari kalender"}
                </Text>
                <Ionicons name="chevron-down" size={17} color="#71829a" />
              </Pressable>
              {Platform.OS === "ios" && isIOSDatePickerVisible ? (
                <View style={{ marginTop: 8, padding: 10, borderRadius: 12, backgroundColor: "#f8fafc", borderWidth: 1, borderColor: "#e2e8f0" }}>
                  <DateTimePicker
                    value={selectedActivityDate()}
                    mode="date"
                    display="spinner"
                    minimumDate={new Date()}
                    onChange={(event, selectedDate) => {
                      if (event.type === "set" && selectedDate) saveActivityDate(selectedDate);
                    }}
                  />
                  <Pressable accessibilityRole="button" onPress={() => setIsIOSDatePickerVisible(false)} style={{ alignItems: "center", padding: 10, borderRadius: 10, backgroundColor: "#e8f4ff" }}>
                    <Text style={{ color: "#2f80ed", fontWeight: "700" }}>Selesai memilih tanggal</Text>
                  </Pressable>
                </View>
              ) : null}
              <TextInput
                accessibilityLabel="Waktu aktivitas"
                placeholder="Waktu (contoh: 07:00)"
                placeholderTextColor="#9ca3af"
                value={newActivity.time}
                onChangeText={(value) => {
                  setNewActivity((current) => ({ ...current, time: value }));
                  setCreateActivityError(null);
                  setCreateActivityResult(null);
                }}
                style={{ marginTop: 8, minHeight: 48, paddingHorizontal: 14, borderWidth: 1, borderColor: "#e2e8f0", borderRadius: 12, backgroundColor: "#f8fafc", color: "#142443" }}
              />
              <View style={{ marginTop: 14, padding: 13, borderRadius: 12, backgroundColor: "#f8fafc", borderWidth: 1, borderColor: "#e2e8f0" }}>
                <Text style={{ color: "#52647c", fontWeight: "700" }}>Titik lokasi acara <Text style={{ color: "#dc2626" }}>* wajib</Text></Text>
                <Text style={{ marginTop: 4, color: "#7b8799", fontSize: 12, lineHeight: 18 }}>Tentukan lokasi acara agar peserta dapat membandingkan jarak ke venue.</Text>
                {venueCoordinates ? (
                  <Text style={{ marginTop: 8, color: "#142443", fontSize: 12 }}>📍 {venueCoordinates.latitude.toFixed(5)}, {venueCoordinates.longitude.toFixed(5)}{venueCoordinates.accuracy ? ` · akurasi ±${Math.round(venueCoordinates.accuracy)} m` : ""}</Text>
                ) : null}
                <View style={{ flexDirection: "row", gap: 8, marginTop: 10 }}>
                  <Pressable accessibilityRole="button" accessibilityState={{ busy: isGettingVenueLocation }} disabled={isGettingVenueLocation} onPress={() => void handleSetVenueCoordinates()} style={{ flex: 1, minHeight: 46, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, padding: 10, borderRadius: 10, backgroundColor: "#e8f4ff", opacity: isGettingVenueLocation ? 0.7 : 1 }}>
                    {isGettingVenueLocation ? <ActivityIndicator size="small" color="#2f80ed" /> : <Ionicons name="locate-outline" size={17} color="#2f80ed" />}
                    <Text style={{ color: "#2f80ed", fontWeight: "700" }}>{isGettingVenueLocation ? "Mencari lokasi…" : venueCoordinates ? "Perbarui dari lokasi saat ini" : "Gunakan lokasi saat ini"}</Text>
                  </Pressable>
                </View>
                {venueLocationStatus ? <Text accessibilityLiveRegion="polite" style={{ marginTop: 8, color: venueLocationStatusIsError ? "#b91c1c" : isGettingVenueLocation ? "#52647c" : "#047857", fontSize: 12, lineHeight: 18 }}>{venueLocationStatus}</Text> : null}
                <Text style={{ marginTop: 13, color: "#52647c", fontSize: 12, fontWeight: "700" }}>Cari tempat atau alamat lain</Text>
                <View style={{ flexDirection: "row", gap: 7, marginTop: 7 }}>
                  <TextInput
                    accessibilityLabel="Cari alamat titik acara"
                    placeholder="Contoh: Alun-alun Malang"
                    placeholderTextColor="#9ca3af"
                    value={venueAddressQuery}
                    onChangeText={(value) => { setVenueAddressQuery(value); setVenueAddressResults([]); }}
                    onSubmitEditing={() => void handleSearchVenueAddress()}
                    returnKeyType="search"
                    style={{ flex: 1, minHeight: 44, paddingHorizontal: 11, borderWidth: 1, borderColor: "#e2e8f0", borderRadius: 10, backgroundColor: "white", color: "#142443" }}
                  />
                  <Pressable accessibilityRole="button" disabled={isSearchingVenue} onPress={() => void handleSearchVenueAddress()} style={{ minWidth: 72, alignItems: "center", justifyContent: "center", borderRadius: 10, backgroundColor: "#e8f4ff" }}>
                    {isSearchingVenue ? <ActivityIndicator size="small" color="#2f80ed" /> : <Text style={{ color: "#2f80ed", fontWeight: "700" }}>Cari</Text>}
                  </Pressable>
                </View>
                {venueAddressResults.map((point, index) => (
                  <Pressable
                    key={`${point.latitude}-${point.longitude}`}
                    accessibilityRole="button"
                    onPress={() => {
                      setVenueCoordinates(point);
                      setNewActivity((current) => ({ ...current, location: venueAddressQuery.trim() || coordinateLocationLabel(point) }));
                      setVenueLatitudeInput(String(point.latitude));
                      setVenueLongitudeInput(String(point.longitude));
                      setVenueLocationStatus(`Titik tempat dipilih: ${point.latitude.toFixed(5)}, ${point.longitude.toFixed(5)}`);
                      setVenueLocationStatusIsError(false);
                      setCreateActivityError(null);
                    }}
                    style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", padding: 10, marginTop: 6, borderRadius: 10, backgroundColor: venueCoordinates?.latitude === point.latitude && venueCoordinates?.longitude === point.longitude ? "#e8f4ff" : "white", borderWidth: 1, borderColor: "#dce4ef" }}
                  >
                    <View style={{ flex: 1 }}><Text style={{ color: "#142443", fontSize: 12, fontWeight: "700" }}>Hasil {index + 1}</Text><Text style={{ color: "#71829a", fontSize: 11, marginTop: 2 }}>{point.latitude.toFixed(5)}, {point.longitude.toFixed(5)}</Text></View>
                    <Ionicons name="checkmark-circle" size={19} color="#2f80ed" />
                  </Pressable>
                ))}
                <Text style={{ marginTop: 13, color: "#52647c", fontSize: 12, fontWeight: "700" }}>Atau pilih titik lain dengan koordinat</Text>
                <View style={{ flexDirection: "row", gap: 8, marginTop: 7 }}>
                  <TextInput
                    accessibilityLabel="Latitude titik acara"
                    placeholder="Latitude"
                    placeholderTextColor="#9ca3af"
                    keyboardType="numbers-and-punctuation"
                    value={venueLatitudeInput}
                    onChangeText={setVenueLatitudeInput}
                    style={{ flex: 1, minHeight: 44, paddingHorizontal: 11, borderWidth: 1, borderColor: "#e2e8f0", borderRadius: 10, backgroundColor: "white", color: "#142443" }}
                  />
                  <TextInput
                    accessibilityLabel="Longitude titik acara"
                    placeholder="Longitude"
                    placeholderTextColor="#9ca3af"
                    keyboardType="numbers-and-punctuation"
                    value={venueLongitudeInput}
                    onChangeText={setVenueLongitudeInput}
                    style={{ flex: 1, minHeight: 44, paddingHorizontal: 11, borderWidth: 1, borderColor: "#e2e8f0", borderRadius: 10, backgroundColor: "white", color: "#142443" }}
                  />
                </View>
                <Pressable accessibilityRole="button" onPress={handleSetCustomVenueCoordinates} style={{ alignItems: "center", padding: 10, marginTop: 8, borderRadius: 10, backgroundColor: "#142443" }}>
                  <Text style={{ color: "white", fontWeight: "700" }}>{venueCoordinates ? "Perbarui titik acara" : "Gunakan titik ini"}</Text>
                </Pressable>
                {venueCoordinates ? <Pressable accessibilityRole="button" onPress={() => { setVenueCoordinates(null); setVenueLatitudeInput(""); setVenueLongitudeInput(""); setNewActivity((current) => ({ ...current, location: "" })); setVenueLocationStatus("Titik lokasi acara dihapus. Pilih titik pengganti sebelum membuat aktivitas."); setVenueLocationStatusIsError(false); }} style={{ alignSelf: "flex-start", marginTop: 7, paddingVertical: 5 }}><Text style={{ color: "#b91c1c", fontWeight: "700" }}>Hapus titik lokasi</Text></Pressable> : null}
              </View>
              <Text style={{ marginTop: 14, fontSize: 13, fontWeight: "700", color: "#52647c" }}>
                Gambar cover/banner (opsional)
              </Text>
              {coverImage ? (
                <View style={{ marginTop: 8, overflow: "hidden", borderRadius: 12, borderWidth: 1, borderColor: "#e2e8f0", backgroundColor: "#f8fafc" }}>
                  <Image source={{ uri: coverImage.uri }} style={{ width: "100%", height: 160 }} resizeMode="cover" />
                  <Text numberOfLines={1} style={{ paddingHorizontal: 12, paddingTop: 8, color: "#52647c", fontSize: 12 }}>{coverImage.name}</Text>
                  <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, padding: 10 }}>
                    <Pressable accessibilityRole="button" disabled={isPickingCover} onPress={() => void handlePickCoverFromLibrary()} style={{ flex: 1, minWidth: 92, alignItems: "center", paddingVertical: 10, borderRadius: 10, backgroundColor: "#eff6ff" }}>
                      <Text style={{ color: "#2f80ed", fontWeight: "700" }}>Galeri</Text>
                    </Pressable>
                    <Pressable accessibilityRole="button" disabled={isPickingCover} onPress={() => void handleCaptureCover()} style={{ flex: 1, minWidth: 92, alignItems: "center", paddingVertical: 10, borderRadius: 10, backgroundColor: "#eff6ff" }}>
                      <Text style={{ color: "#2f80ed", fontWeight: "700" }}>Kamera</Text>
                    </Pressable>
                    <Pressable accessibilityRole="button" disabled={isPickingCover} onPress={() => void handlePickCover()} style={{ flex: 1, minWidth: 92, alignItems: "center", paddingVertical: 10, borderRadius: 10, backgroundColor: "#eff6ff" }}>
                      <Text style={{ color: "#2f80ed", fontWeight: "700" }}>{isPickingCover ? "Membuka..." : "Pilih file"}</Text>
                    </Pressable>
                    <Pressable accessibilityRole="button" onPress={() => setCoverImage(null)} style={{ alignItems: "center", paddingHorizontal: 14, paddingVertical: 10, borderRadius: 10, backgroundColor: "#fef2f2" }}>
                      <Text style={{ color: "#b91c1c", fontWeight: "700" }}>Hapus</Text>
                    </Pressable>
                  </View>
                </View>
              ) : (
                <View style={{ gap: 8, marginTop: 8 }}>
                  <View style={{ flexDirection: "row", gap: 8 }}>
                    <Pressable accessibilityRole="button" disabled={isPickingCover} onPress={() => void handlePickCoverFromLibrary()} style={{ flex: 1, minHeight: 48, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7, borderRadius: 12, backgroundColor: "#eff6ff" }}>
                      <Ionicons name="images-outline" size={18} color="#2f80ed" /><Text style={{ color: "#2f80ed", fontWeight: "700" }}>Galeri</Text>
                    </Pressable>
                    <Pressable accessibilityRole="button" disabled={isPickingCover} onPress={() => void handleCaptureCover()} style={{ flex: 1, minHeight: 48, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7, borderRadius: 12, backgroundColor: "#eff6ff" }}>
                      <Ionicons name="camera-outline" size={18} color="#2f80ed" /><Text style={{ color: "#2f80ed", fontWeight: "700" }}>Kamera</Text>
                    </Pressable>
                  </View>
                  <Pressable accessibilityRole="button" disabled={isPickingCover} onPress={() => void handlePickCover()} style={{ minHeight: 44, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, borderWidth: 1, borderStyle: "dashed", borderColor: "#93c5fd", borderRadius: 12, backgroundColor: "white" }}>
                    <Ionicons name="document-outline" size={18} color="#2f80ed" />
                    <Text style={{ color: "#2f80ed", fontWeight: "700" }}>{isPickingCover ? "Membuka..." : "Pilih lewat Document Picker"}</Text>
                  </Pressable>
                </View>
              )}
              <View style={{ marginTop: 16, padding: 14, borderRadius: 14, backgroundColor: "#f8fafc", borderWidth: 1, borderColor: "#e2e8f0" }}>
                <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
                  <Text style={{ color: "#142443", fontSize: 14, fontWeight: "800" }}>Kategori aktivitas</Text>
                  <Text style={{ color: "#7b8799", fontSize: 11, fontWeight: "600" }}>WAJIB</Text>
                </View>
                <Text style={{ marginTop: 4, color: "#71829a", fontSize: 12, lineHeight: 18 }}>Pilih kategori cepat atau tulis kategori buatanmu sendiri.</Text>
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 12 }}>
                  {suggestedCategories.map((category) => {
                    const isSelected = newActivity.category.trim().toLowerCase() === category.toLowerCase();
                    return (
                      <Pressable
                        key={category}
                        accessibilityRole="button"
                        accessibilityState={{ selected: isSelected }}
                        onPress={() => {
                          setNewActivity((current) => ({ ...current, category }));
                          setCreateActivityError(null);
                          setCreateActivityResult(null);
                        }}
                        style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 12, paddingVertical: 9, borderRadius: 20, borderWidth: 1, borderColor: isSelected ? "#2f80ed" : "#dce4ef", backgroundColor: isSelected ? "#e8f4ff" : "white", opacity: pressed ? 0.75 : 1 })}
                      >
                        {isSelected ? <Ionicons name="checkmark-circle" size={15} color="#2f80ed" /> : null}
                        <Text style={{ color: isSelected ? "#1d65bd" : "#52647c", fontSize: 12, fontWeight: "700" }}>{category}</Text>
                      </Pressable>
                    );
                  })}
                </View>
                <Text style={{ marginTop: 13, marginBottom: 6, color: "#52647c", fontSize: 12, fontWeight: "700" }}>Atau ketik kategori lain</Text>
                <View style={{ flexDirection: "row", alignItems: "center", minHeight: 48, paddingHorizontal: 12, borderWidth: 1, borderColor: "#dce4ef", borderRadius: 11, backgroundColor: "white" }}>
                  <Ionicons name="pricetag-outline" size={17} color="#8190a5" />
                  <TextInput
                    accessibilityLabel="Kategori aktivitas"
                    placeholder="Contoh: Kuliner, Musik, Fotografi"
                    placeholderTextColor="#9ca3af"
                    value={newActivity.category}
                    maxLength={40}
                    returnKeyType="done"
                    onChangeText={(category) => {
                      setNewActivity((current) => ({ ...current, category }));
                      setCreateActivityError(null);
                      setCreateActivityResult(null);
                    }}
                    style={{ flex: 1, marginLeft: 8, paddingVertical: 10, color: "#142443" }}
                  />
                  {newActivity.category.trim() ? <Pressable accessibilityRole="button" accessibilityLabel="Hapus kategori" onPress={() => setNewActivity((current) => ({ ...current, category: "" }))}><Ionicons name="close-circle" size={19} color="#9ca3af" /></Pressable> : null}
                </View>
                <Text style={{ marginTop: 6, color: "#8794a7", fontSize: 11, textAlign: "right" }}>{newActivity.category.length}/40</Text>
              </View>
              <Text style={{ marginTop: 14, marginBottom: 2, color: "#52647c", fontSize: 13, fontWeight: "700" }}>Kuota peserta</Text>
              <TextInput
                accessibilityLabel="Kuota peserta"
                placeholder="Kuota peserta (contoh: 8 orang)"
                placeholderTextColor="#9ca3af"
                value={String(newActivity.maxParticipants)}
                keyboardType="number-pad"
                onChangeText={(value) => {
                  setNewActivity((current) => ({ ...current, maxParticipants: Number(value) }));
                  setCreateActivityError(null);
                }}
                style={{
                  marginTop: 8,
                  minHeight: 48,
                  paddingHorizontal: 14,
                  borderWidth: 1,
                  borderColor: "#e2e8f0",
                  borderRadius: 12,
                  backgroundColor: "#f8fafc",
                  color: "#142443",
                }}
              />
              <Pressable
                accessibilityRole="button"
                disabled={isCreatingActivity}
                onPress={handleCreateActivity}
                style={{
                  marginTop: 8,
                  minHeight: 48,
                  alignItems: "center",
                  justifyContent: "center",
                  paddingHorizontal: 14,
                  borderRadius: 12,
                  backgroundColor: isCreatingActivity ? "#93c5fd" : "#2f80ed",
                }}
              >
                {isCreatingActivity ? <ActivityIndicator color="white" /> : (
                  <Text style={{ color: "white", fontWeight: "600" }}>Buat aktivitas</Text>
                )}
              </Pressable>
              {createActivityResult ? (
                <View
                  style={{
                    marginTop: 10,
                    padding: 10,
                    borderRadius: 8,
                    backgroundColor: "#f0fdf4",
                  }}
                >
                  <Text style={{ color: "#166534", lineHeight: 20 }}>{createActivityResult}</Text>
                  <Text style={{ marginTop: 4, fontSize: 12, color: "#4b5563", lineHeight: 18 }}>
                    Mode demo DummyJSON hanya menyimpan aktivitas dan gambar selama sesi aplikasi. Supabase menyimpan gambar secara permanen setelah migrasi storage diterapkan.
                  </Text>
                </View>
              ) : null}
              {createActivityError ? (
                <View
                  style={{
                    marginTop: 10,
                    padding: 10,
                    borderRadius: 8,
                    backgroundColor: "#fef2f2",
                  }}
                >
                  <Text style={{ color: "#b91c1c", lineHeight: 20 }}>{createActivityError}</Text>
                </View>
              ) : null}
                </View>
                </ScrollView>
              ) : null}
            </View>
                </KeyboardAvoidingView>
              </View>
            </Modal>
            {activityReloadError ? (
              <Text style={{ marginBottom: 12, color: "#b91c1c" }}>
                {activityReloadError}
              </Text>
            ) : null}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingRight: 10, paddingBottom: 18 }}>
              {categories.map((category) => (
                <Pressable
                  key={category}
                  onPress={() => {
                    if (selectedCategory !== category) {
                      performHapticFeedback("selection");
                    }
                    setSelectedCategory(category);
                  }}
                  style={{
                    paddingVertical: 8,
                    paddingHorizontal: 14,
                    borderRadius: 20,
                    backgroundColor:
                      selectedCategory === category ? "#2f80ed" : "white",
                    borderWidth: 1,
                    borderColor: selectedCategory === category ? "#2f80ed" : "#e5eaf2",
                  }}
                >
                  <Text
                    style={{
                      color:
                        selectedCategory === category ? "white" : "#52647c",
                      fontWeight: "600",
                    }}
                  >
                    {category}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                marginBottom: 12,
              }}
            >
              <View>
                <Text style={{ fontSize: 18, fontWeight: "800", color: "#142443" }}>
                  Jelajahi aktivitas
                </Text>
                <Text style={{ marginTop: 2, fontSize: 13, color: "#6b7280" }}>
                  Temukan kegiatan yang cocok untukmu
                </Text>
              </View>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Muat ulang aktivitas"
                  disabled={isReloadingActivities}
                  onPress={() => void handleReloadActivities()}
                  style={{
                    width: 36,
                    height: 36,
                    alignItems: "center",
                    justifyContent: "center",
                    borderRadius: 12,
                    backgroundColor: "white",
                    borderWidth: 1,
                    borderColor: "#e5eaf2",
                  }}
                >
                  {isReloadingActivities ? (
                    <ActivityIndicator size="small" color="#2f80ed" />
                  ) : (
                    <Ionicons name="refresh-outline" size={17} color="#52647c" />
                  )}
                </Pressable>
                <View
                  style={{
                    minWidth: 36,
                    minHeight: 32,
                    alignItems: "center",
                    justifyContent: "center",
                    paddingHorizontal: 10,
                    borderRadius: 16,
                    backgroundColor: "#e7f0ff",
                  }}
                >
                  <Text style={{ color: "#2f80ed", fontWeight: "700" }}>
                    {filteredActivities.length}
                  </Text>
                </View>
              </View>
            </View>
          </View>
        }
        ListEmptyComponent={
          <View
            style={{
              alignItems: "center",
              paddingHorizontal: 20,
              paddingVertical: 28,
              borderRadius: 12,
              backgroundColor: "white",
            }}
          >
            <Ionicons
              name={isLoading ? "time-outline" : "search-outline"}
              size={28}
              color="#2f80ed"
            />
            <Text
              style={{
                marginTop: 10,
                fontSize: 16,
                fontWeight: "700",
                color: "#111827",
              }}
            >
              {isLoading
                ? "Memuat aktivitas..."
                : activityReloadError
                  ? "Aktivitas gagal dimuat"
                  : "Aktivitas tidak ditemukan"}
            </Text>
            {!isLoading && activityReloadError ? (
              <>
                <Text
                  style={{
                    marginTop: 4,
                    textAlign: "center",
                    color: "#6b7280",
                    lineHeight: 20,
                  }}
                >
                  {activityReloadError}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => void handleReloadActivities()}
                  style={{
                    marginTop: 12,
                    paddingHorizontal: 14,
                    paddingVertical: 10,
                    borderRadius: 8,
                    backgroundColor: "#2f80ed",
                  }}
                >
                  <Text style={{ color: "white", fontWeight: "600" }}>
                    Coba lagi
                  </Text>
                </Pressable>
              </>
            ) : !isLoading ? (
              <Text
                style={{
                  marginTop: 4,
                  textAlign: "center",
                  color: "#6b7280",
                  lineHeight: 20,
                }}
              >
                Coba ubah kata pencarian atau pilih kategori lain.
              </Text>
            ) : null}
          </View>
        }
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        showsVerticalScrollIndicator={false}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={isCreateFormVisible ? "Tutup form aktivitas" : "Buat aktivitas baru"}
        onPress={() => {
          listRef.current?.scrollToOffset({ offset: 0, animated: true });
          performHapticFeedback("impact");
          setIsCreateFormVisible((visible) => !visible);
        }}
        style={({ pressed }) => ({ position: "absolute", right: 22, bottom: Math.max(insets.bottom, 10) + 91, width: 58, height: 58, alignItems: "center", justifyContent: "center", borderRadius: 19, backgroundColor: "#2f80ed", shadowColor: "#142443", shadowOffset: { width: 0, height: 5 }, shadowOpacity: 0.22, shadowRadius: 10, elevation: 8, transform: [{ scale: pressed ? 0.94 : 1 }] })}
      >
        <Ionicons name={isCreateFormVisible ? "close" : "add"} size={31} color="white" />
      </Pressable>
      </BlurTargetView>
    </KeyboardAvoidingView>
  );
}
