import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { useAuth } from "../contexts/AuthContext";
import AuthGuard from "../components/AuthGuard";
import ActivityCollection from "../components/ActivityCollection";

export default function MyActivities() {
  const { user } = useAuth();
  const [kind, setKind] = useState<"joined" | "hosted">("joined");
  return (
    <AuthGuard>
      <View style={{ flex: 1, width: "100%", maxWidth: 760, alignSelf: "center" }}>
        <View style={{ flexDirection: "row", backgroundColor: "#e1e9f5", padding: 4, borderRadius: 16, margin: 16, marginBottom: 0 }}>
          {(["joined", "hosted"] as const).map(tab => (
            <Pressable key={tab} accessibilityRole="tab" accessibilityState={{ selected: tab === kind }}
              onPress={() => setKind(tab)} style={{ flex: 1, paddingVertical: 14, alignItems: "center",
                backgroundColor: tab === kind ? "#155abe" : "transparent", borderRadius: 13 }}>
              <Text style={{ color: tab === kind ? "white" : "#354e73", fontWeight: "700" }}>
                {tab === "joined" ? "Saya ikuti" : "Saya buat"}
              </Text>
            </Pressable>
          ))}
        </View>
        {user && <ActivityCollection key={user.id + kind} kind={kind} owner={user.id} />}
      </View>
    </AuthGuard>
  );
}
