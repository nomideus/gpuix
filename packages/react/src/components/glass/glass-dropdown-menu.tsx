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
  createGlassMenuNavigation,
  isGlassActivateKey,
} from "@gpuix/native/glass"
import type { GlassMenuNavEntry, GlassMenuNavigation } from "@gpuix/native/glass"
import type { EventPayload } from "@gpuix/native"
import type { GlassProps, KeyEvent, Props, PublicInstance, StyleDesc } from "../../types/host.js"
import type { FloatingAlign, FloatingSide } from "../floating.js"
import { renderSlot, setRefs } from "../floating.js"
import { buttonProps } from "../button.js"
import { motion } from "../index.js"
import { GlassButton } from "./glass-button.js"
import {
  GlassPopupAnchor,
  GlassPopupSurface,
  useGlassPopup,
} from "./glass-popup.js"
import type { GlassPopup, GlassPopupFrom, GlassPopupOver } from "./glass-popup.js"
import { GLASS_RADII, glassDurationMs, useGlassTheme } from "./tokens.js"
import type { GlassTempo } from "./tokens.js"

interface GlassDropdownMenuContextValue {
  popup: GlassPopup
  activeId: number | null
  setActiveId: (id: number | null) => void
  registerItem: (record: GlassMenuNavEntry) => () => void
  moveActive: (delta: -1 | 1) => void
  firstActive: () => void
  lastActive: () => void
  activateHighlighted: () => boolean
}

const GlassDropdownMenuContext = createContext<GlassDropdownMenuContextValue | null>(null)

function useDropdownMenu(component: string): GlassDropdownMenuContextValue {
  const ctx = useContext(GlassDropdownMenuContext)
  if (!ctx) throw new Error(`${component} must be used inside <GlassDropdownMenu>`)
  return ctx
}

export interface GlassDropdownMenuProps {
  open?: boolean
  defaultOpen?: boolean
  onOpenChange?: (open: boolean) => void
  over?: GlassPopupOver
  from?: GlassPopupFrom
  tempo?: GlassTempo
  style?: StyleDesc
  children?: ReactNode
}

export function GlassDropdownMenu({
  open,
  defaultOpen,
  onOpenChange,
  over,
  from = "top",
  tempo,
  style,
  children,
}: GlassDropdownMenuProps): ReactElement {
  const popup = useGlassPopup({
    open,
    defaultOpen,
    onOpenChange,
    opening: over ? "morph" : "stretch",
    over,
    from,
    tempo,
  })
  const navRef = useRef<GlassMenuNavigation | null>(null)
  if (!navRef.current) navRef.current = createGlassMenuNavigation()
  const [activeId, setActiveId] = useState<number | null>(null)
  const activeIdRef = useRef<number | null>(null)
  activeIdRef.current = activeId

  const registerItem = useCallback(
    (record: GlassMenuNavEntry) => navRef.current!.register(record),
    []
  )

  const moveActive = useCallback((delta: -1 | 1) => {
    setActiveId(navRef.current!.move(activeIdRef.current, delta))
  }, [])

  const firstActive = useCallback(() => {
    setActiveId(navRef.current!.firstEnabled())
  }, [])

  const lastActive = useCallback(() => {
    setActiveId(navRef.current!.lastEnabled())
  }, [])

  const activateHighlighted = useCallback(
    (): boolean => navRef.current!.activate(activeIdRef.current),
    []
  )

  useEffect(() => {
    if (!popup.open) {
      setActiveId(null)
    }
  }, [popup.open])

  const value = useMemo<GlassDropdownMenuContextValue>(
    () => ({
      popup,
      activeId,
      setActiveId,
      registerItem,
      moveActive,
      firstActive,
      lastActive,
      activateHighlighted,
    }),
    [
      popup,
      activeId,
      registerItem,
      moveActive,
      firstActive,
      lastActive,
      activateHighlighted,
    ]
  )

  return (
    <GlassDropdownMenuContext.Provider value={value}>
      <GlassPopupAnchor popup={popup} style={style}>
        {children}
      </GlassPopupAnchor>
    </GlassDropdownMenuContext.Provider>
  )
}

export interface GlassDropdownMenuTriggerProps extends Props {
  asChild?: boolean
}

export const GlassDropdownMenuTrigger = forwardRef<
  PublicInstance,
  GlassDropdownMenuTriggerProps
>(function GlassDropdownMenuTrigger(
  { asChild = false, children, onClick, onMouseDown, onKeyDown, onKeyUp, ...props },
  forwardedRef
): ReactElement {
  const { popup, moveActive } = useDropdownMenu("GlassDropdownMenuTrigger")
  const ref = (node: PublicInstance | null) => {
    popup.anchorRef.current = node
    setRefs(node, forwardedRef)
  }

  const handleMouseDown = (event: EventPayload) => {
    popup.suppressNextSpaceKeyUp.current = false
    onMouseDown?.(event)
    popup.triggerPressedWhileOpen.current = popup.open
  }

  const handleKeyDown = (event: KeyEvent) => {
    popup.suppressNextSpaceKeyUp.current = false
    onKeyDown?.(event)
    if (event.defaultPrevented) return
    if (event.key === "down" || event.key === "ArrowDown") {
      event.preventDefault()
      if (!popup.open) popup.setOpen(true)
      else moveActive(1)
    } else if (event.key === "up" || event.key === "ArrowUp") {
      event.preventDefault()
      if (!popup.open) popup.setOpen(true)
      else moveActive(-1)
    }
  }

  const handleKeyUp = (event: KeyEvent) => {
    if ((event.key === "space" || event.key === " ") && popup.suppressNextSpaceKeyUp.current) {
      popup.suppressNextSpaceKeyUp.current = false
      event.preventDefault()
      return
    }
    onKeyUp?.(event)
  }

  const handleClick = (event: EventPayload) => {
    onClick?.(event)
    if (popup.dismissedByOutsidePress.current) {
      popup.dismissedByOutsidePress.current = false
      return
    }
    if (popup.triggerPressedWhileOpen.current) {
      popup.triggerPressedWhileOpen.current = false
      popup.setOpen(false)
      return
    }
    popup.setOpen(!popup.open)
  }

  if (asChild) {
    const triggerProps = {
      ...props,
      cohesionGroup: popup.cohesionGroup,
      "aria-expanded": popup.open,
      onMouseDown: handleMouseDown,
      ...buttonProps({
        tabIndex: props.tabIndex,
        onKeyDown: handleKeyDown,
        onKeyUp: handleKeyUp,
        onClick: handleClick,
      }),
    } as Props
    return renderSlot({ asChild: true, children, props: triggerProps, ref, defaultTabIndex: 0 })
  }

  return (
    <GlassButton
      ref={ref}
      cohesion={50}
      cohesionGroup={popup.cohesionGroup}
      {...props}
      aria-expanded={popup.open}
      onMouseDown={handleMouseDown}
      onKeyDown={handleKeyDown}
      onKeyUp={handleKeyUp}
      onClick={handleClick}
    >
      {children}
    </GlassButton>
  )
})

export interface GlassDropdownMenuContentProps extends Omit<Props, "style"> {
  side?: FloatingSide
  align?: FloatingAlign
  sideOffset?: number
  tint?: number
  blur?: number
  optics?: GlassProps["optics"]
  surfaceStyle?: StyleDesc
  style?: StyleDesc
}

export const GlassDropdownMenuContent = forwardRef<
  PublicInstance,
  GlassDropdownMenuContentProps
>(function GlassDropdownMenuContent(
  {
    side,
    align = "center",
    sideOffset,
    tint,
    blur,
    optics,
    surfaceStyle,
    style,
    onKeyDown,
    children,
    ...props
  },
  ref
): ReactElement | null {
  const { popup, moveActive, firstActive, lastActive, activateHighlighted } = useDropdownMenu(
    "GlassDropdownMenuContent"
  )
  return (
    <GlassPopupSurface
      ref={ref}
      popup={popup}
      role="menu"
      side={side}
      align={align}
      sideOffset={sideOffset}
      tint={tint}
      blur={blur}
      optics={optics}
      style={style}
      surfaceStyle={{
        padding: 6,
        gap: 2,
        minWidth: 180,
        borderRadius: GLASS_RADII.menu,
        ...surfaceStyle,
      }}
      onKeyDown={(event: KeyEvent) => {
        onKeyDown?.(event)
        if (event.defaultPrevented) return
        if (event.key === "down" || event.key === "ArrowDown") {
          event.preventDefault()
          moveActive(1)
        } else if (event.key === "up" || event.key === "ArrowUp") {
          event.preventDefault()
          moveActive(-1)
        } else if (event.key === "Home" || event.key === "home") {
          event.preventDefault()
          firstActive()
        } else if (event.key === "End" || event.key === "end") {
          event.preventDefault()
          lastActive()
        } else if (!event.isHeld && isGlassActivateKey(event.key)) {
          const wasOpen = popup.isOpenRef.current
          if (activateHighlighted()) {
            if ((event.key === "space" || event.key === " ") && wasOpen && !popup.isOpenRef.current) {
              popup.suppressNextSpaceKeyUp.current = true
            }
            event.preventDefault()
          }
        }
      }}
      {...props}
    >
      {children}
    </GlassPopupSurface>
  )
})

export interface GlassDropdownMenuItemProps extends Omit<Props, "style"> {
  onSelect?: () => void
  closeOnSelect?: boolean
  destructive?: boolean
  disabled?: boolean
  style?: StyleDesc
}

let dropdownItemSeq = 0

export const GlassDropdownMenuItem = forwardRef<
  PublicInstance,
  GlassDropdownMenuItemProps
>(function GlassDropdownMenuItem(
  {
    onSelect,
    closeOnSelect = true,
    destructive = false,
    disabled = false,
    style,
    onClick,
    onMouseEnter,
    children,
    ...props
  },
  ref
): ReactElement {
  const { popup, activeId, setActiveId, registerItem } =
    useDropdownMenu("GlassDropdownMenuItem")
  const { surface, appearance, reducedMotion } = useGlassTheme()
  const [itemId] = useState(() => ++dropdownItemSeq)
  const highlightSec = reducedMotion ? 0 : glassDurationMs(140, 90, popup.tempo) / 1000

  const handleSelect = useCallback(() => {
    if (disabled) return
    onSelect?.()
    if (closeOnSelect) {
      popup.setOpen(false)
    }
  }, [closeOnSelect, disabled, onSelect, popup])

  const disabledRef = useRef(disabled)
  disabledRef.current = disabled
  const handleSelectRef = useRef(handleSelect)
  handleSelectRef.current = handleSelect

  useEffect(
    () =>
      registerItem({
        id: itemId,
        isDisabled: () => disabledRef.current,
        trigger: () => handleSelectRef.current(),
      }),
    [itemId, registerItem]
  )

  const highlighted = activeId === itemId
  const hoverBg =
    destructive
      ? "rgba(239, 68, 68, 0.16)"
      : appearance === "dark"
        ? "rgba(255, 255, 255, 0.14)"
        : "rgba(15, 23, 42, 0.08)"
  const textColor = destructive
    ? appearance === "dark"
      ? "#ff6961"
      : "#dc2626"
    : surface.textColor

  return (
    <div
      ref={ref}
      role="menuitem"
      aria-disabled={disabled || undefined}
      {...props}
      onMouseEnter={(event: EventPayload) => {
        onMouseEnter?.(event)
        if (!disabled) setActiveId(itemId)
      }}
      onClick={(event: EventPayload) => {
        onClick?.(event)
        handleSelect()
      }}
      style={{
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
        opacity: disabled ? 0.45 : 1,
        cursor: disabled ? "default" : "pointer",
        userSelect: "none",
        ...style,
      }}
    >
      <motion.div
        initial={false}
        animate={{ opacity: highlighted ? 1 : 0 }}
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
      {typeof children === "string" || typeof children === "number" ? (
        <text style={{ color: textColor, fontSize: 13, fontWeight: "500" }}>
          {String(children)}
        </text>
      ) : (
        children
      )}
    </div>
  )
})

export function GlassDropdownMenuGroup({ style, children, ...props }: Props): ReactElement {
  return (
    <div
      role="group"
      {...props}
      style={{ display: "flex", flexDirection: "column", gap: 2, ...style }}
    >
      {children}
    </div>
  )
}

export function GlassDropdownMenuLabel({ style, children, ...props }: Props): ReactElement {
  const { surface } = useGlassTheme()
  return (
    <div
      {...props}
      style={{
        paddingLeft: 10,
        paddingRight: 10,
        paddingTop: 4,
        paddingBottom: 4,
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
    </div>
  )
}

export function GlassDropdownMenuSeparator({ style, ...props }: Props): ReactElement {
  const { surface } = useGlassTheme()
  return (
    <div
      role="separator"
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
