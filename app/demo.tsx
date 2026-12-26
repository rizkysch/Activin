import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, Share, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import * as Contacts from "expo-contacts";
import * as Notifications from "expo-notifications";
import { scheduleTestNotification } from "@/lib/deviceAccess";
import { router } from "expo-router";


export default function DemoScreen() {
    const [notificationReceivedAt, setNotificationReceivedAt] = useState<Date | null>(null);
}

