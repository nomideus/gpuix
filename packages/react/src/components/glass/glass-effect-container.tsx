import { createElement, forwardRef } from "react"
import type { ReactElement, ReactNode } from "react"
import type { GlassGroupProps, PublicInstance } from "../../types/host.js"

export interface GlassEffectContainerProps extends GlassGroupProps {
  children?: ReactNode
}

/**
 * Groups descendant Liquid Glass surfaces so sibling lenses share one backdrop
 * snapshot and do not see each other, even when their blur and refraction
 * reach overlaps. A lens nested on something drawn inside the group, such as a
 * slider on a `GlassCard`, still takes a new snapshot so it shows the card.
 * Portaled/deferred overlays (`GlassDialog`, `GlassPopover`, `GlassMenu`,
 * `GlassSelect`, `GlassToaster`) still capture fresh snapshots on top.
 */
export const GlassEffectContainer = forwardRef<PublicInstance, GlassEffectContainerProps>(
  function GlassEffectContainer({ children, ...props }, ref): ReactElement {
    return createElement("glassgroup", { ...props, ref }, children)
  }
)
