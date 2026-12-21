import * as Haptics from "expo-haptics";

export type HapticFeedbackKind = "selection" | "impact" | "success" | "error";

export function performHapticFeedback(kind: HapticFeedbackKind): void {
  const feedback =
    kind === "selection"
      ? Haptics.selectionAsync()
      : kind === "impact"
        ? Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
        : Haptics.notificationAsync(
            kind === "success"
              ? Haptics.NotificationFeedbackType.Success
              : Haptics.NotificationFeedbackType.Error,
          );

  void feedback.catch((error: unknown) => {
    console.warn("Haptic feedback tidak tersedia:", error);
  });
}
