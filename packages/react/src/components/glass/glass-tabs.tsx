import {
  Children,
  createContext,
  isValidElement,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react"
import type { ReactElement, ReactNode } from "react"
import type { EventPayload } from "@gpuix/native"
import {
  GLASS_TABS_TIMING,
  computeTabDragLens,
  glassTabDirection,
  isGlassActivateKey,
  nextGlassTab,
} from "@gpuix/native/glass"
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

interface DragLensRect {
  left: number
  top: number
  width: number
  height: number
  targetValue: string
}

interface TabOrderEntry {
  value: string
  disabled: boolean
  instance: PublicInstance | null
  onClick?: () => void
}

interface GlassTabsContextValue {
  value: string | undefined
  onSelect: (value: string) => void
  pressed: boolean
  setPressed: (pressed: boolean) => void
  dragging: boolean
  setDragging: (dragging: boolean) => void
  apart: boolean
  setApart: (apart: boolean) => void
  byKey: boolean
  setByKey: (byKey: boolean) => void
  restSnap: boolean
  setRestSnap: (snap: boolean) => void
  motionMode: "slide" | "drag" | "snap"
  setMotionMode: (mode: "slide" | "drag" | "snap") => void
  bud: number
  triggerBud: () => void
  dragLens: DragLensRect | null
  setDragLens: (rect: DragLensRect | null) => void
  listRect: TabRect | null
  setListRect: (rect: TabRect) => void
  tabRects: Record<string, TabRect>
  registerTabRect: (value: string, rect: TabRect) => void
  unregisterTab: (value: string) => void
  registerTabOrder: (
    value: string,
    disabled: boolean,
    instance: PublicInstance | null,
    onClick?: () => void
  ) => void
  getTabOrder: () => ReadonlyArray<TabOrderEntry>
  navigateTab: (current: string, direction: "prev" | "next" | "first" | "last") => void
  suppressNextClickRef: React.MutableRefObject<boolean>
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
  const [pressed, setPressed] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [apart, setApart] = useState(false)
  const [byKey, setByKey] = useState(false)
  const [restSnap, setRestSnap] = useState(false)
  const [motionMode, setMotionMode] = useState<"slide" | "drag" | "snap">("slide")
  const [bud, setBud] = useState(0)
  const [dragLens, setDragLens] = useState<DragLensRect | null>(null)
  const [listRect, setListRectState] = useState<TabRect | null>(null)
  const [tabRects, setTabRects] = useState<Record<string, TabRect>>({})
  const tabOrderRef = useRef<Array<TabOrderEntry>>([])
  const suppressNextClickRef = useRef(false)
  const { renderer } = useGpuix()

  const triggerBud = useCallback(() => {
    setBud((b) => b + 1)
  }, [])

  const value = controlledValue !== undefined ? controlledValue : uncontrolledValue

  const setListRect = useCallback((rect: TabRect) => {
    setListRectState((prev) => {
      if (
        prev &&
        Math.abs(prev.x - rect.x) < 0.25 &&
        Math.abs(prev.y - rect.y) < 0.25 &&
        Math.abs(prev.width - rect.width) < 0.25 &&
        Math.abs(prev.height - rect.height) < 0.25
      ) {
        return prev
      }
      return rect
    })
  }, [])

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

  const registerTabOrder = useCallback(
    (
      tabValue: string,
      disabled: boolean,
      instance: PublicInstance | null,
      onClick?: () => void
    ) => {
      const existing = tabOrderRef.current.find((item) => item.value === tabValue)
      if (existing) {
        existing.disabled = disabled
        existing.instance = instance
        existing.onClick = onClick
      } else {
        tabOrderRef.current.push({ value: tabValue, disabled, instance, onClick })
      }
    },
    []
  )

  const unregisterTab = useCallback((tabValue: string) => {
    tabOrderRef.current = tabOrderRef.current.filter((item) => item.value !== tabValue)
    setTabRects((prev) => {
      if (!(tabValue in prev)) return prev
      const next = { ...prev }
      delete next[tabValue]
      return next
    })
  }, [])

  const getTabOrder = useCallback(() => tabOrderRef.current, [])

  const navigateTab = useCallback(
    (current: string, direction: "prev" | "next" | "first" | "last") => {
      const target = nextGlassTab(tabOrderRef.current, current, direction)
      if (target === undefined) return
      setByKey(true)
      setRestSnap(true)
      setApart(false)
      setMotionMode("snap")
      onSelect(target)
      const instance = tabOrderRef.current.find((tab) => tab.value === target)?.instance
      if (instance) renderer?.focusElement?.(instance.id)
    },
    [onSelect, renderer]
  )

  const ctx = useMemo<GlassTabsContextValue>(
    () => ({
      value,
      onSelect,
      pressed,
      setPressed,
      dragging,
      setDragging,
      apart,
      setApart,
      byKey,
      setByKey,
      restSnap,
      setRestSnap,
      motionMode,
      setMotionMode,
      bud,
      triggerBud,
      dragLens,
      setDragLens,
      listRect,
      setListRect,
      tabRects,
      registerTabRect,
      unregisterTab,
      registerTabOrder,
      getTabOrder,
      navigateTab,
      suppressNextClickRef,
    }),
    [
      value,
      onSelect,
      pressed,
      dragging,
      apart,
      byKey,
      restSnap,
      motionMode,
      bud,
      triggerBud,
      dragLens,
      listRect,
      setListRect,
      tabRects,
      registerTabRect,
      unregisterTab,
      registerTabOrder,
      getTabOrder,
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
  onMouseDown,
  onMouseMove,
  onMouseUp,
  onMouseLeave,
  ...rest
}: GlassTabListProps): ReactElement {
  const {
    value,
    onSelect,
    listRect,
    setListRect,
    tabRects,
    getTabOrder,
    setPressed,
    setDragging,
    setApart,
    setByKey,
    setRestSnap,
    setMotionMode,
    triggerBud,
    setDragLens,
    suppressNextClickRef,
  } = useGlassTabsContext("GlassTabList")
  const gestureRef = useRef<{
    active: boolean
    downX: number
    moved: boolean
    apart: boolean
    lastLens: DragLensRect | null
    holdTimer: ReturnType<typeof setTimeout> | undefined
  }>({ active: false, downX: 0, moved: false, apart: false, lastLens: null, holdTimer: undefined })

  useEffect(() => {
    return () => {
      if (gestureRef.current.holdTimer !== undefined) {
        clearTimeout(gestureRef.current.holdTimer)
        gestureRef.current.holdTimer = undefined
      }
    }
  }, [])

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

  const computeAt = useCallback(
    (pointerX: number): DragLensRect | null => {
      if (!listRect) return null
      const items = getTabOrder()
        .map((entry) => {
          const rect = tabRects[entry.value]
          if (!rect) return null
          return {
            value: entry.value,
            disabled: entry.disabled,
            left: rect.x - listRect.x,
            top: rect.y - listRect.y,
            width: rect.width,
            height: rect.height,
          }
        })
        .filter((x): x is NonNullable<typeof x> => x !== null)
      return computeTabDragLens(pointerX - listRect.x, items, value)
    },
    [getTabOrder, listRect, tabRects, value]
  )

  const hitTabAt = useCallback(
    (x: number, y?: number) => {
      for (const entry of getTabOrder()) {
        const rect = tabRects[entry.value]
        if (!rect) continue
        if (
          x >= rect.x &&
          x <= rect.x + rect.width &&
          (typeof y !== "number" || (y >= rect.y && y <= rect.y + rect.height))
        ) {
          return entry
        }
      }
      return undefined
    },
    [getTabOrder, tabRects]
  )

  const armSuppressClick = useCallback(() => {
    suppressNextClickRef.current = true
    queueMicrotask(() => {
      suppressNextClickRef.current = false
    })
  }, [suppressNextClickRef])

  const clearHoldTimer = useCallback(() => {
    if (gestureRef.current.holdTimer !== undefined) {
      clearTimeout(gestureRef.current.holdTimer)
      gestureRef.current.holdTimer = undefined
    }
  }, [])

  const appearApart = useCallback(
    (pointerX: number) => {
      clearHoldTimer()
      const g = gestureRef.current
      if (!g.active || g.apart) return
      const next = computeAt(pointerX)
      if (!next) return
      g.apart = true
      g.lastLens = next
      setApart(true)
      setRestSnap(false)
      setPressed(true)
      setDragging(true)
      setDragLens(next)
      setMotionMode("snap")
      triggerBud()
      queueMicrotask(() => {
        if (gestureRef.current.active) setMotionMode("drag")
      })
    },
    [
      clearHoldTimer,
      computeAt,
      setApart,
      setDragLens,
      setDragging,
      setMotionMode,
      setPressed,
      setRestSnap,
      triggerBud,
    ]
  )

  const finishScrub = useCallback(
    (commit: boolean, releaseEvent?: EventPayload) => {
      clearHoldTimer()
      const g = gestureRef.current
      if (!g.active) return
      const wasMoved = g.moved
      const wasApart = g.apart
      const finalLens = g.lastLens
      g.active = false
      g.moved = false
      g.apart = false
      g.lastLens = null
      setDragging(false)
      setDragLens(null)
      setPressed(false)
      setApart(false)
      setMotionMode("slide")
      if (commit && (wasMoved || wasApart) && finalLens) {
        armSuppressClick()
        setRestSnap(wasApart)
        onSelect(finalLens.targetValue)
        if (!wasMoved) {
          const hit = getTabOrder().find((t) => t.value === finalLens.targetValue)
          hit?.onClick?.()
        }
      } else if (commit && !wasMoved && !wasApart && releaseEvent && typeof releaseEvent.x === "number") {
        const hit = hitTabAt(releaseEvent.x, releaseEvent.y)
        if (hit && !hit.disabled) {
          armSuppressClick()
          setRestSnap(false)
          onSelect(hit.value)
          hit.onClick?.()
        } else {
          setRestSnap(false)
        }
      } else {
        setRestSnap(false)
      }
    },
    [
      armSuppressClick,
      clearHoldTimer,
      getTabOrder,
      hitTabAt,
      onSelect,
      setApart,
      setDragLens,
      setDragging,
      setMotionMode,
      setPressed,
      setRestSnap,
    ]
  )

  const handleMouseDown = useCallback(
    (event: EventPayload) => {
      onMouseDown?.(event)
      if (event.button !== 0 || typeof event.x !== "number") return
      const hit = hitTabAt(event.x, event.y)
      if (hit?.disabled) return
      clearHoldTimer()
      setByKey(false)
      setRestSnap(false)
      gestureRef.current.active = true
      gestureRef.current.downX = event.x
      gestureRef.current.moved = false
      gestureRef.current.apart = false
      gestureRef.current.lastLens = null
      suppressNextClickRef.current = false
      const downOnSelected = hit ? hit.value === value : true
      if (downOnSelected) {
        setApart(false)
        setPressed(true)
        setMotionMode("slide")
      } else {
        const downX = event.x
        gestureRef.current.holdTimer = setTimeout(() => {
          appearApart(downX)
        }, GLASS_TABS_TIMING.holdMs)
      }
    },
    [
      appearApart,
      clearHoldTimer,
      hitTabAt,
      onMouseDown,
      setApart,
      setByKey,
      setMotionMode,
      setPressed,
      setRestSnap,
      suppressNextClickRef,
      value,
    ]
  )

  const handleMouseMove = useCallback(
    (event: EventPayload) => {
      onMouseMove?.(event)
      const g = gestureRef.current
      if (!g.active || typeof event.x !== "number") return
      if (!g.moved) {
        if (Math.abs(event.x - g.downX) < GLASS_TABS_TIMING.dragThresholdPx) return
        g.moved = true
        suppressNextClickRef.current = true
        if (g.holdTimer !== undefined) {
          clearHoldTimer()
          appearApart(event.x)
        } else {
          setDragging(true)
        }
      }
      const next = computeAt(event.x)
      if (next) {
        g.lastLens = next
        setDragLens(next)
        setMotionMode("drag")
      }
    },
    [
      appearApart,
      clearHoldTimer,
      computeAt,
      onMouseMove,
      setDragLens,
      setDragging,
      setMotionMode,
      suppressNextClickRef,
    ]
  )

  const handleMouseUp = useCallback(
    (event: EventPayload) => {
      onMouseUp?.(event)
      finishScrub(true, event)
    },
    [finishScrub, onMouseUp]
  )

  const handleMouseLeave = useCallback(
    (event: EventPayload) => {
      onMouseLeave?.(event)
      const g = gestureRef.current
      if (g.active) {
        finishScrub(g.moved)
      }
    },
    [finishScrub, onMouseLeave]
  )

  // Always render GlassLens AFTER tabs so GPUI paints it OVER tab labels and
  // the clear magnifying lens refracts real tab text via the backdrop texture.
  const allChildren = Children.toArray(children)
  const tabChildren: ReactNode[] = []
  const lensChildren: ReactNode[] = []
  for (const child of allChildren) {
    if (isValidElement(child) && child.type === GlassLens) {
      lensChildren.push(child)
    } else {
      tabChildren.push(child)
    }
  }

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
      defaults={{ tintAlpha: 0.18, blur: 14, frost: 0.14 }}
      {...rest}
      role="tablist"
      onLayout={handleLayout}
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onMouseLeave={handleMouseLeave}
      style={listStyle}
    >
      {lensChildren.length > 0 ? <GlassRestingPill /> : null}
      {tabChildren}
      {lensChildren}
    </GlassLayer>
  )
}

function GlassRestingPill(): ReactElement | null {
  const {
    value,
    pressed,
    dragging,
    apart,
    byKey,
    restSnap,
    motionMode,
    dragLens,
    listRect,
    tabRects,
  } = useGlassTabsContext("GlassRestingPill")
  const { appearance } = useGlassTheme()
  if (!listRect) return null
  const activeRect = value !== undefined ? tabRects[value] : undefined
  const restTarget = apart
    ? activeRect
      ? {
          left: activeRect.x - listRect.x,
          top: activeRect.y - listRect.y,
          width: activeRect.width,
          height: activeRect.height,
        }
      : null
    : dragLens
      ? { left: dragLens.left, top: dragLens.top, width: dragLens.width, height: dragLens.height }
      : activeRect
        ? {
            left: activeRect.x - listRect.x,
            top: activeRect.y - listRect.y,
            width: activeRect.width,
            height: activeRect.height,
          }
        : null
  if (!restTarget) return null

  const surfaceColor =
    appearance === "dark" ? "rgba(255, 255, 255, 0.22)" : "rgba(255, 255, 255, 0.90)"

  return (
    <div
      style={{
        left: restTarget.left,
        top: restTarget.top,
        width: restTarget.width,
        height: restTarget.height,
        position: "absolute",
        pointerEvents: "none",
      }}
    >
      <GlassLayer
        variant="clear"
        bendMode="edge"
        reducedTransparency
        openOpacity={0}
        animateBounds
        motionPosition={{
          x: restTarget.left + restTarget.width * 0.5,
          y: restTarget.top + restTarget.height * 0.5,
        }}
        motionMode={byKey || restSnap ? "snap" : motionMode}
        pressed={pressed || dragging || apart}
        pressScale={0.14}
        travelScale={{ x: 0.12, y: 0.35 }}
        surfaceColor={surfaceColor}
        borderWidth={0}
        outlineWidth={0}
        shadowOpacity={0}
        style={{
          width: "100%",
          height: "100%",
          borderRadius: GLASS_RADII.tab,
          pointerEvents: "none",
        }}
      />
    </div>
  )
}

export interface GlassLensProps extends Omit<GlassLayerProps, "variant" | "children"> {
  style?: StyleDesc
}

export function GlassLens({ style, ...rest }: GlassLensProps): ReactElement | null {
  const {
    value,
    pressed,
    dragging,
    apart,
    motionMode,
    bud,
    dragLens,
    listRect,
    tabRects,
  } = useGlassTabsContext("GlassLens")
  const activeRect = value !== undefined ? tabRects[value] : undefined
  if (!listRect) return null

  const targetRect = dragLens
    ? { left: dragLens.left, top: dragLens.top, width: dragLens.width, height: dragLens.height }
    : activeRect
      ? {
          left: activeRect.x - listRect.x,
          top: activeRect.y - listRect.y,
          width: activeRect.width,
          height: activeRect.height,
        }
      : null
  if (!targetRect) return null

  return (
    <div
      style={{
        left: targetRect.left,
        top: targetRect.top,
        width: targetRect.width,
        height: targetRect.height,
        position: "absolute",
        pointerEvents: "none",
      }}
    >
      <GlassLayer
        defaults={GLASS_OPTICS_PRESETS.lens}
        pressed={pressed || dragging || apart}
        restOpacity={0}
        restFrost={0}
        travelScale={{ x: 0.12, y: 0.35 }}
        saturation={1.25}
        cursorLight
        {...rest}
        variant="lens"
        bendMode="bezel"
        animateBounds
        motionPosition={{
          x: targetRect.left + targetRect.width * 0.5,
          y: targetRect.top + targetRect.height * 0.5,
        }}
        motionMode={motionMode}
        bud={bud}
        style={{
          width: "100%",
          height: "100%",
          borderRadius: GLASS_RADII.tab,
          pointerEvents: "none",
          ...style,
        }}
      />
    </div>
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
    dragging,
    apart,
    byKey,
    dragLens,
    setByKey,
    setRestSnap,
    setMotionMode,
    registerTabRect,
    registerTabOrder,
    unregisterTab,
    navigateTab,
    suppressNextClickRef,
  } = useGlassTabsContext("GlassTab")
  const { surface, reducedMotion } = useGlassTheme()
  const selected = activeValue === tabValue
  const tabRef = useRef<PublicInstance>(null)

  useEffect(() => {
    registerTabOrder(tabValue, disabled, tabRef.current, onClick)
  }, [tabValue, disabled, registerTabOrder, onClick])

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
    if (suppressNextClickRef.current) {
      suppressNextClickRef.current = false
      return
    }
    setByKey(false)
    setRestSnap(false)
    setMotionMode("slide")
    onSelect(tabValue)
    onClick?.()
  }, [
    disabled,
    onClick,
    onSelect,
    setByKey,
    setMotionMode,
    setRestSnap,
    suppressNextClickRef,
    tabValue,
  ])

  const handleKeyDown = useCallback(
    (event: KeyEvent) => {
      if (disabled) return
      const direction = glassTabDirection(event.key)
      if (direction) {
        navigateTab(tabValue, direction)
      } else if (isGlassActivateKey(event.key)) {
        setByKey(true)
        setRestSnap(true)
        setMotionMode("snap")
        onSelect(tabValue)
        onClick?.()
      }
    },
    [disabled, navigateTab, onClick, onSelect, setByKey, setMotionMode, setRestSnap, tabValue]
  )

  const isHighlighted = dragLens ? dragLens.targetValue === tabValue : selected
  const labelDuration = reducedMotion || byKey ? 0 : dragging || apart ? 0.14 : 0.24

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
        position: "relative",
        display: "flex",
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        paddingLeft: 16,
        paddingRight: 16,
        height: 34,
        borderRadius: GLASS_RADII.tab,
        cursor: disabled ? "default" : dragging ? "grabbing" : "pointer",
        opacity: disabled ? 0.45 : 1,
        userSelect: "none",
        ...style,
      }}
    >
      <motion.div
        initial={false}
        animate={{ opacity: isHighlighted ? 1 : 0.56 }}
        transition={{ duration: labelDuration, ease: [0.22, 1, 0.36, 1] }}
        style={{
          display: "flex",
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {typeof children === "string" || typeof children === "number" ? (
          <text
            style={{
              color: surface.textColor,
              fontSize: 13,
              fontWeight: "600",
            }}
          >
            {String(children)}
          </text>
        ) : (
          children
        )}
      </motion.div>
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
