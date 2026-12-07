/**
 * Framework-neutral Liquid Glass tokens and prop resolution, shared by the
 * `@gpuix/react` and `@gpuix/solid` glass components.
 */

import type { GlassProps } from "./host.js"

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
  /** `tintAlpha` of the tinted material. Lower on dark, where the dark tint would hide the backdrop. */
  tintedAlpha: number
  /** `tintAlpha` of a tinted `GlassButton`. */
  tintedButtonAlpha: number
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
    tintedAlpha: 0.24,
    tintedButtonAlpha: 0.34,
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
    tintedAlpha: 0.12,
    tintedButtonAlpha: 0.2,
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
    // No tintAlpha: it comes from the surface's `tintedAlpha`, per appearance.
    rim: 0.85,
    mirror: 0.25,
    shadowOpacity: 0.1,
  },
  // No material, frost or blur: those come from the button variant's preset, so
  // a tinted button keeps the tinted frost.
  button: {
    bendMode: "edge",
    refract: 37,
    dispersion: 0.12,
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

export type GlassLayerVariant = "clear" | "tinted" | "card" | "pill" | "lens"

function variantDefaults(variant: GlassLayerVariant): {
  preset: Partial<GlassProps>
  radius: number
} {
  switch (variant) {
    case "tinted":
      return { preset: GLASS_OPTICS_PRESETS.tinted, radius: GLASS_RADII.control }
    case "card":
      return { preset: GLASS_OPTICS_PRESETS.card, radius: GLASS_RADII.card }
    case "pill":
      return { preset: GLASS_OPTICS_PRESETS.clear, radius: GLASS_RADII.pill }
    case "lens":
      return { preset: GLASS_OPTICS_PRESETS.lens, radius: GLASS_RADII.tab }
    case "clear":
    default:
      return { preset: GLASS_OPTICS_PRESETS.clear, radius: GLASS_RADII.control }
  }
}

export interface ResolveGlassLayerOptions {
  variant?: GlassLayerVariant
  /** Component preset, below `optics`. */
  defaults?: Partial<GlassProps>
  optics?: GlassProps["optics"]
  /** Props the caller set. `undefined` values do not hide lower layers. */
  explicit: Partial<GlassProps>
  surface: GlassSurfaceTokens
}

/**
 * The `<glass>` props a `GlassLayer` sends. Lowest to highest: variant preset,
 * component `defaults`, `optics`, explicit props, then theme colors for
 * anything still unset. `radius` is the variant's default `borderRadius`.
 */
export function resolveGlassLayerProps(options: ResolveGlassLayerOptions): {
  props: GlassProps
  radius: number
} {
  const variant = options.variant ?? "clear"
  const own = Object.fromEntries(
    Object.entries(options.explicit).filter(([, value]) => value !== undefined)
  ) as Partial<GlassProps>
  const material =
    own.material ??
    options.defaults?.material ??
    variantDefaults(variant).preset.material ??
    "clear"
  // A clear variant switched to the tinted material takes the tinted preset,
  // so its tint stays translucent instead of inheriting the clear 0.06.
  const { preset, radius } = variantDefaults(
    variant === "clear" && material === "tinted" ? "tinted" : variant
  )
  const resolved: GlassProps = { ...preset, ...options.defaults, ...options.optics, ...own }
  const { surface } = options
  return {
    radius,
    props: {
      ...resolved,
      material,
      bendMode: resolved.bendMode ?? "edge",
      surfaceColor: resolved.surfaceColor ?? surface.surfaceColor,
      tintColor:
        resolved.tintColor ??
        (material === "tinted" ? surface.tintColor : surface.clearTintColor),
      tintAlpha: resolved.tintAlpha ?? (material === "tinted" ? surface.tintedAlpha : 0.06),
      borderColor: resolved.borderColor ?? surface.borderColor,
      outlineColor: resolved.outlineColor ?? surface.outlineColor,
    },
  }
}

/** Clamp to `[min, max]` and snap to `step` from `min`. */
export function clampGlassSliderValue(
  raw: number,
  min: number,
  max: number,
  step: number
): number {
  const safeMax = max <= min ? min + 1 : max
  const clamped = Math.min(safeMax, Math.max(min, raw))
  if (step <= 0 || !Number.isFinite(step)) return clamped
  const stepped = min + Math.round((clamped - min) / step) * step
  return Math.min(safeMax, Math.max(min, Number(stepped.toFixed(6))))
}

/** The value a slider key moves to, or undefined for any other key. */
export function glassSliderKeyValue(
  key: string | undefined,
  value: number,
  min: number,
  max: number,
  step: number
): number | undefined {
  switch (key) {
    case "left":
    case "ArrowLeft":
    case "down":
    case "ArrowDown":
      return value - step
    case "right":
    case "ArrowRight":
    case "up":
    case "ArrowUp":
      return value + step
    case "home":
    case "Home":
      return min
    case "end":
    case "End":
      return max
    default:
      return undefined
  }
}

export type GlassTabDirection = "prev" | "next" | "first" | "last"

export function glassTabDirection(key: string | undefined): GlassTabDirection | undefined {
  switch (key) {
    case "left":
    case "ArrowLeft":
    case "up":
    case "ArrowUp":
      return "prev"
    case "right":
    case "ArrowRight":
    case "down":
    case "ArrowDown":
      return "next"
    case "home":
    case "Home":
      return "first"
    case "end":
    case "End":
      return "last"
    default:
      return undefined
  }
}

/** The enabled tab a direction key lands on, wrapping at the ends. */
export function nextGlassTab(
  tabs: ReadonlyArray<{ value: string; disabled: boolean }>,
  current: string,
  direction: GlassTabDirection
): string | undefined {
  const enabled = tabs.filter((tab) => !tab.disabled)
  if (enabled.length === 0) return undefined
  const index = enabled.findIndex((tab) => tab.value === current)
  const target =
    direction === "first"
      ? 0
      : direction === "last"
        ? enabled.length - 1
        : direction === "next"
          ? index >= 0 ? (index + 1) % enabled.length : 0
          : index >= 0 ? (index - 1 + enabled.length) % enabled.length : enabled.length - 1
  return enabled[target]?.value
}

export function isGlassActivateKey(key: string | undefined): boolean {
  return key === "enter" || key === "Enter" || key === "space" || key === " "
}

/** Shared switch gesture: a drag commits on release and consumes its trailing click. */
export class GlassSwitchDrag {
  private origin: { x: number; left: number } | undefined
  private position: number | undefined
  private suppressClick = false

  start(x: number, left: number): void {
    this.origin = { x, left }
    this.position = undefined
    this.suppressClick = false
  }

  move(x: number, min: number, max: number): number | undefined {
    if (!this.origin) return undefined
    const delta = x - this.origin.x
    if (this.position === undefined && Math.abs(delta) < 3) return undefined
    this.position = Math.max(min, Math.min(max, this.origin.left + delta))
    return this.position
  }

  end(): number | undefined {
    const position = this.position
    this.suppressClick ||= position !== undefined
    this.origin = undefined
    this.position = undefined
    return position
  }

  cancel(): void {
    // Disabling even before the drag threshold cancels the pending click.
    this.suppressClick ||= this.origin !== undefined
    this.origin = undefined
    this.position = undefined
  }

  takeClick(): boolean {
    const allowed = !this.suppressClick
    this.suppressClick = false
    return allowed
  }
}
