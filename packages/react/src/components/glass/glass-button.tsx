import { forwardRef } from "react"
import type { ReactElement, ReactNode } from "react"
import type { PublicInstance, StyleDesc } from "../../types/host.js"
import { buttonProps } from "../button.js"
import { GlassLayer } from "./glass-layer.js"
import type { GlassLayerProps } from "./glass-layer.js"
import { GLASS_OPTICS_PRESETS, GLASS_RADII, useGlassTheme } from "./tokens.js"

export type GlassButtonVariant = "clear" | "tinted" | "prominent"
export type GlassButtonSize = "sm" | "md" | "lg"

export interface GlassButtonProps
  extends Omit<GlassLayerProps, "variant" | "children"> {
  variant?: GlassButtonVariant
  size?: GlassButtonSize
  accentColor?: string
  loading?: boolean
  children?: ReactNode
}

const SIZE_STYLES: Record<
  GlassButtonSize,
  { height: number; paddingLeft: number; paddingRight: number; fontSize: number; gap: number }
> = {
  sm: { height: 32, paddingLeft: 14, paddingRight: 14, fontSize: 13, gap: 6 },
  md: { height: 40, paddingLeft: 18, paddingRight: 18, fontSize: 14, gap: 8 },
  lg: { height: 48, paddingLeft: 24, paddingRight: 24, fontSize: 16, gap: 10 },
}

export const GlassButton = forwardRef<PublicInstance, GlassButtonProps>(
  function GlassButton(
    {
      variant = "clear",
      size = "md",
      accentColor = "#0a84ff",
      disabled = false,
      loading = false,
      interactive,
      cohesion,
      cohesionGroup,
      style,
      onClick,
      onKeyDown,
      onKeyUp,
      tabIndex,
      role,
      children,
      ...rest
    },
    ref
  ): ReactElement {
    const { surface } = useGlassTheme()
    const isDisabled = disabled || loading
    const sizeMetrics = SIZE_STYLES[size]

    const resolvedMaterial = variant === "tinted" ? "tinted" : "clear"
    const tintColor =
      rest.tintColor ??
      rest.optics?.tintColor ??
      (variant === "prominent"
        ? accentColor
        : variant === "tinted"
          ? surface.tintColor
          : surface.clearTintColor)
    const tintAlpha =
      rest.tintAlpha ??
      rest.optics?.tintAlpha ??
      (variant === "prominent" ? 0.44 : variant === "tinted" ? surface.tintedButtonAlpha : 0.08)

    const textColor = variant === "prominent" ? "#ffffff" : surface.textColor
    const buttonStyle: StyleDesc = {
      display: "flex",
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: sizeMetrics.gap,
      height: sizeMetrics.height,
      paddingLeft: sizeMetrics.paddingLeft,
      paddingRight: sizeMetrics.paddingRight,
      borderRadius: GLASS_RADII.pill,
      color: textColor,
      fontSize: sizeMetrics.fontSize,
      fontWeight: "600",
      userSelect: "none",
      cursor: isDisabled ? "default" : "pointer",
      opacity: isDisabled ? 0.52 : 1,
      ...style,
    }

    const renderedChildren =
      typeof children === "string" || typeof children === "number" ? (
        <text style={{ color: textColor, fontSize: sizeMetrics.fontSize, fontWeight: "600" }}>
          {String(children)}
        </text>
      ) : (
        children
      )

    return (
      <GlassLayer
        ref={ref}
        defaults={GLASS_OPTICS_PRESETS.button}
        {...rest}
        variant={variant === "tinted" ? "tinted" : "clear"}
        material={resolvedMaterial}
        bendMode={rest.bendMode ?? "edge"}
        tintColor={tintColor}
        // The opaque reduced-transparency surface paints surfaceColor; a
        // prominent button keeps its accent there, or its white text vanishes.
        surfaceColor={
          rest.surfaceColor ??
          rest.optics?.surfaceColor ??
          (variant === "prominent" ? accentColor : undefined)
        }
        tintAlpha={tintAlpha}
        interactive={interactive ?? !isDisabled}
        disabled={isDisabled}
        cohesion={cohesion}
        cohesionGroup={cohesionGroup}
        {...buttonProps({ disabled: isDisabled, onClick, onKeyDown, onKeyUp })}
        role={role ?? "button"}
        aria-disabled={isDisabled || undefined}
        tabIndex={isDisabled ? -1 : (tabIndex ?? 0)}
        style={buttonStyle}
      >
        {renderedChildren}
      </GlassLayer>
    )
  }
)
