// SAHRIEL CAHYA ALFAREZI 202410370110153
import { useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  Text,
  TextInput,
  View,
} from "react-native";
import { getSupabaseClient } from "../lib/supabase";

type Feedback = {
  kind: "success" | "error";
  message: string;
};

export default function Notes() {
  const [content, setContent] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [feedback, setFeedback] = useState<Feedback | null>(null);

  const handleSave = async () => {
    const trimmedContent = content.trim();
    if (!trimmedContent) {
      setFeedback({ kind: "error", message: "Teks catatan tidak boleh kosong." });
      return;
    }

    setIsSaving(true);
    setFeedback(null);

    try {
      const { error } = await getSupabaseClient()
        .from("Notes")
        .insert({ conten: trimmedContent });

      if (error) {
        throw error;
      }

      setContent("");
      setFeedback({ kind: "success", message: "Catatan berhasil disimpan." });
    } catch (error: unknown) {
      setFeedback({
        kind: "error",
        message:
          error instanceof Error ? error.message : "Gagal menyimpan catatan.",
      });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <View
      style={{
        flex: 1,
        width: "100%",
        maxWidth: 720,
        alignSelf: "center",
        padding: 20,
      }}
    >
      <Text style={{ color: "#142443", fontSize: 24, fontWeight: "800" }}>
        Catatan baru
      </Text>
      <Text style={{ marginTop: 6, color: "#68758a", fontSize: 15 }}>
        Tulis catatan yang ingin kamu simpan.
      </Text>
      <TextInput
        accessibilityLabel="Isi catatan"
        multiline
        placeholder="Tulis catatan di sini..."
        placeholderTextColor="#9ca3af"
        textAlignVertical="top"
        value={content}
        onChangeText={(value) => {
          setContent(value);
          setFeedback(null);
        }}
        style={{
          minHeight: 180,
          marginTop: 20,
          padding: 14,
          borderWidth: 1,
          borderColor: "#e2e8f0",
          borderRadius: 12,
          backgroundColor: "white",
          color: "#142443",
        }}
      />
      <Pressable
        accessibilityRole="button"
        disabled={isSaving}
        onPress={() => void handleSave()}
        style={{
          minHeight: 48,
          marginTop: 12,
          alignItems: "center",
          justifyContent: "center",
          paddingHorizontal: 14,
          borderRadius: 12,
          backgroundColor: isSaving ? "#93c5fd" : "#2f80ed",
        }}
      >
        {isSaving ? (
          <ActivityIndicator color="white" />
        ) : (
          <Text style={{ color: "white", fontWeight: "700" }}>Simpan</Text>
        )}
      </Pressable>
      {feedback ? (
        <Text
          accessibilityLiveRegion="polite"
          style={{
            marginTop: 12,
            color: feedback.kind === "success" ? "#166534" : "#b91c1c",
            lineHeight: 20,
          }}
        >
          {feedback.message}
        </Text>
      ) : null}
    </View>
  );
}
