import { createElement, forwardRef } from "react"
import type { ReactElement, ReactNode } from "react"
import type { GlassProps, PublicInstance, StyleDesc } from "../../types/host.js"
import { GLASS_OPTICS_PRESETS, GLASS_RADII, useGlassTheme } from "./tokens.js"

export type GlassLayerVariant = "clear" | "tinted" | "card" | "pill" | "lens"

export interface GlassLayerProps extends GlassProps {
  variant?: GlassLayerVariant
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

export const GlassLayer = forwardRef<PublicInstance, GlassLayerProps>(
  function GlassLayer(
    {
      variant = "clear",
      material,
      bendMode,
      optics,
      style,
      surfaceColor,
      tintColor,
      tintAlpha,
      borderColor,
      outlineColor,
      children,
      ...rest
    },
    ref
  ): ReactElement {
    const { surface } = useGlassTheme()
    const { preset, radius } = variantDefaults(variant)
    const resolvedMaterial = material ?? preset.material ?? "clear"
    const defaultTint =
      resolvedMaterial === "tinted" ? surface.tintColor : surface.clearTintColor
    const defaultTintAlpha =
      variant === "clear" && resolvedMaterial === "tinted"
        ? (GLASS_OPTICS_PRESETS.tinted.tintAlpha ?? 0.24)
        : (preset.tintAlpha ?? (resolvedMaterial === "tinted" ? 0.24 : 0.06))

    const mergedStyle: StyleDesc = {
      borderRadius: radius,
      ...style,
    }

    const hostProps: GlassProps & { ref?: typeof ref } = {
      ...preset,
      ...optics,
      material: resolvedMaterial,
      bendMode: bendMode ?? preset.bendMode ?? "edge",
      surfaceColor: surfaceColor ?? optics?.surfaceColor ?? surface.surfaceColor,
      tintColor: tintColor ?? optics?.tintColor ?? defaultTint,
      tintAlpha: tintAlpha ?? optics?.tintAlpha ?? defaultTintAlpha,
      borderColor: borderColor ?? optics?.borderColor ?? surface.borderColor,
      outlineColor: outlineColor ?? optics?.outlineColor ?? surface.outlineColor,
      optics,
      ...rest,
      style: mergedStyle,
      ref,
    }

    return createElement("glass", hostProps, children)
  }
)
