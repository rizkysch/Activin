import { createContext, useContext } from "react";
import type { TextStyle } from "react-native";

export const colors = {
  primary: "#2563EB", pressed: "#1D4ED8", tint: "#EFF6FF",
  text: "#0F172A", secondary: "#64748B", muted: "#475569",
  background: "#F8FAFC", surface: "#FFFFFF", border: "#E2E8F0", outline: "#94A3B8",
  success: "#059669", successText: "#047857", successSurface: "#ECFDF5",
  danger: "#DC2626", dangerText: "#B91C1C", dangerSurface: "#FEF2F2",
} as const;

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 24, section: 32 } as const;
export const radius = { small: 8, control: 12, surface: 16 } as const;
export const layout = { controlHeight: 48, contentWidth: 760, formWidth: 480, tabBarHeight: 68 } as const;

export const fonts = {
  InterRegular: require("../../assets/fonts/inter_regular.ttf"),
  InterSemiBold: require("../../assets/fonts/inter_semibold.ttf"),
  InterBold: require("../../assets/fonts/inter_bold.ttf"),
};

function scale(loaded: boolean) {
  const regular: TextStyle = loaded ? { fontFamily: "InterRegular" } : { fontWeight: "400" };
  const semibold: TextStyle = loaded ? { fontFamily: "InterSemiBold" } : { fontWeight: "600" };
  const bold: TextStyle = loaded ? { fontFamily: "InterBold" } : { fontWeight: "700" };
  return {
    title: { ...bold, fontSize: 28, lineHeight: 36, letterSpacing: -0.7 },
    section: { ...semibold, fontSize: 19, lineHeight: 26, letterSpacing: -0.3 },
    body: { ...regular, fontSize: 16, lineHeight: 24 },
    label: { ...semibold, fontSize: 15, lineHeight: 21 },
    detail: { ...regular, fontSize: 14, lineHeight: 21 },
    caption: { ...regular, fontSize: 12, lineHeight: 18 },
  };
}

export const typography = { system: scale(false), inter: scale(true) };
export const TypographyContext = createContext(typography.system);
export const useTypography = () => useContext(TypographyContext);
