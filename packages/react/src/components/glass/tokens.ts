import { createContext, createElement, useContext, useMemo } from "react"
import type { ReactNode } from "react"
import type { GlassProps } from "../../types/host.js"

export type GlassAppearance = "light" | "dark"

export const GLASS_RADII = {
  pill: 9999,
  card: 24,
  dialog: 28,
  control: 16,
  tabList: 9999,
  tab: 9999,
  thumb: 9999,
} as const

export interface GlassSurfaceTokens {
  surfaceColor: string
  tintColor: string
  clearTintColor: string
  borderColor: string
  outlineColor: string
  textColor: string
  mutedTextColor: string
  trackColor: string
  backdropScrim: string
}

export const GLASS_SURFACES: Record<GlassAppearance, GlassSurfaceTokens> = {
  light: {
    surfaceColor: "#f7f9fc",
    tintColor: "#eef2f8",
    clearTintColor: "#ffffff",
    borderColor: "rgba(255, 255, 255, 0.45)",
    outlineColor: "rgba(15, 23, 42, 0.09)",
    textColor: "#0f172a",
    mutedTextColor: "#475569",
    trackColor: "rgba(15, 23, 42, 0.14)",
    backdropScrim: "rgba(15, 23, 42, 0.22)",
  },
  dark: {
    surfaceColor: "#0f172a",
    tintColor: "#1e293b",
    clearTintColor: "#f8fafc",
    borderColor: "rgba(255, 255, 255, 0.24)",
    outlineColor: "rgba(255, 255, 255, 0.08)",
    textColor: "#f8fafc",
    mutedTextColor: "#94a3b8",
    trackColor: "rgba(255, 255, 255, 0.18)",
    backdropScrim: "rgba(2, 6, 23, 0.42)",
  },
}

export type GlassPresetName =
  | "clear"
  | "tinted"
  | "button"
  | "card"
  | "lens"
  | "dialog"
  | "knob"
  | "thumb"

export const GLASS_OPTICS_PRESETS: Record<GlassPresetName, Partial<GlassProps>> = {
  clear: {
    material: "clear",
    bendMode: "edge",
    refract: 37,
    dispersion: 0.12,
    frost: 0,
    blur: 0,
    tintAlpha: 0.06,
    rim: 1,
    caustic: 1,
    mirror: 1,
    shadowOpacity: 0.14,
  },
  tinted: {
    material: "tinted",
    bendMode: "edge",
    frost: 0.24,
    edgeClear: 0.62,
    tintAlpha: 0.24,
    rim: 0.85,
    mirror: 0.25,
    shadowOpacity: 0.1,
  },
  button: {
    material: "clear",
    bendMode: "edge",
    refract: 37,
    dispersion: 0.12,
    frost: 0,
    blur: 0,
    tintAlpha: 0.07,
    shadowOpacity: 0.14,
    shadowSoftness: 30,
    shadowOffset: 18,
    interactive: true,
    pressScale: 0.055,
    pressGlow: 0.28,
    cursorLight: true,
    pull: 6,
  },
  card: {
    material: "clear",
    bendMode: "radial",
    refract: 28,
    radial: 0.032,
    bevel: 24,
    blur: 18,
    blurMix: 1,
    frost: 0.12,
    tintAlpha: 0.12,
    dispersion: 0.08,
    saturation: 1.12,
    rim: 0.9,
    innerShading: 0.85,
    shadowOpacity: 0.16,
    shadowSoftness: 38,
    shadowOffset: 24,
  },
  lens: {
    material: "clear",
    bendMode: "bezel",
    bezelDepth: 12,
    bezelBend: 10,
    bezelZoom: 1.06,
    bezelShine: 0.35,
    dispersion: 0.1,
    blur: 0,
    tintAlpha: 0.05,
    shadowOpacity: 0.12,
    shadowSoftness: 24,
    shadowOffset: 12,
  },
  dialog: {
    material: "clear",
    bendMode: "radial",
    refract: 30,
    radial: 0.036,
    bevel: 24,
    blur: 24,
    blurMix: 1,
    frost: 0.16,
    tintAlpha: 0.16,
    dispersion: 0.09,
    saturation: 1.15,
    rim: 1.05,
    shadowOpacity: 0.22,
    shadowSoftness: 44,
    shadowOffset: 28,
  },
  knob: {
    material: "clear",
    bendMode: "bezel",
    bezelDepth: 8,
    bezelBend: 9,
    bezelZoom: 1.08,
    bezelShine: 0.4,
    frost: 0.35,
    tintAlpha: 0.35,
    shadowOpacity: 0.14,
    shadowSoftness: 20,
    shadowOffset: 10,
    interactive: true,
    pressScale: 0.08,
    pressGlow: 0.22,
  },
  thumb: {
    material: "clear",
    bendMode: "bezel",
    bezelDepth: 9,
    bezelBend: 10,
    bezelZoom: 1.1,
    bezelShine: 0.45,
    frost: 0.32,
    tintAlpha: 0.32,
    shadowOpacity: 0.15,
    shadowSoftness: 22,
    shadowOffset: 10,
    interactive: true,
    pressScale: 0.09,
    pressGlow: 0.25,
  },
}

export interface GlassThemeValue {
  appearance: GlassAppearance
  surface: GlassSurfaceTokens
}

export const GlassThemeContext = createContext<GlassThemeValue>({
  appearance: "light",
  surface: GLASS_SURFACES.light,
})

export function useGlassTheme(): GlassThemeValue {
  return useContext(GlassThemeContext)
}

export interface GlassProviderProps {
  appearance?: GlassAppearance
  surface?: Partial<GlassSurfaceTokens>
  children?: ReactNode
}

export function GlassProvider({
  appearance = "light",
  surface,
  children,
}: GlassProviderProps) {
  const value = useMemo<GlassThemeValue>(() => {
    const base = GLASS_SURFACES[appearance]
    return {
      appearance,
      surface: surface ? { ...base, ...surface } : base,
    }
  }, [appearance, surface])

  return createElement(GlassThemeContext.Provider, { value }, children)
}
