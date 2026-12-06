import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react"
import type { ReactElement, ReactNode } from "react"
import type { EventPayload } from "@gpuix/native"
import { motion } from "../index.js"
import type { KeyEvent, PublicInstance, StyleDesc } from "../../types/host.js"
import { useGpuix } from "../../hooks/use-gpuix.js"
import { GlassLayer } from "./glass-layer.js"
import type { GlassLayerProps } from "./glass-layer.js"
import { GLASS_OPTICS_PRESETS, GLASS_RADII, useGlassTheme } from "./tokens.js"

interface TabRect {
  x: number
  y: number
  width: number
  height: number
}

interface GlassTabsContextValue {
  value: string | undefined
  onSelect: (value: string) => void
  listRect: TabRect | null
  setListRect: (rect: TabRect) => void
  tabRects: Record<string, TabRect>
  registerTabRect: (value: string, rect: TabRect) => void
  unregisterTab: (value: string) => void
  registerTabOrder: (value: string, disabled: boolean, instance: PublicInstance | null) => void
  navigateTab: (current: string, direction: "prev" | "next" | "first" | "last") => void
}

const GlassTabsContext = createContext<GlassTabsContextValue | null>(null)

function useGlassTabsContext(component: string): GlassTabsContextValue {
  const ctx = useContext(GlassTabsContext)
  if (!ctx) {
    throw new Error(`${component} must be rendered inside <GlassTabs>`)
  }
  return ctx
}

export interface GlassTabsProps {
  value?: string
  defaultValue?: string
  onValueChange?: (value: string) => void
  style?: StyleDesc
  children?: ReactNode
}

export function GlassTabs({
  value: controlledValue,
  defaultValue,
  onValueChange,
  style,
  children,
}: GlassTabsProps): ReactElement {
  const [uncontrolledValue, setUncontrolledValue] = useState(defaultValue)
  const [listRect, setListRect] = useState<TabRect | null>(null)
  const [tabRects, setTabRects] = useState<Record<string, TabRect>>({})
  const tabOrderRef = useRef<Array<{
    value: string
    disabled: boolean
    instance: PublicInstance | null
  }>>([])
  const { renderer } = useGpuix()

  const value = controlledValue !== undefined ? controlledValue : uncontrolledValue

  const onSelect = useCallback(
    (next: string) => {
      if (controlledValue === undefined) {
        setUncontrolledValue(next)
      }
      onValueChange?.(next)
    },
    [controlledValue, onValueChange]
  )

  const registerTabRect = useCallback((tabValue: string, rect: TabRect) => {
    setTabRects((prev) => {
      const existing = prev[tabValue]
      if (
        existing &&
        Math.abs(existing.x - rect.x) < 0.25 &&
        Math.abs(existing.y - rect.y) < 0.25 &&
        Math.abs(existing.width - rect.width) < 0.25 &&
        Math.abs(existing.height - rect.height) < 0.25
      ) {
        return prev
      }
      return { ...prev, [tabValue]: rect }
    })
  }, [])

  const registerTabOrder = useCallback((tabValue: string, disabled: boolean, instance: PublicInstance | null) => {
    const existing = tabOrderRef.current.find((item) => item.value === tabValue)
    if (existing) {
      existing.disabled = disabled
      existing.instance = instance
    } else {
      tabOrderRef.current.push({ value: tabValue, disabled, instance })
    }
  }, [])

  const unregisterTab = useCallback((tabValue: string) => {
    tabOrderRef.current = tabOrderRef.current.filter((item) => item.value !== tabValue)
    setTabRects((prev) => {
      if (!(tabValue in prev)) return prev
      const next = { ...prev }
      delete next[tabValue]
      return next
    })
  }, [])

  const navigateTab = useCallback(
    (current: string, direction: "prev" | "next" | "first" | "last") => {
      const enabled = tabOrderRef.current.filter((item) => !item.disabled)
      if (enabled.length === 0) return
      const currentIdx = enabled.findIndex((item) => item.value === current)
      let targetIdx = 0
      if (direction === "first") {
        targetIdx = 0
      } else if (direction === "last") {
        targetIdx = enabled.length - 1
      } else if (direction === "next") {
        targetIdx = currentIdx >= 0 ? (currentIdx + 1) % enabled.length : 0
      } else {
        targetIdx =
          currentIdx >= 0
            ? (currentIdx - 1 + enabled.length) % enabled.length
            : enabled.length - 1
      }
      const target = enabled[targetIdx]!
      onSelect(target.value)
      if (target.instance) renderer?.focusElement?.(target.instance.id)
    },
    [onSelect, renderer]
  )

  const ctx = useMemo<GlassTabsContextValue>(
    () => ({
      value,
      onSelect,
      listRect,
      setListRect,
      tabRects,
      registerTabRect,
      unregisterTab,
      registerTabOrder,
      navigateTab,
    }),
    [
      value,
      onSelect,
      listRect,
      tabRects,
      registerTabRect,
      unregisterTab,
      registerTabOrder,
      navigateTab,
    ]
  )

  return (
    <GlassTabsContext.Provider value={ctx}>
      <div style={{ display: "flex", flexDirection: "column", gap: 12, ...style }}>
        {children}
      </div>
    </GlassTabsContext.Provider>
  )
}

export interface GlassTabListProps extends Omit<GlassLayerProps, "variant" | "children"> {
  children?: ReactNode
}

export function GlassTabList({
  style,
  children,
  onLayout,
  ...rest
}: GlassTabListProps): ReactElement {
  const { setListRect } = useGlassTabsContext("GlassTabList")

  const handleLayout = useCallback(
    (event: EventPayload) => {
      if (
        typeof event.x === "number" &&
        typeof event.y === "number" &&
        typeof event.width === "number" &&
        typeof event.height === "number"
      ) {
        setListRect({
          x: event.x,
          y: event.y,
          width: event.width,
          height: event.height,
        })
      }
      onLayout?.(event)
    },
    [onLayout, setListRect]
  )

  const listStyle: StyleDesc = {
    position: "relative",
    display: "flex",
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    padding: 4,
    borderRadius: GLASS_RADII.tabList,
    ...style,
  }

  return (
    <GlassLayer
      variant="tinted"
      tintAlpha={0.18}
      blur={14}
      frost={0.14}
      {...rest.optics}
      {...rest}
      role="tablist"
      onLayout={handleLayout}
      style={listStyle}
    >
      {children}
    </GlassLayer>
  )
}

export interface GlassLensProps extends Omit<GlassLayerProps, "variant" | "children"> {
  style?: StyleDesc
}

export function GlassLens({ style, ...rest }: GlassLensProps): ReactElement | null {
  const { value, listRect, tabRects } = useGlassTabsContext("GlassLens")
  const activeRect = value !== undefined ? tabRects[value] : undefined
  if (!activeRect) return null

  const left = listRect ? activeRect.x - listRect.x : 0
  const top = listRect ? activeRect.y - listRect.y : 0

  return (
    <motion.div
      animate={{
        left,
        top,
        width: activeRect.width,
        height: activeRect.height,
      }}
      transition={{ duration: 0.2, ease: "easeOut" }}
      style={{
        position: "absolute",
        pointerEvents: "none",
      }}
    >
      <GlassLayer
        {...GLASS_OPTICS_PRESETS.lens}
        {...rest.optics}
        {...rest}
        variant="lens"
        bendMode="bezel"
        style={{
          width: "100%",
          height: "100%",
          borderRadius: GLASS_RADII.tab,
          ...style,
        }}
      />
    </motion.div>
  )
}

export interface GlassTabProps {
  value: string
  disabled?: boolean
  style?: StyleDesc
  children?: ReactNode
  onClick?: () => void
}

export function GlassTab({
  value: tabValue,
  disabled = false,
  style,
  children,
  onClick,
}: GlassTabProps): ReactElement {
  const {
    value: activeValue,
    onSelect,
    registerTabRect,
    registerTabOrder,
    unregisterTab,
    navigateTab,
  } = useGlassTabsContext("GlassTab")
  const { surface } = useGlassTheme()
  const selected = activeValue === tabValue
  const tabRef = useRef<PublicInstance>(null)

  useEffect(() => {
    registerTabOrder(tabValue, disabled, tabRef.current)
  }, [tabValue, disabled, registerTabOrder])

  useEffect(() => {
    return () => unregisterTab(tabValue)
  }, [tabValue, unregisterTab])

  const handleLayout = useCallback(
    (event: EventPayload) => {
      if (
        typeof event.x === "number" &&
        typeof event.y === "number" &&
        typeof event.width === "number" &&
        typeof event.height === "number"
      ) {
        registerTabRect(tabValue, {
          x: event.x,
          y: event.y,
          width: event.width,
          height: event.height,
        })
      }
    },
    [registerTabRect, tabValue]
  )

  const handleClick = useCallback(() => {
    if (disabled) return
    onSelect(tabValue)
    onClick?.()
  }, [disabled, onClick, onSelect, tabValue])

  const handleKeyDown = useCallback(
    (event: KeyEvent) => {
      if (disabled) return
      switch (event.key) {
        case "left":
        case "ArrowLeft":
        case "up":
        case "ArrowUp":
          navigateTab(tabValue, "prev")
          break
        case "right":
        case "ArrowRight":
        case "down":
        case "ArrowDown":
          navigateTab(tabValue, "next")
          break
        case "home":
        case "Home":
          navigateTab(tabValue, "first")
          break
        case "end":
        case "End":
          navigateTab(tabValue, "last")
          break
        case "enter":
        case "Enter":
        case "space":
        case " ":
          onSelect(tabValue)
          onClick?.()
          break
      }
    },
    [disabled, navigateTab, onClick, onSelect, tabValue]
  )

  const textColor = selected ? surface.textColor : surface.mutedTextColor

  return (
    <div
      ref={tabRef}
      role="tab"
      aria-selected={selected}
      aria-disabled={disabled || undefined}
      tabIndex={disabled ? -1 : selected ? 0 : -1}
      onLayout={handleLayout}
      onClick={handleClick}
      onKeyDown={handleKeyDown}
      style={{
        display: "flex",
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        paddingLeft: 16,
        paddingRight: 16,
        height: 34,
        borderRadius: GLASS_RADII.tab,
        cursor: disabled ? "default" : "pointer",
        opacity: disabled ? 0.45 : 1,
        userSelect: "none",
        ...style,
      }}
    >
      {typeof children === "string" || typeof children === "number" ? (
        <text
          style={{
            color: textColor,
            fontSize: 13,
            fontWeight: selected ? "600" : "500",
          }}
        >
          {String(children)}
        </text>
      ) : (
        children
      )}
    </div>
  )
}

export interface GlassTabPanelProps {
  value: string
  style?: StyleDesc
  children?: ReactNode
}

export function GlassTabPanel({
  value: panelValue,
  style,
  children,
}: GlassTabPanelProps): ReactElement | null {
  const { value } = useGlassTabsContext("GlassTabPanel")
  if (value !== panelValue) return null

  return (
    <div role="tabpanel" style={{ display: "flex", flexDirection: "column", ...style }}>
      {children}
    </div>
  )
}
