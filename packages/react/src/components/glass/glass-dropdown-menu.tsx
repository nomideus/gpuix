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
import { isGlassActivateKey } from "@gpuix/native/glass"
import type { EventPayload } from "@gpuix/native"
import type { GlassProps, KeyEvent, Props, PublicInstance, StyleDesc } from "../../types/host.js"
import type { FloatingAlign, FloatingSide } from "../floating.js"
import { renderSlot, setRefs } from "../floating.js"
import { buttonProps } from "../button.js"
import { GlassButton } from "./glass-button.js"
import {
  GlassPopupAnchor,
  GlassPopupSurface,
  useGlassPopup,
} from "./glass-popup.js"
import type { GlassPopup, GlassPopupFrom, GlassPopupOver } from "./glass-popup.js"
import { GLASS_RADII, useGlassTheme } from "./tokens.js"
import type { GlassTempo } from "./tokens.js"

interface MenuItemRecord {
  id: number
  disabled: boolean
  triggerSelect: () => void
}

interface GlassDropdownMenuContextValue {
  popup: GlassPopup
  activeId: number | null
  setActiveId: (id: number | null) => void
  registerItem: (record: MenuItemRecord) => void
  unregisterItem: (id: number) => void
  moveActive: (delta: number) => void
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
  const itemsRef = useRef<MenuItemRecord[]>([])
  const [activeId, setActiveId] = useState<number | null>(null)

  const registerItem = useCallback((record: MenuItemRecord) => {
    const existing = itemsRef.current.find((i) => i.id === record.id)
    if (existing) {
      existing.disabled = record.disabled
      existing.triggerSelect = record.triggerSelect
    } else {
      itemsRef.current.push(record)
    }
  }, [])

  const unregisterItem = useCallback((id: number) => {
    itemsRef.current = itemsRef.current.filter((i) => i.id !== id)
  }, [])

  const moveActive = useCallback(
    (delta: number) => {
      const enabled = itemsRef.current.filter((i) => !i.disabled)
      if (enabled.length === 0) return
      const idx = enabled.findIndex((i) => i.id === activeId)
      const nextIdx =
        idx < 0
          ? delta > 0
            ? 0
            : enabled.length - 1
          : (idx + delta + enabled.length) % enabled.length
      setActiveId(enabled[nextIdx]!.id)
    },
    [activeId]
  )

  const activateHighlighted = useCallback((): boolean => {
    const target = itemsRef.current.find((i) => i.id === activeId && !i.disabled)
    if (!target) return false
    target.triggerSelect()
    return true
  }, [activeId])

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
      unregisterItem,
      moveActive,
      activateHighlighted,
    }),
    [
      popup,
      activeId,
      registerItem,
      unregisterItem,
      moveActive,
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

  const triggerProps: Props = {
    ...props,
    "aria-expanded": popup.open,
    onMouseDown: (event: EventPayload) => {
      onMouseDown?.(event)
      popup.triggerPressedWhileOpen.current = popup.open
    },
    ...buttonProps({
      tabIndex: props.tabIndex,
      onKeyUp,
      onKeyDown: (event) => {
        onKeyDown?.(event)
        if (event.key === "down" || event.key === "ArrowDown") {
          event.preventDefault()
          if (!popup.open) popup.setOpen(true)
          else moveActive(1)
        } else if (event.key === "up" || event.key === "ArrowUp") {
          event.preventDefault()
          if (!popup.open) popup.setOpen(true)
          else moveActive(-1)
        }
      },
      onClick: (event) => {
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
      },
    }),
  }

  if (asChild) {
    return renderSlot({ asChild: true, children, props: triggerProps, ref, defaultTabIndex: 0 })
  }
  return (
    <GlassButton ref={ref} {...triggerProps}>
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
    side = "bottom",
    align = "center",
    sideOffset = 12,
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
  const { popup, moveActive, activateHighlighted } = useDropdownMenu(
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
        if (event.key === "down" || event.key === "ArrowDown") {
          event.preventDefault()
          moveActive(1)
        } else if (event.key === "up" || event.key === "ArrowUp") {
          event.preventDefault()
          moveActive(-1)
        } else if (isGlassActivateKey(event.key)) {
          if (activateHighlighted()) event.preventDefault()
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
  const { popup, activeId, setActiveId, registerItem, unregisterItem } =
    useDropdownMenu("GlassDropdownMenuItem")
  const { surface, appearance } = useGlassTheme()
  const [itemId] = useState(() => ++dropdownItemSeq)

  const handleSelect = useCallback(() => {
    if (disabled) return
    onSelect?.()
    if (closeOnSelect) {
      popup.setOpen(false)
    }
  }, [closeOnSelect, disabled, onSelect, popup])

  useEffect(() => {
    registerItem({ id: itemId, disabled, triggerSelect: handleSelect })
    return () => unregisterItem(itemId)
  }, [disabled, handleSelect, itemId, registerItem, unregisterItem])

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
        display: "flex",
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 8,
        height: 32,
        paddingLeft: 10,
        paddingRight: 10,
        borderRadius: 12,
        backgroundColor: highlighted ? hoverBg : "transparent",
        opacity: disabled ? 0.45 : 1,
        cursor: disabled ? "default" : "pointer",
        userSelect: "none",
        ...style,
      }}
    >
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
