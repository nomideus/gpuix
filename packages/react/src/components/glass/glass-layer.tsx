import { createElement, forwardRef } from "react"
import type { ReactElement, ReactNode } from "react"
import type { GlassProps, PublicInstance, StyleDesc } from "../../types/host.js"
import { GLASS_OPTICS_PRESETS, GLASS_RADII, useGlassTheme } from "./tokens.js"

export type GlassLayerVariant = "clear" | "tinted" | "card" | "pill" | "lens"

export interface GlassLayerProps extends GlassProps {
  variant?: GlassLayerVariant
  /**
   * Optics below `optics` and the explicit props. Components put their preset
   * here so a caller's `optics={{ refract: 50 }}` still wins over it.
   */
  defaults?: Partial<GlassProps>
  children?: ReactNode
}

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

/** Drops `undefined`, so an unset prop never hides a preset or `optics` value. */
function defined<T extends object>(props: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(props).filter(([, value]) => value !== undefined)
  ) as Partial<T>
}

export const GlassLayer = forwardRef<PublicInstance, GlassLayerProps>(
  function GlassLayer(
    { variant = "clear", defaults, optics, style, children, ...explicit },
    ref
  ): ReactElement {
    const { surface } = useGlassTheme()
    const own = defined(explicit)
    const material =
      own.material ?? defaults?.material ?? variantDefaults(variant).preset.material ?? "clear"
    // A clear variant switched to the tinted material takes the tinted preset,
    // so its tint stays translucent instead of inheriting the clear 0.06.
    const { preset, radius } = variantDefaults(
      variant === "clear" && material === "tinted" ? "tinted" : variant
    )
    // Lowest to highest: variant preset, component defaults, `optics`, explicit props.
    const resolved: GlassProps = { ...preset, ...defaults, ...optics, ...own }

    const hostProps: GlassProps & { ref?: typeof ref } = {
      ...resolved,
      material,
      bendMode: resolved.bendMode ?? "edge",
      surfaceColor: resolved.surfaceColor ?? surface.surfaceColor,
      tintColor:
        resolved.tintColor ??
        (material === "tinted" ? surface.tintColor : surface.clearTintColor),
      tintAlpha: resolved.tintAlpha ?? (material === "tinted" ? 0.24 : 0.06),
      borderColor: resolved.borderColor ?? surface.borderColor,
      outlineColor: resolved.outlineColor ?? surface.outlineColor,
      style: { borderRadius: radius, ...style } satisfies StyleDesc,
      ref,
    }

    return createElement("glass", hostProps, children)
  }
)
