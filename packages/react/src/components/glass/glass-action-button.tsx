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
import { motion } from "../index.js"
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
  extends Omit<GlassLayerProps, "variant" | "children" | "sweep"> {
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
      tabIndex,
      role,
      children,
      ...rest
    },
    ref
  ): ReactElement {
    const { surface, reducedMotion } = useGlassTheme()
    const [state, setState] = useState<GlassActionState>("idle")
    const [successCount, setSuccessCount] = useState(0)
    const [width, setWidth] = useState(160)
    const [bounds, setBounds] = useState<{
      x: number
      y: number
      width: number
      height: number
    } | null>(null)
    const resetTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
    const mountedRef = useRef(true)
    const pendingRef = useRef(false)
    const runIdRef = useRef(0)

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
      runIdRef.current += 1
      pendingRef.current = false
      if (resetTimerRef.current !== undefined) {
        clearTimeout(resetTimerRef.current)
        resetTimerRef.current = undefined
      }
      setState("idle")
    }

    const runAction = useCallback(
      (event: EventPayload) => {
        onClick?.(event)
        if (disabled || pendingRef.current) return
        if (resetTimerRef.current !== undefined) {
          clearTimeout(resetTimerRef.current)
          resetTimerRef.current = undefined
        }

        const runId = ++runIdRef.current
        pendingRef.current = true
        let outcome: unknown
        try {
          outcome = onAction()
        } catch (err) {
          pendingRef.current = false
          setState("error")
          onActionError?.(err)
          return
        }

        const settleSuccess = () => {
          if (!mountedRef.current || runId !== runIdRef.current) return
          pendingRef.current = false
          setState("success")
          setSuccessCount((c) => c + 1)
          if (resetAfter > 0) {
            resetTimerRef.current = setTimeout(() => {
              if (mountedRef.current && runId === runIdRef.current) setState("idle")
            }, resetAfter)
          }
        }

        if (outcome && typeof (outcome as Promise<unknown>).then === "function") {
          setState("pending")
          const work = outcome as Promise<unknown>
          if (sweep) {
            sweepPage({
              ...(bounds ? sweepFrom(bounds, sweep.from ?? "center") : { from: sweep.from ?? "center" }),
              colors: sweep.colors,
              work,
              change: sweep.change ?? (() => {}),
              reducedMotion,
            })
          }
          void work.then(settleSuccess, (err) => {
            if (!mountedRef.current || runId !== runIdRef.current) return
            pendingRef.current = false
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
            softness: 36,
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
          setWidth((prev) => (Math.abs(prev - event.width!) < 0.5 ? prev : event.width!))
          const nextBounds = {
            x: event.x,
            y: event.y,
            width: event.width,
            height: event.height,
          }
          setBounds((prev) =>
            prev &&
            Math.abs(prev.x - nextBounds.x) < 0.5 &&
            Math.abs(prev.y - nextBounds.y) < 0.5 &&
            Math.abs(prev.width - nextBounds.width) < 0.5 &&
            Math.abs(prev.height - nextBounds.height) < 0.5
              ? prev
              : nextBounds
          )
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
        }}
      >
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
          animateBounds
          pulse={successCount}
          interactive={!disabled && state !== "pending"}
          disabled={disabled}
          onLayout={handleLayout}
          {...buttonProps({
            disabled: disabled || state === "pending",
            onClick: runAction,
            onKeyDown,
            onKeyUp,
          })}
          role={role ?? "button"}
          aria-disabled={disabled || state === "pending" || undefined}
          tabIndex={disabled ? -1 : (tabIndex ?? 0)}
          style={bodyStyle}
        >
          {wrap(activeLabel)}
          {statusGlyph !== null ? (
            <text style={{ color: textColor, fontSize: metrics.fontSize, fontWeight: "700" }}>
              {statusGlyph}
            </text>
          ) : null}
        </GlassLayer>

        <motion.div
          initial={false}
          animate={{ width: merged ? 0 : r * 2 + gap }}
          transition={{ duration: reducedMotion ? 0 : 0.34, ease: [0.22, 1.16, 0.36, 1] }}
          style={{
            height: 1,
            flexShrink: 0,
            pointerEvents: "none",
          }}
        />

        <motion.div
          initial={false}
          animate={{
            left: merged ? Math.max(8, width - r * 2 - 4) : width + gap,
            opacity: merged ? 0 : 1,
          }}
          transition={{ duration: reducedMotion ? 0 : 0.34, ease: [0.22, 1.16, 0.36, 1] }}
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
        </motion.div>
      </div>
    )
  }
)
