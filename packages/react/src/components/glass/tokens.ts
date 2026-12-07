import {
  createContext,
  createElement,
  useContext,
  useMemo,
  useSyncExternalStore,
} from "react"
import type { ReactNode } from "react"
import {
  GLASS_SURFACES,
  glassTempo,
  onGlassTempo,
  resolveGlassTempo,
} from "@gpuix/native/glass"
import type {
  GlassAppearance,
  GlassSurfaceTokens,
  GlassTempo,
} from "@gpuix/native/glass"

export {
  GLASS_OPTICS_PRESETS,
  GLASS_RADII,
  GLASS_SURFACES,
  QUICK,
  glassDurationMs,
  glassTempo,
  onGlassTempo,
  resolveGlassTempo,
  setGlassTempo,
} from "@gpuix/native/glass"
export type {
  GlassAppearance,
  GlassPresetName,
  GlassSurfaceTokens,
  GlassTempo,
} from "@gpuix/native/glass"

export interface GlassThemeValue {
  appearance: GlassAppearance
  surface: GlassSurfaceTokens
  reducedMotion: boolean
  reducedTransparency: boolean
  tempo?: GlassTempo
}

export const GlassThemeContext = createContext<GlassThemeValue>({
  appearance: "light",
  surface: GLASS_SURFACES.light,
  reducedMotion: false,
  reducedTransparency: false,
  tempo: undefined,
})

export function useGlassTheme(): GlassThemeValue {
  return useContext(GlassThemeContext)
}

export function useGlassTempo(override?: GlassTempo): GlassTempo {
  const { tempo: contextTempo } = useGlassTheme()
  const globalTempo = useSyncExternalStore(onGlassTempo, glassTempo, glassTempo)
  return override ?? contextTempo ?? resolveGlassTempo(globalTempo)
}

export interface GlassProviderProps {
  appearance?: GlassAppearance
  surface?: Partial<GlassSurfaceTokens>
  reducedMotion?: boolean
  reducedTransparency?: boolean
  tempo?: GlassTempo
  children?: ReactNode
}

export function GlassProvider({
  appearance = "light",
  surface,
  reducedMotion,
  reducedTransparency,
  tempo,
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
      tempo: tempo ?? parent.tempo,
    }
  }, [
    appearance,
    surface,
    parent.reducedMotion,
    parent.reducedTransparency,
    parent.tempo,
    reducedMotion,
    reducedTransparency,
    tempo,
  ])

  return createElement(GlassThemeContext.Provider, { value }, children)
}
