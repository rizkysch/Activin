import { useState } from "react";
import { StyleSheet, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { AppText, Button, Field } from "./ui";
import { colors, space } from "./ui/theme";
import type { User } from "@supabase/supabase-js";
import { getSupabaseClient } from "../lib/supabase";

const fields = [
  { key: "full_name", label: "Nama tampilan", limit: 60 },
  { key: "city", label: "Kota (opsional)", limit: 60 },
  { key: "bio", label: "Bio singkat (opsional)", limit: 160 },
] as const;

function profileOf(user: User) {
  const read = (value: unknown) => typeof value === "string" ? value.trim() : "";
  return {
    full_name: read(user.user_metadata.full_name) || read(user.user_metadata.name),
    city: read(user.user_metadata.city),
    bio: read(user.user_metadata.bio),
  };
}

export default function ProfileCard({ user }: { user: User }) {
  const profile = profileOf(user);
  const name = profile.full_name || user.email?.split("@")[0] || "Anggota Activin";
  const initials = name.split(/\s+/).slice(0, 2).map(word => Array.from(word)[0]).join("").toUpperCase();
  const [draft, setDraft] = useState(profile);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  async function save() {
    if (saving) return;
    const full_name = draft.full_name.trim().replace(/\s+/g, " ");
    if (!full_name) return setMessage("Isi nama tampilan terlebih dahulu.");
    setSaving(true);
    setMessage("");
    try {
      const { error } = await getSupabaseClient().auth.updateUser({
        data: { full_name, city: draft.city.trim(), bio: draft.bio.trim() },
      });
      if (error) throw error;
      setEditing(false);
      setMessage("Profil tersimpan.");
    } catch {
      setMessage("Profil gagal disimpan. Periksa koneksi dan coba lagi.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <View style={{ gap: space.lg }}>
      <View style={styles.identity}>
        <View style={styles.avatar} accessible={false}>
          <AppText variant="title" tone="surface" numberOfLines={1} adjustsFontSizeToFit>{initials}</AppText>
        </View>
        <AppText variant="title" accessibilityRole="header" style={styles.center}>{name}</AppText>
        {!!user.email && <AppText variant="detail" tone="muted" style={styles.center}>{user.email}</AppText>}
        {!editing && !!profile.city && <View style={styles.city}>
          <Ionicons name="location-outline" size={16} color={colors.secondary} />
          <AppText variant="detail" tone="muted" style={{ flexShrink: 1 }}>{profile.city}</AppText>
        </View>}
        {!editing && !!profile.bio && <AppText style={styles.center}>{profile.bio}</AppText>}
      </View>
      {editing ? <>
        {fields.map(({ key, label, limit }) => (
          <Field key={key} label={label} editable={!saving} maxLength={limit}
            multiline={key === "bio"} autoCapitalize={key === "bio" ? "sentences" : "words"}
            style={key === "bio" ? { minHeight: 96, textAlignVertical: "top" } : undefined}
            value={draft[key]} onChangeText={value => setDraft(old => ({ ...old, [key]: value }))} />
        ))}
        <View style={styles.actions}>
          <Button label="Batal" variant="secondary" disabled={saving} onPress={() => { setEditing(false); setMessage(""); }} />
          <View style={{ flex: 1 }}>
            <Button label="Simpan" loading={saving} onPress={() => void save()} />
          </View>
        </View>
      </> : (
        <View style={{ alignSelf: "center" }}>
          <Button variant="secondary" label={profile.full_name ? "Edit profil" : "Lengkapi profil"}
            onPress={() => { setDraft(profile); setMessage(""); setEditing(true); }} />
        </View>
      )}
      {!!message && <AppText variant="detail" accessibilityLiveRegion="polite" style={styles.center}
        tone={editing ? "dangerText" : "successText"}>{message}</AppText>}
    </View>
  );
}

const styles = StyleSheet.create({
  identity: { alignItems: "center", gap: space.sm },
  avatar: {
    width: 80, height: 80, borderRadius: 40, backgroundColor: colors.primary, alignItems: "center",
    justifyContent: "center", marginBottom: space.xs,
  },
  center: { textAlign: "center" },
  city: { flexDirection: "row", alignItems: "center", gap: space.xs },
  actions: { flexDirection: "row", alignItems: "center", gap: space.md },
});
