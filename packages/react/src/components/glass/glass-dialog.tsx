import {
  Children,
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
  createAlertDialogController,
  createConfirm,
  createDialogController,
} from "@gpuix/native/glass"
import type {
  DialogController,
  DialogOpenChangeDetails,
} from "@gpuix/native/glass"
import type { EventPayload } from "@gpuix/native"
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
import type { GlassProps, KeyEvent, Props, PublicInstance, StyleDesc } from "../../types/host.js"
import { useControllableState } from "../floating.js"
import { GlassButton } from "./glass-button.js"
import type { GlassButtonSize } from "./glass-button.js"
import { GlassLayer } from "./glass-layer.js"
import { GLASS_OPTICS_PRESETS, GLASS_RADII, useGlassTheme } from "./tokens.js"

export {
  createAlertDialogController,
  createConfirm,
  createDialogController,
}
export type { DialogController, DialogOpenChangeDetails }

interface GlassDialogMetaContextValue {
  open: boolean
  alert: boolean
  dismissible: boolean
  controller?: DialogController
  onDismissAttempt?: (reason: "escape" | "outside-press") => void
  setPendingReturnValue: (returnValue?: string) => void
  closeWith: (returnValue?: string) => void
}

const GlassDialogMetaContext = createContext<GlassDialogMetaContextValue>({
  open: false,
  alert: false,
  dismissible: true,
  setPendingReturnValue: () => {},
  closeWith: () => {},
})

export interface GlassDialogProps extends Omit<DialogProps, "onOpenChange"> {
  alert?: boolean
  dismissible?: boolean
  onDismissAttempt?: (reason: "escape" | "outside-press") => void
  controller?: DialogController
  onOpenChange?: (open: boolean, details?: DialogOpenChangeDetails) => void
}

export interface GlassDialogTriggerProps extends DialogTriggerProps {
  variant?: "clear" | "tinted" | "prominent"
  size?: GlassButtonSize
}
export type GlassDialogPortalProps = DialogPortalProps
export interface GlassDialogBackdropProps extends DialogBackdropProps {
  dim?: number
  inline?: boolean
}
export type GlassDialogTextProps = Props

export interface GlassDialogPopupProps extends DialogPopupProps {
  optics?: GlassProps["optics"]
  frost?: number
  blur?: number
  tint?: number
  inline?: boolean
  surfaceStyle?: StyleDesc
}

export interface GlassDialogContentProps extends GlassDialogPopupProps {
  dim?: number
}

export function GlassDialog({
  open: openProp,
  defaultOpen = false,
  onOpenChange,
  alert = false,
  dismissible = true,
  onDismissAttempt,
  controller,
  disablePointerDismissal,
  modal = true,
  children,
  ...rest
}: GlassDialogProps): ReactElement {
  const [controllerOpen, setControllerOpen] = useState(
    () => controller?.isOpen() ?? defaultOpen
  )
  const pendingReturnRef = useRef<string | undefined>(undefined)

  useEffect(() => {
    if (!controller) return
    setControllerOpen(controller.isOpen())
    return controller.subscribe((next) => {
      setControllerOpen(next)
    })
  }, [controller])

  const [open, setOpenState] = useControllableState({
    value: openProp ?? (controller ? controllerOpen : undefined),
    defaultValue: defaultOpen,
    onChange: (next) => {
      const returnValue = next ? undefined : (pendingReturnRef.current ?? controller?.getReturnValue())
      pendingReturnRef.current = undefined
      onOpenChange?.(next, {
        reason: next ? "trigger" : "close-button",
        returnValue,
      })
    },
  })

  const setPendingReturnValue = useCallback((returnValue?: string) => {
    pendingReturnRef.current = returnValue
  }, [])

  const closeWith = useCallback(
    (returnValue?: string) => {
      pendingReturnRef.current = returnValue
      if (controller) {
        controller.close(returnValue)
      } else {
        setOpenState(false)
      }
    },
    [controller, setOpenState]
  )

  const handleDialogOpenChange = useCallback(
    (next: boolean) => {
      if (!next && !dismissible) {
        pendingReturnRef.current = undefined
        onDismissAttempt?.("escape")
        return
      }
      if (controller) {
        if (next) controller.open()
        else {
          const rv = pendingReturnRef.current
          pendingReturnRef.current = undefined
          controller.close(rv)
        }
      } else {
        setOpenState(next)
      }
    },
    [controller, dismissible, onDismissAttempt, setOpenState]
  )

  const meta = useMemo<GlassDialogMetaContextValue>(
    () => ({
      open,
      alert,
      dismissible,
      controller,
      onDismissAttempt,
      setPendingReturnValue,
      closeWith,
    }),
    [open, alert, dismissible, controller, onDismissAttempt, setPendingReturnValue, closeWith]
  )

  return (
    <GlassDialogMetaContext.Provider value={meta}>
      <Dialog
        {...rest}
        open={open}
        defaultOpen={defaultOpen}
        onOpenChange={handleDialogOpenChange}
        modal={alert ? true : modal}
        disablePointerDismissal={Boolean(disablePointerDismissal || alert || !dismissible)}
      >
        {children}
      </Dialog>
    </GlassDialogMetaContext.Provider>
  )
}

export const GlassDialogTrigger = forwardRef<PublicInstance, GlassDialogTriggerProps>(
  function GlassDialogTrigger({ asChild, variant = "clear", size = "md", children, ...props }, ref) {
    if (asChild) {
      return (
        <DialogTrigger ref={ref} asChild {...props}>
          {children}
        </DialogTrigger>
      )
    }
    return (
      <DialogTrigger ref={ref} asChild {...props}>
        <GlassButton variant={variant} size={size}>
          {children}
        </GlassButton>
      </DialogTrigger>
    )
  }
)

export function GlassDialogPortal(props: GlassDialogPortalProps): ReactElement | null {
  return <DialogPortal {...props} />
}

export const GlassDialogBackdrop = forwardRef<PublicInstance, GlassDialogBackdropProps>(
  function GlassDialogBackdrop({ dim, inline = false, style, onMouseDown, ...props }, ref) {
    const { surface, appearance } = useGlassTheme()
    const meta = useContext(GlassDialogMetaContext)
    const bg =
      dim !== undefined
        ? dim <= 0
          ? "transparent"
          : appearance === "dark"
            ? `rgba(2, 6, 23, ${dim})`
            : `rgba(15, 23, 42, ${dim})`
        : surface.backdropScrim
    return (
      <DialogBackdrop
        ref={ref}
        {...props}
        onMouseDown={(event: EventPayload) => {
          if (meta.alert || !meta.dismissible) {
            meta.onDismissAttempt?.("outside-press")
          }
          onMouseDown?.(event)
        }}
        style={{
          position: "absolute",
          top: 0,
          right: 0,
          bottom: 0,
          left: 0,
          backgroundColor: bg,
          borderRadius: inline ? GLASS_RADII.card : undefined,
          ...style,
        }}
      />
    )
  }
)

export const GlassDialogPopup = forwardRef<PublicInstance, GlassDialogPopupProps>(
  function GlassDialogPopup(
    {
      optics,
      frost,
      blur = 10.25,
      tint,
      inline = false,
      surfaceStyle,
      style,
      role,
      onKeyDown,
      children,
      ...props
    },
    ref
  ) {
    const { surface } = useGlassTheme()
    const meta = useContext(GlassDialogMetaContext)
    return (
      <DialogPopup
        ref={ref}
        {...props}
        role={role ?? (meta.alert ? "alertdialog" : "dialog")}
        aria-modal={meta.alert || undefined}
        onKeyDown={(event: KeyEvent) => {
          if (event.key === "escape" && !meta.dismissible) {
            event.preventDefault()
            meta.onDismissAttempt?.("escape")
          }
          onKeyDown?.(event)
        }}
        style={{
          position: inline ? "absolute" : "fixed",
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
          defaults={GLASS_OPTICS_PRESETS.dialog}
          variant="card"
          material="clear"
          bendMode="radial"
          frost={frost}
          blur={blur}
          tintAlpha={tint}
          optics={optics}
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 14,
            width: meta.alert ? 320 : 400,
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

export const GlassDialogContent = forwardRef<PublicInstance, GlassDialogContentProps>(
  function GlassDialogContent({ dim = 0.3, inline = false, ...popupProps }, ref) {
    const meta = useContext(GlassDialogMetaContext)
    if (!meta.open) return null
    if (inline) {
      return (
        <div
          style={{
            position: "absolute",
            top: 0,
            right: 0,
            bottom: 0,
            left: 0,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 40,
          }}
        >
          <GlassDialogBackdrop dim={dim} inline />
          <GlassDialogPopup ref={ref} inline {...popupProps} />
        </div>
      )
    }
    return (
      <GlassDialogPortal>
        <GlassDialogBackdrop dim={dim} />
        <GlassDialogPopup ref={ref} {...popupProps} />
      </GlassDialogPortal>
    )
  }
)

export function GlassDialogIcon({
  style,
  children,
  ...props
}: Props): ReactElement {
  return (
    <div
      {...props}
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "flex-start",
        marginBottom: 2,
        ...style,
      }}
    >
      {children}
    </div>
  )
}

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

export interface GlassDialogFooterProps extends Props {
  stack?: boolean
}

export function GlassDialogFooter({
  stack,
  style,
  children,
  ...props
}: GlassDialogFooterProps): ReactElement {
  const count = Children.count(children)
  const shouldStack = stack ?? count >= 3
  return (
    <div
      {...props}
      style={{
        display: "flex",
        flexDirection: shouldStack ? "column" : "row",
        alignItems: shouldStack ? "stretch" : "center",
        justifyContent: "flex-end",
        gap: 8,
        paddingTop: 4,
        ...style,
      }}
    >
      {children}
    </div>
  )
}

export interface GlassDialogCloseProps extends DialogCloseProps {
  variant?: "quiet" | "solid" | "destructive"
  value?: string
  action?: () => unknown
  disabled?: boolean
}

export const GlassDialogClose = forwardRef<PublicInstance, GlassDialogCloseProps>(
  function GlassDialogClose(
    { asChild, variant = "quiet", value, action, disabled, onClick, children, ...props },
    ref
  ) {
    const { appearance } = useGlassTheme()
    const meta = useContext(GlassDialogMetaContext)
    const [pending, setPending] = useState(false)

    const handleClick = (event: EventPayload) => {
      onClick?.(event)
      if (!action) {
        meta.setPendingReturnValue(value)
        return
      }
      try {
        const res = action()
        if (res && typeof (res as Promise<unknown>).then === "function") {
          setPending(true)
          void (res as Promise<unknown>).then(
            () => {
              setPending(false)
              meta.closeWith(value)
            },
            () => {
              setPending(false)
            }
          )
          return
        }
        meta.closeWith(value)
      } catch {
        setPending(false)
      }
    }

    if (asChild) {
      return (
        <DialogClose ref={ref} asChild onClick={handleClick} {...props}>
          {children}
        </DialogClose>
      )
    }

    if (action) {
      return (
        <GlassButton
          ref={ref}
          variant={variant === "solid" ? "prominent" : "clear"}
          size="sm"
          loading={pending}
          disabled={disabled}
          accentColor={variant === "destructive" ? "#ef4444" : "#0a84ff"}
          style={
            variant === "destructive"
              ? { color: appearance === "dark" ? "#ff6961" : "#dc2626", ...props.style }
              : props.style
          }
          onClick={handleClick}
        >
          {pending ? "Working..." : children}
        </GlassButton>
      )
    }

    return (
      <DialogClose ref={ref} asChild onClick={handleClick} {...props}>
        <GlassButton
          variant={variant === "solid" ? "prominent" : "clear"}
          size="sm"
          disabled={disabled}
          accentColor="#0a84ff"
          style={
            variant === "destructive"
              ? { color: appearance === "dark" ? "#ff6961" : "#dc2626", ...props.style }
              : props.style
          }
        >
          {children}
        </GlassButton>
      </DialogClose>
    )
  }
)
