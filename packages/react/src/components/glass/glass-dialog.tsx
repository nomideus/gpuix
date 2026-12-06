import { forwardRef } from "react"
import type { ReactElement, ReactNode } from "react"
import {
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogDescription,
  DialogPortal,
  DialogPopup,
  DialogTitle,
  DialogTrigger,
} from "../dialog.js"
import type {
  DialogBackdropProps,
  DialogCloseProps,
  DialogPopupProps,
  DialogPortalProps,
  DialogProps,
  DialogTriggerProps,
} from "../dialog.js"
import type { GlassProps, Props, PublicInstance, StyleDesc } from "../../types/host.js"
import { GlassButton } from "./glass-button.js"
import { GlassLayer } from "./glass-layer.js"
import { GLASS_OPTICS_PRESETS, GLASS_RADII, useGlassTheme } from "./tokens.js"

export type GlassDialogProps = DialogProps
export type GlassDialogTriggerProps = DialogTriggerProps
export type GlassDialogPortalProps = DialogPortalProps
export type GlassDialogBackdropProps = DialogBackdropProps
export type GlassDialogCloseProps = DialogCloseProps
export type GlassDialogTextProps = Props

export interface GlassDialogPopupProps extends DialogPopupProps {
  optics?: GlassProps["optics"]
  frost?: number
  blur?: number
  surfaceStyle?: StyleDesc
}

export function GlassDialog(props: GlassDialogProps): ReactElement {
  return <Dialog {...props} />
}

export const GlassDialogTrigger = forwardRef<PublicInstance, GlassDialogTriggerProps>(
  function GlassDialogTrigger({ asChild, children, ...props }, ref) {
    if (asChild) {
      return (
        <DialogTrigger ref={ref} asChild {...props}>
          {children}
        </DialogTrigger>
      )
    }
    return (
      <DialogTrigger ref={ref} asChild {...props}>
        <GlassButton>{children}</GlassButton>
      </DialogTrigger>
    )
  }
)

export function GlassDialogPortal(props: GlassDialogPortalProps): ReactElement | null {
  return <DialogPortal {...props} />
}

export const GlassDialogBackdrop = forwardRef<PublicInstance, GlassDialogBackdropProps>(
  function GlassDialogBackdrop({ style, ...props }, ref) {
    const { surface } = useGlassTheme()
    return (
      <DialogBackdrop
        ref={ref}
        {...props}
        style={{
          position: "fixed",
          top: 0,
          right: 0,
          bottom: 0,
          left: 0,
          backgroundColor: surface.backdropScrim,
          ...style,
        }}
      />
    )
  }
)

export const GlassDialogPopup = forwardRef<PublicInstance, GlassDialogPopupProps>(
  function GlassDialogPopup(
    { optics, frost, blur, surfaceStyle, style, children, ...props },
    ref
  ) {
    const { surface } = useGlassTheme()
    return (
      <DialogPopup
        ref={ref}
        {...props}
        style={{
          position: "fixed",
          top: 0,
          right: 0,
          bottom: 0,
          left: 0,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: "transparent",
          ...style,
        }}
      >
        <GlassLayer
          {...GLASS_OPTICS_PRESETS.dialog}
          {...optics}
          variant="card"
          material="clear"
          bendMode="radial"
          frost={frost ?? optics?.frost ?? GLASS_OPTICS_PRESETS.dialog.frost}
          blur={blur ?? optics?.blur ?? GLASS_OPTICS_PRESETS.dialog.blur}
          optics={optics}
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 14,
            width: 400,
            maxWidth: "90%",
            padding: 24,
            borderRadius: GLASS_RADII.dialog,
            color: surface.textColor,
            pointerEvents: "auto",
            ...surfaceStyle,
          }}
        >
          {children}
        </GlassLayer>
      </DialogPopup>
    )
  }
)

export const GlassDialogTitle = forwardRef<PublicInstance, GlassDialogTextProps>(
  function GlassDialogTitle({ style, children, ...props }, ref) {
    const { surface } = useGlassTheme()
    return (
      <DialogTitle
        ref={ref}
        {...props}
        style={{
          fontSize: 18,
          fontWeight: "700",
          color: surface.textColor,
          ...style,
        }}
      >
        {typeof children === "string" || typeof children === "number" ? (
          <text style={{ fontSize: 18, fontWeight: "700", color: surface.textColor }}>
            {String(children)}
          </text>
        ) : (
          (children as ReactNode)
        )}
      </DialogTitle>
    )
  }
)

export const GlassDialogDescription = forwardRef<PublicInstance, GlassDialogTextProps>(
  function GlassDialogDescription({ style, children, ...props }, ref) {
    const { surface } = useGlassTheme()
    return (
      <DialogDescription
        ref={ref}
        {...props}
        style={{
          fontSize: 14,
          color: surface.mutedTextColor,
          ...style,
        }}
      >
        {typeof children === "string" || typeof children === "number" ? (
          <text style={{ fontSize: 14, color: surface.mutedTextColor }}>
            {String(children)}
          </text>
        ) : (
          (children as ReactNode)
        )}
      </DialogDescription>
    )
  }
)

export const GlassDialogClose = forwardRef<PublicInstance, GlassDialogCloseProps>(
  function GlassDialogClose({ asChild, children, ...props }, ref) {
    if (asChild) {
      return (
        <DialogClose ref={ref} asChild {...props}>
          {children}
        </DialogClose>
      )
    }
    return (
      <DialogClose ref={ref} asChild {...props}>
        <GlassButton size="sm">{children}</GlassButton>
      </DialogClose>
    )
  }
)
