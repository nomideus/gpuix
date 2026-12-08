import { forwardRef, useCallback, useLayoutEffect, useRef, useState } from "react"
import type { ReactElement } from "react"
import type { EventPayload } from "@gpuix/native"
import { clampGlassSliderValue as clampAndStep, glassSliderKeyValue } from "@gpuix/native/glass"
import type { KeyEvent, PublicInstance, StyleDesc } from "../../types/host.js"
import { motion } from "../index.js"
import { GlassLayer } from "./glass-layer.js"
import { GLASS_OPTICS_PRESETS, GLASS_RADII, useGlassTheme } from "./tokens.js"

export interface GlassRangeSliderProps {
  value?: number
  defaultValue?: number
  min?: number
  max?: number
  step?: number
  onValueChange?: (value: number) => void
  disabled?: boolean
  accentColor?: string
  style?: StyleDesc
  tabIndex?: number
  "aria-label"?: string
  "aria-labelledby"?: string
  "aria-describedby"?: string
}

const THUMB_WIDTH = 36
const THUMB_HEIGHT = 24

export const GlassRangeSlider = forwardRef<PublicInstance, GlassRangeSliderProps>(
  function GlassRangeSlider(
    {
      value: controlledValue,
      defaultValue = 0,
      min = 0,
      max = 100,
      step = 1,
      onValueChange,
      disabled = false,
      accentColor = "#0a84ff",
      style,
      tabIndex,
      "aria-label": ariaLabel,
      "aria-labelledby": ariaLabelledBy,
      "aria-describedby": ariaDescribedBy,
    },
    ref
  ): ReactElement {
    const { surface, reducedMotion } = useGlassTheme()
    const [uncontrolledValue, setUncontrolledValue] = useState(() =>
      clampAndStep(defaultValue, min, max, step)
    )
    const [dragging, setDragging] = useState(false)
    const draggingRef = useRef(false)
    const grabOffsetRef = useRef(0)
    const [trackLayout, setTrackLayout] = useState<{ x: number; width: number } | null>(null)
    // Disabling ends the drag, like GlassSwitch: re-enabling before release must
    // not resume a press that started before.
    useLayoutEffect(() => {
      if (!disabled) return
      draggingRef.current = false
      grabOffsetRef.current = 0
      setDragging(false)
    }, [disabled])

    const currentValue = clampAndStep(
      controlledValue !== undefined ? controlledValue : uncontrolledValue,
      min,
      max,
      step
    )
    const span = max > min ? max - min : 1
    const ratio = Math.min(1, Math.max(0, (currentValue - min) / span))

    const commitValue = useCallback(
      (nextRaw: number) => {
        if (disabled) return
        const next = clampAndStep(nextRaw, min, max, step)
        if (next === currentValue) return
        if (controlledValue === undefined) {
          setUncontrolledValue(next)
        }
        onValueChange?.(next)
      },
      [controlledValue, currentValue, disabled, max, min, onValueChange, step]
    )

    const updateFromClientX = useCallback(
      (clientX: number, grabOffset = 0) => {
        const width =
          trackLayout?.width ??
          (typeof style?.width === "number" && style.width > 0 ? style.width : 200)
        const originX = trackLayout?.x ?? 0
        const usable = Math.max(1, width - THUMB_WIDTH)
        const localX = clientX - grabOffset - originX - THUMB_WIDTH * 0.5
        const t = Math.min(1, Math.max(0, localX / usable))
        commitValue(min + t * span)
      },
      [commitValue, min, span, style?.width, trackLayout]
    )

    const handleLayout = useCallback((event: EventPayload) => {
      if (typeof event.x === "number" && typeof event.width === "number") {
        const nextX = event.x
        const nextWidth = event.width
        setTrackLayout((prev) =>
          prev && Math.abs(prev.x - nextX) < 0.5 && Math.abs(prev.width - nextWidth) < 0.5
            ? prev
            : { x: nextX, width: nextWidth }
        )
      }
    }, [])

    const styleWidth = typeof style?.width === "number" && style.width > 0 ? style.width : undefined
    const knownWidth = trackLayout?.width ?? styleWidth ?? 200
    // Before the first layout the 200px guess is only a placeholder. Springing from it
    // would fly the thumb across a wider track once the real width arrives.
    const widthMeasured = trackLayout !== null || styleWidth !== undefined
    const thumbLeft = Math.max(0, (knownWidth - THUMB_WIDTH) * ratio)
    const fillWidthPx =
      ratio <= 0 ? 0 : ratio >= 1 ? knownWidth : thumbLeft + THUMB_WIDTH * 0.5

    const handleMouseDown = useCallback(
      (event: EventPayload) => {
        if (disabled || event.button !== 0) return
        draggingRef.current = true
        setDragging(true)
        if (typeof event.x === "number") {
          const originX = trackLayout?.x ?? 0
          const absThumbLeft = originX + thumbLeft
          if (event.x >= absThumbLeft - 8 && event.x <= absThumbLeft + THUMB_WIDTH + 8) {
            grabOffsetRef.current = event.x - (absThumbLeft + THUMB_WIDTH * 0.5)
          } else {
            grabOffsetRef.current = 0
            updateFromClientX(event.x, 0)
          }
        }
      },
      [disabled, thumbLeft, trackLayout?.x, updateFromClientX]
    )

    const handleMouseMove = useCallback(
      (event: EventPayload) => {
        if (disabled || !draggingRef.current) return
        if (typeof event.x === "number") {
          updateFromClientX(event.x, grabOffsetRef.current)
        }
      },
      [disabled, updateFromClientX]
    )

    const handleMouseUp = useCallback((event: EventPayload) => {
      if (event.button !== 0) return
      if (draggingRef.current) {
        draggingRef.current = false
        grabOffsetRef.current = 0
        setDragging(false)
      }
    }, [])

    const handleKeyDown = useCallback(
      (event: KeyEvent) => {
        if (disabled) return
        if (event.key === "pageup" || event.key === "PageUp") {
          commitValue(currentValue + Math.max(step, span / 10))
          return
        }
        if (event.key === "pagedown" || event.key === "PageDown") {
          commitValue(currentValue - Math.max(step, span / 10))
          return
        }
        const next = glassSliderKeyValue(event.key, currentValue, min, max, step)
        if (next !== undefined) commitValue(next)
      },
      [commitValue, currentValue, disabled, max, min, span, step]
    )

    return (
      <div
        ref={ref}
        role="slider"
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={currentValue}
        aria-disabled={disabled || undefined}
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledBy}
        aria-describedby={ariaDescribedBy}
        tabIndex={disabled ? -1 : (tabIndex ?? 0)}
        onLayout={handleLayout}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onKeyDown={handleKeyDown}
        style={{
          position: "relative",
          display: "flex",
          flexDirection: "row",
          alignItems: "center",
          width: 220,
          height: 32,
          cursor: disabled ? "default" : dragging ? "grabbing" : "grab",
          opacity: disabled ? 0.5 : 1,
          userSelect: "none",
          ...style,
        }}
      >
        <div
          style={{
            position: "relative",
            width: "100%",
            height: 6,
            borderRadius: GLASS_RADII.pill,
            backgroundColor: surface.trackColor,
            overflow: "hidden",
            pointerEvents: "none",
          }}
        >
          <motion.div
            initial={false}
            animate={{ width: fillWidthPx }}
            transition={{
              duration: dragging || reducedMotion || !widthMeasured ? 0 : 0.24,
              ease: [0.22, 1, 0.36, 1],
            }}
            style={{
              height: "100%",
              borderRadius: GLASS_RADII.pill,
              backgroundColor: accentColor,
              pointerEvents: "none",
            }}
          />
        </div>
        <div
          style={{
            position: "absolute",
            top: 4,
            left: thumbLeft,
            width: THUMB_WIDTH,
            height: THUMB_HEIGHT,
            pointerEvents: "none",
          }}
        >
          {/* Pass 1: Crisp solid white pill at rest fading cleanly to 0 when lifted. */}
          <GlassLayer
            reducedTransparency
            openOpacity={0}
            surfaceColor="#ffffff"
            borderWidth={0}
            outlineWidth={0}
            shadowOpacity={0.04}
            shadowSoftness={10}
            shadowOffset={4}
            motionPosition={widthMeasured ? { x: thumbLeft, y: 4 } : undefined}
            motionMode={dragging ? "drag" : "slide"}
            pressed={dragging}
            disabled={disabled}
            interactive={false}
            style={{
              position: "absolute",
              left: 0,
              right: 0,
              top: 0,
              bottom: 0,
              borderRadius: GLASS_RADII.thumb,
              pointerEvents: "none",
            }}
          />
          {/* Pass 3: Clear magnifying lens expanding on press/drag at 120Hz. */}
          <GlassLayer
            defaults={GLASS_OPTICS_PRESETS.thumb}
            variant="lens"
            bendMode="bezel"
            tintColor="#ffffff"
            restFrost={0}
            restOpacity={0}
            pressScale={0.58}
            travelScale={{ x: 0.58, y: 0.58 }}
            motionPosition={widthMeasured ? { x: thumbLeft, y: 4 } : undefined}
            motionMode={dragging ? "drag" : "slide"}
            pressed={dragging}
            cursorLight
            disabled={disabled}
            interactive={false}
            style={{
              width: THUMB_WIDTH,
              height: THUMB_HEIGHT,
              borderRadius: GLASS_RADII.thumb,
              pointerEvents: "none",
            }}
          />
        </div>
      </div>
    )
  }
)

export { GlassRangeSlider as RangeSlider }
