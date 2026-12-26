import { useRef, useState } from "react";
import { Keyboard, Pressable, StyleSheet, View } from "react-native";
import { AdminMenuItem, PushFields, PushPreview, PushScreen } from "./AdminPushUI";
import { AppText, Button, Field } from "./ui";
import { colors, layout, radius, space } from "./ui/theme";
import { getSupabaseClient } from "../lib/supabase";
import { interestCategories } from "../lib/interests";

const audiences = ["all", ...interestCategories, "device"] as const;
type Audience = typeof audiences[number];
const label = (value: Audience) => value === "all" ? "Semua perangkat" : value === "device" ? "Satu perangkat" : value;

export default function AdminAnnouncement() {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [audience, setAudience] = useState<Audience>("device");
  const [token, setToken] = useState("");
  const [preview, setPreview] = useState<{ count: number; request: string }>();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const editable = !busy && !preview;

  async function submit() {
    if (lock.current) return;
    if (!title.trim() || !body.trim()) return setMessage("Lengkapi judul dan isi pesan.");
    if (audience === "device" && !/^(Expo(nent)?PushToken\[[A-Za-z0-9_-]{1,200}\]|[A-Za-z0-9_:-]{20,4096})$/.test(token.trim())) {
      return setMessage("Tempel token Expo atau token registrasi FCM dari satu perangkat terdaftar.");
    }
    Keyboard.dismiss();
    lock.current = true;
    setBusy(true);
    setMessage("");
    try {
      const { data, error } = await getSupabaseClient().rpc("admin_custom_push", {
        p_title: title.trim(), p_body: body.trim(), p_audience: audience,
        p_token: audience === "device" ? token.trim() : null, p_request: preview?.request ?? null,
      });
      if (error?.code === "PGRST202") {
        setMessage("Fitur belum aktif. Terapkan migrasi notifikasi admin di Supabase.");
        return;
      }
      if (error || !Number.isSafeInteger(data) || data < 0) throw new Error();
      if (!data) {
        setPreview(undefined);
        setMessage("Tidak ada perangkat aktif yang cocok. Periksa pilihan penerima dan izin di Profil.");
      } else if (!preview) {
        setPreview({ count: data, request: Date.now().toString() + "-" + Math.random().toString(36).slice(2) });
      } else {
        setMessage(`Pesan masuk antrean untuk ${data} perangkat. Pengiriman diproses oleh server.`);
        setPreview(undefined);
        setToken("");
        setTitle("");
        setBody("");
        setAudience("device");
      }
    } catch {
      setMessage(preview ? "Pengiriman belum terkonfirmasi. Coba lagi tanpa mengubah pesan agar permintaan tetap sama."
        : "Penerima gagal diperiksa. Periksa koneksi dan akses admin.");
    } finally {
      setBusy(false);
      lock.current = false;
    }
  }

  function close() {
    setOpen(false);
    setToken("");
    setPreview(undefined);
    setMessage("");
  }

  return (
    <>
      <AdminMenuItem icon="megaphone-outline" label="Pengumuman komunitas"
        detail="Kirim lewat antrean ke perangkat atau kelompok minat" onPress={() => setOpen(true)} />
      {open && <PushScreen title="Pengumuman komunitas" busy={busy} onClose={close}>
        {preview ? <>
          <AppText variant="section">Konfirmasi pengiriman</AppText>
          <AppText variant="label">{label(audience)} · {preview.count} perangkat</AppText>
          <AppText variant="detail" tone="muted">Server akan memeriksa kembali penerima aktif saat memproses antrean.</AppText>
        </> : <>
          <AppText variant="label">Penerima notifikasi komunitas</AppText>
          <View style={styles.options}>
            {audiences.map(value => (
              <Pressable key={value} disabled={!editable} accessibilityRole="button"
                accessibilityState={{ selected: value === audience }}
                onPress={() => { setAudience(value); setMessage(""); if (value !== "device") setToken(""); }}
                style={[styles.option, value === audience && styles.selected]}>
                <AppText variant="detail" tone={value === audience ? "pressed" : "text"}>{label(value)}</AppText>
              </Pressable>
            ))}
          </View>
          {audience === "device" && <>
            <Field label="Token perangkat" secureTextEntry autoCorrect={false} autoCapitalize="none"
              editable={editable} placeholder="Token Expo atau FCM" value={token} onChangeText={setToken} />
            <AppText variant="detail" tone="muted">Salin token dari Profil → Perangkat saya di HP penerima. Jangan masukkan kunci server.</AppText>
          </>}
          <PushFields title={title} body={body} setTitle={setTitle} setBody={setBody} editable={editable} />
        </>}
        <PushPreview title={title} body={body} />
        {!!message && <AppText accessibilityLiveRegion="polite" variant="detail" tone="muted">{message}</AppText>}
        <Button label={preview ? "Konfirmasi dan kirim" : "Pratinjau dan cek penerima"} loading={busy} onPress={submit} />
        {preview && <Button variant="secondary" label="Kembali mengedit" disabled={busy}
          onPress={() => { setPreview(undefined); setMessage(""); }} />}
      </PushScreen>}
    </>
  );
}

const styles = StyleSheet.create({
  options: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  option: { minHeight: layout.controlHeight, justifyContent: "center", paddingHorizontal: space.md,
    borderRadius: radius.control, borderWidth: 1, borderColor: colors.border },
  selected: { backgroundColor: colors.tint, borderColor: colors.primary },
});
