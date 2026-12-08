import {
  forwardRef,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react"
import type { ReactElement, ReactNode } from "react"
import type { EventPayload } from "@gpuix/native"
import type { GlassDroplet, GlassProps, Props, PublicInstance, StyleDesc } from "../../types/host.js"
import { buttonProps } from "../button.js"
import { motion } from "../index.js"
import { GlassLayer } from "./glass-layer.js"
import { GLASS_OPTICS_PRESETS, GLASS_RADII, useGlassTheme } from "./tokens.js"

export type GlassInputSize = "sm" | "md" | "lg"

const INPUT_METRICS: Record<
  GlassInputSize,
  { height: number; px: number; fontSize: number; clearSize: number }
> = {
  sm: { height: 32, px: 12, fontSize: 13, clearSize: 22 },
  md: { height: 40, px: 16, fontSize: 14, clearSize: 26 },
  lg: { height: 48, px: 18, fontSize: 15, clearSize: 30 },
}

export interface GlassInputProps
  extends Omit<GlassProps, "children" | "onChange" | "onSubmit"> {
  size?: GlassInputSize
  start?: ReactNode
  end?: ReactNode
  clearable?: boolean
  clearLabel?: string
  shake?: boolean
  invalid?: boolean
  value?: string
  defaultValue?: string
  placeholder?: string
  readOnly?: boolean
  disabled?: boolean
  autoFocus?: boolean
  tint?: number
  blur?: number
  inputStyle?: StyleDesc
  onValueChange?: (value: string) => void
  onChange?: (event: EventPayload) => void
  onSubmit?: (event: EventPayload) => void
}

export const GlassInput = forwardRef<PublicInstance, GlassInputProps>(
  function GlassInput(
    {
      size = "md",
      start,
      end,
      clearable = true,
      clearLabel = "Clear",
      shake = true,
      invalid = false,
      value: controlledValue,
      defaultValue = "",
      placeholder,
      readOnly = false,
      disabled = false,
      autoFocus,
      material = "clear",
      tint,
      blur,
      optics,
      inputStyle,
      style,
      onValueChange,
      onChange,
      onSubmit,
      ...rest
    },
    ref
  ): ReactElement {
    const { surface, reducedMotion } = useGlassTheme()
    const [uncontrolledValue, setUncontrolledValue] = useState(defaultValue)
    const [shakeStep, setShakeStep] = useState(0)
    const [inputWidth, setInputWidth] = useState(288)
    const wasInvalidRef = useRef(false)

    const currentValue =
      controlledValue !== undefined ? controlledValue : uncontrolledValue

    useEffect(() => {
      if (invalid && !wasInvalidRef.current && shake && !reducedMotion) {
        setShakeStep(1)
      }
      wasInvalidRef.current = invalid
    }, [invalid, shake, reducedMotion])

    const shakeLeft = shakeStep === 1 ? -7 : shakeStep === 2 ? 5 : 0

    const handleChange = useCallback(
      (event: EventPayload) => {
        onChange?.(event)
        const next = typeof event.value === "string" ? event.value : ""
        if (controlledValue === undefined) {
          setUncontrolledValue(next)
        }
        onValueChange?.(next)
      },
      [controlledValue, onChange, onValueChange]
    )

    const handleClear = useCallback(() => {
      if (disabled || readOnly) return
      if (controlledValue === undefined) {
        setUncontrolledValue("")
      }
      onValueChange?.("")
    }, [controlledValue, disabled, onValueChange, readOnly])

    const metrics = INPUT_METRICS[size]
    const showClear =
      clearable && currentValue.length > 0 && !disabled && !readOnly
    const clearGap = 6
    const dropletRadius = metrics.clearSize * 0.5
    const clearDroplets: GlassDroplet[] | undefined = showClear
      ? [
          {
            x: inputWidth * 0.5 + clearGap + dropletRadius,
            y: 0,
            radius: dropletRadius,
            softness: 20,
          },
        ]
      : undefined
    const easeCurve: [number, number, number, number] = [0.22, 1, 0.36, 1]

    return (
      <motion.div
        initial={false}
        animate={{ left: shakeLeft }}
        transition={{ duration: reducedMotion ? 0 : 0.08, ease: [0.22, 1, 0.36, 1] }}
        onMotionComplete={() => {
          setShakeStep((s) => (s === 1 ? 2 : s === 2 ? 0 : 0))
        }}
        style={{
          position: "relative",
          display: "flex",
          flexDirection: "row",
          alignItems: "center",
          width: 288,
          ...style,
        }}
      >
        <GlassLayer
          defaults={GLASS_OPTICS_PRESETS.input}
          {...rest}
          variant={material}
          material={material}
          tintAlpha={tint}
          blur={blur}
          optics={optics}
          droplets={clearDroplets}
          animateBounds={!reducedMotion}
          disabled={disabled}
          onLayout={(event) => {
            if (typeof event.width === "number" && event.width > 0) {
              setInputWidth((prev) => (Math.abs(prev - event.width!) < 0.5 ? prev : event.width!))
            }
          }}
          style={{
            display: "flex",
            flexDirection: "row",
            alignItems: "center",
            flexGrow: 1,
            flexShrink: 1,
            flexBasis: 0,
            minWidth: 0,
            gap: 8,
            height: metrics.height,
            paddingLeft: metrics.px,
            paddingRight: metrics.px,
            borderRadius: GLASS_RADII.input,
            borderWidth: invalid ? 1.5 : undefined,
            borderColor: invalid ? "#ef4444" : undefined,
            opacity: disabled ? 0.52 : 1,
          }}
        >
          {start !== undefined ? (
            typeof start === "string" || typeof start === "number" ? (
              <text style={{ color: surface.mutedTextColor, fontSize: metrics.fontSize }}>
                {String(start)}
              </text>
            ) : (
              start
            )
          ) : null}
          <input
            ref={ref}
            value={currentValue}
            placeholder={placeholder}
            readOnly={readOnly || disabled}
            autoFocus={autoFocus}
            onChange={handleChange}
            onSubmit={onSubmit}
            style={{
              flexGrow: 1,
              flexShrink: 1,
              flexBasis: 0,
              minWidth: 0,
              height: metrics.height - 8,
              backgroundColor: "transparent",
              color: surface.textColor,
              fontSize: metrics.fontSize,
              ...inputStyle,
            }}
          />
          {end !== undefined ? (
            typeof end === "string" || typeof end === "number" ? (
              <text style={{ color: surface.mutedTextColor, fontSize: metrics.fontSize }}>
                {String(end)}
              </text>
            ) : (
              end
            )
          ) : null}
        </GlassLayer>

        {/* Spacer opens smoothly as native droplet pinches off the input bar */}
        <motion.div
          initial={false}
          animate={{ width: showClear ? metrics.clearSize + clearGap : 0 }}
          transition={{ duration: reducedMotion ? 0 : 0.24, ease: easeCurve }}
          style={{ height: 1, flexShrink: 0, pointerEvents: "none" }}
        />

        {showClear ? (
          <motion.div
            initial={reducedMotion ? false : { opacity: 0, left: -10 }}
            animate={{ opacity: 1, left: 0 }}
            transition={{ duration: reducedMotion ? 0 : 0.22, ease: easeCurve }}
            aria-label={clearLabel}
            {...buttonProps({ onClick: handleClear, tabIndex: 0 })}
            style={{
              position: "relative",
              marginLeft: -metrics.clearSize,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              width: metrics.clearSize,
              height: metrics.clearSize,
              borderRadius: GLASS_RADII.pill,
              backgroundColor: "transparent",
              cursor: "pointer",
              flexShrink: 0,
            }}
          >
            <text style={{ color: surface.mutedTextColor, fontSize: 12, fontWeight: "700" }}>
              ✕
            </text>
          </motion.div>
        ) : null}
      </motion.div>
    )
  }
)

export interface GlassInputErrorProps extends Props {
  match?: boolean
  hideAfter?: number
  onShownChange?: (shown: boolean) => void
  children?: ReactNode
}

export function GlassInputError({
  match = false,
  hideAfter = 2000,
  onShownChange,
  style,
  children,
  ...rest
}: GlassInputErrorProps): ReactElement | null {
  const { reducedMotion } = useGlassTheme()
  const normalizedMatch = Boolean(match)
  const [prevMatch, setPrevMatch] = useState(normalizedMatch)
  const [visible, setVisible] = useState(normalizedMatch)
  const [mounted, setMounted] = useState(normalizedMatch)
  if (normalizedMatch !== prevMatch) {
    setPrevMatch(normalizedMatch)
    setVisible(normalizedMatch)
    if (normalizedMatch) setMounted(true)
  }
  const onShownChangeRef = useRef(onShownChange)
  onShownChangeRef.current = onShownChange
  const exitMs = reducedMotion ? 0 : hideAfter > 0 ? Math.min(140, Math.floor(hideAfter * 0.3)) : 140

  useEffect(() => {
    setVisible(normalizedMatch)
    onShownChangeRef.current?.(normalizedMatch)
    if (!normalizedMatch || hideAfter <= 0) return
    const timer = setTimeout(() => {
      setVisible(false)
      onShownChangeRef.current?.(false)
    }, hideAfter)
    return () => clearTimeout(timer)
  }, [normalizedMatch, hideAfter])

  useEffect(() => {
    if (visible) {
      setMounted(true)
      return
    }
    if (exitMs <= 0) {
      setMounted(false)
      return
    }
    const t = setTimeout(() => setMounted(false), exitMs)
    return () => clearTimeout(t)
  }, [exitMs, visible])

  if (!mounted) return null
  const leaving = !visible

  return (
    <motion.div
      initial={reducedMotion ? false : { opacity: 0, top: 8 }}
      animate={leaving ? { opacity: 0, top: -6 } : { opacity: 1, top: 0 }}
      transition={{ duration: reducedMotion ? 0 : leaving ? exitMs / 1000 : 0.2, ease: [0.22, 1, 0.36, 1] }}
      style={{
        position: "relative",
        pointerEvents: leaving ? "none" : undefined,
      }}
    >
      <GlassLayer
        {...rest}
        defaults={GLASS_OPTICS_PRESETS.tinted}
        variant="tinted"
        material="tinted"
        tintColor="#ef4444"
        surfaceColor="#dc2626"
        tintAlpha={0.78}
        role={leaving ? undefined : "alert"}
        aria-hidden={leaving || undefined}
        style={{
          display: "flex",
          alignItems: "center",
          paddingLeft: 12,
          paddingRight: 12,
          paddingTop: 6,
          paddingBottom: 6,
          borderRadius: GLASS_RADII.pill,
          ...style,
        }}
      >
        {typeof children === "string" || typeof children === "number" ? (
          <text style={{ color: "#ffffff", fontSize: 12, fontWeight: "600" }}>
            {String(children)}
          </text>
        ) : (
          children
        )}
      </GlassLayer>
    </motion.div>
  )
}
