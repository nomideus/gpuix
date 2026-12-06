import { forwardRef } from "react"
import type { ReactElement, ReactNode } from "react"
import type { PublicInstance, StyleDesc } from "../../types/host.js"
import { GlassLayer } from "./glass-layer.js"
import type { GlassLayerProps } from "./glass-layer.js"
import { GLASS_OPTICS_PRESETS, GLASS_RADII, useGlassTheme } from "./tokens.js"

export interface GlassCardProps extends Omit<GlassLayerProps, "variant" | "children"> {
  elevation?: "low" | "medium" | "high"
  children?: ReactNode
}

const ELEVATION_SHADOW: Record<
  NonNullable<GlassCardProps["elevation"]>,
  { shadowOpacity: number; shadowSoftness: number; shadowOffset: number }
> = {
  low: { shadowOpacity: 0.1, shadowSoftness: 24, shadowOffset: 12 },
  medium: { shadowOpacity: 0.16, shadowSoftness: 38, shadowOffset: 24 },
  high: { shadowOpacity: 0.24, shadowSoftness: 50, shadowOffset: 30 },
}

export const GlassCard = forwardRef<PublicInstance, GlassCardProps>(
  function GlassCard(
    {
      elevation = "medium",
      material = "clear",
      bendMode = "radial",
      frost,
      blur,
      style,
      children,
      ...rest
    },
    ref
  ): ReactElement {
    const { surface } = useGlassTheme()
    const shadow = ELEVATION_SHADOW[elevation]

    const cardStyle: StyleDesc = {
      display: "flex",
      flexDirection: "column",
      gap: 12,
      padding: 20,
      borderRadius: GLASS_RADII.card,
      color: surface.textColor,
      ...style,
    }

    return (
      <GlassLayer
        ref={ref}
        {...GLASS_OPTICS_PRESETS.card}
        shadowOpacity={shadow.shadowOpacity}
        shadowSoftness={shadow.shadowSoftness}
        shadowOffset={shadow.shadowOffset}
        {...rest.optics}
        {...rest}
        variant="card"
        material={material}
        bendMode={bendMode}
        frost={frost ?? rest.optics?.frost ?? GLASS_OPTICS_PRESETS.card.frost}
        blur={blur ?? rest.optics?.blur ?? GLASS_OPTICS_PRESETS.card.blur}
        style={cardStyle}
      >
        {children}
      </GlassLayer>
    )
  }
)

export interface GlassCardSectionProps {
  style?: StyleDesc
  children?: ReactNode
}

export function GlassCardHeader({ style, children }: GlassCardSectionProps): ReactElement {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 4, ...style }}>
      {children}
    </div>
  )
}

export function GlassCardTitle({ style, children }: GlassCardSectionProps): ReactElement {
  const { surface } = useGlassTheme()
  const baseStyle: StyleDesc = {
    fontSize: 17,
    fontWeight: "700",
    color: surface.textColor,
    ...style,
  }
  if (typeof children === "string" || typeof children === "number") {
    return <text style={baseStyle}>{String(children)}</text>
  }
  return <div style={baseStyle}>{children}</div>
}

export function GlassCardDescription({
  style,
  children,
}: GlassCardSectionProps): ReactElement {
  const { surface } = useGlassTheme()
  const baseStyle: StyleDesc = {
    fontSize: 13,
    color: surface.mutedTextColor,
    ...style,
  }
  if (typeof children === "string" || typeof children === "number") {
    return <text style={baseStyle}>{String(children)}</text>
  }
  return <div style={baseStyle}>{children}</div>
}

export function GlassCardContent({ style, children }: GlassCardSectionProps): ReactElement {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10, ...style }}>
      {children}
    </div>
  )
}

export function GlassCardFooter({ style, children }: GlassCardSectionProps): ReactElement {
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "flex-end",
        gap: 8,
        paddingTop: 4,
        ...style,
      }}
    >
      {children}
    </div>
  )
}
