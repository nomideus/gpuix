import { createElement, forwardRef } from "react"
import type { ReactElement, ReactNode } from "react"
import type { GlassGroupProps, PublicInstance } from "../../types/host.js"

export interface GlassEffectContainerProps extends GlassGroupProps {
  children?: ReactNode
}

/**
 * Groups descendant Liquid Glass surfaces so sibling and nested lenses share a
 * single backdrop snapshot without splitting render passes or refracting each
 * other. Portaled/deferred overlays (`GlassDialog`, `GlassPopover`, `GlassMenu`,
 * `GlassSelect`, `GlassToaster`) still capture fresh snapshots on top.
 */
export const GlassEffectContainer = forwardRef<PublicInstance, GlassEffectContainerProps>(
  function GlassEffectContainer({ children, ...props }, ref): ReactElement {
    return createElement("glassgroup", { ...props, ref }, children)
  }
)
