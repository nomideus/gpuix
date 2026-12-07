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
  reducedMotion: boolean
  reducedTransparency: boolean
}

export const GlassThemeContext = createContext<GlassThemeValue>({
  appearance: "light",
  surface: GLASS_SURFACES.light,
  reducedMotion: false,
  reducedTransparency: false,
})

export function useGlassTheme(): GlassThemeValue {
  return useContext(GlassThemeContext)
}

export interface GlassProviderProps {
  appearance?: GlassAppearance
  surface?: Partial<GlassSurfaceTokens>
  reducedMotion?: boolean
  reducedTransparency?: boolean
  children?: ReactNode
}

export function GlassProvider({
  appearance = "light",
  surface,
  reducedMotion,
  reducedTransparency,
  children,
}: GlassProviderProps) {
  const parent = useGlassTheme()
  const value = useMemo<GlassThemeValue>(() => {
    const base = GLASS_SURFACES[appearance]
    return {
      appearance,
      surface: surface ? { ...base, ...surface } : base,
      reducedMotion: parent.reducedMotion || reducedMotion === true,
      reducedTransparency: parent.reducedTransparency || reducedTransparency === true,
    }
  }, [appearance, surface, parent.reducedMotion, parent.reducedTransparency, reducedMotion, reducedTransparency])

  return createElement(GlassThemeContext.Provider, { value }, children)
}
