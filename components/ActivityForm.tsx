import { type ComponentRef, type RefObject, useRef, useState } from "react";
import { ActivityIndicator, Alert, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ActivityCover, ActivityFact, ActivityHeading } from "./ActivityOverview";
import { AppText, Button, Field } from "./ui";
import { colors, layout, radius, space } from "./ui/theme";
import { BlurView } from "expo-blur";
import { isSupabaseConfigured } from "../lib/supabase";
import Ionicons from "@expo/vector-icons/Ionicons";
import * as DocumentPicker from "expo-document-picker";
import * as ImagePicker from "expo-image-picker";
import * as ImageManipulator from "expo-image-manipulator";
import * as Location from "expo-location";
import { type Coordinates, getCurrentCoordinates, parseActivityDateTime } from "../lib/deviceAccess";
import DateTimePicker, { DateTimePickerAndroid } from "@react-native-community/datetimepicker";
import { activitySteps, validateStep } from "../lib/activityForm";
import { interestCategories as suggestedCategories } from "../lib/interests";
import { createActivityOnApi, type NewActivityInput } from "../data/activity";
import type { Activity } from "../types/activity";

function coordinateLocationLabel(point: Pick<Coordinates, "latitude" | "longitude">): string {
  return `Titik lokasi ${point.latitude.toFixed(5)}, ${point.longitude.toFixed(5)}`;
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

type Props = {
  blurTargetRef: RefObject<ComponentRef<typeof View> | null>;
  onClose: () => void;
  onCreated: (item: Activity) => void;
};

export default function ActivityForm({ blurTargetRef, onClose, onCreated }: Props) {
  const insets = useSafeAreaInsets();
  const [manual, setManual] = useState(false);
  const [step, setStep] = useState(0);
  const submitting = useRef(false);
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
  const [isCreatingActivity, setIsCreatingActivity] = useState(false);
  const [createActivityResult, setCreateActivityResult] = useState<string | null>(null);
  const [createActivityError, setCreateActivityError] = useState<string | null>(null);

  const busy = isCreatingActivity || isPickingCover || isGettingVenueLocation || isSearchingVenue;
  const input = {
    ...newActivity,
    title: newActivity.title.trim(),
    category: newActivity.category.trim(),
    time: newActivity.time.trim(),
    location: newActivity.location.trim() || (venueCoordinates ? coordinateLocationLabel(venueCoordinates) : ""),
    latitude: venueCoordinates?.latitude,
    longitude: venueCoordinates?.longitude,
    coverImage: coverImage ?? undefined,
  };

  function close() {
    if (submitting.current) return;
    if (!createActivityResult && (step > 0 || input.title || input.category !== "Workshop")) {
      Alert.alert("Tutup form?", "Isian kegiatan yang belum dikirim akan hilang.", [
        { text: "Lanjut mengisi", style: "cancel" },
        { text: "Buang isian", style: "destructive", onPress: onClose },
      ]);
      return;
    }
    onClose();
  }

  async function advance() {
    if (busy || submitting.current) return;
    const error = validateStep(step, input);
    setCreateActivityError(error);
    if (error) return;
    if (step < 3) {
      setStep(step + 1);
      return;
    }
    submitting.current = true;
    setIsCreatingActivity(true);
    try {
      const activity = await createActivityOnApi(input);
      onCreated(activity);
      setCreateActivityResult(isSupabaseConfigured
        ? `“${activity.title}” dikirim untuk ditinjau admin. Pantau statusnya di Aktivitas Saya.`
        : `“${activity.title}” dibuat untuk sesi demo ini.`);
    } catch (reason) {
      setCreateActivityError(reason instanceof Error ? reason.message : "Gagal membuat aktivitas.");
    } finally {
      submitting.current = false;
      setIsCreatingActivity(false);
    }
  }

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
      setVenueLocationStatus(null);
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
    setVenueLocationStatus(null);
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

  const coverActions = [
    { label: "Galeri", icon: "images-outline", action: handlePickCoverFromLibrary },
    { label: "Kamera", icon: "camera-outline", action: handleCaptureCover },
    { label: "Pilih file", icon: "document-outline", action: handlePickCover },
  ] as const;

  function changeCategory(category: string) {
    setNewActivity(current => ({ ...current, category }));
    setCreateActivityError(null);
    setCreateActivityResult(null);
  }

  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent onRequestClose={close}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.modal}>
        <BlurView blurTarget={blurTargetRef} intensity={35} tint="dark" blurMethod="dimezisBlurView"
          style={StyleSheet.absoluteFill} />
        <View style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(15,23,42,0.32)" }]} />
        <View style={[styles.frame, { paddingTop: insets.top + space.sm, paddingLeft: insets.left, paddingRight: insets.right }]}>
          <View style={[styles.sheet, { paddingBottom: insets.bottom + space.md }]}>
            <View style={styles.header}>
              <View style={{ flex: 1, gap: space.xs }}>
                <AppText variant="detail" tone="muted">
                  {createActivityResult ? "Activin" : `Buat aktivitas · Langkah ${step + 1} dari ${activitySteps.length}`}
                </AppText>
                <AppText variant="section" accessibilityRole="header" accessibilityLiveRegion="polite">
                  {createActivityResult ? isSupabaseConfigured ? "Pengajuan terkirim" : "Aktivitas dibuat" : activitySteps[step]}
                </AppText>
              </View>
              <Pressable accessibilityRole="button" accessibilityLabel="Tutup form aktivitas"
                disabled={isCreatingActivity} onPress={close} style={styles.iconButton}>
                <Ionicons name="close" size={24} color={colors.text} />
              </Pressable>
            </View>
            {!createActivityResult && <View style={styles.progress}>
              {activitySteps.map((label, i) => (
                <View key={label} style={[styles.segment, i <= step && { backgroundColor: colors.primary }]} />
              ))}
            </View>}
            <ScrollView key={createActivityResult ?? step} style={{ flexShrink: 1 }}
              contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
              {createActivityResult ? (
                <View style={styles.success}>
                  <Ionicons name="checkmark-circle-outline" size={46} color={colors.success} />
                  <AppText accessibilityLiveRegion="polite" style={{ textAlign: "center" }}>{createActivityResult}</AppText>
                </View>
              ) : step === 0 ? <>
                <Field label="Judul kegiatan" placeholder="Lari pagi bersama" value={newActivity.title}
                  onChangeText={title => { setNewActivity(current => ({ ...current, title })); setCreateActivityError(null); }} />
                <View style={styles.group}>
                  <AppText variant="label">Kategori aktivitas</AppText>
                  <View style={styles.options}>
                    {suggestedCategories.map(category => {
                      const selected = newActivity.category.trim().toLowerCase() === category.toLowerCase();
                      return (
                        <Pressable key={category} accessibilityRole="button" accessibilityState={{ selected }}
                          onPress={() => changeCategory(category)}
                          style={({ pressed }) => [styles.choice, selected && styles.selected, pressed && { opacity: 0.7 }]}>
                          <AppText variant="detail" tone={selected ? "pressed" : "text"}>{category}</AppText>
                          {selected && <Ionicons name="checkmark" size={18} color={colors.primary} />}
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
                <View style={styles.group}>
                  <View style={styles.inline}>
                    <View style={{ flex: 1 }}>
                      <Field label="Pilih atau ketik kategori" accessibilityLabel="Kategori aktivitas"
                        placeholder="Kuliner, musik, fotografi" value={newActivity.category} maxLength={40}
                        returnKeyType="done" onChangeText={changeCategory} />
                    </View>
                    {!!newActivity.category.trim() && (
                      <Pressable accessibilityRole="button" accessibilityLabel="Hapus kategori" style={styles.iconButton}
                        onPress={() => setNewActivity(current => ({ ...current, category: "" }))}>
                        <Ionicons name="close-circle-outline" size={22} color={colors.muted} />
                      </Pressable>
                    )}
                  </View>
                  <AppText variant="caption" tone="muted" style={{ textAlign: "right" }}>{newActivity.category.length}/40</AppText>
                </View>
              </> : step === 1 ? <>
                <View style={styles.group}>
                  <AppText variant="label">Tanggal aktivitas</AppText>
                  <Pressable accessibilityRole="button" accessibilityLabel="Pilih tanggal aktivitas"
                    accessibilityValue={{ text: newActivity.date || "Belum dipilih" }}
                    onPress={openActivityDatePicker} style={({ pressed }) => [styles.choice, styles.date, pressed && styles.selected]}>
                    <Ionicons name="calendar-outline" size={20} color={colors.primary} />
                    <AppText tone={newActivity.date ? "text" : "muted"} style={{ flex: 1 }}>{newActivity.date || "Pilih tanggal"}</AppText>
                    <Ionicons name="chevron-down" size={18} color={colors.muted} />
                  </Pressable>
                  {Platform.OS === "ios" && isIOSDatePickerVisible && <>
                    <DateTimePicker value={selectedActivityDate()} mode="date" display="spinner" minimumDate={new Date()}
                      themeVariant="light" onChange={(event, selectedDate) => {
                        if (event.type === "set" && selectedDate) saveActivityDate(selectedDate);
                      }} />
                    <Button variant="secondary" label="Selesai memilih tanggal" onPress={() => setIsIOSDatePickerVisible(false)} />
                  </>}
                </View>
                <Field label="Waktu aktivitas" placeholder="07:00" value={newActivity.time}
                  onChangeText={time => {
                    setNewActivity(current => ({ ...current, time }));
                    setCreateActivityError(null);
                    setCreateActivityResult(null);
                  }} />
                <View style={styles.section}>
                  <AppText variant="section">Titik lokasi acara</AppText>
                  <AppText variant="detail" tone="muted">Pilih titik untuk menampilkan kegiatan di peta.</AppText>
                  <Button variant="secondary" loading={isGettingVenueLocation}
                    label={venueCoordinates ? "Perbarui dari lokasi saat ini" : "Gunakan lokasi saat ini"}
                    onPress={() => void handleSetVenueCoordinates()} />
                  <View style={styles.inline}>
                    <View style={{ flex: 1 }}>
                      <Field label="Cari alamat" accessibilityLabel="Cari alamat titik acara" placeholder="Alun-alun Malang"
                        value={venueAddressQuery} onChangeText={value => { setVenueAddressQuery(value); setVenueAddressResults([]); }}
                        onSubmitEditing={() => void handleSearchVenueAddress()} returnKeyType="search" />
                    </View>
                    <Button variant="secondary" label="Cari" loading={isSearchingVenue} onPress={() => void handleSearchVenueAddress()} />
                  </View>
                  {venueAddressResults.map((point, index) => {
                    const selected = venueCoordinates?.latitude === point.latitude && venueCoordinates.longitude === point.longitude;
                    return (
                      <Pressable key={`${point.latitude}-${point.longitude}-${index}`} accessibilityRole="button"
                        accessibilityState={{ selected }} style={[styles.choice, styles.date, selected && styles.selected]}
                        onPress={() => {
                          setVenueCoordinates(point);
                          setNewActivity(current => ({ ...current, location: venueAddressQuery.trim() || coordinateLocationLabel(point) }));
                          setVenueLatitudeInput(String(point.latitude));
                          setVenueLongitudeInput(String(point.longitude));
                          setVenueLocationStatus(null);
                          setVenueLocationStatusIsError(false);
                          setCreateActivityError(null);
                        }}>
                        <View style={{ flex: 1 }}>
                          <AppText variant="label">Hasil {index + 1}</AppText>
                          <AppText variant="detail" tone="muted">{point.latitude.toFixed(5)}, {point.longitude.toFixed(5)}</AppText>
                        </View>
                        <Ionicons name={selected ? "checkmark-circle" : "location-outline"} size={20} color={colors.primary} />
                      </Pressable>
                    );
                  })}
                  <Pressable accessibilityRole="button" accessibilityState={{ expanded: manual }}
                    style={styles.header} onPress={() => setManual(value => !value)}>
                    <AppText variant="label" tone="pressed" style={{ flex: 1 }}>Masukkan koordinat manual</AppText>
                    <Ionicons name={manual ? "chevron-up" : "chevron-down"} size={18} color={colors.primary} />
                  </Pressable>
                  {manual && <>
                    <View style={styles.options}>
                      <View style={styles.coordinate}>
                        <Field label="Latitude" accessibilityLabel="Latitude titik acara" placeholder="-7.9666"
                          keyboardType="numbers-and-punctuation" value={venueLatitudeInput} onChangeText={setVenueLatitudeInput} />
                      </View>
                      <View style={styles.coordinate}>
                        <Field label="Longitude" accessibilityLabel="Longitude titik acara" placeholder="112.6326"
                          keyboardType="numbers-and-punctuation" value={venueLongitudeInput} onChangeText={setVenueLongitudeInput} />
                      </View>
                    </View>
                    <Button variant="secondary" label={venueCoordinates ? "Perbarui titik acara" : "Gunakan titik ini"}
                      onPress={handleSetCustomVenueCoordinates} />
                  </>}
                  {!!venueLocationStatus && <AppText accessibilityLiveRegion="polite" variant="detail"
                    tone={venueLocationStatusIsError ? "dangerText" : "muted"}>
                    {venueLocationStatus}
                  </AppText>}
                  {venueCoordinates && <>
                    <AppText variant="detail" tone="successText" accessibilityLiveRegion="polite">
                      Titik aktif · {venueCoordinates.latitude.toFixed(5)}, {venueCoordinates.longitude.toFixed(5)}
                      {venueCoordinates.accuracy ? ` · akurasi ±${Math.round(venueCoordinates.accuracy)} m` : ""}
                    </AppText>
                    <Field label="Nama tempat (opsional)" accessibilityLabel="Nama tempat" placeholder="Nama tempat atau titik temu"
                      value={newActivity.location === coordinateLocationLabel(venueCoordinates) ? "" : newActivity.location}
                      onChangeText={location => setNewActivity(current => ({ ...current, location }))} />
                    <Button label="Hapus titik lokasi" variant="danger" onPress={() => {
                      setVenueCoordinates(null);
                      setVenueLatitudeInput("");
                      setVenueLongitudeInput("");
                      setNewActivity(current => ({ ...current, location: "" }));
                      setVenueLocationStatus("Titik lokasi acara dihapus. Pilih titik pengganti sebelum membuat aktivitas.");
                      setVenueLocationStatusIsError(false);
                    }} />
                  </>}
                </View>
              </> : step === 2 ? <>
                <View style={styles.group}>
                  <AppText variant="label">Foto sampul (opsional)</AppText>
                  <ActivityCover uri={coverImage?.uri} placeholder="Tanpa foto, sampul dipilih sesuai kategori." />
                  {coverImage && <AppText numberOfLines={1} variant="caption" tone="muted">{coverImage.name}</AppText>}
                  <View style={styles.options}>
                    {coverActions.map(item => (
                      <Pressable key={item.label} accessibilityRole="button" disabled={isPickingCover}
                        style={({ pressed }) => [styles.source, pressed && { backgroundColor: colors.tint }]}
                        onPress={() => void item.action()}>
                        <Ionicons name={item.icon} size={21} color={colors.primary} />
                        <AppText variant="detail">{item.label}</AppText>
                      </Pressable>
                    ))}
                  </View>
                  {isPickingCover && <ActivityIndicator color={colors.primary} />}
                  {coverImage && <Button label="Hapus foto" variant="danger" onPress={() => setCoverImage(null)} />}
                </View>
                <View style={styles.group}>
                  <Field label="Kuota peserta" placeholder="Contoh 8" keyboardType="number-pad"
                    value={newActivity.maxParticipants ? String(newActivity.maxParticipants) : ""}
                    onChangeText={value => {
                      setNewActivity(current => ({ ...current, maxParticipants: Number(value.replace(/[^0-9]/g, "")) }));
                      setCreateActivityError(null);
                    }} />
                  <AppText variant="detail" tone="muted">Kuota termasuk satu tempat untuk Anda.</AppText>
                </View>
              </> : <>
                {coverImage ? <ActivityCover uri={coverImage.uri} /> :
                  <AppText variant="detail" tone="muted">Sampul otomatis sesuai kategori</AppText>}
                <ActivityHeading title={input.title} category={input.category} />
                <ActivityFact icon="calendar-outline" label="Jadwal" value={`${input.date} · ${input.time}`} />
                <ActivityFact icon="location-outline" label="Lokasi" value={input.location}>
                  {venueCoordinates && input.location !== coordinateLocationLabel(venueCoordinates) &&
                    <AppText variant="detail" tone="muted">{input.latitude?.toFixed(5)}, {input.longitude?.toFixed(5)}</AppText>}
                </ActivityFact>
                <ActivityFact icon="people-outline" label="Kuota" value={`${input.maxParticipants} peserta termasuk penyelenggara`} />
                {isSupabaseConfigured && <AppText variant="detail" tone="muted">Kegiatan tampil di katalog setelah admin menyetujuinya.</AppText>}
              </>}
            </ScrollView>
            {createActivityError && (
              <ScrollView style={{ maxHeight: "20%", flexGrow: 0 }} keyboardShouldPersistTaps="handled">
                <AppText accessibilityLiveRegion="polite" variant="detail" tone="dangerText" style={{ paddingBottom: space.sm }}>
                  {createActivityError}
                </AppText>
              </ScrollView>
            )}
            <View style={styles.footer}>
              {step > 0 && !createActivityResult && (
                <Button variant="secondary" label="Kembali" disabled={busy}
                  onPress={() => { setCreateActivityError(null); setStep(step - 1); }} />
              )}
              <View style={{ flex: 1 }}>
                <Button disabled={busy} loading={isCreatingActivity} onPress={createActivityResult ? close : advance}
                  label={createActivityResult ? "Selesai" : step < 3 ? "Lanjut" : isSupabaseConfigured ? "Ajukan ke admin" : "Buat aktivitas"} />
              </View>
            </View>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modal: { flex: 1 },
  frame: { flex: 1, justifyContent: "flex-end" },
  sheet: {
    alignSelf: "center", width: "100%", maxWidth: 620, maxHeight: "100%", flexShrink: 1,
    backgroundColor: colors.surface, paddingHorizontal: space.xl, paddingTop: space.lg,
    borderTopLeftRadius: space.xxl, borderTopRightRadius: space.xxl,
  },
  header: { flexDirection: "row", alignItems: "center", minHeight: layout.controlHeight, gap: space.sm },
  iconButton: { width: layout.controlHeight, height: layout.controlHeight, alignItems: "center", justifyContent: "center" },
  progress: { flexDirection: "row", gap: space.xs, marginTop: space.lg },
  segment: { flex: 1, height: 3, backgroundColor: colors.border, borderRadius: radius.small },
  content: { paddingVertical: space.xl, gap: space.xl },
  success: { alignItems: "center", gap: space.md, paddingVertical: space.lg },
  group: { gap: space.sm },
  options: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  inline: { flexDirection: "row", alignItems: "flex-end", gap: space.sm },
  choice: {
    flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: space.sm,
    paddingHorizontal: space.md, paddingVertical: space.sm, minHeight: layout.controlHeight,
    flexGrow: 1, flexBasis: "46%", borderWidth: 1, borderColor: colors.border, borderRadius: radius.control,
  },
  selected: { backgroundColor: colors.tint, borderColor: colors.primary },
  date: { flexGrow: 0, flexBasis: "auto", borderColor: colors.outline },
  section: { gap: space.md, paddingTop: space.lg, borderTopWidth: 1, borderColor: colors.border },
  coordinate: { flexGrow: 1, flexBasis: 132 },
  source: {
    flexGrow: 1, flexBasis: 80, minHeight: 64, justifyContent: "center", alignItems: "center",
    gap: space.xs, borderRadius: radius.small, backgroundColor: colors.background,
  },
  footer: {
    flexDirection: "row", alignItems: "center", gap: space.md, paddingTop: space.md,
    borderTopWidth: 1, borderColor: colors.border,
  },
});
