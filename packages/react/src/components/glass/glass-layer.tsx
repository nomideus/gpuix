import { createElement, forwardRef } from "react"
import type { ReactElement, ReactNode } from "react"
import { resolveGlassLayerProps } from "@gpuix/native/glass"
import type { GlassLayerVariant } from "@gpuix/native/glass"
import type { GlassDroplet, GlassMorphFrom, GlassProps, PublicInstance } from "../../types/host.js"
import { useGlassTempo, useGlassTheme } from "./tokens.js"

export type { GlassDroplet, GlassLayerVariant, GlassMorphFrom }

export interface GlassLayerProps extends GlassProps {
  variant?: GlassLayerVariant
  /**
   * Optics below `optics` and the explicit props. Components put their preset
   * here so a caller's `optics={{ refract: 50 }}` still wins over it.
   */
  defaults?: Partial<GlassProps>
  children?: ReactNode
}

export const GlassLayer = forwardRef<PublicInstance, GlassLayerProps>(
  function GlassLayer(
    { variant, defaults, optics, style, children, ...explicit },
    ref
  ): ReactElement {
    const { surface, reducedMotion, reducedTransparency } = useGlassTheme()
    const resolvedTempo = useGlassTempo(explicit.tempo)
    const { props, radius } = resolveGlassLayerProps({
      variant,
      defaults,
      optics,
      explicit,
      surface,
    })
    return createElement(
      "glass",
      {
        ...props,
        tempo: resolvedTempo,
        reducedMotion: reducedMotion || props.reducedMotion,
        reducedTransparency: reducedTransparency || props.reducedTransparency,
        style: { borderRadius: radius, ...style },
        ref,
      },
      children
    )
  }
)
