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
import { renderSlot, setRefs, useControllableState } from "../floating.js"
import { buttonProps } from "../button.js"
import { GlassButton } from "./glass-button.js"
import {
  GlassPopupAnchor,
  GlassPopupSurface,
  useGlassPopup,
} from "./glass-popup.js"
import type { GlassPopup } from "./glass-popup.js"
import { GLASS_RADII, useGlassTheme } from "./tokens.js"
import type { GlassTempo } from "./tokens.js"

interface MenuActionRecord {
  id: number
  disabled: boolean
  trigger: () => void
  isSubTrigger?: boolean
  openSub?: () => void
}

interface GlassMenuContextValue {
  popup: GlassPopup
  activeId: number | null
  setActiveId: (id: number | null) => void
  registerItem: (record: MenuActionRecord) => void
  unregisterItem: (id: number) => void
  moveActive: (delta: number) => void
  activateHighlighted: () => boolean
  closeAll: () => void
}

const GlassMenuContext = createContext<GlassMenuContextValue | null>(null)

function useMenu(component: string): GlassMenuContextValue {
  const ctx = useContext(GlassMenuContext)
  if (!ctx) throw new Error(`${component} must be used inside <GlassMenu>`)
  return ctx
}

export interface GlassMenuProps {
  open?: boolean
  defaultOpen?: boolean
  onOpenChange?: (open: boolean) => void
  tempo?: GlassTempo
  style?: StyleDesc
  children?: ReactNode
}

export function GlassMenu({
  open,
  defaultOpen,
  onOpenChange,
  tempo,
  style,
  children,
}: GlassMenuProps): ReactElement {
  const popup = useGlassPopup({
    open,
    defaultOpen,
    onOpenChange,
    opening: "grow",
    tempo,
  })
  const itemsRef = useRef<MenuActionRecord[]>([])
  const [activeId, setActiveId] = useState<number | null>(null)

  const registerItem = useCallback((record: MenuActionRecord) => {
    const existing = itemsRef.current.find((i) => i.id === record.id)
    if (existing) {
      existing.disabled = record.disabled
      existing.trigger = record.trigger
      existing.isSubTrigger = record.isSubTrigger
      existing.openSub = record.openSub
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
    target.trigger()
    return true
  }, [activeId])

  const closeAll = useCallback(() => {
    popup.setOpen(false)
  }, [popup])

  useEffect(() => {
    if (!popup.open) setActiveId(null)
  }, [popup.open])

  const value = useMemo<GlassMenuContextValue>(
    () => ({
      popup,
      activeId,
      setActiveId,
      registerItem,
      unregisterItem,
      moveActive,
      activateHighlighted,
      closeAll,
    }),
    [popup, activeId, registerItem, unregisterItem, moveActive, activateHighlighted, closeAll]
  )

  return (
    <GlassMenuContext.Provider value={value}>
      <GlassPopupAnchor popup={popup} style={style}>
        {children}
      </GlassPopupAnchor>
    </GlassMenuContext.Provider>
  )
}

export interface GlassMenuTriggerProps extends Props {
  asChild?: boolean
}

export const GlassMenuTrigger = forwardRef<PublicInstance, GlassMenuTriggerProps>(
  function GlassMenuTrigger(
    { asChild = false, children, onClick, onMouseDown, onKeyDown, onKeyUp, ...props },
    forwardedRef
  ): ReactElement {
    const { popup, moveActive } = useMenu("GlassMenuTrigger")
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
      <GlassButton ref={ref} size="lg" {...triggerProps}>
        {children}
      </GlassButton>
    )
  }
)

export interface GlassMenuContentProps extends Omit<Props, "style"> {
  side?: FloatingSide
  align?: FloatingAlign
  sideOffset?: number
  tint?: number
  blur?: number
  optics?: GlassProps["optics"]
  surfaceStyle?: StyleDesc
  style?: StyleDesc
}

export const GlassMenuContent = forwardRef<PublicInstance, GlassMenuContentProps>(
  function GlassMenuContent(
    {
      side = "bottom",
      align = "start",
      sideOffset = 8,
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
    const { popup, moveActive, activateHighlighted } = useMenu("GlassMenuContent")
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
          minWidth: 200,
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
  }
)

export interface GlassMenuItemProps extends Omit<Props, "style"> {
  onSelect?: () => void
  closeOnSelect?: boolean
  destructive?: boolean
  disabled?: boolean
  shortcut?: string
  style?: StyleDesc
}

let menuItemSeq = 0

export const GlassMenuItem = forwardRef<PublicInstance, GlassMenuItemProps>(
  function GlassMenuItem(
    {
      onSelect,
      closeOnSelect = true,
      destructive = false,
      disabled = false,
      shortcut,
      style,
      onClick,
      onMouseEnter,
      children,
      ...props
    },
    ref
  ): ReactElement {
    const { activeId, setActiveId, registerItem, unregisterItem, closeAll } =
      useMenu("GlassMenuItem")
    const { surface, appearance } = useGlassTheme()
    const [itemId] = useState(() => ++menuItemSeq)

    const trigger = useCallback(() => {
      if (disabled) return
      onSelect?.()
      if (closeOnSelect) closeAll()
    }, [closeAll, closeOnSelect, disabled, onSelect])

    useEffect(() => {
      registerItem({ id: itemId, disabled, trigger })
      return () => unregisterItem(itemId)
    }, [disabled, itemId, registerItem, trigger, unregisterItem])

    const highlighted = activeId === itemId
    const hoverBg = destructive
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
          trigger()
        }}
        style={{
          display: "flex",
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 10,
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
        <div style={{ display: "flex", flexDirection: "row", alignItems: "center", gap: 8 }}>
          {typeof children === "string" || typeof children === "number" ? (
            <text style={{ color: textColor, fontSize: 13, fontWeight: "500" }}>
              {String(children)}
            </text>
          ) : (
            children
          )}
        </div>
        {shortcut ? <GlassMenuShortcut>{shortcut}</GlassMenuShortcut> : null}
      </div>
    )
  }
)

export interface GlassMenuCheckboxItemProps extends Omit<Props, "style"> {
  value: string
  checked?: boolean
  defaultChecked?: boolean
  onCheckedChange?: (checked: boolean) => void
  closeOnSelect?: boolean
  disabled?: boolean
  style?: StyleDesc
}

export const GlassMenuCheckboxItem = forwardRef<
  PublicInstance,
  GlassMenuCheckboxItemProps
>(function GlassMenuCheckboxItem(
  {
    value: _value,
    checked: checkedProp,
    defaultChecked = false,
    onCheckedChange,
    closeOnSelect = false,
    disabled = false,
    style,
    onClick,
    onMouseEnter,
    children,
    ...props
  },
  ref
): ReactElement {
  const { activeId, setActiveId, registerItem, unregisterItem, closeAll } =
    useMenu("GlassMenuCheckboxItem")
  const { surface, appearance } = useGlassTheme()
  const [itemId] = useState(() => ++menuItemSeq)
  const [checked, setChecked] = useControllableState({
    value: checkedProp,
    defaultValue: defaultChecked,
    onChange: onCheckedChange,
  })

  const trigger = useCallback(() => {
    if (disabled) return
    setChecked(!checked)
    if (closeOnSelect) closeAll()
  }, [checked, closeAll, closeOnSelect, disabled, setChecked])

  useEffect(() => {
    registerItem({ id: itemId, disabled, trigger })
    return () => unregisterItem(itemId)
  }, [disabled, itemId, registerItem, trigger, unregisterItem])

  const highlighted = activeId === itemId
  const hoverBg =
    appearance === "dark" ? "rgba(255, 255, 255, 0.14)" : "rgba(15, 23, 42, 0.08)"

  return (
    <div
      ref={ref}
      role="menuitemcheckbox"
      aria-checked={checked}
      aria-disabled={disabled || undefined}
      {...props}
      onMouseEnter={(event: EventPayload) => {
        onMouseEnter?.(event)
        if (!disabled) setActiveId(itemId)
      }}
      onClick={(event: EventPayload) => {
        onClick?.(event)
        trigger()
      }}
      style={{
        display: "flex",
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 10,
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
        <text style={{ color: surface.textColor, fontSize: 13, fontWeight: "500" }}>
          {String(children)}
        </text>
      ) : (
        children
      )}
      <text style={{ color: "#0a84ff", fontSize: 12, fontWeight: "700" }}>
        {checked ? "✓" : ""}
      </text>
    </div>
  )
})

interface RadioGroupContextValue {
  value: string | undefined
  onSelect: (val: string) => void
}

const GlassMenuRadioContext = createContext<RadioGroupContextValue | null>(null)

export interface GlassMenuRadioGroupProps extends Props {
  value?: string
  defaultValue?: string
  onValueChange?: (value: string) => void
}

export function GlassMenuRadioGroup({
  value: valueProp,
  defaultValue,
  onValueChange,
  style,
  children,
  ...props
}: GlassMenuRadioGroupProps): ReactElement {
  const [value, setValue] = useControllableState<string | undefined>({
    value: valueProp,
    defaultValue,
    onChange: (next) => {
      if (next !== undefined) onValueChange?.(next)
    },
  })
  const ctx = useMemo<RadioGroupContextValue>(
    () => ({ value, onSelect: (v) => setValue(v) }),
    [setValue, value]
  )
  return (
    <GlassMenuRadioContext.Provider value={ctx}>
      <div
        role="radiogroup"
        {...props}
        style={{ display: "flex", flexDirection: "column", gap: 2, ...style }}
      >
        {children}
      </div>
    </GlassMenuRadioContext.Provider>
  )
}

export interface GlassMenuRadioItemProps extends Omit<Props, "style"> {
  value: string
  closeOnSelect?: boolean
  disabled?: boolean
  style?: StyleDesc
}

export const GlassMenuRadioItem = forwardRef<PublicInstance, GlassMenuRadioItemProps>(
  function GlassMenuRadioItem(
    {
      value,
      closeOnSelect = true,
      disabled = false,
      style,
      onClick,
      onMouseEnter,
      children,
      ...props
    },
    ref
  ): ReactElement {
    const { activeId, setActiveId, registerItem, unregisterItem, closeAll } =
      useMenu("GlassMenuRadioItem")
    const radio = useContext(GlassMenuRadioContext)
    const { surface, appearance } = useGlassTheme()
    const [itemId] = useState(() => ++menuItemSeq)
    const selected = radio?.value === value

    const trigger = useCallback(() => {
      if (disabled) return
      radio?.onSelect(value)
      if (closeOnSelect) closeAll()
    }, [closeAll, closeOnSelect, disabled, radio, value])

    useEffect(() => {
      registerItem({ id: itemId, disabled, trigger })
      return () => unregisterItem(itemId)
    }, [disabled, itemId, registerItem, trigger, unregisterItem])

    const highlighted = activeId === itemId
    const hoverBg =
      appearance === "dark" ? "rgba(255, 255, 255, 0.14)" : "rgba(15, 23, 42, 0.08)"

    return (
      <div
        ref={ref}
        role="menuitemradio"
        aria-checked={selected}
        aria-disabled={disabled || undefined}
        {...props}
        onMouseEnter={(event: EventPayload) => {
          onMouseEnter?.(event)
          if (!disabled) setActiveId(itemId)
        }}
        onClick={(event: EventPayload) => {
          onClick?.(event)
          trigger()
        }}
        style={{
          display: "flex",
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 10,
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
          <text style={{ color: surface.textColor, fontSize: 13, fontWeight: "500" }}>
            {String(children)}
          </text>
        ) : (
          children
        )}
        <text style={{ color: "#0a84ff", fontSize: 11, fontWeight: "700" }}>
          {selected ? "●" : ""}
        </text>
      </div>
    )
  }
)

export function GlassMenuGroup({ style, children, ...props }: Props): ReactElement {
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

export function GlassMenuLabel({ style, children, ...props }: Props): ReactElement {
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

export function GlassMenuSeparator({ style, ...props }: Props): ReactElement {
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

export function GlassMenuShortcut({
  style,
  children,
  ...props
}: Props): ReactElement {
  const { surface } = useGlassTheme()
  return (
    <div {...props} style={{ marginLeft: "auto" as unknown as number, ...style }}>
      {typeof children === "string" || typeof children === "number" ? (
        <text style={{ color: surface.mutedTextColor, fontSize: 11, fontWeight: "500" }}>
          {String(children)}
        </text>
      ) : (
        children
      )}
    </div>
  )
}

const GlassMenuSubContext = createContext<{
  popup: GlassPopup
  closeParent: () => void
} | null>(null)

export interface GlassMenuSubProps {
  open?: boolean
  defaultOpen?: boolean
  onOpenChange?: (open: boolean) => void
  style?: StyleDesc
  children?: ReactNode
}

export function GlassMenuSub({
  open,
  defaultOpen,
  onOpenChange,
  style,
  children,
}: GlassMenuSubProps): ReactElement {
  const parent = useMenu("GlassMenuSub")
  const subPopup = useGlassPopup({
    open,
    defaultOpen,
    onOpenChange,
    opening: "grow",
    tempo: parent.popup.tempo,
  })
  const ctx = useMemo(
    () => ({ popup: subPopup, closeParent: parent.closeAll }),
    [parent.closeAll, subPopup]
  )
  return (
    <GlassMenuSubContext.Provider value={ctx}>
      <GlassPopupAnchor popup={subPopup} style={style}>
        {children}
      </GlassPopupAnchor>
    </GlassMenuSubContext.Provider>
  )
}

export const GlassMenuSubTrigger = forwardRef<PublicInstance, Omit<Props, "style"> & { disabled?: boolean; style?: StyleDesc }>(
  function GlassMenuSubTrigger(
    { disabled = false, style, onMouseEnter, onClick, children, ...props },
    ref
  ): ReactElement {
    const sub = useContext(GlassMenuSubContext)
    if (!sub) throw new Error("GlassMenuSubTrigger must be used inside <GlassMenuSub>")
    const menu = useMenu("GlassMenuSubTrigger")
    const { surface, appearance } = useGlassTheme()
    const [itemId] = useState(() => ++menuItemSeq)

    const openSub = useCallback(() => {
      if (!disabled) sub.popup.setOpen(true)
    }, [disabled, sub.popup])

    useEffect(() => {
      menu.registerItem({
        id: itemId,
        disabled,
        trigger: openSub,
        isSubTrigger: true,
        openSub,
      })
      return () => menu.unregisterItem(itemId)
    }, [disabled, itemId, menu, openSub])

    const highlighted = menu.activeId === itemId || sub.popup.open
    const hoverBg =
      appearance === "dark" ? "rgba(255, 255, 255, 0.14)" : "rgba(15, 23, 42, 0.08)"

    return (
      <div
        ref={(node: PublicInstance | null) => {
          sub.popup.anchorRef.current = node
          setRefs(node, ref)
        }}
        role="menuitem"
        aria-expanded={sub.popup.open}
        aria-disabled={disabled || undefined}
        {...props}
        onMouseEnter={(event: EventPayload) => {
          onMouseEnter?.(event)
          if (!disabled) {
            menu.setActiveId(itemId)
            sub.popup.setOpen(true)
          }
        }}
        onClick={(event: EventPayload) => {
          onClick?.(event)
          if (!disabled) sub.popup.setOpen(!sub.popup.open)
        }}
        style={{
          display: "flex",
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 10,
          height: 32,
          paddingLeft: 10,
          paddingRight: 10,
          borderRadius: 12,
          width: "100%",
          backgroundColor: highlighted ? hoverBg : "transparent",
          opacity: disabled ? 0.45 : 1,
          cursor: disabled ? "default" : "pointer",
          userSelect: "none",
          ...style,
        }}
      >
        {typeof children === "string" || typeof children === "number" ? (
          <text style={{ color: surface.textColor, fontSize: 13, fontWeight: "500" }}>
            {String(children)}
          </text>
        ) : (
          children
        )}
        <text style={{ color: surface.mutedTextColor, fontSize: 12 }}>▸</text>
      </div>
    )
  }
)

export interface GlassMenuSubContentProps extends Omit<Props, "style"> {
  side?: FloatingSide
  align?: FloatingAlign
  sideOffset?: number
  tint?: number
  blur?: number
  optics?: GlassProps["optics"]
  surfaceStyle?: StyleDesc
  style?: StyleDesc
}

export const GlassMenuSubContent = forwardRef<PublicInstance, GlassMenuSubContentProps>(
  function GlassMenuSubContent(
    {
      side = "right",
      align = "start",
      sideOffset = 6,
      tint,
      blur,
      optics,
      surfaceStyle,
      style,
      children,
      ...props
    },
    ref
  ): ReactElement | null {
    const sub = useContext(GlassMenuSubContext)
    const parentMenu = useMenu("GlassMenuSubContent")
    if (!sub) throw new Error("GlassMenuSubContent must be used inside <GlassMenuSub>")

    const subItemsRef = useRef<MenuActionRecord[]>([])
    const [subActiveId, setSubActiveId] = useState<number | null>(null)

    const registerItem = useCallback((record: MenuActionRecord) => {
      const existing = subItemsRef.current.find((i) => i.id === record.id)
      if (existing) {
        existing.disabled = record.disabled
        existing.trigger = record.trigger
      } else {
        subItemsRef.current.push(record)
      }
    }, [])

    const unregisterItem = useCallback((id: number) => {
      subItemsRef.current = subItemsRef.current.filter((i) => i.id !== id)
    }, [])

    const moveActive = useCallback(
      (delta: number) => {
        const enabled = subItemsRef.current.filter((i) => !i.disabled)
        if (enabled.length === 0) return
        const idx = enabled.findIndex((i) => i.id === subActiveId)
        const nextIdx =
          idx < 0
            ? delta > 0
              ? 0
              : enabled.length - 1
            : (idx + delta + enabled.length) % enabled.length
        setSubActiveId(enabled[nextIdx]!.id)
      },
      [subActiveId]
    )

    const activateHighlighted = useCallback((): boolean => {
      const target = subItemsRef.current.find((i) => i.id === subActiveId && !i.disabled)
      if (!target) return false
      target.trigger()
      return true
    }, [subActiveId])

    const subCtx = useMemo<GlassMenuContextValue>(
      () => ({
        popup: sub.popup,
        activeId: subActiveId,
        setActiveId: setSubActiveId,
        registerItem,
        unregisterItem,
        moveActive,
        activateHighlighted,
        closeAll: () => {
          sub.popup.setOpen(false)
          parentMenu.closeAll()
        },
      }),
      [
        sub.popup,
        subActiveId,
        registerItem,
        unregisterItem,
        moveActive,
        activateHighlighted,
        parentMenu,
      ]
    )

    return (
      <GlassMenuContext.Provider value={subCtx}>
        <GlassPopupSurface
          ref={ref}
          popup={sub.popup}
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
            minWidth: 170,
            borderRadius: GLASS_RADII.menu,
            ...surfaceStyle,
          }}
          onKeyDown={(event: KeyEvent) => {
            if (event.key === "left" || event.key === "ArrowLeft") {
              event.preventDefault()
              sub.popup.setOpen(false)
            } else if (event.key === "down" || event.key === "ArrowDown") {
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
      </GlassMenuContext.Provider>
    )
  }
)
