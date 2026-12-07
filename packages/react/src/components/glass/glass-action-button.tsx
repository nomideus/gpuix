import {
  forwardRef,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react"
import type { ReactElement, ReactNode } from "react"
import { sweepFrom, sweepPage } from "@gpuix/native/glass"
import type { GlassSweepFrom } from "@gpuix/native/glass"
import type { EventPayload } from "@gpuix/native"
import type { GlassDroplet, PublicInstance, StyleDesc } from "../../types/host.js"
import { buttonProps } from "../button.js"
import { GlassLayer } from "./glass-layer.js"
import type { GlassLayerProps } from "./glass-layer.js"
import { GLASS_OPTICS_PRESETS, GLASS_RADII, useGlassTheme } from "./tokens.js"

export type GlassActionState = "idle" | "pending" | "success" | "error"

export interface GlassActionSweep {
  from?: GlassSweepFrom
  colors?: string[] | null
  change?: () => unknown
}

export interface GlassActionButtonProps
  extends Omit<GlassLayerProps, "variant" | "children"> {
  onAction: () => unknown
  onActionError?: (error: unknown) => void
  pendingLabel?: ReactNode
  successLabel?: ReactNode
  errorLabel?: ReactNode
  resetAfter?: number
  resetKey?: unknown
  icon?: ReactNode
  size?: "sm" | "md" | "lg"
  tint?: number
  accentColor?: string
  sweep?: GlassActionSweep
  children?: ReactNode
}

const ACTION_METRICS: Record<
  "sm" | "md" | "lg",
  { height: number; px: number; fontSize: number; dropletRadius: number }
> = {
  sm: { height: 32, px: 14, fontSize: 13, dropletRadius: 14 },
  md: { height: 40, px: 18, fontSize: 14, dropletRadius: 17 },
  lg: { height: 48, px: 22, fontSize: 15, dropletRadius: 21 },
}

export const GlassActionButton = forwardRef<PublicInstance, GlassActionButtonProps>(
  function GlassActionButton(
    {
      onAction,
      onActionError,
      pendingLabel = "Working...",
      successLabel = "Done",
      errorLabel = "Try again",
      resetAfter = 0,
      resetKey,
      icon,
      size = "md",
      material = "clear",
      tint,
      accentColor = "#0a84ff",
      sweep,
      disabled = false,
      style,
      onLayout,
      onClick,
      onKeyDown,
      onKeyUp,
      children,
      ...rest
    },
    ref
  ): ReactElement {
    const { surface, reducedMotion } = useGlassTheme()
    const [state, setState] = useState<GlassActionState>("idle")
    const [width, setWidth] = useState(160)
    const [bounds, setBounds] = useState<{
      x: number
      y: number
      width: number
      height: number
    } | null>(null)
    const resetTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
    const mountedRef = useRef(true)

    useEffect(() => {
      mountedRef.current = true
      return () => {
        mountedRef.current = false
        if (resetTimerRef.current !== undefined) clearTimeout(resetTimerRef.current)
      }
    }, [])

    const [prevResetKey, setPrevResetKey] = useState(resetKey)
    if (resetKey !== undefined && !Object.is(prevResetKey, resetKey)) {
      setPrevResetKey(resetKey)
      setState("idle")
    }

    useEffect(() => {
      if (resetKey === undefined) return
      if (resetTimerRef.current !== undefined) clearTimeout(resetTimerRef.current)
    }, [resetKey])

    const runAction = useCallback(
      (event: EventPayload) => {
        onClick?.(event)
        if (disabled || state === "pending") return
        if (resetTimerRef.current !== undefined) clearTimeout(resetTimerRef.current)

        let outcome: unknown
        try {
          outcome = onAction()
        } catch (err) {
          setState("error")
          onActionError?.(err)
          return
        }

        const settleSuccess = () => {
          if (!mountedRef.current) return
          setState("success")
          if (resetAfter > 0) {
            resetTimerRef.current = setTimeout(() => {
              if (mountedRef.current) setState("idle")
            }, resetAfter)
          }
        }

        if (outcome && typeof (outcome as Promise<unknown>).then === "function") {
          setState("pending")
          const work = outcome as Promise<unknown>
          if (sweep && bounds) {
            sweepPage({
              ...sweepFrom(bounds, sweep.from ?? "center"),
              colors: sweep.colors,
              work,
              change: sweep.change ?? (() => {}),
              reducedMotion,
            })
          }
          void work.then(settleSuccess, (err) => {
            if (!mountedRef.current) return
            setState("error")
            onActionError?.(err)
          })
          return
        }

        settleSuccess()
      },
      [
        bounds,
        disabled,
        onAction,
        onActionError,
        onClick,
        reducedMotion,
        resetAfter,
        state,
        sweep,
      ]
    )

    const metrics = ACTION_METRICS[size]
    const merged = state === "pending" || state === "success"
    const r = metrics.dropletRadius
    const gap = 8
    const dropletOffsetX = width * 0.5 + r + gap
    const droplets: GlassDroplet[] | undefined = merged
      ? undefined
      : [
          {
            x: dropletOffsetX,
            y: 0,
            radius: r,
            softness: 14,
          },
        ]

    const isTinted = material === "tinted"
    const textColor = isTinted ? "#ffffff" : surface.textColor
    const tintColor =
      rest.tintColor ??
      (isTinted ? accentColor : surface.clearTintColor)
    const tintAlpha =
      rest.tintAlpha ??
      tint ??
      (isTinted ? 0.84 : 0.08)

    const activeLabel =
      state === "pending"
        ? pendingLabel
        : state === "success"
          ? successLabel
          : state === "error"
            ? errorLabel
            : children

    const wrap = (node: ReactNode): ReactNode =>
      typeof node === "string" || typeof node === "number" ? (
        <text style={{ color: textColor, fontSize: metrics.fontSize, fontWeight: "600" }}>
          {String(node)}
        </text>
      ) : (
        node
      )

    const statusGlyph =
      state === "pending" ? "◌" : state === "success" ? "✓" : state === "error" ? "!" : null

    const bodyStyle: StyleDesc = {
      display: "flex",
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 8,
      height: metrics.height,
      paddingLeft: metrics.px,
      paddingRight: metrics.px,
      borderRadius: GLASS_RADII.pill,
      cursor: disabled || state === "pending" ? "default" : "pointer",
      opacity: disabled ? 0.52 : 1,
      userSelect: "none",
      ...style,
    }

    const handleLayout = useCallback(
      (event: EventPayload) => {
        onLayout?.(event)
        if (
          typeof event.x === "number" &&
          typeof event.y === "number" &&
          typeof event.width === "number" &&
          typeof event.height === "number"
        ) {
          setWidth(event.width)
          setBounds({
            x: event.x,
            y: event.y,
            width: event.width,
            height: event.height,
          })
        }
      },
      [onLayout]
    )

    return (
      <div
        style={{
          position: "relative",
          display: "flex",
          flexDirection: "row",
          alignItems: "center",
          gap,
          paddingRight: merged ? 0 : r * 2 + gap + 8,
        }}
      >
        <div onLayout={handleLayout} style={{ display: "flex", flexDirection: "row" }}>
          <GlassLayer
            ref={ref}
            defaults={GLASS_OPTICS_PRESETS.button}
            {...rest}
            variant={material}
            material={material}
            tintColor={tintColor}
            tintAlpha={tintAlpha}
            surfaceColor={rest.surfaceColor ?? (isTinted ? tintColor : undefined)}
            droplets={droplets}
            interactive={!disabled && state !== "pending"}
            disabled={disabled}
            onLayout={handleLayout}
            {...buttonProps({
              disabled: disabled || state === "pending",
              onClick: runAction,
              onKeyDown,
              onKeyUp,
            })}
            role="button"
            aria-disabled={disabled || state === "pending" || undefined}
            tabIndex={disabled ? -1 : 0}
            style={bodyStyle}
          >
            {wrap(activeLabel)}
            {statusGlyph !== null ? (
              <text style={{ color: textColor, fontSize: metrics.fontSize, fontWeight: "700" }}>
                {statusGlyph}
              </text>
            ) : null}
          </GlassLayer>
        </div>

        {!merged ? (
          <div
            style={{
              position: "absolute",
              left: width + gap,
              top: Math.round((metrics.height - r * 2) * 0.5),
              width: r * 2,
              height: r * 2,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              pointerEvents: "none",
            }}
          >
            {icon !== undefined ? (
              wrap(icon)
            ) : (
              <text style={{ color: textColor, fontSize: metrics.fontSize, fontWeight: "700" }}>
                →
              </text>
            )}
          </div>
        ) : null}
      </div>
    )
  }
)
