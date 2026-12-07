import { cloneElement, forwardRef, isValidElement } from "react"
import type { ReactElement, ReactNode } from "react"
import type { PublicInstance, StyleDesc } from "../../types/host.js"
import { buttonProps } from "../button.js"
import { GlassLayer } from "./glass-layer.js"
import type { GlassLayerProps } from "./glass-layer.js"
import {
  GLASS_OPTICS_PRESETS,
  GLASS_RADII,
  QUICK,
  useGlassTempo,
  useGlassTheme,
} from "./tokens.js"
import type { GlassTempo } from "./tokens.js"

export type GlassButtonVariant = "clear" | "tinted" | "prominent"
export type GlassButtonSize = "sm" | "md" | "lg" | "xl"

export interface GlassButtonProps
  extends Omit<GlassLayerProps, "variant" | "children" | "pull"> {
  variant?: GlassButtonVariant
  size?: GlassButtonSize
  accentColor?: string
  loading?: boolean
  icon?: ReactNode
  iconPosition?: "start" | "end"
  asChild?: boolean
  tempo?: GlassTempo
  tint?: number
  pull?: boolean | number
  children?: ReactNode
}

const SIZE_STYLES: Record<
  GlassButtonSize,
  { height: number; paddingLeft: number; paddingRight: number; fontSize: number; gap: number }
> = {
  sm: { height: 32, paddingLeft: 14, paddingRight: 14, fontSize: 13, gap: 6 },
  md: { height: 40, paddingLeft: 18, paddingRight: 18, fontSize: 14, gap: 8 },
  lg: { height: 48, paddingLeft: 24, paddingRight: 24, fontSize: 16, gap: 10 },
  xl: { height: 64, paddingLeft: 28, paddingRight: 28, fontSize: 18, gap: 12 },
}

export const GlassButton = forwardRef<PublicInstance, GlassButtonProps>(
  function GlassButton(
    {
      variant = "clear",
      size = "md",
      accentColor = "#0a84ff",
      disabled = false,
      loading = false,
      icon,
      iconPosition = "end",
      asChild = false,
      tempo: tempoProp,
      tint,
      pull = true,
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
    const resolvedTempo = useGlassTempo(tempoProp)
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
      tint ??
      (variant === "prominent" ? 0.44 : variant === "tinted" ? surface.tintedButtonAlpha : 0.08)

    const resolvedPull =
      typeof pull === "number" ? pull : pull === false ? 0 : GLASS_OPTICS_PRESETS.button.pull ?? 6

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

    const wrapNode = (node: ReactNode): ReactNode =>
      typeof node === "string" || typeof node === "number" ? (
        <text style={{ color: textColor, fontSize: sizeMetrics.fontSize, fontWeight: "600" }}>
          {String(node)}
        </text>
      ) : (
        node
      )

    const labelContent = wrapNode(children)
    const iconContent = icon !== undefined && icon !== null ? wrapNode(icon) : null

    const renderedChildren =
      asChild && isValidElement(children)
        ? cloneElement(children as ReactElement<Record<string, unknown>>, {
            style: {
              ...(typeof (children.props as Record<string, unknown>).style === "object"
                ? ((children.props as Record<string, unknown>).style as StyleDesc)
                : undefined),
              display: "flex",
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "center",
              gap: sizeMetrics.gap,
            },
          })
        : iconContent !== null
          ? iconPosition === "start"
            ? (
                <>
                  {iconContent}
                  {labelContent}
                </>
              )
            : (
                <>
                  {labelContent}
                  {iconContent}
                </>
              )
          : labelContent

    return (
      <GlassLayer
        ref={ref}
        defaults={{
          ...GLASS_OPTICS_PRESETS.button,
          ...(resolvedTempo === "quick"
            ? { pressScale: 0.045 * (QUICK.pressMs / 140) }
            : undefined),
        }}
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
        pull={resolvedPull}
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
