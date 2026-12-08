import { cloneElement, forwardRef, isValidElement, useCallback, useEffect, useRef, useState } from "react"
import type { ReactElement, ReactNode } from "react"
import type { EventPayload } from "@gpuix/native"
import type { PublicInstance, StyleDesc } from "../../types/host.js"
import { buttonProps } from "../button.js"
import { GlassLayer } from "./glass-layer.js"
import type { GlassLayerProps } from "./glass-layer.js"
import { GlassSwap } from "./glass-swap.js"
import {
  GLASS_OPTICS_PRESETS,
  GLASS_RADII,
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
  /** Animate text changes with staggered GlassSwap wave (default `true`). */
  swap?: boolean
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
      swap = true,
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
    const [pendingAsync, setPendingAsync] = useState(false)
    const pendingRef = useRef(false)
    const mountedRef = useRef(true)

    useEffect(() => {
      mountedRef.current = true
      return () => {
        mountedRef.current = false
      }
    }, [])

    const isDisabled = disabled || loading || pendingAsync
    const sizeMetrics = SIZE_STYLES[size]

    const handleClick = useCallback(
      (event: EventPayload) => {
        if (disabled || loading || pendingRef.current) return
        const result: unknown = onClick?.(event)
        if (result && typeof (result as Promise<unknown>).then === "function") {
          pendingRef.current = true
          setPendingAsync(true)
          void (result as Promise<unknown>).finally(() => {
            pendingRef.current = false
            if (mountedRef.current) setPendingAsync(false)
          })
        }
      },
      [disabled, loading, onClick]
    )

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
      (variant === "prominent" ? 0.44 : variant === "tinted" ? surface.tintedButtonAlpha : 0.04)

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

    const labelContent =
      typeof children === "string" || typeof children === "number" ? (
        <GlassSwap
          enabled={swap}
          perChar
          tempo={resolvedTempo}
          textStyle={{ color: textColor, fontSize: sizeMetrics.fontSize, fontWeight: "600" }}
        >
          {children}
        </GlassSwap>
      ) : (
        children
      )
    const iconContent =
      icon !== undefined && icon !== null ? (
        <GlassSwap
          enabled={swap}
          swapKey={typeof icon === "string" || typeof icon === "number" ? String(icon) : undefined}
          tempo={resolvedTempo}
          textStyle={{ color: textColor, fontSize: sizeMetrics.fontSize, fontWeight: "600" }}
        >
          {wrapNode(icon)}
        </GlassSwap>
      ) : null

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
        defaults={GLASS_OPTICS_PRESETS.button}
        {...rest}
        variant={variant === "tinted" ? "tinted" : "clear"}
        material={resolvedMaterial}
        tempo={resolvedTempo}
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
        {...buttonProps({ disabled: isDisabled, onClick: handleClick, onKeyDown, onKeyUp })}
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
