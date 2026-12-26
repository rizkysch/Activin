import { useState } from "react";
import {
  ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View,
  type PressableProps, type TextInputProps, type TextProps,
} from "react-native";
import { colors, layout, radius, space, useTypography } from "./theme";

type AppTextProps = TextProps & {
  variant?: keyof ReturnType<typeof useTypography>;
  tone?: keyof typeof colors;
};

export function AppText({ variant = "body", tone = "text", style, ...props }: AppTextProps) {
  const type = useTypography();
  return <Text {...props} style={[type[variant], { color: colors[tone] }, style]} />;
}

type ButtonProps = Omit<PressableProps, "children" | "style"> & {
  label: string;
  loading?: boolean;
  variant?: "primary" | "secondary" | "danger";
};

export function Button({ label, loading = false, variant = "primary", disabled, ...props }: ButtonProps) {
  const inactive = loading || !!disabled;
  const tone = variant === "primary" ? "surface" : variant === "danger" ? "dangerText" : "primary";
  return (
    <Pressable {...props} accessibilityRole="button" accessibilityLabel={props.accessibilityLabel ?? label}
      disabled={inactive} accessibilityState={{ ...props.accessibilityState, disabled: inactive, busy: loading }}
      style={({ pressed }) => [
        styles.button, styles[variant],
        pressed && !inactive && { backgroundColor: variant === "primary" ? colors.pressed :
          variant === "danger" ? colors.dangerSurface : colors.tint },
        inactive && !loading && { opacity: 0.55 },
      ]}>
      {loading ? <ActivityIndicator color={colors[tone]} /> :
        <AppText variant="label" tone={tone} style={{ textAlign: "center" }}>{label}</AppText>}
    </Pressable>
  );
}

export function Field({ label, style, onFocus, onBlur, ...props }: TextInputProps & { label: string }) {
  const [focused, setFocused] = useState(false);
  const type = useTypography();
  return (
    <View style={{ gap: space.sm }}>
      <AppText variant="label">{label}</AppText>
      <TextInput accessibilityLabel={label} placeholderTextColor={colors.secondary}
        selectionColor={colors.primary} underlineColorAndroid="transparent" {...props}
        onFocus={event => { setFocused(true); onFocus?.(event); }}
        onBlur={event => { setFocused(false); onBlur?.(event); }}
        style={[type.body, styles.input, focused && { borderColor: colors.primary }, style]} />
    </View>
  );
}

export function Notice({ message, error }: { message: string; error: boolean }) {
  return (
    <View accessibilityLiveRegion="polite" style={[styles.notice,
      { backgroundColor: error ? colors.dangerSurface : colors.successSurface }]}>
      <AppText variant="detail" tone={error ? "dangerText" : "successText"}>{message}</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: layout.controlHeight, paddingHorizontal: space.lg, paddingVertical: space.md,
    alignItems: "center", justifyContent: "center", borderRadius: radius.control,
  },
  primary: { backgroundColor: colors.primary },
  secondary: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  danger: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  input: {
    minHeight: layout.controlHeight, paddingHorizontal: space.md, paddingVertical: space.sm,
    borderWidth: 1, borderRadius: radius.control, borderColor: colors.outline,
    color: colors.text, backgroundColor: colors.surface,
  },
  notice: { marginTop: space.lg, padding: space.md, borderRadius: radius.small },
});
