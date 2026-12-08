import {
  createContext,
  forwardRef,
  useContext,
  useId,
  useMemo,
  useState,
} from "react"
import type { ReactElement, ReactNode } from "react"
import type { GlassProps, Props, PublicInstance, StyleDesc } from "../../types/host.js"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from "../select.js"
import type {
  SelectContentProps,
  SelectItemData,
  SelectItemProps,
  SelectProps,
  SelectTriggerProps,
  SelectValueProps,
} from "../select.js"
import { motion } from "../index.js"
import { GlassLayer } from "./glass-layer.js"
import {
  GLASS_OPTICS_PRESETS,
  GLASS_RADII,
  glassDurationMs,
  useGlassTempo,
  useGlassTheme,
} from "./tokens.js"
import type { GlassTempo } from "./tokens.js"

export interface GlassSelectOption {
  value: string
  label: ReactNode
  disabled?: boolean
}

interface GlassSelectContextValue {
  cohesionGroup: string
  tempo: GlassTempo
  anchorWidth: number | undefined
  setAnchorWidth: (width: number) => void
  anchorHeight: number | undefined
  setAnchorHeight: (height: number) => void
  disabled: boolean
  options?: readonly GlassSelectOption[]
}

const GlassSelectContext = createContext<GlassSelectContextValue | null>(null)

export interface GlassSelectProps extends Omit<SelectProps, "items"> {
  label?: ReactNode
  options?: readonly GlassSelectOption[]
  items?: readonly SelectItemData[]
  placeholder?: string
  tempo?: GlassTempo
  style?: StyleDesc
}

export function GlassSelect({
  label,
  options,
  items: itemsProp,
  placeholder = "Select...",
  tempo: tempoProp,
  disabled = false,
  children,
  style,
  ...rest
}: GlassSelectProps): ReactElement {
  const { surface } = useGlassTheme()
  const resolvedTempo = useGlassTempo(tempoProp)
  const cohesionGroup = useId()
  const [anchorWidth, setAnchorWidth] = useState<number | undefined>(undefined)
  const [anchorHeight, setAnchorHeight] = useState<number | undefined>(undefined)

  const mergedItems: readonly SelectItemData[] | undefined = useMemo(() => {
    if (itemsProp) return itemsProp
    if (!options) return undefined
    return options.map((opt) => ({
      value: opt.value,
      label: opt.label,
      textValue: typeof opt.label === "string" ? opt.label : opt.value,
    }))
  }, [itemsProp, options])

  const ctx = useMemo<GlassSelectContextValue>(
    () => ({
      cohesionGroup: `glass-select-${cohesionGroup}`,
      tempo: resolvedTempo,
      anchorWidth,
      setAnchorWidth,
      anchorHeight,
      setAnchorHeight,
      disabled,
      options,
    }),
    [cohesionGroup, resolvedTempo, anchorWidth, anchorHeight, disabled, options]
  )

  const body =
    children ??
    (options ? (
      <>
        <GlassSelectTrigger>
          <GlassSelectValue placeholder={placeholder} />
        </GlassSelectTrigger>
        <GlassSelectContent>
          {options.map((opt) => (
            <GlassSelectItem
              key={opt.value}
              value={opt.value}
              disabled={opt.disabled}
            >
              {opt.label}
            </GlassSelectItem>
          ))}
        </GlassSelectContent>
      </>
    ) : null)

  return (
    <GlassSelectContext.Provider value={ctx}>
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: 6,
          ...style,
        }}
      >
        {label !== undefined ? (
          typeof label === "string" || typeof label === "number" ? (
            <text style={{ color: surface.mutedTextColor, fontSize: 12, fontWeight: "600" }}>
              {String(label)}
            </text>
          ) : (
            label
          )
        ) : null}
        <Select {...rest} items={mergedItems} disabled={disabled}>
          {body}
        </Select>
      </div>
    </GlassSelectContext.Provider>
  )
}

export interface GlassSelectTriggerProps
  extends Omit<SelectTriggerProps, "style"> {
  optics?: GlassProps["optics"]
  style?: StyleDesc
}

export const GlassSelectTrigger = forwardRef<PublicInstance, GlassSelectTriggerProps>(
  function GlassSelectTrigger(
    { optics, style, children, disabled: disabledProp, ...props },
    ref
  ): ReactElement {
    const ctx = useContext(GlassSelectContext)
    const { surface } = useGlassTheme()
    const isDisabled = Boolean(disabledProp ?? ctx?.disabled)

    return (
      <SelectTrigger
        ref={ref}
        disabled={isDisabled}
        asChild
        {...props}
        onLayout={(event) => {
          props.onLayout?.(event)
          if (ctx) {
            if (typeof event.width === "number") ctx.setAnchorWidth(event.width)
            if (typeof event.height === "number") ctx.setAnchorHeight(event.height)
          }
        }}
      >
        <GlassLayer
          defaults={GLASS_OPTICS_PRESETS.button}
          variant="clear"
          material="clear"
          optics={optics}
          cohesion={50}
          cohesionGroup={ctx?.cohesionGroup}
          tempo={ctx?.tempo}
          interactive={!isDisabled}
          disabled={isDisabled}
          style={{
            display: "flex",
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 10,
            minWidth: 200,
            height: 40,
            paddingLeft: 16,
            paddingRight: 14,
            borderRadius: GLASS_RADII.pill,
            color: surface.textColor,
            opacity: isDisabled ? 0.5 : 1,
            cursor: isDisabled ? "default" : "pointer",
            ...style,
          }}
        >
          <div style={{ flexGrow: 1, display: "flex", alignItems: "center" }}>
            {children}
          </div>
          <text style={{ color: surface.mutedTextColor, fontSize: 12 }}>▾</text>
        </GlassLayer>
      </SelectTrigger>
    )
  }
)

export const GlassSelectValue = forwardRef<PublicInstance, SelectValueProps>(
  function GlassSelectValue({ placeholder, style, children, ...props }, ref): ReactElement {
    const { surface } = useGlassTheme()
    return (
      <SelectValue
        ref={ref}
        placeholder={placeholder}
        {...props}
        style={{
          color: surface.textColor,
          fontSize: 14,
          fontWeight: "500",
          ...style,
        }}
      >
        {children}
      </SelectValue>
    )
  }
)

export interface GlassSelectContentProps
  extends Omit<SelectContentProps, "style"> {
  tint?: number
  blur?: number
  optics?: GlassProps["optics"]
  surfaceStyle?: StyleDesc
  style?: StyleDesc
}

export const GlassSelectContent = forwardRef<PublicInstance, GlassSelectContentProps>(
  function GlassSelectContent(
    {
      tint,
      blur,
      optics,
      surfaceStyle,
      style,
      sideOffset = 12,
      children,
      ...props
    },
    ref
  ): ReactElement {
    const ctx = useContext(GlassSelectContext)
    const { surface, reducedMotion } = useGlassTheme()
    return (
      <SelectContent
        ref={ref}
        sideOffset={sideOffset}
        {...props}
        style={{
          backgroundColor: "transparent",
          padding: 0,
          ...style,
        }}
      >
        <GlassLayer
          defaults={GLASS_OPTICS_PRESETS.popup}
          variant="clear"
          material="clear"
          bendMode="radial"
          tintAlpha={tint}
          blur={blur}
          optics={optics}
          cohesion={50}
          cohesionGroup={ctx?.cohesionGroup}
          cohesionMode="transient"
          tempo={ctx?.tempo}
          morphFrom={
            reducedMotion
              ? undefined
              : (() => {
                  const ah = ctx?.anchorHeight ?? 40
                  const side = props.side ?? "bottom"
                  return {
                    mode: "stretch" as const,
                    width: ctx?.anchorWidth ?? 200,
                    height: ah,
                    offsetY: side === "top" ? sideOffset + ah : -(sideOffset + ah),
                    radius: Math.round(ah * 0.5),
                    anchor: side === "top" ? ("bottom-start" as const) : ("top-start" as const),
                  }
                })()
          }
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 2,
            padding: 6,
            borderRadius: GLASS_RADII.popup,
            minWidth: ctx?.anchorWidth ? Math.max(ctx.anchorWidth, 180) : 200,
            color: surface.textColor,
            ...surfaceStyle,
          }}
        >
          {children}
        </GlassLayer>
      </SelectContent>
    )
  }
)

export const GlassSelectGroup = forwardRef<PublicInstance, Props>(
  function GlassSelectGroup({ style, ...props }, ref): ReactElement {
    return (
      <SelectGroup
        ref={ref}
        {...props}
        style={{ display: "flex", flexDirection: "column", gap: 2, ...style }}
      />
    )
  }
)

export const GlassSelectLabel = forwardRef<PublicInstance, Props>(
  function GlassSelectLabel({ style, children, ...props }, ref): ReactElement {
    const { surface } = useGlassTheme()
    return (
      <SelectLabel
        ref={ref}
        {...props}
        style={{
          paddingLeft: 10,
          paddingRight: 10,
          paddingTop: 4,
          paddingBottom: 4,
          color: surface.mutedTextColor,
          fontSize: 11,
          fontWeight: "600",
          ...style,
        }}
      >
        {typeof children === "string" || typeof children === "number" ? (
          <text style={{ color: surface.mutedTextColor, fontSize: 11, fontWeight: "600" }}>
            {String(children)}
          </text>
        ) : (
          children
        )}
      </SelectLabel>
    )
  }
)

export interface GlassSelectItemProps extends Omit<SelectItemProps, "style"> {
  style?: StyleDesc
}

export const GlassSelectItem = forwardRef<PublicInstance, GlassSelectItemProps>(
  function GlassSelectItem({ children, style, ...props }, ref): ReactElement {
    const ctx = useContext(GlassSelectContext)
    const { surface, appearance, reducedMotion } = useGlassTheme()
    const hoverBg =
      appearance === "dark" ? "rgba(255, 255, 255, 0.14)" : "rgba(15, 23, 42, 0.08)"
    const highlightSec = reducedMotion ? 0 : glassDurationMs(140, 90, ctx?.tempo) / 1000

    return (
      <SelectItem
        ref={ref}
        {...props}
        style={(state) => ({
          position: "relative",
          display: "flex",
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
          height: 32,
          paddingLeft: 10,
          paddingRight: 10,
          borderRadius: 12,
          backgroundColor: "transparent",
          opacity: state.disabled ? 0.45 : 1,
          cursor: state.disabled ? "default" : "pointer",
          ...style,
        })}
      >
        {(state) => (
          <>
            <motion.div
              initial={false}
              animate={{ opacity: state.highlighted ? 1 : 0 }}
              transition={{ duration: highlightSec, ease: "easeOut" }}
              style={{
                position: "absolute",
                top: 0,
                right: 0,
                bottom: 0,
                left: 0,
                borderRadius: 12,
                backgroundColor: hoverBg,
                pointerEvents: "none",
              }}
            />
            {typeof children === "function" ? (
              children(state)
            ) : typeof children === "string" || typeof children === "number" ? (
              <text
                style={{
                  color: surface.textColor,
                  fontSize: 13,
                  fontWeight: state.selected ? "600" : "500",
                }}
              >
                {String(children)}
              </text>
            ) : (
              children
            )}
            <motion.div
              initial={false}
              animate={{ opacity: state.selected ? 1 : 0 }}
              transition={{ duration: highlightSec, ease: "easeOut" }}
              style={{ pointerEvents: "none" }}
            >
              <text style={{ color: "#0a84ff", fontSize: 12, fontWeight: "700" }}>✓</text>
            </motion.div>
          </>
        )}
      </SelectItem>
    )
  }
)

export const GlassSelectSeparator = forwardRef<PublicInstance, Props>(
  function GlassSelectSeparator({ style, ...props }, ref): ReactElement {
    const { surface } = useGlassTheme()
    return (
      <SelectSeparator
        ref={ref}
        {...props}
        style={{
          height: 1,
          marginTop: 4,
          marginBottom: 4,
          backgroundColor: surface.outlineColor,
          ...style,
        }}
      />
    )
  }
)
