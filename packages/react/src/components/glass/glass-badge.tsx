import { forwardRef, useEffect, useState } from "react"
import type { ReactElement, ReactNode } from "react"
import type { GlassProps, PublicInstance, StyleDesc } from "../../types/host.js"
import { GlassLayer } from "./glass-layer.js"
import { GLASS_OPTICS_PRESETS, GLASS_RADII, useGlassTheme } from "./tokens.js"

export type GlassBadgeSize = "sm" | "md"

export interface GlassBadgeProps
  extends Omit<GlassProps, "variant" | "children"> {
  children?: ReactNode
  dotColor?: string
  speed?: number
  tint?: number
  accentColor?: string
  size?: GlassBadgeSize
  style?: StyleDesc
}

export const GlassBadge = forwardRef<PublicInstance, GlassBadgeProps>(
  function GlassBadge(
    {
      children,
      dotColor,
      // Off by default: GPUI redraws the whole window for each step of the flow,
      // so every glass on screen pays for it.
      speed = 0,
      tint,
      material = "clear",
      accentColor,
      size = "md",
      optics,
      style,
      ...rest
    },
    ref
  ): ReactElement {
    const { surface, reducedMotion } = useGlassTheme()
    const [tick, setTick] = useState(0)
    const [hovered, setHovered] = useState(false)
    const isText = typeof children === "string" || typeof children === "number"
    const label = isText ? String(children) : ""
    const shouldAnimate = isText && speed > 0 && !reducedMotion

    useEffect(() => {
      if (!shouldAnimate) {
        setTick(0)
        return
      }
      const rate = hovered ? speed * 1.5 : speed
      const intervalMs = Math.max(40, Math.round(1000 / Math.max(0.1, rate * 8)))
      const timer = setInterval(() => {
        setTick((t) => (t + 1) % 64)
      }, intervalMs)
      return () => clearInterval(timer)
    }, [hovered, shouldAnimate, speed])

    const textColor =
      typeof style?.color === "string" ? style.color : surface.textColor
    const dot = dotColor ?? textColor
    const fontSize = size === "sm" ? 11 : 12
    const height = size === "sm" ? 24 : 28
    const loopSpan = Math.max(48, label.length * 7 + 20)
    const shiftX = shouldAnimate ? -((tick * 2) % loopSpan) : 0

    return (
      <GlassLayer
        ref={ref}
        defaults={GLASS_OPTICS_PRESETS.badge}
        {...rest}
        variant={material}
        material={material}
        tintColor={accentColor ?? rest.tintColor}
        tintAlpha={tint}
        optics={optics}
        onMouseEnter={(e) => {
          rest.onMouseEnter?.(e)
          setHovered(true)
        }}
        onMouseLeave={(e) => {
          rest.onMouseLeave?.(e)
          setHovered(false)
        }}
        style={{
          display: "flex",
          flexDirection: "row",
          alignItems: "center",
          justifyContent: shouldAnimate ? "flex-start" : "center",
          height,
          paddingLeft: 10,
          paddingRight: 10,
          borderRadius: GLASS_RADII.badge,
          overflow: "hidden",
          ...style,
        }}
      >
        {isText ? (
          <div
            style={{
              display: "flex",
              flexDirection: "row",
              alignItems: "center",
              gap: shouldAnimate ? 14 : 6,
              marginLeft: shiftX,
            }}
          >
            <div
              style={{
                display: "flex",
                flexDirection: "row",
                alignItems: "center",
                gap: 6,
                flexShrink: 0,
              }}
            >
              <div
                style={{
                  width: 5,
                  height: 5,
                  borderRadius: GLASS_RADII.pill,
                  backgroundColor: dot,
                }}
              />
              <text style={{ color: textColor, fontSize, fontWeight: "700" }}>
                {label}
              </text>
            </div>
            {shouldAnimate ? (
              <div
                aria-hidden
                style={{
                  display: "flex",
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 6,
                  flexShrink: 0,
                }}
              >
                <div
                  style={{
                    width: 5,
                    height: 5,
                    borderRadius: GLASS_RADII.pill,
                    backgroundColor: dot,
                  }}
                />
                <text style={{ color: textColor, fontSize, fontWeight: "700" }}>
                  {label}
                </text>
              </div>
            ) : null}
          </div>
        ) : (
          children
        )}
      </GlassLayer>
    )
  }
)
