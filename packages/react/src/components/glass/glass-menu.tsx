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
import { renderSlot, setRefs, useControllableState } from "../floating.js"
import { buttonProps } from "../button.js"
import { motion } from "../index.js"
import { GlassButton } from "./glass-button.js"
import {
  GlassPopupAnchor,
  GlassPopupSurface,
  useGlassPopup,
} from "./glass-popup.js"
import type { GlassPopup } from "./glass-popup.js"
import { GLASS_RADII, glassDurationMs, useGlassTheme } from "./tokens.js"
import type { GlassTempo } from "./tokens.js"

interface GlassMenuContextValue {
  rootPopup: GlassPopup
  popup: GlassPopup
  activeId: number | null
  setActiveId: (id: number | null) => void
  registerItem: (record: GlassMenuNavEntry) => () => void
  moveActive: (delta: -1 | 1) => void
  firstActive: () => void
  lastActive: () => void
  activateHighlighted: () => boolean
  openActiveSubmenu: () => boolean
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
  const navRef = useRef<GlassMenuNavigation | null>(null)
  if (!navRef.current) navRef.current = createGlassMenuNavigation()
  const [activeId, setActiveIdState] = useState<number | null>(null)
  const activeIdRef = useRef<number | null>(null)
  activeIdRef.current = activeId

  const setActiveId = useCallback((id: number | null) => {
    navRef.current!.closeOtherSubmenus(id)
    activeIdRef.current = id
    setActiveIdState(id)
  }, [])

  const registerItem = useCallback(
    (record: GlassMenuNavEntry) => navRef.current!.register(record),
    []
  )

  const moveActive = useCallback(
    (delta: -1 | 1) => {
      setActiveId(navRef.current!.move(activeIdRef.current, delta))
    },
    [setActiveId]
  )

  const firstActive = useCallback(() => {
    setActiveId(navRef.current!.firstEnabled())
  }, [setActiveId])

  const lastActive = useCallback(() => {
    setActiveId(navRef.current!.lastEnabled())
  }, [setActiveId])

  const activateHighlighted = useCallback(
    (): boolean => navRef.current!.activate(activeIdRef.current),
    []
  )

  const openActiveSubmenu = useCallback(
    (): boolean => navRef.current!.openSubmenu(activeIdRef.current),
    []
  )

  const closeAll = useCallback(() => {
    popup.setOpen(false)
  }, [popup])

  useEffect(() => {
    if (!popup.open) setActiveId(null)
  }, [popup.open, setActiveId])

  const value = useMemo<GlassMenuContextValue>(
    () => ({
      rootPopup: popup,
      popup,
      activeId,
      setActiveId,
      registerItem,
      moveActive,
      firstActive,
      lastActive,
      activateHighlighted,
      openActiveSubmenu,
      closeAll,
    }),
    [
      popup,
      activeId,
      setActiveId,
      registerItem,
      moveActive,
      firstActive,
      lastActive,
      activateHighlighted,
      openActiveSubmenu,
      closeAll,
    ]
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
        size="lg"
        cohesion={36}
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
    const {
      rootPopup,
      popup,
      moveActive,
      firstActive,
      lastActive,
      activateHighlighted,
      openActiveSubmenu,
    } = useMenu("GlassMenuContent")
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
          } else if (event.key === "right" || event.key === "ArrowRight") {
            if (openActiveSubmenu()) event.preventDefault()
          } else if (!event.isHeld && isGlassActivateKey(event.key)) {
            const wasRootOpen = rootPopup.isOpenRef.current
            if (activateHighlighted()) {
              if (
                (event.key === "space" || event.key === " ") &&
                wasRootOpen &&
                !rootPopup.isOpenRef.current
              ) {
                rootPopup.suppressNextSpaceKeyUp.current = true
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
    const { popup, activeId, setActiveId, registerItem, closeAll } =
      useMenu("GlassMenuItem")
    const { surface, appearance, reducedMotion } = useGlassTheme()
    const [itemId] = useState(() => ++menuItemSeq)
    const highlightSec = reducedMotion ? 0 : glassDurationMs(140, 90, popup.tempo) / 1000

    const trigger = useCallback(() => {
      if (disabled) return
      onSelect?.()
      if (closeOnSelect) closeAll()
    }, [closeAll, closeOnSelect, disabled, onSelect])

    const disabledRef = useRef(disabled)
    disabledRef.current = disabled
    const triggerRef = useRef(trigger)
    triggerRef.current = trigger

    useEffect(
      () =>
        registerItem({
          id: itemId,
          isDisabled: () => disabledRef.current,
          trigger: () => triggerRef.current(),
        }),
      [itemId, registerItem]
    )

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
          position: "relative",
          display: "flex",
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 10,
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
  const { popup, activeId, setActiveId, registerItem, closeAll } =
    useMenu("GlassMenuCheckboxItem")
  const { surface, appearance, reducedMotion } = useGlassTheme()
  const [itemId] = useState(() => ++menuItemSeq)
  const highlightSec = reducedMotion ? 0 : glassDurationMs(140, 90, popup.tempo) / 1000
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

  const disabledRef = useRef(disabled)
  disabledRef.current = disabled
  const triggerRef = useRef(trigger)
  triggerRef.current = trigger

  useEffect(
    () =>
      registerItem({
        id: itemId,
        isDisabled: () => disabledRef.current,
        trigger: () => triggerRef.current(),
      }),
    [itemId, registerItem]
  )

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
        position: "relative",
        display: "flex",
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 10,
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
        <text style={{ color: surface.textColor, fontSize: 13, fontWeight: "500" }}>
          {String(children)}
        </text>
      ) : (
        children
      )}
      <motion.div
        initial={false}
        animate={{ opacity: checked ? 1 : 0 }}
        transition={{ duration: highlightSec, ease: "easeOut" }}
        style={{ pointerEvents: "none" }}
      >
        <text style={{ color: "#0a84ff", fontSize: 12, fontWeight: "700" }}>✓</text>
      </motion.div>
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
    const { popup, activeId, setActiveId, registerItem, closeAll } =
      useMenu("GlassMenuRadioItem")
    const radio = useContext(GlassMenuRadioContext)
    const { surface, appearance, reducedMotion } = useGlassTheme()
    const [itemId] = useState(() => ++menuItemSeq)
    const selected = radio?.value === value
    const highlightSec = reducedMotion ? 0 : glassDurationMs(140, 90, popup.tempo) / 1000

    const trigger = useCallback(() => {
      if (disabled) return
      radio?.onSelect(value)
      if (closeOnSelect) closeAll()
    }, [closeAll, closeOnSelect, disabled, radio, value])

    const disabledRef = useRef(disabled)
    disabledRef.current = disabled
    const triggerRef = useRef(trigger)
    triggerRef.current = trigger

    useEffect(
      () =>
        registerItem({
          id: itemId,
          isDisabled: () => disabledRef.current,
          trigger: () => triggerRef.current(),
        }),
      [itemId, registerItem]
    )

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
          position: "relative",
          display: "flex",
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 10,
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
          <text style={{ color: surface.textColor, fontSize: 13, fontWeight: "500" }}>
            {String(children)}
          </text>
        ) : (
          children
        )}
        <motion.div
          initial={false}
          animate={{ opacity: selected ? 1 : 0 }}
          transition={{ duration: highlightSec, ease: "easeOut" }}
          style={{ pointerEvents: "none" }}
        >
          <text style={{ color: "#0a84ff", fontSize: 11, fontWeight: "700" }}>●</text>
        </motion.div>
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
    <div {...props} style={{ marginLeft: 12, ...style }}>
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

  useEffect(
    () => parent.popup.registerChildPopup(subPopup),
    [parent.popup, subPopup]
  )

  useEffect(() => {
    if (!parent.popup.open && subPopup.isOpenRef.current) {
      subPopup.setOpen(false, false)
    }
  }, [parent.popup.open, subPopup])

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
    { disabled = false, style, onMouseEnter, onMouseLeave, onClick, children, ...props },
    ref
  ): ReactElement {
    const sub = useContext(GlassMenuSubContext)
    if (!sub) throw new Error("GlassMenuSubTrigger must be used inside <GlassMenuSub>")
    const { popup, activeId, setActiveId, registerItem } = useMenu("GlassMenuSubTrigger")
    const { surface, appearance, reducedMotion } = useGlassTheme()
    const [itemId] = useState(() => ++menuItemSeq)
    const hoverIntentRef = useRef<ReturnType<typeof setTimeout> | null>(null)
    const highlightSec = reducedMotion ? 0 : glassDurationMs(140, 90, popup.tempo) / 1000
    const hoverDelayMs = reducedMotion ? 0 : 90

    const clearHoverIntent = useCallback(() => {
      if (hoverIntentRef.current !== null) {
        clearTimeout(hoverIntentRef.current)
        hoverIntentRef.current = null
      }
    }, [])

    useEffect(() => clearHoverIntent, [clearHoverIntent])

    const disabledRef = useRef(disabled)
    disabledRef.current = disabled
    const openSubRef = useRef(() => {})
    openSubRef.current = () => {
      clearHoverIntent()
      if (!disabledRef.current) sub.popup.setOpen(true)
    }
    const closeSubRef = useRef(() => {})
    closeSubRef.current = () => {
      clearHoverIntent()
      sub.popup.setOpen(false, false)
    }

    useEffect(
      () =>
        registerItem({
          id: itemId,
          isDisabled: () => disabledRef.current,
          trigger: () => openSubRef.current(),
          openSub: () => openSubRef.current(),
          closeSub: () => closeSubRef.current(),
        }),
      [itemId, registerItem]
    )

    const highlighted = activeId === itemId || sub.popup.open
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
        // Focusable but not a tab stop: closing the submenu returns focus here, and
        // keys then bubble to the parent menu's content.
        tabIndex={-1}
        {...props}
        onMouseEnter={(event: EventPayload) => {
          onMouseEnter?.(event)
          if (!disabled) {
            setActiveId(itemId)
            clearHoverIntent()
            if (hoverDelayMs <= 0) {
              sub.popup.setOpen(true)
            } else {
              hoverIntentRef.current = setTimeout(() => {
                hoverIntentRef.current = null
                if (!disabledRef.current) sub.popup.setOpen(true)
              }, hoverDelayMs)
            }
          }
        }}
        onMouseLeave={(event: EventPayload) => {
          onMouseLeave?.(event)
          clearHoverIntent()
        }}
        onClick={(event: EventPayload) => {
          clearHoverIntent()
          onClick?.(event)
          if (!disabled) sub.popup.setOpen(!sub.popup.open)
        }}
        style={{
          position: "relative",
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
    const sub = useContext(GlassMenuSubContext)
    const parentMenu = useMenu("GlassMenuSubContent")
    if (!sub) throw new Error("GlassMenuSubContent must be used inside <GlassMenuSub>")

    const navRef = useRef<GlassMenuNavigation | null>(null)
    if (!navRef.current) navRef.current = createGlassMenuNavigation()
    const [subActiveId, setSubActiveIdState] = useState<number | null>(null)
    const subActiveIdRef = useRef<number | null>(null)
    subActiveIdRef.current = subActiveId

    const setSubActiveId = useCallback((id: number | null) => {
      navRef.current!.closeOtherSubmenus(id)
      subActiveIdRef.current = id
      setSubActiveIdState(id)
    }, [])

    const registerItem = useCallback(
      (record: GlassMenuNavEntry) => navRef.current!.register(record),
      []
    )

    const moveActive = useCallback(
      (delta: -1 | 1) => {
        setSubActiveId(navRef.current!.move(subActiveIdRef.current, delta))
      },
      [setSubActiveId]
    )

    const firstActive = useCallback(() => {
      setSubActiveId(navRef.current!.firstEnabled())
    }, [setSubActiveId])

    const lastActive = useCallback(() => {
      setSubActiveId(navRef.current!.lastEnabled())
    }, [setSubActiveId])

    const activateHighlighted = useCallback(
      (): boolean => navRef.current!.activate(subActiveIdRef.current),
      []
    )

    const openActiveSubmenu = useCallback(
      (): boolean => navRef.current!.openSubmenu(subActiveIdRef.current),
      []
    )

    const parentCloseAll = parentMenu.closeAll
    const rootPopup = parentMenu.rootPopup

    useEffect(() => {
      if (!sub.popup.open) {
        setSubActiveId(null)
      }
    }, [setSubActiveId, sub.popup.open])

    const subCtx = useMemo<GlassMenuContextValue>(
      () => ({
        rootPopup,
        popup: sub.popup,
        activeId: subActiveId,
        setActiveId: setSubActiveId,
        registerItem,
        moveActive,
        firstActive,
        lastActive,
        activateHighlighted,
        openActiveSubmenu,
        closeAll: () => {
          sub.popup.setOpen(false, false)
          parentCloseAll()
        },
      }),
      [
        rootPopup,
        sub.popup,
        subActiveId,
        setSubActiveId,
        registerItem,
        moveActive,
        firstActive,
        lastActive,
        activateHighlighted,
        openActiveSubmenu,
        parentCloseAll,
      ]
    )

    return (
      <GlassMenuContext.Provider value={subCtx}>
        <GlassPopupSurface
          ref={ref}
          popup={sub.popup}
          role="menu"
          priority={2}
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
            onKeyDown?.(event)
            if (event.defaultPrevented) return
            if (event.key === "left" || event.key === "ArrowLeft") {
              event.preventDefault()
              // Restore focus to the trigger, or the unmounted surface leaves nothing focused.
              sub.popup.setOpen(false)
            } else if (event.key === "right" || event.key === "ArrowRight") {
              if (openActiveSubmenu()) event.preventDefault()
            } else if (event.key === "down" || event.key === "ArrowDown") {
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
              const wasRootOpen = rootPopup.isOpenRef.current
              if (activateHighlighted()) {
                if (
                  (event.key === "space" || event.key === " ") &&
                  wasRootOpen &&
                  !rootPopup.isOpenRef.current
                ) {
                  rootPopup.suppressNextSpaceKeyUp.current = true
                }
                event.preventDefault()
              }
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
