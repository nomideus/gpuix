import {
  forwardRef,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react"
import type { ReactElement, ReactNode } from "react"
import { sweepFrom, sweepPage } from "@gpuix/native/glass"
import type { GlassSweepFrom, GlassSweepStyle } from "@gpuix/native/glass"
import type { EventPayload } from "@gpuix/native"
import type { GlassDroplet, PublicInstance, StyleDesc } from "../../types/host.js"
import { motion } from "../index.js"
import { buttonProps } from "../button.js"
import { GlassLayer } from "./glass-layer.js"
import type { GlassLayerProps } from "./glass-layer.js"
import { GLASS_OPTICS_PRESETS, GLASS_RADII, useGlassTheme } from "./tokens.js"

export type GlassActionState = "idle" | "pending" | "success" | "error"

export interface GlassActionSweep {
  style?: GlassSweepStyle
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
  sweep?: boolean | GlassActionSweep
  children?: ReactNode
}

const ACTION_METRICS: Record<
  "sm" | "md" | "lg",
  { height: number; px: number; fontSize: number; dropletRadius: number }
> = {
  sm: { height: 32, px: 14, fontSize: 13, dropletRadius: 16 },
  md: { height: 40, px: 18, fontSize: 14, dropletRadius: 20 },
  lg: { height: 48, px: 22, fontSize: 15, dropletRadius: 24 },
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
      onMouseDown,
      onMouseUp,
      onMouseLeave,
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
    const [touched, setTouched] = useState(false)
    const [pressingIdle, setPressingIdle] = useState(false)
    const [pendingPhase, setPendingPhase] = useState(0)
    const [successCount, setSuccessCount] = useState(0)
    const metrics = ACTION_METRICS[size]
    const initialEstimate =
      typeof children === "string" || typeof children === "number"
        ? Math.max(88, Math.ceil(String(children).length * metrics.fontSize * 0.56) + metrics.px * 2)
        : 120
    const [width, setWidth] = useState(initialEstimate)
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

    useLayoutEffect(() => {
      if (disabled || state !== "idle") setPressingIdle(false)
    }, [disabled, state])

    useEffect(() => {
      if (state !== "pending" || reducedMotion) {
        setPendingPhase(0)
        return
      }
      const timer = setInterval(() => setPendingPhase((p) => (p + 1) % 3), 180)
      return () => clearInterval(timer)
    }, [reducedMotion, state])

    const [prevResetKey, setPrevResetKey] = useState(resetKey)
    if (resetKey !== undefined && !Object.is(prevResetKey, resetKey)) {
      setPrevResetKey(resetKey)
      runIdRef.current += 1
      pendingRef.current = false
      if (resetTimerRef.current !== undefined) {
        clearTimeout(resetTimerRef.current)
        resetTimerRef.current = undefined
      }
      setPressingIdle(false)
      setState("idle")
    }

    const runAction = useCallback(
      (event: EventPayload) => {
        onClick?.(event)
        if (disabled || pendingRef.current || state === "success") return
        if (resetTimerRef.current !== undefined) {
          clearTimeout(resetTimerRef.current)
          resetTimerRef.current = undefined
        }

        const runId = ++runIdRef.current
        pendingRef.current = true
        setPressingIdle(false)
        setTouched(true)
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

        const sweepConfig = sweep === true ? {} : sweep || undefined
        if (outcome && typeof (outcome as Promise<unknown>).then === "function") {
          setState("pending")
          const work = outcome as Promise<unknown>
          if (sweepConfig) {
            sweepPage({
              ...(bounds ? sweepFrom(bounds, sweepConfig.from ?? "center") : { from: sweepConfig.from ?? "center" }),
              style: sweepConfig.style,
              colors: sweepConfig.colors,
              work,
              change: sweepConfig.change ?? (() => {}),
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

        if (sweepConfig) {
          sweepPage({
            ...(bounds ? sweepFrom(bounds, sweepConfig.from ?? "center") : { from: sweepConfig.from ?? "center" }),
            style: sweepConfig.style,
            colors: sweepConfig.colors,
            work: Promise.resolve(outcome),
            change: sweepConfig.change ?? (() => {}),
            reducedMotion,
          })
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

    const merged = state === "pending" || state === "success"
    const arrowTucked = merged || pressingIdle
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
            softness: 32,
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

    const hasGlyph = state === "pending" || state === "success" || state === "error"

    const bodyStyle: StyleDesc = {
      display: "flex",
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 0,
      height: metrics.height,
      paddingLeft: metrics.px,
      paddingRight: metrics.px,
      borderRadius: GLASS_RADII.pill,
      cursor: disabled || state === "pending" || state === "success" ? "default" : "pointer",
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

    const durLabel = reducedMotion ? 0 : 0.22
    const durSlide = reducedMotion ? 0 : 0.28
    const easeCurve: [number, number, number, number] = [0.22, 1, 0.36, 1]

    return (
      <div
        style={{
          position: "relative",
          display: "flex",
          flexDirection: "row",
          alignItems: "center",
          alignSelf: "flex-start",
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
          surfaceColor={rest.surfaceColor ?? (isTinted ? accentColor : undefined)}
          droplets={droplets}
          animateBounds={!reducedMotion}
          pulse={successCount}
          pulseHold={0.45}
          interactive={!disabled && state !== "pending"}
          disabled={disabled}
          onLayout={handleLayout}
          onMouseDown={(event: EventPayload) => {
            onMouseDown?.(event)
            if (!disabled && event.button === 0 && !merged) setPressingIdle(true)
          }}
          onMouseUp={(event: EventPayload) => {
            onMouseUp?.(event)
            setPressingIdle(false)
          }}
          onMouseLeave={(event: EventPayload) => {
            onMouseLeave?.(event)
            setPressingIdle(false)
          }}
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
          <motion.div
            key={state}
            initial={touched && !reducedMotion ? { opacity: 0, top: 4 } : false}
            animate={{ opacity: 1, top: 0 }}
            transition={{ duration: reducedMotion ? 0 : 0.2, ease: easeCurve }}
            style={{
              position: "relative",
              display: "flex",
              flexDirection: "row",
              alignItems: "center",
              flexShrink: 0,
            }}
          >
            {wrap(activeLabel)}
          </motion.div>

          <motion.div
            initial={false}
            animate={{
              width: hasGlyph ? 22 : 0,
              opacity: hasGlyph ? 1 : 0,
            }}
            transition={{ duration: durLabel, ease: easeCurve }}
            style={{
              display: "flex",
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "flex-end",
              overflow: "hidden",
              flexShrink: 0,
            }}
          >
            {state === "pending" ? (
              <div style={{ display: "flex", flexDirection: "row", alignItems: "center", gap: 2 }}>
                {[0, 1, 2].map((idx) => (
                  <div
                    key={idx}
                    style={{
                      width: 3,
                      height: 3,
                      borderRadius: GLASS_RADII.pill,
                      backgroundColor: textColor,
                      opacity: pendingPhase === idx ? 1 : 0.35,
                    }}
                  />
                ))}
              </div>
            ) : state === "success" || state === "error" ? (
              <motion.div
                key={state}
                initial={reducedMotion ? false : { opacity: 0, top: 3 }}
                animate={{ opacity: 1, top: 0 }}
                transition={{ duration: durLabel, ease: easeCurve }}
                style={{ position: "relative" }}
              >
                <text style={{ color: textColor, fontSize: metrics.fontSize, fontWeight: "700" }}>
                  {state === "success" ? "✓" : "!"}
                </text>
              </motion.div>
            ) : null}
          </motion.div>
        </GlassLayer>

        {/* Spacer between pill and separate droplet; collapses cleanly as droplet merges */}
        <motion.div
          initial={false}
          animate={{ width: merged ? 0 : r * 2 + gap }}
          transition={{ duration: durSlide, ease: easeCurve }}
          style={{
            height: 1,
            flexShrink: 0,
            pointerEvents: "none",
          }}
        />

        {/* Droplet icon slides inward during both press preview and pending/success merge */}
        <motion.div
          initial={false}
          animate={{
            right: arrowTucked ? 14 : 0,
            opacity: arrowTucked ? 0 : 1,
          }}
          transition={{ duration: reducedMotion ? 0 : pressingIdle ? 0.14 : durSlide, ease: easeCurve }}
          style={{
            position: "absolute",
            right: 0,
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
