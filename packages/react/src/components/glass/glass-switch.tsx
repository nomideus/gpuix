import { forwardRef, useCallback, useState } from "react"
import type { ReactElement } from "react"
import type { EventPayload } from "@gpuix/native"
import { motion } from "../index.js"
import type { KeyEvent, PublicInstance, StyleDesc } from "../../types/host.js"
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
    const { surface } = useGlassTheme()
    const [uncontrolledChecked, setUncontrolledChecked] = useState(defaultChecked)
    const [pressed, setPressed] = useState(false)
    const isChecked =
      controlledChecked !== undefined ? controlledChecked : uncontrolledChecked
    const metrics = SWITCH_METRICS[size]

    const toggle = useCallback(() => {
      if (disabled) return
      const next = !isChecked
      if (controlledChecked === undefined) {
        setUncontrolledChecked(next)
      }
      onCheckedChange?.(next)
    }, [controlledChecked, disabled, isChecked, onCheckedChange])

    const handleClick = useCallback(
      (_event: EventPayload) => {
        toggle()
      },
      [toggle]
    )

    const handleKeyDown = useCallback(
      (event: KeyEvent) => {
        if (disabled) return
        if (
          event.key === "space" ||
          event.key === " " ||
          event.key === "enter" ||
          event.key === "Enter"
        ) {
          toggle()
        }
      },
      [disabled, toggle]
    )

    const thumbLeft = isChecked
      ? metrics.width - metrics.knobWidth - metrics.pad
      : metrics.pad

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
        onMouseDown={() => {
          if (!disabled) setPressed(true)
        }}
        // Down + move on one node arms pointer capture, so the release still
        // arrives after the pointer leaves the switch.
        onMouseMove={() => {}}
        onMouseUp={() => setPressed(false)}
        style={{
          position: "relative",
          display: "flex",
          flexDirection: "row",
          alignItems: "center",
          width: metrics.width,
          height: metrics.height,
          borderRadius: GLASS_RADII.pill,
          backgroundColor: isChecked ? accentColor : surface.trackColor,
          cursor: disabled ? "default" : "pointer",
          opacity: disabled ? 0.5 : 1,
          userSelect: "none",
          ...style,
        }}
      >
        <motion.div
          animate={{ left: thumbLeft }}
          transition={{ duration: 0.16, ease: "easeOut" }}
          style={{
            position: "absolute",
            top: metrics.pad,
            width: metrics.knobWidth,
            height: metrics.knobHeight,
            pointerEvents: "none",
          }}
        >
          {/* Not interactive: a hitbox on the knob would hide the press from the
              switch underneath. The switch drives `pressed` instead. */}
          <GlassLayer
            defaults={{ ...GLASS_OPTICS_PRESETS.knob, shadowOpacity: 0.16 }}
            variant="lens"
            bendMode="bezel"
            pressed={pressed}
            disabled={disabled}
            interactive={false}
            style={{
              width: metrics.knobWidth,
              height: metrics.knobHeight,
              borderRadius: GLASS_RADII.thumb,
              pointerEvents: "none",
            }}
          />
        </motion.div>
      </div>
    )
  }
)

export { GlassSwitch as Switch }
