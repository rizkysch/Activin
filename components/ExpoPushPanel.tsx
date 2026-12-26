import { AdminMenuItem, PushFields, PushPreview, PushScreen } from "./AdminPushUI";
import { useRef, useState } from "react";
import { Keyboard, Pressable, View } from "react-native";
import { AppText, Button, Field } from "./ui";
import { layout, space } from "./ui/theme";
import { checkTestReceipt, expoMessage, sendAdminExpoPush } from "../lib/pushNotifications";

export default function ExpoPushPanel() {
  const [open, setOpen] = useState(false);
  const [token, setToken] = useState("");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [preview, setPreview] = useState<ReturnType<typeof expoMessage>>();
  const [ticket, setTicket] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [details, setDetails] = useState(false);
  const locked = useRef(false);

  function reset() {
    setDetails(false);
    setToken("");
    setTitle("");
    setBody("");
    setPreview(undefined);
    setNotice("");
    setTicket("");
  }

  function review() {
    try {
      Keyboard.dismiss();
      setPreview(expoMessage(token, title, body));
      setNotice("");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Periksa data pesan.");
    }
  }

  async function submit() {
    if (locked.current || (!preview && !ticket)) return;
    locked.current = true;
    setBusy(true);
    setNotice("");
    try {
      if (ticket) {
        setNotice(await checkTestReceipt(ticket));
      } else if (preview) {
        const id = await sendAdminExpoPush(preview);
        reset();
        setTicket(id);
        setNotice("Expo menerima permintaan. Cek status untuk melihat respons penyedia push.");
      }
    } catch (error) {
      setNotice(error instanceof Error && !(error instanceof TypeError) ? error.message :
        ticket ? "Status belum dapat diperiksa. Coba lagi nanti." :
          "Pengiriman belum terkonfirmasi. Periksa HP penerima sebelum mencoba lagi.");
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }

  function close() {
    if (!ticket) reset();
    setDetails(false);
    setOpen(false);
  }

  return (
    <>
      <AdminMenuItem icon="paper-plane-outline" label="Expo Push" onPress={() => setOpen(true)}
        detail={ticket ? "Tiket tersedia · Cek status" : "Kirim langsung ke satu perangkat"} />
      {open && <PushScreen title="Expo Push" busy={busy} onClose={close}>
        {ticket ? <>
          <AppText variant="section">Status pengiriman</AppText>
          <AppText variant="detail" tone="muted">Tanda terima menunjukkan respons penyedia push. Pesan mungkin belum dibaca.</AppText>
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: details }}
            style={{ minHeight: layout.controlHeight, justifyContent: "center" }} onPress={() => setDetails(!details)}>
            <AppText variant="label" tone="pressed">{details ? "Sembunyikan tiket" : "Lihat tiket Expo"}</AppText>
          </Pressable>
          {details && <View style={{ gap: space.sm }}>
            <AppText selectable>{ticket}</AppText>
            <AppText variant="detail" tone="muted">Simpan tiket sebelum meninggalkan Panel Admin atau membuat pesan baru.</AppText>
          </View>}
        </> : <>
          {preview ? <>
            <AppText variant="section">Konfirmasi pengiriman</AppText>
            <AppText variant="detail" tone="muted">Satu perangkat · Token berakhir {preview.token.slice(-7, -1)}</AppText>
          </> : <>
            <Field label="Expo Push Token" secureTextEntry autoCapitalize="none" autoCorrect={false}
              placeholder="ExponentPushToken[…]" value={token} onChangeText={setToken} />
            <AppText variant="detail" tone="muted">Aktifkan Notifikasi komunitas di HP penerima. Salin token dari Profil → Perangkat saya → Ambil Expo.</AppText>
            <PushFields title={title} body={body} setTitle={setTitle} setBody={setBody} editable={!busy} />
          </>}
          <PushPreview title={preview?.title ?? title} body={preview?.body ?? body} />
        </>}
        {!!notice && <AppText variant="detail" accessibilityLiveRegion="polite" tone="muted">{notice}</AppText>}
        <Button label={ticket ? "Cek status pengiriman" : preview ? "Kirim ke satu perangkat" : "Tinjau pesan"}
          loading={busy} onPress={ticket || preview ? () => void submit() : review} />
        {!!(preview || ticket) && <Button variant="secondary" disabled={busy} label={ticket ? "Buat pesan baru" : "Edit pesan"}
          onPress={() => { if (ticket) reset(); else { setPreview(undefined); setNotice(""); } }} />}
      </PushScreen>}
    </>
  );
}
