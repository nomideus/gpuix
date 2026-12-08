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
  glassDurationMs,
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
import { buttonProps } from "../button.js"
import { renderSlot, useControllableState } from "../floating.js"
import { GlassButton } from "./glass-button.js"
import type { GlassButtonSize } from "./glass-button.js"
import { GlassLayer } from "./glass-layer.js"
import { motion } from "../index.js"
import {
  GLASS_OPTICS_PRESETS,
  GLASS_RADII,
  QUICK,
  useGlassTempo,
  useGlassTheme,
} from "./tokens.js"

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
  disablePointerDismissal: boolean
  controller?: DialogController
  onDismissAttempt?: (reason: "escape" | "outside-press") => void
  setPendingReason: (reason?: DialogOpenChangeDetails["reason"]) => void
  setPendingReturnValue: (returnValue?: string) => void
  closeWith: (returnValue?: string, reason?: DialogOpenChangeDetails["reason"]) => void
}

const GlassDialogMetaContext = createContext<GlassDialogMetaContextValue>({
  open: false,
  alert: false,
  dismissible: true,
  disablePointerDismissal: false,
  setPendingReason: () => {},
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
  const pendingReasonRef = useRef<DialogOpenChangeDetails["reason"] | undefined>(undefined)
  const pendingReturnRef = useRef<string | undefined>(undefined)
  const onOpenChangeRef = useRef(onOpenChange)
  onOpenChangeRef.current = onOpenChange
  const openPropRef = useRef(openProp)
  openPropRef.current = openProp

  useEffect(() => {
    if (!controller) return
    setControllerOpen(controller.isOpen())
    return controller.subscribe((next, details) => {
      const reason = pendingReasonRef.current ?? details.reason
      const returnValue = next
        ? undefined
        : (pendingReturnRef.current ?? details.returnValue ?? controller.getReturnValue())
      pendingReasonRef.current = undefined
      pendingReturnRef.current = undefined
      setControllerOpen(next)
      if (openPropRef.current === undefined) {
        onOpenChangeRef.current?.(next, { reason, returnValue })
      }
    })
  }, [controller])

  const [open, setOpenState] = useControllableState({
    value: openProp ?? (controller ? controllerOpen : undefined),
    defaultValue: defaultOpen,
    onChange: (next) => {
      const reason = pendingReasonRef.current ?? (next ? "trigger" : "close-button")
      const returnValue = next ? undefined : pendingReturnRef.current
      pendingReasonRef.current = undefined
      pendingReturnRef.current = undefined
      onOpenChangeRef.current?.(next, { reason, returnValue })
    },
  })

  const setPendingReason = useCallback((reason?: DialogOpenChangeDetails["reason"]) => {
    pendingReasonRef.current = reason
  }, [])

  const setPendingReturnValue = useCallback((returnValue?: string) => {
    pendingReturnRef.current = returnValue
  }, [])

  const closeWith = useCallback(
    (returnValue?: string, reason: DialogOpenChangeDetails["reason"] = "close-button") => {
      pendingReasonRef.current = reason
      pendingReturnRef.current = returnValue
      if (controller) {
        controller.close(returnValue)
      } else {
        setOpenState(false)
      }
      pendingReasonRef.current = undefined
      pendingReturnRef.current = undefined
    },
    [controller, setOpenState]
  )

  const handleDialogOpenChange = useCallback(
    (next: boolean) => {
      const reason = pendingReasonRef.current ?? (next ? "trigger" : "escape")
      if (!next && !dismissible && (reason === "escape" || reason === "outside-press")) {
        pendingReasonRef.current = undefined
        pendingReturnRef.current = undefined
        onDismissAttempt?.(reason)
        return
      }
      pendingReasonRef.current = reason
      if (controller) {
        if (next) controller.open()
        else controller.close(pendingReturnRef.current)
      } else {
        setOpenState(next)
      }
      pendingReasonRef.current = undefined
      pendingReturnRef.current = undefined
    },
    [controller, dismissible, onDismissAttempt, setOpenState]
  )

  const effectiveDisablePointerDismissal = Boolean(
    disablePointerDismissal || alert || !dismissible
  )

  const meta = useMemo<GlassDialogMetaContextValue>(
    () => ({
      open,
      alert,
      dismissible,
      disablePointerDismissal: effectiveDisablePointerDismissal,
      controller,
      onDismissAttempt,
      setPendingReason,
      setPendingReturnValue,
      closeWith,
    }),
    [
      open,
      alert,
      dismissible,
      effectiveDisablePointerDismissal,
      controller,
      onDismissAttempt,
      setPendingReason,
      setPendingReturnValue,
      closeWith,
    ]
  )

  return (
    <GlassDialogMetaContext.Provider value={meta}>
      <Dialog
        {...rest}
        open={open}
        defaultOpen={defaultOpen}
        onOpenChange={handleDialogOpenChange}
        modal={alert ? true : modal}
        disablePointerDismissal={effectiveDisablePointerDismissal}
      >
        {children}
      </Dialog>
    </GlassDialogMetaContext.Provider>
  )
}

export const GlassDialogTrigger = forwardRef<PublicInstance, GlassDialogTriggerProps>(
  function GlassDialogTrigger(
    { asChild, variant = "clear", size = "md", onClick, children, ...props },
    ref
  ) {
    const meta = useContext(GlassDialogMetaContext)
    const handleClick = (event: EventPayload) => {
      onClick?.(event)
      meta.setPendingReason("trigger")
    }
    if (asChild) {
      return (
        <DialogTrigger ref={ref} asChild onClick={handleClick} {...props}>
          {children}
        </DialogTrigger>
      )
    }
    return (
      <DialogTrigger ref={ref} asChild onClick={handleClick} {...props}>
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
    const { surface, appearance, reducedMotion } = useGlassTheme()
    const resolvedTempo = useGlassTempo()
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
      <motion.div
        initial={reducedMotion ? false : { opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{
          duration: reducedMotion ? 0 : glassDurationMs(200, 140, resolvedTempo) / 1000,
          ease: [0.22, 1, 0.36, 1],
        }}
        style={{
          position: "absolute",
          top: 0,
          right: 0,
          bottom: 0,
          left: 0,
          backgroundColor: "transparent",
        }}
      >
        <DialogBackdrop
          ref={ref}
          {...props}
          onMouseDown={(event: EventPayload) => {
            if (meta.alert || !meta.dismissible) {
              meta.onDismissAttempt?.("outside-press")
            } else if (!meta.disablePointerDismissal) {
              meta.setPendingReason("outside-press")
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
      </motion.div>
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
    const { surface, reducedMotion } = useGlassTheme()
    const resolvedTempo = useGlassTempo()
    const revealDuration = reducedMotion
      ? 0
      : glassDurationMs(180, 120, resolvedTempo) / 1000
    const meta = useContext(GlassDialogMetaContext)
    return (
      <DialogPopup
        ref={ref}
        {...props}
        role={role ?? (meta.alert ? "alertdialog" : "dialog")}
        aria-modal={meta.alert || undefined}
        onKeyDown={(event: KeyEvent) => {
          onKeyDown?.(event)
          if (event.defaultPrevented) return
          const isCmdDot = Boolean(event.modifiers?.cmd && (event.key === "." || event.keyChar === "."))
          if ((event.key === "escape" || isCmdDot) && !meta.dismissible) {
            event.preventDefault()
            meta.onDismissAttempt?.("escape")
            return
          }
          if (isCmdDot && meta.dismissible) {
            event.preventDefault()
            meta.closeWith(undefined, "escape")
          }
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
          morphFrom={
            reducedMotion
              ? undefined
              : { mode: "morph", scaleX: 0.86, scaleY: 0.82, offsetY: 14, radius: 34, anchor: "center" }
          }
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
          <motion.div
            initial={reducedMotion ? false : { opacity: 0, top: 8 }}
            animate={{ opacity: 1, top: 0 }}
            transition={{
              duration: revealDuration,
              delay: reducedMotion ? 0 : 0.04,
              ease: "easeOut",
            }}
            style={{
              position: "relative",
              display: "flex",
              flexDirection: "column",
              width: "100%",
              gap: surfaceStyle?.gap ?? 14,
            }}
          >
            {children}
          </motion.div>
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
  const { appearance } = useGlassTheme()
  const tintBg =
    appearance === "dark" ? "rgba(255, 255, 255, 0.14)" : "rgba(15, 23, 42, 0.08)"
  return (
    <div
      {...props}
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        width: 44,
        height: 44,
        borderRadius: 22,
        backgroundColor: tintBg,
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
    const pendingRef = useRef(false)
    const mountedRef = useRef(true)

    useEffect(() => {
      mountedRef.current = true
      return () => {
        mountedRef.current = false
      }
    }, [])

    const handleClick = (event: EventPayload) => {
      if (disabled || pendingRef.current) return
      onClick?.(event)
      if (!action) {
        meta.setPendingReason("close-button")
        meta.setPendingReturnValue(value)
        return
      }
      try {
        const res = action()
        if (res && typeof (res as Promise<unknown>).then === "function") {
          pendingRef.current = true
          setPending(true)
          void (res as Promise<unknown>).then(
            () => {
              pendingRef.current = false
              if (mountedRef.current) setPending(false)
              meta.closeWith(value)
            },
            () => {
              pendingRef.current = false
              if (mountedRef.current) setPending(false)
            }
          )
          return
        }
        meta.closeWith(value)
      } catch {
        pendingRef.current = false
        if (mountedRef.current) setPending(false)
      }
    }

    if (asChild && action) {
      return renderSlot({
        asChild: true,
        children,
        ref,
        defaultTabIndex: 0,
        props: {
          ...props,
          ...buttonProps({
            tabIndex: props.tabIndex,
            disabled: Boolean(disabled || pending),
            onKeyDown: props.onKeyDown,
            onKeyUp: props.onKeyUp,
            onClick: handleClick,
          }),
        },
      })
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
          {...props}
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
          accentColor={variant === "destructive" ? "#ef4444" : "#0a84ff"}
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
