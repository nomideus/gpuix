import {
  createContext,
  forwardRef,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react"
import type { ReactElement, ReactNode } from "react"
import {
  glassGroupDirection,
  isGlassActivateKey,
  nextGlassGroupIndex,
  claimGlassKeyActivation,
} from "@gpuix/native/glass"
import type { EventPayload } from "@gpuix/native"
import type { KeyEvent, Props, PublicInstance, StyleDesc } from "../../types/host.js"
import { useGpuix } from "../../hooks/use-gpuix.js"
import { motion } from "../index.js"
import { renderSlot, setRefs } from "../floating.js"
import { GlassLayer } from "./glass-layer.js"
import type { GlassLayerProps } from "./glass-layer.js"
import { useGlassPopupContext } from "./glass-popup.js"
import { GLASS_OPTICS_PRESETS, GLASS_RADII, useGlassTempo, useGlassTheme } from "./tokens.js"
import type { GlassTempo } from "./tokens.js"

export type GlassButtonGroupSize = "sm" | "md" | "lg"
export type GlassButtonGroupOrientation = "horizontal" | "vertical"

interface GroupItemRecord {
  id: number
  disabled: boolean
  instance: PublicInstance | null
}

interface GroupPopupCohesion {
  id: number
  group: string
  opening: "stretch" | "morph" | "grow"
}

interface GlassButtonGroupContextValue {
  orientation: GlassButtonGroupOrientation
  size: GlassButtonGroupSize
  disabled: boolean
  tempo: GlassTempo
  activeId: number | null
  registerItem: (record: GroupItemRecord) => void
  unregisterItem: (id: number) => void
  registerPopupCohesion: (group: string, opening: "stretch" | "morph" | "grow") => () => void
  setActiveId: (id: number) => void
  moveFocus: (currentId: number, directionKey: string | undefined) => boolean
}

const GlassButtonGroupContext = createContext<GlassButtonGroupContextValue | null>(null)

const GROUP_METRICS: Record<
  GlassButtonGroupSize,
  { height: number; px: number; fontSize: number; gap: number }
> = {
  sm: { height: 32, px: 10, fontSize: 12, gap: 5 },
  md: { height: 40, px: 14, fontSize: 13, gap: 6 },
  lg: { height: 48, px: 18, fontSize: 15, gap: 8 },
}

export interface GlassButtonGroupProps
  extends Omit<GlassLayerProps, "variant" | "children"> {
  orientation?: GlassButtonGroupOrientation
  size?: GlassButtonGroupSize
  material?: "tinted" | "clear"
  tint?: number
  disabled?: boolean
  loop?: boolean
  tempo?: GlassTempo
  children?: ReactNode
}

export const GlassButtonGroup = forwardRef<PublicInstance, GlassButtonGroupProps>(
  function GlassButtonGroup(
    {
      orientation = "horizontal",
      size = "md",
      material = "tinted",
      tint,
      disabled = false,
      loop = true,
      tempo: tempoProp,
      style,
      role,
      children,
      ...rest
    },
    ref
  ): ReactElement {
    const { renderer } = useGpuix()
    const { surface } = useGlassTheme()
    const popup = useGlassPopupContext()
    const resolvedTempo = useGlassTempo(tempoProp)
    const itemsRef = useRef<GroupItemRecord[]>([])
    const [activeId, setActiveId] = useState<number | null>(null)
    const [popupCohesions, setPopupCohesions] = useState<GroupPopupCohesion[]>([])
    const nextCohesionId = useRef(0)

    const registerPopupCohesion = useCallback(
      (group: string, opening: "stretch" | "morph" | "grow") => {
        const entryId = ++nextCohesionId.current
        setPopupCohesions((prev) => [...prev, { id: entryId, group, opening }])
        return () => {
          setPopupCohesions((prev) => prev.filter((item) => item.id !== entryId))
        }
      },
      []
    )

    const registerItem = useCallback((record: GroupItemRecord) => {
      const existing = itemsRef.current.find((item) => item.id === record.id)
      if (existing) {
        existing.disabled = record.disabled
        existing.instance = record.instance
      } else {
        itemsRef.current.push(record)
      }
      setActiveId((prev) => {
        if (prev !== null) return prev
        return record.disabled ? null : record.id
      })
    }, [])

    const unregisterItem = useCallback((id: number) => {
      itemsRef.current = itemsRef.current.filter((item) => item.id !== id)
      setActiveId((prev) => {
        if (prev !== id) return prev
        const firstEnabled = itemsRef.current.find((item) => !item.disabled)
        return firstEnabled ? firstEnabled.id : null
      })
    }, [])

    const moveFocus = useCallback(
      (currentId: number, directionKey: string | undefined): boolean => {
        const dir = glassGroupDirection(directionKey, orientation)
        if (!dir) return false
        const list = itemsRef.current
        const currentIndex = list.findIndex((item) => item.id === currentId)
        const targetIndex = nextGlassGroupIndex(list, currentIndex, dir, loop)
        if (targetIndex < 0) return false
        const target = list[targetIndex]
        if (!target) return false
        setActiveId(target.id)
        if (target.instance) {
          renderer?.focusElement?.(target.instance.id)
        }
        return true
      },
      [loop, orientation, renderer]
    )

    const contextValue = useMemo<GlassButtonGroupContextValue>(
      () => ({
        orientation,
        size,
        disabled,
        tempo: resolvedTempo,
        activeId,
        registerItem,
        unregisterItem,
        registerPopupCohesion,
        setActiveId,
        moveFocus,
      }),
      [
        orientation,
        size,
        disabled,
        resolvedTempo,
        activeId,
        registerItem,
        unregisterItem,
        registerPopupCohesion,
        moveFocus,
      ]
    )

    const metrics = GROUP_METRICS[size]
    const lastRegistered = popupCohesions[popupCohesions.length - 1]
    const activeGroup = popup?.cohesionGroup ?? lastRegistered?.group
    const activeOpening = popup?.opening ?? lastRegistered?.opening
    const resolvedGroup = rest.cohesionGroup ?? activeGroup
    const resolvedCohesion =
      rest.cohesion ??
      (activeOpening ? (activeOpening === "morph" ? 0 : 50) : undefined)
    const defaultTintAlpha =
      material === "tinted" ? tint ?? surface.tintedAlpha : tint ?? 0.04

    return (
      <GlassButtonGroupContext.Provider value={contextValue}>
        <GlassLayer
          ref={ref}
          defaults={GLASS_OPTICS_PRESETS.group}
          {...rest}
          cohesionGroup={resolvedGroup}
          cohesion={resolvedCohesion}
          variant={material}
          material={material}
          animateBounds
          tintAlpha={defaultTintAlpha}
          disabled={disabled}
          role={role ?? "group"}
          aria-disabled={disabled || undefined}
          style={{
            display: "flex",
            flexDirection: orientation === "vertical" ? "column" : "row",
            alignItems: orientation === "vertical" ? "stretch" : "center",
            height: orientation === "horizontal" ? metrics.height : undefined,
            paddingLeft: orientation === "horizontal" ? 4 : 4,
            paddingRight: orientation === "horizontal" ? 4 : 4,
            paddingTop: orientation === "vertical" ? 4 : 0,
            paddingBottom: orientation === "vertical" ? 4 : 0,
            borderRadius: orientation === "vertical" ? 20 : GLASS_RADII.pill,
            gap: 2,
            opacity: disabled ? 0.55 : 1,
            color: surface.textColor,
            ...style,
          }}
        >
          {children}
        </GlassLayer>
      </GlassButtonGroupContext.Provider>
    )
  }
)

export interface GlassButtonGroupItemProps extends Props {
  asChild?: boolean
  disabled?: boolean
  active?: boolean
  icon?: ReactNode
  reveal?: string
}

let groupItemSeq = 0

export const GlassButtonGroupItem = forwardRef<PublicInstance, GlassButtonGroupItemProps>(
  function GlassButtonGroupItem(
    {
      asChild = false,
      disabled: disabledProp = false,
      active = false,
      icon,
      reveal,
      children,
      style,
      onClick,
      onMouseEnter,
      onMouseLeave,
      onFocus,
      onBlur,
      onKeyDown,
      onKeyUp,
      tabIndex,
      role,
      ...rest
    },
    forwardedRef
  ): ReactElement {
    const group = useContext(GlassButtonGroupContext)
    const itemPopup = useGlassPopupContext()
    const { surface, appearance, reducedMotion } = useGlassTheme()
    const [itemId] = useState(() => ++groupItemSeq)
    const [hovered, setHovered] = useState(false)
    const [focused, setFocused] = useState(false)
    const instanceRef = useRef<PublicInstance | null>(null)

    const isDisabled = Boolean(group?.disabled || disabledProp)
    const disabledRef = useRef(isDisabled)
    disabledRef.current = isDisabled
    const registerItem = group?.registerItem
    const unregisterItem = group?.unregisterItem
    const registerPopupCohesion = group?.registerPopupCohesion

    useEffect(() => {
      if (!registerPopupCohesion || !itemPopup?.cohesionGroup) return
      return registerPopupCohesion(itemPopup.cohesionGroup, itemPopup.opening)
    }, [itemPopup?.cohesionGroup, itemPopup?.opening, registerPopupCohesion])

    const size = group?.size ?? "md"
    const metrics = GROUP_METRICS[size]
    const orientation = group?.orientation ?? "horizontal"

    useEffect(() => {
      if (!registerItem || !unregisterItem) return
      registerItem({ id: itemId, disabled: disabledRef.current, instance: instanceRef.current })
      return () => unregisterItem(itemId)
    }, [itemId, registerItem, unregisterItem])

    useEffect(() => {
      registerItem?.({ id: itemId, disabled: isDisabled, instance: instanceRef.current })
    }, [isDisabled, itemId, registerItem])

    const handleRef = useCallback(
      (node: PublicInstance | null) => {
        instanceRef.current = node
        if (registerItem && node) {
          registerItem({ id: itemId, disabled: disabledRef.current, instance: node })
        }
        setRefs(node, forwardedRef)
      },
      [forwardedRef, itemId, registerItem]
    )

    const showReveal = Boolean(reveal && (hovered || focused))
    const isTabStop = !isDisabled && (group?.activeId === null || group?.activeId === itemId)
    const highlightBg =
      active || hovered || focused
        ? appearance === "dark"
          ? "rgba(255, 255, 255, 0.14)"
          : "rgba(15, 23, 42, 0.08)"
        : "transparent"

    const itemStyle: StyleDesc = {
      display: "flex",
      flexDirection: "row",
      alignItems: "center",
      justifyContent: orientation === "vertical" ? "flex-start" : "center",
      gap: metrics.gap,
      height: metrics.height - 8,
      paddingLeft: metrics.px,
      paddingRight: metrics.px,
      borderRadius: orientation === "vertical" ? 14 : GLASS_RADII.pill,
      backgroundColor: highlightBg,
      color: surface.textColor,
      fontSize: metrics.fontSize,
      fontWeight: "600",
      cursor: isDisabled ? "default" : "pointer",
      opacity: isDisabled ? 0.45 : 1,
      userSelect: "none",
      ...style,
    }

    const wrap = (node: ReactNode): ReactNode =>
      typeof node === "string" || typeof node === "number" ? (
        <text style={{ color: surface.textColor, fontSize: metrics.fontSize, fontWeight: "600" }}>
          {String(node)}
        </text>
      ) : (
        node
      )

    const renderedChildren = asChild ? (
      children
    ) : (
      <>
        {icon !== undefined ? wrap(icon) : null}
        {children !== undefined ? wrap(children) : null}
        {showReveal ? (
          <motion.div
            initial={reducedMotion ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: reducedMotion ? 0 : 0.22, ease: [0.22, 1.16, 0.36, 1] }}
          >
            <text
              style={{
                color: surface.textColor,
                fontSize: metrics.fontSize,
                fontWeight: "600",
              }}
            >
              {reveal}
            </text>
          </motion.div>
        ) : null}
      </>
    )

    const slotProps: Props = {
      ...rest,
      role: role ?? "button",
      tabIndex: tabIndex ?? (isTabStop ? 0 : -1),
      "aria-disabled": isDisabled || undefined,
      style: itemStyle,
      onMouseEnter: (event: EventPayload) => {
        setHovered(true)
        onMouseEnter?.(event)
      },
      onMouseLeave: (event: EventPayload) => {
        setHovered(false)
        onMouseLeave?.(event)
      },
      onFocus: (event: EventPayload) => {
        setFocused(true)
        group?.setActiveId(itemId)
        onFocus?.(event)
      },
      onBlur: (event: EventPayload) => {
        setFocused(false)
        onBlur?.(event)
      },
      onClick: (event: EventPayload) => {
        if (isDisabled) return
        onClick?.(event)
      },
      // Claim before the passed handler, as buttonProps does, so the composed
      // click of an outer asChild slot is not lost to an inner claim.
      onKeyDown: (event: KeyEvent) => {
        const activate =
          !asChild && !!onClick && !isDisabled && event.key === "enter" && !event.isHeld &&
          claimGlassKeyActivation(event)
        onKeyDown?.(event)
        if (event.defaultPrevented) return
        if (group?.moveFocus(itemId, event.key)) {
          event.preventDefault()
          return
        }
        if (asChild) return
        if (activate) onClick!(event as unknown as EventPayload)
        if (!isDisabled && event.key === "space") {
          event.preventDefault()
        }
      },
      onKeyUp: (event: KeyEvent) => {
        const activate =
          !asChild && !!onClick && !isDisabled && isGlassActivateKey(event.key) &&
          event.key !== "enter" && claimGlassKeyActivation(event)
        onKeyUp?.(event)
        if (activate && !event.defaultPrevented) onClick!(event as unknown as EventPayload)
      },
    }

    return renderSlot({
      asChild,
      children: renderedChildren,
      props: slotProps,
      ref: handleRef,
      defaultTabIndex: isTabStop ? 0 : -1,
    })
  }
)

export const GlassButtonGroupSeparator = forwardRef<PublicInstance, Props>(
  function GlassButtonGroupSeparator({ style, ...props }, ref): ReactElement {
    const group = useContext(GlassButtonGroupContext)
    const { surface } = useGlassTheme()
    const vertical = group?.orientation === "vertical"
    return (
      <div
        ref={ref}
        role="separator"
        {...props}
        style={{
          width: vertical ? "85%" : 1,
          height: vertical ? 1 : 20,
          alignSelf: "center",
          backgroundColor: surface.outlineColor,
          flexShrink: 0,
          ...style,
        }}
      />
    )
  }
)

export const GlassButtonGroupText = forwardRef<PublicInstance, Props>(
  function GlassButtonGroupText({ style, children, ...props }, ref): ReactElement {
    const group = useContext(GlassButtonGroupContext)
    const { surface } = useGlassTheme()
    const metrics = GROUP_METRICS[group?.size ?? "md"]
    return (
      <div
        ref={ref}
        {...props}
        style={{
          display: "flex",
          alignItems: "center",
          paddingLeft: metrics.px,
          paddingRight: metrics.px,
          color: surface.mutedTextColor,
          fontSize: metrics.fontSize,
          fontWeight: "500",
          ...style,
        }}
      >
        {typeof children === "string" || typeof children === "number" ? (
          <text style={{ color: surface.mutedTextColor, fontSize: metrics.fontSize }}>
            {String(children)}
          </text>
        ) : (
          children
        )}
      </div>
    )
  }
)
