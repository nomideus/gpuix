import {
  forwardRef,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react"
import type { ReactElement, ReactNode } from "react"
import {
  GlassSlideDrag,
  isGlassActivateKey,
  setGlassSweepPull,
} from "@gpuix/native/glass"
import type { EventPayload } from "@gpuix/native"
import type { GlassProps, KeyEvent, PublicInstance, StyleDesc } from "../../types/host.js"
import { motion } from "../index.js"
import { GlassLayer } from "./glass-layer.js"
import { GLASS_OPTICS_PRESETS, GLASS_RADII, useGlassTheme } from "./tokens.js"

export type GlassSlideState = "idle" | "dragging" | "pending" | "success" | "error"
export type GlassSlideSize = "sm" | "md" | "lg" | "xl" | "compact"

export interface GlassSlideToConfirmProps
  extends Omit<GlassProps, "children" | "variant" | "mirror"> {
  children: string
  onConfirm: () => unknown
  onConfirmError?: (error: unknown) => void
  pendingLabel?: string
  successLabel?: string
  errorLabel?: string
  threshold?: number
  resetAfter?: number
  hint?: boolean
  shimmer?: boolean
  icon?: ReactNode
  size?: GlassSlideSize
  fill?: boolean
  fillColor?: string
  mirror?: boolean
  disabled?: boolean
  style?: StyleDesc
  tabIndex?: number
  "aria-label"?: string
}

const SLIDE_METRICS: Record<
  GlassSlideSize,
  { height: number; thumbSize: number; fontSize: number; pad: number }
> = {
  compact: { height: 36, thumbSize: 30, fontSize: 12, pad: 3 },
  sm: { height: 40, thumbSize: 32, fontSize: 13, pad: 4 },
  md: { height: 48, thumbSize: 40, fontSize: 14, pad: 4 },
  lg: { height: 56, thumbSize: 48, fontSize: 15, pad: 4 },
  xl: { height: 96, thumbSize: 80, fontSize: 18, pad: 8 },
}

export const GlassSlideToConfirm = forwardRef<PublicInstance, GlassSlideToConfirmProps>(
  function GlassSlideToConfirm(
    {
      children,
      onConfirm,
      onConfirmError,
      pendingLabel = "Confirming...",
      successLabel = "Confirmed",
      errorLabel = "Failed — slide again",
      threshold = 0.9,
      resetAfter = 0,
      hint = false,
      shimmer = true,
      icon,
      size = "md",
      fill = true,
      fillColor = "#3291FF",
      mirror = false,
      disabled = false,
      style,
      tabIndex,
      onLayout,
      onMouseDown,
      onMouseMove,
      onMouseUp,
      onMouseEnter,
      onMouseLeave,
      onFocus,
      onBlur,
      onKeyDown,
      role,
      "aria-label": ariaLabel,
      ...rest
    },
    ref
  ): ReactElement {
    const { surface, reducedMotion } = useGlassTheme()
    const [state, setState] = useState<GlassSlideState>("idle")
    const [progress, setProgress] = useState(0)
    const [overshoot, setOvershoot] = useState(0)
    const [trackLayout, setTrackLayout] = useState<{ x: number; width: number } | null>(null)
    const [hoveredOrFocused, setHoveredOrFocused] = useState(false)
    const [hintPulse, setHintPulse] = useState(0)
    const [confirmPulse, setConfirmPulse] = useState(0)
    const dragRef = useRef(new GlassSlideDrag())
    const resetTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
    const hintTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
    const mountedRef = useRef(true)

    useEffect(() => {
      mountedRef.current = true
      return () => {
        mountedRef.current = false
        if (resetTimerRef.current !== undefined) clearTimeout(resetTimerRef.current)
        if (hintTimerRef.current !== undefined) clearTimeout(hintTimerRef.current)
        setGlassSweepPull(0)
      }
    }, [])

    useEffect(() => {
      if (!disabled) return
      if (dragRef.current.isActive()) {
        dragRef.current.cancel()
        setProgress(0)
        setOvershoot(0)
        setGlassSweepPull(0)
        setState((prev) => (prev === "dragging" ? "idle" : prev))
      }
    }, [disabled])

    // Hint nudge runs cleanly only when focused/hovered and idle — 0 idle commits when untouched.
    useEffect(() => {
      if (!hint || !hoveredOrFocused || state !== "idle" || disabled || reducedMotion) {
        setHintPulse(0)
        return
      }
      setHintPulse(6)
      hintTimerRef.current = setTimeout(() => {
        if (mountedRef.current) setHintPulse(0)
      }, 240)
      return () => {
        if (hintTimerRef.current !== undefined) {
          clearTimeout(hintTimerRef.current)
          hintTimerRef.current = undefined
        }
      }
    }, [disabled, hint, hoveredOrFocused, reducedMotion, state])

    const metrics = SLIDE_METRICS[size]
    const styleWidth = typeof style?.width === "number" && style.width > 0 ? style.width : undefined
    const trackWidth = trackLayout?.width ?? styleWidth ?? 280
    const travelWidth = Math.max(1, trackWidth - metrics.thumbSize - metrics.pad * 2)
    const locked = disabled || state === "pending" || state === "success"
    const thumbLeft = metrics.pad + progress * travelWidth
    const visualThumbLeft =
      thumbLeft +
      (state === "dragging" && !reducedMotion ? overshoot : 0) +
      (state === "idle" && !reducedMotion ? hintPulse : 0)

    const triggerConfirm = useCallback(() => {
      if (state === "pending" || state === "success") return
      setGlassSweepPull(0)
      setOvershoot(0)
      let res: unknown
      try {
        res = onConfirm()
      } catch (err) {
        setProgress(0)
        setState("error")
        onConfirmError?.(err)
        return
      }

      const handleSuccess = () => {
        if (!mountedRef.current) return
        setProgress(1)
        setState("success")
        setConfirmPulse((n) => n + 1)
        if (resetAfter > 0) {
          resetTimerRef.current = setTimeout(() => {
            if (mountedRef.current) {
              setProgress(0)
              setState("idle")
            }
          }, resetAfter)
        }
      }

      if (res && typeof (res as Promise<unknown>).then === "function") {
        setProgress(1)
        setState("pending")
        void (res as Promise<unknown>).then(handleSuccess, (err) => {
          if (!mountedRef.current) return
          setProgress(0)
          setState("error")
          onConfirmError?.(err)
        })
        return
      }

      handleSuccess()
    }, [onConfirm, onConfirmError, resetAfter, state])

    const handleMouseDown = useCallback(
      (event: EventPayload) => {
        onMouseDown?.(event)
        if (locked || event.button !== 0 || typeof event.x !== "number") return
        const originX = trackLayout?.x ?? 0
        const absThumbLeft = originX + thumbLeft
        // Require pressing near the thumb handle instead of anywhere on the track.
        if (event.x < absThumbLeft - 12 || event.x > absThumbLeft + metrics.thumbSize + 12) {
          return
        }
        dragRef.current.start(event.x, progress)
        setState("dragging")
      },
      [locked, metrics.thumbSize, onMouseDown, progress, thumbLeft, trackLayout?.x]
    )

    const handleMouseMove = useCallback(
      (event: EventPayload) => {
        onMouseMove?.(event)
        if (locked || !dragRef.current.isActive() || typeof event.x !== "number") return
        const next = dragRef.current.move(event.x, travelWidth)
        if (next === undefined) return
        setProgress(next)
        setOvershoot(dragRef.current.getOvershoot())
        setGlassSweepPull(next)
        if (next >= 0.995) {
          dragRef.current.cancel()
          triggerConfirm()
        }
      },
      [locked, onMouseMove, travelWidth, triggerConfirm]
    )

    const finishDrag = useCallback(
      (event: EventPayload) => {
        onMouseUp?.(event)
        if (event.button !== undefined && event.button !== 0) return
        if (!dragRef.current.isActive()) return
        const res = dragRef.current.end(threshold)
        setOvershoot(0)
        if (res.confirmed) {
          triggerConfirm()
        } else {
          setProgress(0)
          setGlassSweepPull(0)
          setState("idle")
        }
      },
      [onMouseUp, threshold, triggerConfirm]
    )

    const handleKeyDown = useCallback(
      (event: KeyEvent) => {
        onKeyDown?.(event)
        if (locked || event.defaultPrevented) return
        if (event.key === "right" || event.key === "ArrowRight") {
          event.preventDefault()
          const next = Math.min(1, Number((progress + 0.1).toFixed(4)))
          setProgress(next)
          setGlassSweepPull(next)
          if (next >= threshold) triggerConfirm()
        } else if (event.key === "pageup" || event.key === "PageUp") {
          event.preventDefault()
          const next = Math.min(1, Number((progress + 0.25).toFixed(4)))
          setProgress(next)
          setGlassSweepPull(next)
          if (next >= threshold) triggerConfirm()
        } else if (event.key === "left" || event.key === "ArrowLeft") {
          event.preventDefault()
          const next = Math.max(0, Number((progress - 0.1).toFixed(4)))
          setProgress(next)
          setGlassSweepPull(next)
          if (next === 0) setState("idle")
        } else if (event.key === "pagedown" || event.key === "PageDown") {
          event.preventDefault()
          const next = Math.max(0, Number((progress - 0.25).toFixed(4)))
          setProgress(next)
          setGlassSweepPull(next)
          if (next === 0) setState("idle")
        } else if (event.key === "home" || event.key === "Home") {
          event.preventDefault()
          setProgress(0)
          setGlassSweepPull(0)
          setState("idle")
        } else if (event.key === "end" || event.key === "End" || isGlassActivateKey(event.key)) {
          if (event.isHeld) return
          event.preventDefault()
          triggerConfirm()
        }
      },
      [locked, onKeyDown, progress, threshold, triggerConfirm]
    )

    const pct = Math.round(progress * 100)
    const displayLabel =
      state === "pending"
        ? pendingLabel
        : state === "success"
          ? successLabel
          : state === "error"
            ? errorLabel
            : children

    const isDragging = state === "dragging"
    const fillWidth = Math.max(metrics.thumbSize, visualThumbLeft + metrics.thumbSize - metrics.pad)
    const fillOpacity =
      state === "success" ? 0.92 : progress <= 0.02 ? 0 : Math.min(0.88, 0.16 + progress * 0.72)
    const easeCurve: [number, number, number, number] = [0.22, 1, 0.36, 1]
    const labelOpacity =
      state === "dragging" ? Math.max(0.24, 1 - progress * 0.76) : 1
    const labelShift = state === "dragging" ? Math.round(progress * 10) : 0

    return (
      <GlassLayer
        ref={ref}
        defaults={GLASS_OPTICS_PRESETS.slideTrack}
        {...rest}
        variant="clear"
        material="clear"
        pulse={confirmPulse}
        pulseHold={0.35}
        disabled={disabled}
        role={role ?? "slider"}
        aria-label={ariaLabel ?? children}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        aria-disabled={disabled || undefined}
        tabIndex={disabled ? -1 : (tabIndex ?? 0)}
        onLayout={(e) => {
          onLayout?.(e)
          if (typeof e.x === "number" && typeof e.width === "number" && e.width > 0) {
            setTrackLayout((prev) =>
              prev && Math.abs(prev.x - e.x!) < 0.5 && Math.abs(prev.width - e.width!) < 0.5
                ? prev
                : { x: e.x!, width: e.width! }
            )
          }
        }}
        onMouseEnter={(e) => {
          onMouseEnter?.(e)
          setHoveredOrFocused(true)
        }}
        onMouseLeave={(e) => {
          onMouseLeave?.(e)
          setHoveredOrFocused(false)
        }}
        onFocus={(e) => {
          onFocus?.(e)
          setHoveredOrFocused(true)
        }}
        onBlur={(e) => {
          onBlur?.(e)
          setHoveredOrFocused(false)
        }}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={finishDrag}
        onKeyDown={handleKeyDown}
        style={{
          position: "relative",
          display: "flex",
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          width: 280,
          height: metrics.height,
          borderRadius: GLASS_RADII.slideTrack,
          cursor: locked ? "default" : isDragging ? "grabbing" : "grab",
          opacity: disabled ? 0.5 : 1,
          overflow: "hidden",
          userSelect: "none",
          ...style,
        }}
      >
        {fill || state === "success" ? (
          <motion.div
            initial={false}
            animate={{
              width: state === "success" ? trackWidth - metrics.pad * 2 : fillWidth,
              opacity: fillOpacity,
            }}
            transition={{
              duration: isDragging || reducedMotion ? 0 : 0.24,
              ease: easeCurve,
            }}
            style={{
              position: "absolute",
              left: metrics.pad,
              top: metrics.pad,
              height: metrics.thumbSize,
              borderRadius: GLASS_RADII.pill,
              backgroundColor: fillColor,
              pointerEvents: "none",
            }}
          />
        ) : null}

        <motion.div
          initial={false}
          animate={{
            opacity: labelOpacity,
            left: labelShift,
          }}
          transition={{ duration: isDragging || reducedMotion ? 0 : 0.2, ease: easeCurve }}
          style={{
            position: "relative",
            display: "flex",
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "center",
            pointerEvents: "none",
          }}
        >
          <text
            style={{
              color: state === "success" ? "#ffffff" : surface.textColor,
              fontSize: metrics.fontSize,
              fontWeight: "600",
            }}
          >
            {displayLabel}
          </text>
          {shimmer && state === "idle" && !disabled && !reducedMotion && hoveredOrFocused ? (
            <motion.div
              key="shimmer-sweep"
              initial={{ left: -48, opacity: 0.7 }}
              animate={{ left: trackWidth - 60, opacity: 0 }}
              transition={{ duration: 0.75, ease: easeCurve }}
              style={{
                position: "absolute",
                top: -4,
                width: 48,
                height: metrics.fontSize + 8,
                borderRadius: GLASS_RADII.pill,
                backgroundColor: "rgba(255, 255, 255, 0.22)",
                pointerEvents: "none",
              }}
            />
          ) : null}
        </motion.div>

        {/* Dual-pass gliding thumb locked 1:1 with inner icon via native content_offset */}
        <div
          style={{
            position: "absolute",
            left: visualThumbLeft,
            top: metrics.pad,
            width: metrics.thumbSize,
            height: metrics.thumbSize,
            pointerEvents: "none",
          }}
        >
          <motion.div
            initial={false}
            animate={{ opacity: state === "success" ? 0 : 1 }}
            transition={{ duration: reducedMotion ? 0 : 0.22, ease: easeCurve }}
            style={{
              position: "absolute",
              left: 0,
              right: 0,
              top: 0,
              bottom: 0,
              pointerEvents: "none",
            }}
          >
            <GlassLayer
              reducedTransparency
              openOpacity={0}
              surfaceColor="#ffffff"
              borderWidth={0}
              outlineWidth={0}
              shadowOpacity={0.04}
              shadowSoftness={10}
              shadowOffset={4}
              motionPosition={{ x: visualThumbLeft, y: metrics.pad }}
              motionMode={isDragging ? "drag" : "slide"}
              pressed={isDragging}
              disabled={disabled}
              interactive={false}
              style={{
                width: metrics.thumbSize,
                height: metrics.thumbSize,
                borderRadius: GLASS_RADII.thumb,
                pointerEvents: "none",
              }}
            />
          </motion.div>
          <GlassLayer
            defaults={GLASS_OPTICS_PRESETS.thumb}
            variant="lens"
            bendMode="bezel"
            tintColor="#ffffff"
            restFrost={0}
            restOpacity={0}
            openOpacity={state === "success" ? 0 : 1}
            pressScale={0.28}
            travelScale={{ x: 0.24, y: 0.24 }}
            mirror={mirror ? 1.25 : 0.4}
            pulse={confirmPulse}
            pulseHold={0.28}
            motionPosition={{ x: visualThumbLeft, y: metrics.pad }}
            motionMode={isDragging ? "drag" : "slide"}
            pressed={isDragging}
            cursorLight
            disabled={disabled}
            interactive={false}
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              width: metrics.thumbSize,
              height: metrics.thumbSize,
              borderRadius: GLASS_RADII.thumb,
              pointerEvents: "none",
            }}
          >
            {state === "success" ? (
              <motion.div
                initial={reducedMotion ? false : { opacity: 0, top: 3 }}
                animate={{ opacity: 1, top: 0 }}
                transition={{ duration: reducedMotion ? 0 : 0.2, ease: easeCurve }}
                style={{ position: "relative" }}
              >
                <text style={{ color: "#ffffff", fontSize: metrics.fontSize, fontWeight: "700" }}>
                  ✓
                </text>
              </motion.div>
            ) : state === "pending" ? (
              <text style={{ color: surface.textColor, fontSize: metrics.fontSize, fontWeight: "700" }}>
                ◌
              </text>
            ) : (
              icon ?? (
                <text style={{ color: surface.textColor, fontSize: metrics.fontSize, fontWeight: "700" }}>
                  ›
                </text>
              )
            )}
          </GlassLayer>
        </div>
      </GlassLayer>
    )
  }
)
