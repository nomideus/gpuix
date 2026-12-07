import {
  forwardRef,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
} from "react"
import type { ReactElement, ReactNode } from "react"
import type { EventPayload } from "@gpuix/native"
import type { GlassProps, Props, PublicInstance, StyleDesc } from "../../types/host.js"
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
    const cohesionGroup = useId()
    const [uncontrolledValue, setUncontrolledValue] = useState(defaultValue)
    const [shakeDir, setShakeDir] = useState<number>(0)

    const currentValue =
      controlledValue !== undefined ? controlledValue : uncontrolledValue

    useEffect(() => {
      if (!invalid || !shake || reducedMotion) return
      setShakeDir(1)
      const t1 = setTimeout(() => setShakeDir(-1), 65)
      const t2 = setTimeout(() => setShakeDir(1), 130)
      const t3 = setTimeout(() => setShakeDir(0), 195)
      return () => {
        clearTimeout(t1)
        clearTimeout(t2)
        clearTimeout(t3)
      }
    }, [invalid, shake, reducedMotion])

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

    return (
      <motion.div
        animate={{ left: shakeDir * 6 }}
        transition={{ duration: 0.06, ease: "easeInOut" }}
        style={{
          position: "relative",
          display: "flex",
          flexDirection: "row",
          alignItems: "center",
          gap: 6,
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
          cohesion={10}
          cohesionGroup={`input-${cohesionGroup}`}
          disabled={disabled}
          style={{
            display: "flex",
            flexDirection: "row",
            alignItems: "center",
            flexGrow: 1,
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

        {showClear ? (
          <GlassLayer
            defaults={GLASS_OPTICS_PRESETS.button}
            variant={material}
            material={material}
            cohesion={10}
            cohesionGroup={`input-${cohesionGroup}`}
            interactive
            aria-label={clearLabel}
            {...buttonProps({ onClick: handleClear, tabIndex: 0 })}
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              width: metrics.clearSize,
              height: metrics.clearSize,
              borderRadius: GLASS_RADII.pill,
              cursor: "pointer",
            }}
          >
            <text style={{ color: surface.mutedTextColor, fontSize: 12, fontWeight: "700" }}>
              ✕
            </text>
          </GlassLayer>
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
  const normalizedMatch = Boolean(match)
  const [prevMatch, setPrevMatch] = useState(normalizedMatch)
  const [visible, setVisible] = useState(normalizedMatch)
  const onShownChangeRef = useRef(onShownChange)
  onShownChangeRef.current = onShownChange

  if (prevMatch !== normalizedMatch) {
    setPrevMatch(normalizedMatch)
    setVisible(normalizedMatch)
  }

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

  if (!visible) return null

  return (
    <GlassLayer
      {...rest}
      defaults={GLASS_OPTICS_PRESETS.tinted}
      variant="tinted"
      material="tinted"
      tintColor="#ef4444"
      surfaceColor="#dc2626"
      tintAlpha={0.78}
      role="alert"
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
  )
}
