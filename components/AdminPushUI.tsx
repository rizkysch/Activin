import Ionicons from "@expo/vector-icons/Ionicons";
import type { ReactNode } from "react";
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppText, Field } from "./ui";
import { colors, layout, space } from "./ui/theme";

export function AdminMenuItem({ icon, label, detail, onPress }: {
  icon: keyof typeof Ionicons.glyphMap; label: string; detail: string; onPress: () => void;
}) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress}
      style={({ pressed }) => [styles.menu, pressed && { backgroundColor: colors.background }]}>
      <Ionicons name={icon} color={colors.primary} size={23} />
      <View style={{ flex: 1, gap: space.xs }}>
        <AppText variant="label">{label}</AppText>
        <AppText variant="detail" tone="muted">{detail}</AppText>
      </View>
      <Ionicons name="chevron-forward" size={18} color={colors.secondary} />
    </Pressable>
  );
}

export function PushScreen({ title, busy, onClose, children }: {
  title: string; busy: boolean; onClose: () => void; children: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible animationType="slide" statusBarTranslucent onRequestClose={() => { if (!busy) onClose(); }}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={[styles.screen, { paddingTop: insets.top, paddingLeft: insets.left, paddingRight: insets.right }]}>
        <View style={styles.header}>
          <Pressable accessibilityRole="button" accessibilityLabel="Kembali ke Panel Admin" disabled={busy}
            style={styles.back} onPress={onClose}>
            <Ionicons name="arrow-back" size={24} color={busy ? colors.secondary : colors.text} />
          </Pressable>
          <AppText variant="section" accessibilityRole="header" style={{ flex: 1 }}>{title}</AppText>
        </View>
        <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag"
          contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + space.section }]}>
          {children}
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export function PushFields({ title, body, setTitle, setBody, editable }: {
  title: string; body: string; setTitle: (value: string) => void; setBody: (value: string) => void; editable: boolean;
}) {
  return <>
    <Field label={`Judul · ${title.length}/80`} accessibilityLabel="Judul notifikasi"
      placeholder="Perubahan jadwal" maxLength={80} editable={editable} value={title} onChangeText={setTitle} />
    <Field label={`Pesan · ${body.length}/400`} accessibilityLabel="Isi pesan" multiline
      placeholder="Tulis pesan untuk penerima" maxLength={400} editable={editable}
      style={{ minHeight: 96, textAlignVertical: "top" }} value={body} onChangeText={setBody} />
  </>;
}

export function PushPreview({ title, body }: { title: string; body: string }) {
  return (
    <View style={{ gap: space.sm }}>
      <AppText variant="label">Pratinjau notifikasi</AppText>
      <View style={styles.preview}>
        <View style={styles.brand}>
          <Ionicons name="compass" color={colors.primary} size={20} />
          <AppText variant="caption" tone="muted">Activin · sekarang</AppText>
        </View>
        <AppText variant="label" tone={title.trim() ? "text" : "secondary"}>{title.trim() || "Judul notifikasi"}</AppText>
        <AppText variant="detail" tone={body.trim() ? "text" : "secondary"}>{body.trim() || "Isi pesan akan tampil di sini."}</AppText>
      </View>
      <AppText variant="caption" tone="muted">Ketuk notifikasi untuk membuka Beranda Activin.</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  menu: { flexDirection: "row", alignItems: "center", gap: space.lg, paddingVertical: space.lg,
    borderBottomWidth: 1, borderColor: colors.border },
  screen: { flex: 1, backgroundColor: colors.surface },
  header: { flexDirection: "row", alignItems: "center", gap: space.sm, padding: space.sm,
    borderBottomWidth: 1, borderColor: colors.border },
  back: { width: layout.controlHeight, height: layout.controlHeight, justifyContent: "center", alignItems: "center" },
  content: { width: "100%", maxWidth: 600, alignSelf: "center", padding: space.xl, gap: space.lg },
  preview: { backgroundColor: colors.background, borderWidth: 1, borderColor: colors.border,
    borderRadius: space.xxl, padding: space.lg, gap: space.xs },
  brand: { flexDirection: "row", alignItems: "center", gap: space.sm, marginBottom: space.xs },
});
