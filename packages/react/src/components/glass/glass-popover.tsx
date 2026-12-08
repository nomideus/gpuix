import { createContext, forwardRef, useContext } from "react"
import type { ReactElement, ReactNode } from "react"
import type { EventPayload } from "@gpuix/native"
import type { GlassProps, Props, PublicInstance, StyleDesc } from "../../types/host.js"
import type { FloatingAlign, FloatingSide } from "../floating.js"
import { renderSlot, setRefs } from "../floating.js"
import { buttonProps } from "../button.js"
import { GlassButton } from "./glass-button.js"
import {
  GlassPopupAnchor,
  GlassPopupSurface,
  useGlassPopup,
} from "./glass-popup.js"
import type { GlassPopup, GlassPopupOver } from "./glass-popup.js"
import { GLASS_RADII, useGlassTheme } from "./tokens.js"
import type { GlassTempo } from "./tokens.js"

const GlassPopoverContext = createContext<GlassPopup | null>(null)

function usePopover(component: string): GlassPopup {
  const ctx = useContext(GlassPopoverContext)
  if (!ctx) throw new Error(`${component} must be used inside <GlassPopover>`)
  return ctx
}

export interface GlassPopoverProps {
  open?: boolean
  defaultOpen?: boolean
  onOpenChange?: (open: boolean) => void
  over?: GlassPopupOver
  tempo?: GlassTempo
  style?: StyleDesc
  children?: ReactNode
}

export function GlassPopover({
  open,
  defaultOpen,
  onOpenChange,
  over = "center",
  tempo,
  style,
  children,
}: GlassPopoverProps): ReactElement {
  const popup = useGlassPopup({
    open,
    defaultOpen,
    onOpenChange,
    opening: "morph",
    over,
    tempo,
  })
  return (
    <GlassPopoverContext.Provider value={popup}>
      <GlassPopupAnchor popup={popup} style={style}>
        {children}
      </GlassPopupAnchor>
    </GlassPopoverContext.Provider>
  )
}

export interface GlassPopoverTriggerProps extends Props {
  asChild?: boolean
}

export const GlassPopoverTrigger = forwardRef<PublicInstance, GlassPopoverTriggerProps>(
  function GlassPopoverTrigger(
    { asChild = false, children, onClick, onMouseDown, onKeyDown, onKeyUp, ...props },
    forwardedRef
  ): ReactElement {
    const popup = usePopover("GlassPopoverTrigger")
    const ref = (node: PublicInstance | null) => {
      popup.anchorRef.current = node
      setRefs(node, forwardedRef)
    }

    const handleMouseDown = (event: EventPayload) => {
      onMouseDown?.(event)
      popup.triggerPressedWhileOpen.current = popup.open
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
          onKeyDown,
          onKeyUp,
          onClick: handleClick,
        }),
      } as Props
      return renderSlot({ asChild: true, children, props: triggerProps, ref, defaultTabIndex: 0 })
    }

    return (
      <GlassButton
        ref={ref}
        cohesion={0}
        cohesionGroup={popup.cohesionGroup}
        {...props}
        aria-expanded={popup.open}
        onMouseDown={handleMouseDown}
        onKeyDown={onKeyDown}
        onKeyUp={onKeyUp}
        onClick={handleClick}
      >
        {children}
      </GlassButton>
    )
  }
)

export interface GlassPopoverContentProps extends Omit<Props, "style"> {
  over?: GlassPopupOver
  side?: FloatingSide
  align?: FloatingAlign
  sideOffset?: number
  tint?: number
  blur?: number
  optics?: GlassProps["optics"]
  surfaceStyle?: StyleDesc
  style?: StyleDesc
}

export const GlassPopoverContent = forwardRef<PublicInstance, GlassPopoverContentProps>(
  function GlassPopoverContent(
    {
      over,
      side = "bottom",
      align,
      sideOffset,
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
    const popup = usePopover("GlassPopoverContent")
    return (
      <GlassPopupSurface
        ref={ref}
        popup={popup}
        over={over}
        side={side}
        align={align}
        sideOffset={sideOffset}
        tint={tint}
        blur={blur}
        optics={optics}
        style={style}
        surfaceStyle={{
          width: 288,
          padding: 16,
          borderRadius: GLASS_RADII.popover,
          gap: 10,
          ...surfaceStyle,
        }}
        {...props}
      >
        {children}
      </GlassPopupSurface>
    )
  }
)

export function GlassPopoverTitle({
  style,
  children,
  ...props
}: Props): ReactElement {
  const { surface } = useGlassTheme()
  return (
    <div role="heading" aria-level={3} {...props} style={style}>
      {typeof children === "string" || typeof children === "number" ? (
        <text style={{ color: surface.textColor, fontSize: 15, fontWeight: "700", ...style }}>
          {String(children)}
        </text>
      ) : (
        children
      )}
    </div>
  )
}

export function GlassPopoverDescription({
  style,
  children,
  ...props
}: Props): ReactElement {
  const { surface } = useGlassTheme()
  return (
    <div {...props} style={style}>
      {typeof children === "string" || typeof children === "number" ? (
        <text style={{ color: surface.mutedTextColor, fontSize: 13, ...style }}>
          {String(children)}
        </text>
      ) : (
        children
      )}
    </div>
  )
}

export interface GlassPopoverCloseProps extends Props {
  variant?: "quiet" | "solid"
  asChild?: boolean
}

export const GlassPopoverClose = forwardRef<PublicInstance, GlassPopoverCloseProps>(
  function GlassPopoverClose(
    { variant = "quiet", asChild = false, onClick, style, children, ...props },
    ref
  ): ReactElement {
    const popup = usePopover("GlassPopoverClose")
    const { surface, appearance } = useGlassTheme()
    const handleClick = (event: EventPayload) => {
      onClick?.(event)
      popup.setOpen(false)
    }
    if (asChild) {
      return renderSlot({
        asChild: true,
        children,
        props: { ...props, ...buttonProps({ onClick: handleClick }) },
        ref,
        defaultTabIndex: 0,
      })
    }
    const solidBg = "#0a84ff"
    const quietBg =
      appearance === "dark" ? "rgba(255, 255, 255, 0.14)" : "rgba(15, 23, 42, 0.08)"
    const textColor = variant === "solid" ? "#ffffff" : surface.textColor
    return (
      <div
        ref={ref}
        {...props}
        {...buttonProps({ tabIndex: props.tabIndex ?? 0, onClick: handleClick })}
        style={{
          display: "flex",
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          alignSelf: "flex-start",
          height: 30,
          paddingLeft: 12,
          paddingRight: 12,
          borderRadius: GLASS_RADII.pill,
          backgroundColor: variant === "solid" ? solidBg : quietBg,
          cursor: "pointer",
          userSelect: "none",
          ...style,
        }}
      >
        {typeof children === "string" || typeof children === "number" ? (
          <text style={{ color: textColor, fontSize: 12, fontWeight: "600" }}>
            {String(children)}
          </text>
        ) : (
          children
        )}
      </div>
    )
  }
)
