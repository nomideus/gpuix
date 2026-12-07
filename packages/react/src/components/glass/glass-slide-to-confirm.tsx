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
      shimmer: _shimmer = true,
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
      onKeyDown,
      role,
      "aria-label": ariaLabel,
      ...rest
    },
    ref
  ): ReactElement {
    const { surface } = useGlassTheme()
    const [state, setState] = useState<GlassSlideState>("idle")
    const [progress, setProgress] = useState(0)
    const [trackWidth, setTrackWidth] = useState(280)
    const dragRef = useRef(new GlassSlideDrag())
    const resetTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
    const mountedRef = useRef(true)

    useEffect(() => {
      mountedRef.current = true
      return () => {
        mountedRef.current = false
        if (resetTimerRef.current !== undefined) clearTimeout(resetTimerRef.current)
        setGlassSweepPull(0)
      }
    }, [])

    useEffect(() => {
      if (!disabled) return
      if (dragRef.current.isActive()) {
        dragRef.current.cancel()
        setProgress(0)
        setGlassSweepPull(0)
        setState((prev) => (prev === "dragging" ? "idle" : prev))
      }
    }, [disabled])

    const metrics = SLIDE_METRICS[size]
    const travelWidth = Math.max(1, trackWidth - metrics.thumbSize - metrics.pad * 2)
    const locked = disabled || state === "pending" || state === "success"

    const triggerConfirm = useCallback(() => {
      if (state === "pending" || state === "success") return
      setGlassSweepPull(0)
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
        dragRef.current.start(event.x, progress)
        setState("dragging")
      },
      [locked, onMouseDown, progress]
    )

    const handleMouseMove = useCallback(
      (event: EventPayload) => {
        onMouseMove?.(event)
        if (locked || !dragRef.current.isActive() || typeof event.x !== "number") return
        const next = dragRef.current.move(event.x, travelWidth)
        if (next === undefined) return
        setProgress(next)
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
          const next = Math.min(1, progress + 0.25)
          setProgress(next)
          setGlassSweepPull(next)
          if (next >= threshold) triggerConfirm()
        } else if (event.key === "left" || event.key === "ArrowLeft" || event.key === "home" || event.key === "Home") {
          event.preventDefault()
          setProgress(0)
          setGlassSweepPull(0)
          setState("idle")
        } else if (event.key === "end" || event.key === "End") {
          if (event.isHeld) return
          event.preventDefault()
          triggerConfirm()
        } else if (isGlassActivateKey(event.key)) {
          if (event.isHeld) return
          event.preventDefault()
          triggerConfirm()
        }
      },
      [locked, onKeyDown, progress, threshold, triggerConfirm]
    )

    const thumbLeft = metrics.pad + progress * travelWidth
    const pct = Math.round(progress * 100)
    const displayLabel =
      state === "pending"
        ? pendingLabel
        : state === "success"
          ? successLabel
          : state === "error"
            ? errorLabel
            : children

    const fillWidth = Math.max(metrics.thumbSize, thumbLeft + metrics.thumbSize - metrics.pad)

    return (
      <GlassLayer
        ref={ref}
        defaults={GLASS_OPTICS_PRESETS.slideTrack}
        {...rest}
        variant="clear"
        material="clear"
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
          if (typeof e.width === "number" && e.width > 0) setTrackWidth(e.width)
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
          cursor: locked ? "default" : "pointer",
          opacity: disabled ? 0.5 : 1,
          userSelect: "none",
          ...style,
        }}
      >
        {fill || state === "success" ? (
          <div
            style={{
              position: "absolute",
              left: metrics.pad,
              top: metrics.pad,
              width: state === "success" ? trackWidth - metrics.pad * 2 : fillWidth,
              height: metrics.thumbSize,
              borderRadius: GLASS_RADII.pill,
              backgroundColor: fillColor,
              opacity: state === "success" ? 0.92 : Math.max(0.18, progress * 0.85),
              pointerEvents: "none",
            }}
          />
        ) : null}

        <text
          style={{
            color: state === "success" ? "#ffffff" : surface.textColor,
            fontSize: metrics.fontSize,
            fontWeight: "600",
          }}
        >
          {displayLabel}
        </text>

        {state !== "success" ? (
          <div
            style={{
              position: "absolute",
              left: thumbLeft,
              top: metrics.pad,
              width: metrics.thumbSize,
              height: metrics.thumbSize,
              pointerEvents: "none",
            }}
          >
            <GlassLayer
              defaults={GLASS_OPTICS_PRESETS.thumb}
              variant="lens"
              bendMode="bezel"
              mirror={mirror ? 1.25 : 0.4}
              motionPosition={{ x: thumbLeft, y: metrics.pad }}
              pressed={state === "dragging"}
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
              {state === "pending" ? (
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
        ) : null}
      </GlassLayer>
    )
  }
)
