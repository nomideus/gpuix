import { createContext, createElement, useContext, useMemo } from "react"
import type { ReactNode } from "react"
import { GLASS_SURFACES } from "@gpuix/native/glass"
import type { GlassAppearance, GlassSurfaceTokens } from "@gpuix/native/glass"

export { GLASS_OPTICS_PRESETS, GLASS_RADII, GLASS_SURFACES } from "@gpuix/native/glass"
export type {
  GlassAppearance,
  GlassPresetName,
  GlassSurfaceTokens,
} from "@gpuix/native/glass"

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
