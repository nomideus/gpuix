import { forwardRef, useCallback, useLayoutEffect, useState } from "react"
import type { ReactElement } from "react"
import type { EventPayload } from "@gpuix/native"
import { GlassSwitchDrag, isGlassActivateKey } from "@gpuix/native/glass"
import type { KeyEvent, PublicInstance, StyleDesc } from "../../types/host.js"
import { motion } from "../index.js"
import { GlassLayer } from "./glass-layer.js"
import { GLASS_OPTICS_PRESETS, GLASS_RADII, useGlassTheme } from "./tokens.js"

export type GlassSwitchSize = "sm" | "md" | "lg"

export interface GlassSwitchProps {
  checked?: boolean
  defaultChecked?: boolean
  onCheckedChange?: (checked: boolean) => void
  disabled?: boolean
  size?: GlassSwitchSize
  accentColor?: string
  style?: StyleDesc
  tabIndex?: number
  "aria-label"?: string
  "aria-labelledby"?: string
  "aria-describedby"?: string
}

const SWITCH_METRICS: Record<
  GlassSwitchSize,
  { width: number; height: number; pad: number; knobWidth: number; knobHeight: number }
> = {
  sm: { width: 42, height: 24, pad: 2, knobWidth: 24, knobHeight: 20 },
  md: { width: 56, height: 30, pad: 2, knobWidth: 32, knobHeight: 26 },
  lg: { width: 68, height: 36, pad: 3, knobWidth: 38, knobHeight: 30 },
}

export const GlassSwitch = forwardRef<PublicInstance, GlassSwitchProps>(
  function GlassSwitch(
    {
      checked: controlledChecked,
      defaultChecked = false,
      onCheckedChange,
      disabled = false,
      size = "md",
      accentColor = "#34c759",
      style,
      tabIndex,
      "aria-label": ariaLabel,
      "aria-labelledby": ariaLabelledBy,
      "aria-describedby": ariaDescribedBy,
    },
    ref
  ): ReactElement {
    const { surface, reducedMotion } = useGlassTheme()
    const [uncontrolledChecked, setUncontrolledChecked] = useState(defaultChecked)
    const [pressed, setPressed] = useState(false)
    const [drag] = useState(() => new GlassSwitchDrag())
    const [dragState, setDragState] = useState<{ left: number; overshoot: number } | undefined>()
    useLayoutEffect(() => {
      if (!disabled) return
      drag.cancel()
      setPressed(false)
      setDragState(undefined)
    }, [disabled, drag])
    const isChecked =
      controlledChecked !== undefined ? controlledChecked : uncontrolledChecked
    const metrics = SWITCH_METRICS[size]
    const minLeft = metrics.pad
    const maxLeft = metrics.width - metrics.knobWidth - metrics.pad
    const travelSpan = Math.max(1, maxLeft - minLeft)

    const commit = useCallback((next: boolean) => {
      if (disabled || next === isChecked) return
      if (controlledChecked === undefined) {
        setUncontrolledChecked(next)
      }
      onCheckedChange?.(next)
    }, [controlledChecked, disabled, isChecked, onCheckedChange])
    const toggle = useCallback(() => commit(!isChecked), [commit, isChecked])

    const handleClick = useCallback(
      (_event: EventPayload) => {
        if (drag.takeClick()) toggle()
      },
      [drag, toggle]
    )

    const handleKeyDown = useCallback(
      (event: KeyEvent) => {
        if (disabled || event.isHeld) return
        if (isGlassActivateKey(event.key)) toggle()
      },
      [disabled, toggle]
    )

    const settledLeft = isChecked ? maxLeft : minLeft
    const isDragging = !disabled && dragState !== undefined
    const thumbLeft = isDragging ? dragState.left : settledLeft
    const visualLeft = thumbLeft + (isDragging && !reducedMotion ? dragState.overshoot : 0)
    const trackFraction = isDragging
      ? Math.max(0, Math.min(1, (thumbLeft - minLeft) / travelSpan))
      : isChecked
        ? 1
        : 0

    return (
      <div
        ref={ref}
        role="switch"
        aria-checked={isChecked}
        aria-disabled={disabled || undefined}
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledBy}
        aria-describedby={ariaDescribedBy}
        tabIndex={disabled ? -1 : (tabIndex ?? 0)}
        onClick={handleClick}
        onKeyDown={handleKeyDown}
        onMouseDown={(event: EventPayload) => {
          if (disabled || event.button !== 0 || typeof event.x !== "number") return
          drag.start(event.x, settledLeft)
          setPressed(true)
        }}
        // Down + move on one node arms pointer capture, so the release still
        // arrives after the pointer leaves the switch.
        onMouseMove={(event: EventPayload) => {
          if (disabled || typeof event.x !== "number") return
          const nextLeft = drag.move(event.x, minLeft, maxLeft)
          if (nextLeft === undefined) return
          setDragState({ left: nextLeft, overshoot: drag.getOvershoot() })
        }}
        onMouseUp={(event: EventPayload) => {
          if (event.button !== 0) return
          if (!disabled && typeof event.x === "number") {
            drag.move(event.x, minLeft, maxLeft)
          }
          const position = drag.end({ min: minLeft, max: maxLeft })
          setPressed(false)
          setDragState(undefined)
          if (position !== undefined) commit(position > (metrics.width - metrics.knobWidth) / 2)
        }}
        style={{
          position: "relative",
          display: "flex",
          flexDirection: "row",
          alignItems: "center",
          width: metrics.width,
          height: metrics.height,
          borderRadius: GLASS_RADII.pill,
          backgroundColor: surface.trackColor,
          cursor: disabled ? "default" : "pointer",
          opacity: disabled ? 0.5 : 1,
          userSelect: "none",
          ...style,
        }}
      >
        <motion.div
          initial={false}
          animate={{ opacity: trackFraction }}
          transition={{ duration: isDragging || reducedMotion ? 0 : 0.22, ease: [0.22, 1, 0.36, 1] }}
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            top: 0,
            bottom: 0,
            borderRadius: GLASS_RADII.pill,
            backgroundColor: accentColor,
            pointerEvents: "none",
          }}
        />
        <div
          style={{
            position: "absolute",
            left: visualLeft,
            top: metrics.pad,
            width: metrics.knobWidth,
            height: metrics.knobHeight,
            pointerEvents: "none",
          }}
        >
          {/* Pass 1: Crisp solid resting white pill that cross-dissolves seamlessly to 0 when lifted. */}
          <GlassLayer
            reducedTransparency
            openOpacity={0}
            surfaceColor="#ffffff"
            borderWidth={0}
            outlineWidth={0}
            shadowOpacity={0.04}
            shadowSoftness={10}
            shadowOffset={4}
            motionPosition={{ x: visualLeft, y: metrics.pad }}
            motionMode={isDragging ? "drag" : "slide"}
            pressed={pressed}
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
          {/* Pass 3: Clear magnifying glass lens paired 1:1 on the same 120Hz spring. */}
          <GlassLayer
            defaults={{ ...GLASS_OPTICS_PRESETS.knob, shadowOpacity: 0.16 }}
            variant="lens"
            bendMode="bezel"
            tintColor="#ffffff"
            restFrost={0}
            restOpacity={0}
            motionPosition={{ x: visualLeft, y: metrics.pad }}
            motionMode={isDragging ? "drag" : "slide"}
            pressed={pressed}
            cursorLight
            disabled={disabled}
            interactive={false}
            style={{
              width: metrics.knobWidth,
              height: metrics.knobHeight,
              borderRadius: GLASS_RADII.thumb,
              pointerEvents: "none",
            }}
          />
        </div>
      </div>
    )
  }
)

export { GlassSwitch as Switch }
