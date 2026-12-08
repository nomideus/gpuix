import {
  Children,
  createContext,
  forwardRef,
  isValidElement,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react"
import type { ReactElement, ReactNode } from "react"
import {
  createAccordionController,
  glassDurationMs,
  isGlassActivateKey,
  toggleGlassAccordionValue,
} from "@gpuix/native/glass"
import type { AccordionController } from "@gpuix/native/glass"
import type { EventPayload } from "@gpuix/native"
import type { GlassProps, KeyEvent, Props, PublicInstance, StyleDesc } from "../../types/host.js"
import { useGpuix } from "../../hooks/use-gpuix.js"
import { motion } from "../index.js"
import { useControllableState } from "../floating.js"
import { GlassButton } from "./glass-button.js"
import { GlassLayer } from "./glass-layer.js"
import { GLASS_OPTICS_PRESETS, GLASS_RADII, useGlassTempo, useGlassTheme } from "./tokens.js"
import type { GlassTempo } from "./tokens.js"

export { createAccordionController }
export type { AccordionController }

export type GlassAccordionVariant = "pills" | "tiles"

interface AccordionItemRecord {
  value: string
  disabled: boolean
  triggerInstance: PublicInstance | null
}

interface GlassAccordionContextValue {
  variant: GlassAccordionVariant
  value: string[]
  multiple: boolean
  collapsible: boolean
  disabled: boolean
  bounce: boolean
  keepMounted: boolean
  tint?: number
  blur?: number
  optics?: GlassProps["optics"]
  tempo: GlassTempo
  itemOrder: string[]
  toggleItem: (itemValue: string) => void
  openAdjacent: (currentValue: string, delta: -1 | 1) => void
  registerItem: (record: AccordionItemRecord) => void
  unregisterItem: (value: string) => void
  focusTrigger: (currentValue: string, key: string | undefined) => boolean
}

const GlassAccordionContext = createContext<GlassAccordionContextValue | null>(null)
const GlassAccordionOrderContext = createContext<readonly string[] | null>(null)
const GlassAccordionItemContext = createContext<{
  value: string
  isOpen: boolean
  disabled: boolean
} | null>(null)

function useAccordion(component: string): GlassAccordionContextValue {
  const ctx = useContext(GlassAccordionContext)
  if (!ctx) throw new Error(`${component} must be used inside <GlassAccordion>`)
  return ctx
}

function useAccordionItem(component: string) {
  const ctx = useContext(GlassAccordionItemContext)
  if (!ctx) throw new Error(`${component} must be used inside <GlassAccordionItem>`)
  return ctx
}

export interface GlassAccordionProps {
  variant?: GlassAccordionVariant
  value?: string[]
  defaultValue?: string[]
  onValueChange?: (value: string[]) => void
  multiple?: boolean
  collapsible?: boolean
  disabled?: boolean
  bounce?: boolean
  tint?: number
  blur?: number
  optics?: GlassProps["optics"]
  keepMounted?: boolean
  controller?: AccordionController
  tempo?: GlassTempo
  style?: StyleDesc
  children?: ReactNode
}

export function GlassAccordion({
  variant = "pills",
  value: controlledValue,
  defaultValue = [],
  onValueChange,
  multiple = false,
  collapsible = true,
  disabled = false,
  bounce = true,
  tint,
  blur,
  optics,
  keepMounted = false,
  controller,
  tempo: tempoProp,
  style,
  children,
}: GlassAccordionProps): ReactElement {
  const { renderer } = useGpuix()
  const resolvedTempo = useGlassTempo(tempoProp)
  const itemsRef = useRef<AccordionItemRecord[]>([])
  const [registeredOrder, setRegisteredOrder] = useState<string[]>([])
  const [controllerValue, setControllerValue] = useState<string[]>(
    () => controller?.getValue() ?? defaultValue
  )

  useEffect(() => {
    if (!controller) return
    setControllerValue(controller.getValue())
    return controller.subscribe((next) => setControllerValue(next))
  }, [controller])

  const [value, setValue] = useControllableState<string[]>({
    value: controlledValue ?? (controller ? controllerValue : undefined),
    defaultValue,
    onChange: (next) => {
      controller?.setValue(next)
      onValueChange?.(next)
    },
  })

  const toggleItem = useCallback(
    (itemValue: string) => {
      if (disabled) return
      const next = toggleGlassAccordionValue(value, itemValue, { multiple, collapsible })
      setValue(next)
    },
    [collapsible, disabled, multiple, setValue, value]
  )

  const syncRegisteredOrder = useCallback(() => {
    const nextOrder = itemsRef.current.map((i) => i.value)
    setRegisteredOrder((prev) =>
      prev.length === nextOrder.length && prev.every((v, idx) => v === nextOrder[idx])
        ? prev
        : nextOrder
    )
  }, [])

  const registerItem = useCallback((record: AccordionItemRecord) => {
    const existing = itemsRef.current.find((i) => i.value === record.value)
    if (existing) {
      existing.disabled = record.disabled
      existing.triggerInstance = record.triggerInstance
    } else {
      itemsRef.current.push(record)
      syncRegisteredOrder()
    }
  }, [syncRegisteredOrder])

  const unregisterItem = useCallback((itemValue: string) => {
    itemsRef.current = itemsRef.current.filter((i) => i.value !== itemValue)
    syncRegisteredOrder()
  }, [syncRegisteredOrder])

  const openAdjacent = useCallback(
    (currentValue: string, delta: -1 | 1) => {
      const enabled = itemsRef.current.filter((i) => !i.disabled)
      if (enabled.length === 0) return
      const idx = enabled.findIndex((i) => i.value === currentValue)
      const nextIdx = (idx + delta + enabled.length) % enabled.length
      const target = enabled[nextIdx]
      if (!target) return
      setValue(multiple ? [target.value] : [target.value])
    },
    [multiple, setValue]
  )

  const focusTrigger = useCallback(
    (currentValue: string, key: string | undefined): boolean => {
      const enabled = itemsRef.current.filter((i) => !i.disabled)
      if (enabled.length === 0) return false
      const idx = enabled.findIndex((i) => i.value === currentValue)
      let targetIdx = -1
      if (key === "down" || key === "ArrowDown") targetIdx = (idx + 1) % enabled.length
      else if (key === "up" || key === "ArrowUp")
        targetIdx = (idx - 1 + enabled.length) % enabled.length
      else if (key === "home" || key === "Home") targetIdx = 0
      else if (key === "end" || key === "End") targetIdx = enabled.length - 1
      if (targetIdx < 0) return false
      const instance = enabled[targetIdx]?.triggerInstance
      if (instance) renderer?.focusElement?.(instance.id)
      return true
    },
    [renderer]
  )

  const itemOrder = registeredOrder

  const ctx = useMemo<GlassAccordionContextValue>(
    () => ({
      variant,
      value,
      multiple,
      collapsible,
      disabled,
      bounce,
      keepMounted,
      tint,
      blur,
      optics,
      tempo: resolvedTempo,
      itemOrder,
      toggleItem,
      openAdjacent,
      registerItem,
      unregisterItem,
      focusTrigger,
    }),
    [
      variant,
      value,
      multiple,
      collapsible,
      disabled,
      bounce,
      keepMounted,
      tint,
      blur,
      optics,
      resolvedTempo,
      itemOrder,
      toggleItem,
      openAdjacent,
      registerItem,
      unregisterItem,
      focusTrigger,
    ]
  )

  return (
    <GlassAccordionContext.Provider value={ctx}>
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: variant === "pills" ? "flex-start" : "stretch",
          gap: variant === "pills" ? 12 : 2,
          ...style,
        }}
      >
        {children}
      </div>
    </GlassAccordionContext.Provider>
  )
}

export function GlassAccordionList({
  style,
  children,
  ...props
}: Props): ReactElement {
  const { variant } = useAccordion("GlassAccordionList")
  const childOrder = useMemo(() => {
    const out: string[] = []
    Children.forEach(children, (child) => {
      if (isValidElement<{ value?: unknown }>(child) && typeof child.props?.value === "string") {
        out.push(child.props.value)
      }
    })
    return out
  }, [children])

  return (
    <GlassAccordionOrderContext.Provider value={childOrder}>
      <div
        {...props}
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: variant === "pills" ? "flex-start" : "stretch",
          gap: variant === "pills" ? 12 : 2,
          ...style,
        }}
      >
        {children}
      </div>
    </GlassAccordionOrderContext.Provider>
  )
}

export interface GlassAccordionItemProps extends Props {
  value: string
  disabled?: boolean
}

export const GlassAccordionItem = forwardRef<PublicInstance, GlassAccordionItemProps>(
  function GlassAccordionItem(
    { value, disabled: itemDisabled = false, style, children, ...props },
    ref
  ): ReactElement {
    const acc = useAccordion("GlassAccordionItem")
    const listOrder = useContext(GlassAccordionOrderContext)
    const { reducedMotion } = useGlassTheme()
    const isOpen = acc.value.includes(value)
    const disabled = acc.disabled || itemDisabled
    const isTiles = acc.variant === "tiles"
    const [togglePulse, setTogglePulse] = useState(0)
    const prevOpenRef = useRef(isOpen)
    useEffect(() => {
      if (prevOpenRef.current !== isOpen) {
        prevOpenRef.current = isOpen
        setTogglePulse((n) => n + 1)
      }
    }, [isOpen])

    const order = listOrder && listOrder.length > 0 ? listOrder : acc.itemOrder
    const cornerRadii = useMemo(() => {
      const r = isTiles ? GLASS_RADII.accordionTile : GLASS_RADII.accordionPill
      if (!isTiles || isOpen) {
        return {
          borderRadius: r,
          borderTopLeftRadius: r,
          borderTopRightRadius: r,
          borderBottomLeftRadius: r,
          borderBottomRightRadius: r,
        }
      }
      const idx = order.indexOf(value)
      if (idx === -1) {
        return {
          borderRadius: r,
          borderTopLeftRadius: r,
          borderTopRightRadius: r,
          borderBottomLeftRadius: r,
          borderBottomRightRadius: r,
        }
      }
      const prevTouching = idx > 0 && !acc.value.includes(order[idx - 1]!)
      const nextTouching = idx < order.length - 1 && !acc.value.includes(order[idx + 1]!)
      const topR = prevTouching ? 0 : r
      const bottomR = nextTouching ? 0 : r
      return {
        borderRadius: r,
        borderTopLeftRadius: topR,
        borderTopRightRadius: topR,
        borderBottomLeftRadius: bottomR,
        borderBottomRightRadius: bottomR,
      }
    }, [acc.value, isOpen, isTiles, order, value])

    const itemCtx = useMemo(
      () => ({ value, isOpen, disabled }),
      [value, isOpen, disabled]
    )

    return (
      <GlassAccordionItemContext.Provider value={itemCtx}>
        <GlassLayer
          ref={ref}
          defaults={GLASS_OPTICS_PRESETS.accordion}
          variant="card"
          material="clear"
          bendMode="radial"
          tintAlpha={acc.tint}
          blur={acc.blur}
          optics={acc.optics}
          tempo={acc.tempo}
          pulse={acc.bounce ? togglePulse : 0}
          animateBounds={!reducedMotion}
          disabled={disabled}
          {...props}
          style={{
            display: "flex",
            flexDirection: "column",
            ...cornerRadii,
            marginTop: isTiles && isOpen ? 10 : 0,
            marginBottom: isTiles && isOpen ? 10 : 0,
            opacity: disabled ? 0.52 : 1,
            ...style,
          }}
        >
          {children}
        </GlassLayer>
      </GlassAccordionItemContext.Provider>
    )
  }
)

export const GlassAccordionTrigger = forwardRef<PublicInstance, Props>(
  function GlassAccordionTrigger({ style, onClick, onKeyDown, children, ...props }, ref): ReactElement {
    const acc = useAccordion("GlassAccordionTrigger")
    const item = useAccordionItem("GlassAccordionTrigger")
    const { surface } = useGlassTheme()
    const triggerRef = useRef<PublicInstance | null>(null)

    const { registerItem, unregisterItem } = acc
    useEffect(() => {
      registerItem({
        value: item.value,
        disabled: item.disabled,
        triggerInstance: triggerRef.current,
      })
      return () => unregisterItem(item.value)
    }, [item.disabled, item.value, registerItem, unregisterItem])

    return (
      <div
        ref={(node: PublicInstance | null) => {
          triggerRef.current = node
          if (typeof ref === "function") ref(node)
          else if (ref) ref.current = node
        }}
        role="button"
        aria-expanded={item.isOpen}
        aria-disabled={item.disabled || undefined}
        tabIndex={item.disabled ? -1 : 0}
        {...props}
        onClick={(e: EventPayload) => {
          onClick?.(e)
          if (!item.disabled) acc.toggleItem(item.value)
        }}
        onKeyDown={(event: KeyEvent) => {
          onKeyDown?.(event)
          if (event.defaultPrevented || item.disabled) return
          if (acc.focusTrigger(item.value, event.key)) {
            event.preventDefault()
          } else if (isGlassActivateKey(event.key) && !event.isHeld) {
            event.preventDefault()
            acc.toggleItem(item.value)
          }
        }}
        style={{
          display: "flex",
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          height: 52,
          paddingLeft: 18,
          paddingRight: 18,
          cursor: item.disabled ? "default" : "pointer",
          userSelect: "none",
          ...style,
        }}
      >
        {typeof children === "string" || typeof children === "number" ? (
          <text style={{ color: surface.textColor, fontSize: 15, fontWeight: "600" }}>
            {String(children)}
          </text>
        ) : (
          children
        )}
        <text style={{ color: surface.mutedTextColor, fontSize: 14, fontWeight: "600" }}>
          {item.isOpen ? "−" : "+"}
        </text>
      </div>
    )
  }
)

export interface GlassAccordionContentProps extends Props {
  keepMounted?: boolean
}

export const GlassAccordionContent = forwardRef<PublicInstance, GlassAccordionContentProps>(
  function GlassAccordionContent(
    { keepMounted: itemKeepMounted, style, children, ...props },
    ref
  ): ReactElement | null {
    const acc = useAccordion("GlassAccordionContent")
    const item = useAccordionItem("GlassAccordionContent")
    const { surface, reducedMotion } = useGlassTheme()
    const contentSec = reducedMotion ? 0 : glassDurationMs(240, 150, acc.tempo) / 1000
    const keep = itemKeepMounted ?? acc.keepMounted

    if (!item.isOpen && !keep) return null

    return (
      <div
        ref={ref}
        {...props}
        style={{
          display: item.isOpen ? "flex" : "none",
          flexDirection: "column",
          gap: 10,
          paddingLeft: 18,
          paddingRight: 18,
          paddingBottom: 18,
          ...style,
        }}
      >
        <motion.div
          initial={reducedMotion ? false : { opacity: 0, top: 10 }}
          animate={{ opacity: item.isOpen ? 1 : 0, top: item.isOpen ? 0 : 10 }}
          transition={{
            duration: contentSec,
            delay: reducedMotion ? 0 : 0.04,
            ease: acc.bounce ? [0.22, 1.14, 0.36, 1] : [0.22, 1, 0.36, 1],
          }}
          style={{
            position: "relative",
            display: "flex",
            flexDirection: "column",
            gap: 10,
          }}
        >
          {typeof children === "string" || typeof children === "number" ? (
            <text style={{ color: surface.mutedTextColor, fontSize: 14 }}>
              {String(children)}
            </text>
          ) : (
            children
          )}
        </motion.div>
      </div>
    )
  }
)

export function GlassAccordionPrevious({
  children = "‹",
  style,
  onClick,
  ...props
}: Props): ReactElement {
  const acc = useAccordion("GlassAccordionPrevious")
  const item = useAccordionItem("GlassAccordionPrevious")
  return (
    <GlassButton
      size="sm"
      aria-label="Previous"
      {...props}
      onClick={(event: EventPayload) => {
        onClick?.(event)
        if (!(event as { defaultPrevented?: boolean }).defaultPrevented) acc.openAdjacent(item.value, -1)
      }}
      style={{ width: 34, paddingLeft: 0, paddingRight: 0, ...style }}
    >
      {children}
    </GlassButton>
  )
}

export function GlassAccordionNext({
  children = "›",
  style,
  onClick,
  ...props
}: Props): ReactElement {
  const acc = useAccordion("GlassAccordionNext")
  const item = useAccordionItem("GlassAccordionNext")
  return (
    <GlassButton
      size="sm"
      aria-label="Next"
      {...props}
      onClick={(event: EventPayload) => {
        onClick?.(event)
        if (!(event as { defaultPrevented?: boolean }).defaultPrevented) acc.openAdjacent(item.value, 1)
      }}
      style={{ width: 34, paddingLeft: 0, paddingRight: 0, ...style }}
    >
      {children}
    </GlassButton>
  )
}

export function GlassAccordionClose({
  children = "✕",
  style,
  onClick,
  ...props
}: Props): ReactElement {
  const acc = useAccordion("GlassAccordionClose")
  const item = useAccordionItem("GlassAccordionClose")
  return (
    <GlassButton
      size="sm"
      aria-label="Close"
      {...props}
      onClick={(event: EventPayload) => {
        onClick?.(event)
        if (!(event as { defaultPrevented?: boolean }).defaultPrevented) acc.toggleItem(item.value)
      }}
      style={{ width: 34, paddingLeft: 0, paddingRight: 0, ...style }}
    >
      {children}
    </GlassButton>
  )
}
