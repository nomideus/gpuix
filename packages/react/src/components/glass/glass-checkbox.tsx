import { forwardRef, useCallback, useState } from "react"
import type { ReactElement, ReactNode } from "react"
import { isGlassActivateKey } from "@gpuix/native/glass"
import type { EventPayload } from "@gpuix/native"
import type { GlassProps, KeyEvent, Props, PublicInstance, StyleDesc } from "../../types/host.js"
import { GlassLayer } from "./glass-layer.js"
import { GLASS_OPTICS_PRESETS, GLASS_RADII, GLASS_SURFACES, useGlassTheme } from "./tokens.js"
import type { GlassAppearance } from "./tokens.js"

export type GlassCheckboxSize = "sm" | "md" | "lg"
export type GlassCheckboxShape = "rounded" | "circle"

export interface GlassCheckboxProps extends Omit<Props, "onChange" | "children"> {
  checked?: boolean
  defaultChecked?: boolean
  indeterminate?: boolean
  onChange?: (checked: boolean) => void
  onCheckedChange?: (checked: boolean) => void
  label?: ReactNode
  description?: ReactNode
  name?: string
  shape?: GlassCheckboxShape
  size?: GlassCheckboxSize
  color?: string
  theme?: GlassAppearance
  disabled?: boolean
  swell?: number
  optics?: GlassProps["optics"]
  style?: StyleDesc
  tabIndex?: number
}

const BOX_METRICS: Record<
  GlassCheckboxSize,
  { box: number; radius: number; fontSize: number; checkSize: number }
> = {
  sm: { box: 18, radius: 5, fontSize: 13, checkSize: 11 },
  md: { box: 22, radius: 7, fontSize: 14, checkSize: 13 },
  lg: { box: 28, radius: 9, fontSize: 16, checkSize: 16 },
}

export const Checkbox = forwardRef<PublicInstance, GlassCheckboxProps>(
  function Checkbox(
    {
      checked: controlledChecked,
      defaultChecked = false,
      indeterminate = false,
      onChange,
      onCheckedChange,
      label,
      description,
      shape = "rounded",
      size = "md",
      color = "#3291FF",
      theme: themeOverride,
      disabled = false,
      swell = 1.18,
      optics,
      style,
      tabIndex,
      role,
      onClick,
      onMouseDown,
      onMouseUp,
      onMouseLeave,
      onKeyDown,
      "aria-label": ariaLabel,
      "aria-labelledby": ariaLabelledBy,
      "aria-describedby": ariaDescribedBy,
      ...rest
    },
    ref
  ): ReactElement {
    const ctxTheme = useGlassTheme()
    const surface = themeOverride ? GLASS_SURFACES[themeOverride] : ctxTheme.surface
    const [uncontrolled, setUncontrolled] = useState(defaultChecked)
    const [pressed, setPressed] = useState(false)

    const isChecked =
      controlledChecked !== undefined ? controlledChecked : uncontrolled
    const metrics = BOX_METRICS[size]
    const radius = shape === "circle" ? GLASS_RADII.pill : metrics.radius

    const commit = useCallback(
      (next: boolean) => {
        if (disabled) return
        if (controlledChecked === undefined) {
          setUncontrolled(next)
        }
        onChange?.(next)
        onCheckedChange?.(next)
      },
      [controlledChecked, disabled, onChange, onCheckedChange]
    )

    const handleToggle = useCallback(() => {
      commit(!isChecked)
    }, [commit, isChecked])

    const handleKeyDown = useCallback(
      (event: KeyEvent) => {
        onKeyDown?.(event)
        if (disabled || event.defaultPrevented || event.isHeld) return
        if (isGlassActivateKey(event.key)) {
          event.preventDefault()
          handleToggle()
        }
      },
      [disabled, handleToggle, onKeyDown]
    )

    const resolvedAriaLabel =
      ariaLabel ?? (typeof label === "string" ? label : undefined)

    const showMark = indeterminate || isChecked

    return (
      <div
        ref={ref}
        {...rest}
        role={role ?? "checkbox"}
        aria-checked={indeterminate ? "mixed" : isChecked}
        aria-disabled={disabled || undefined}
        aria-label={resolvedAriaLabel}
        aria-labelledby={ariaLabelledBy}
        aria-describedby={ariaDescribedBy}
        tabIndex={disabled ? -1 : (tabIndex ?? 0)}
        onClick={(event: EventPayload) => {
          onClick?.(event)
          handleToggle()
        }}
        onMouseDown={(event: EventPayload) => {
          onMouseDown?.(event)
          if (!disabled && event.button === 0) setPressed(true)
        }}
        onMouseUp={(event: EventPayload) => {
          onMouseUp?.(event)
          setPressed(false)
        }}
        onMouseLeave={(event: EventPayload) => {
          onMouseLeave?.(event)
          setPressed(false)
        }}
        onKeyDown={handleKeyDown}
        style={{
          display: "flex",
          flexDirection: "row",
          alignItems: description !== undefined ? "flex-start" : "center",
          gap: 10,
          cursor: disabled ? "default" : "pointer",
          opacity: disabled ? 0.5 : 1,
          userSelect: "none",
          ...style,
        }}
      >
        <GlassLayer
          defaults={GLASS_OPTICS_PRESETS.checkbox}
          variant="lens"
          bendMode="bezel"
          material={showMark ? "tinted" : "clear"}
          tintColor={showMark ? color : surface.clearTintColor}
          tintAlpha={showMark ? 0.86 : 0.14}
          surfaceColor={showMark ? color : surface.surfaceColor}
          borderColor={showMark ? color : surface.borderColor}
          pressScale={Math.max(0.05, Math.min(0.28, (swell - 1) * 0.7))}
          pressed={pressed}
          interactive={false}
          disabled={disabled}
          optics={optics}
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            width: metrics.box,
            height: metrics.box,
            borderRadius: radius,
            pointerEvents: "none",
          }}
        >
          {showMark ? (
            <text
              style={{
                color: "#ffffff",
                fontSize: metrics.checkSize,
                fontWeight: "700",
                lineHeight: 1,
              }}
            >
              {indeterminate ? "—" : "✓"}
            </text>
          ) : null}
        </GlassLayer>
        {label !== undefined || description !== undefined ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
            {label !== undefined && label !== "" ? (
              typeof label === "string" || typeof label === "number" ? (
                <text
                  style={{
                    color: surface.textColor,
                    fontSize: metrics.fontSize,
                    fontWeight: "500",
                  }}
                >
                  {String(label)}
                </text>
              ) : (
                label
              )
            ) : null}
            {description !== undefined ? (
              typeof description === "string" || typeof description === "number" ? (
                <text style={{ color: surface.mutedTextColor, fontSize: metrics.fontSize - 2 }}>
                  {String(description)}
                </text>
              ) : (
                description
              )
            ) : null}
          </div>
        ) : null}
      </div>
    )
  }
)

export { Checkbox as GlassCheckbox }
