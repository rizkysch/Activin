import { useEffect, useState } from "react";
import { ActivityIndicator, Text, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import ActivityCollection from "../components/ActivityCollection";
import AuthGuard from "../components/AuthGuard";
import { fetchActivityById } from "../data/activity";
import type { Activity } from "../types/activity";

export default function Organizer() {
  const { activityId } = useLocalSearchParams<{ activityId: string }>();
  return <AuthGuard><History key={activityId} id={Number(activityId)} /></AuthGuard>;
}

function History({ id }: { id: number }) {
  const [source, setSource] = useState<Activity | null>();
  useEffect(() => {
    let active = true;
    if (!Number.isSafeInteger(id) || id < 1) {
      setSource(null);
      return;
    }
    void fetchActivityById(id).then(activity => {
      if (active) setSource(activity);
    }).catch(() => { if (active) setSource(null); });
    return () => { active = false; };
  }, [id]);
  if (source === undefined) return <ActivityIndicator style={{ flex: 1 }} />;
  if (!source?.organizerId) return <Text style={{ padding: 20 }}>Profil penyelenggara tidak tersedia.</Text>;
  return (
    <View style={{ flex: 1, maxWidth: 760, width: "100%", alignSelf: "center" }}>
      <ActivityCollection kind="public" owner={source.organizerId} heading={source.title} />
    </View>
  );
}
