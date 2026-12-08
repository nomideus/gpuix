import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react"
import type { ReactElement, ReactNode } from "react"
import { createToaster, toast } from "@gpuix/native/glass"
import type {
  ToastAction,
  ToastCancel,
  ToastDismissDetails,
  ToastDismissReason,
  ToastOptions,
  ToastPriority,
  ToastPromiseMessages,
  ToastRecord,
  ToastType,
  Toaster,
} from "@gpuix/native/glass"
import type { GlassProps, StyleDesc } from "../../types/host.js"
import { GlassButton } from "./glass-button.js"
import { GlassLayer } from "./glass-layer.js"
import { GLASS_OPTICS_PRESETS, GLASS_RADII, useGlassTheme } from "./tokens.js"

export { createToaster, toast }
export type {
  ToastAction,
  ToastCancel,
  ToastDismissDetails,
  ToastDismissReason,
  ToastOptions,
  ToastPriority,
  ToastPromiseMessages,
  ToastRecord,
  ToastType,
  Toaster,
}

export interface GlassToastItemMeta {
  index: number
  expanded: boolean
  dismiss: () => void
}

export interface GlassToasterProps {
  toaster?: Toaster
  side?: "top" | "bottom"
  align?: "start" | "center" | "end"
  gather?: boolean
  maxVisible?: number
  expanded?: boolean
  title?: ReactNode
  labels?: { less?: string; clear?: string }
  offset?: number
  "aria-label"?: string
  tint?: number
  blur?: number
  optics?: GlassProps["optics"]
  children?: (record: ToastRecord, item: GlassToastItemMeta) => ReactNode
}

const ToastItemContext = createContext<{
  record: ToastRecord
  toaster: Toaster
} | null>(null)

function toastTypeBadge(type: ToastType): { glyph: string; color: string } {
  switch (type) {
    case "success":
      return { glyph: "✓", color: "#22c55e" }
    case "info":
      return { glyph: "i", color: "#0a84ff" }
    case "warning":
      return { glyph: "!", color: "#f59e0b" }
    case "error":
      return { glyph: "✕", color: "#ef4444" }
    case "loading":
      return { glyph: "◌", color: "#38bdf8" }
    default:
      return { glyph: "•", color: "#64748b" }
  }
}

export function GlassToaster({
  toaster: customToaster,
  side = "top",
  align = "end",
  gather = true,
  maxVisible = 3,
  expanded: forcedExpanded = false,
  title,
  labels,
  offset = 16,
  "aria-label": ariaLabel = "Notifications",
  tint,
  blur,
  optics,
  children,
}: GlassToasterProps): ReactElement | null {
  const store = customToaster ?? toast
  const { surface } = useGlassTheme()
  const [records, setRecords] = useState<ToastRecord[]>(() => store.getToasts())
  const [isExpanded, setIsExpanded] = useState(forcedExpanded)
  // This toaster's own hover pause; it releases only that, never another toaster's.
  const pausedRef = useRef(false)
  const setPaused = (paused: boolean) => {
    if (pausedRef.current === paused) return
    pausedRef.current = paused
    if (paused) store.pauseTimers()
    else store.resumeTimers()
  }

  useEffect(() => {
    store.setMaxVisible(maxVisible)
    setRecords(store.getToasts())
    return store.subscribe(setRecords)
  }, [maxVisible, store])

  // An unmounted region never receives mouseLeave.
  useEffect(() => () => {
    if (pausedRef.current) store.resumeTimers()
    pausedRef.current = false
  }, [store])

  useEffect(() => {
    if (records.length === 0) {
      // The store drops every pause once it is empty.
      pausedRef.current = false
      if (!forcedExpanded) setIsExpanded(false)
    }
  }, [forcedExpanded, records.length])

  const effectiveExpanded = forcedExpanded || isExpanded
  const visible = effectiveExpanded ? records : records.slice(0, maxVisible)
  if (visible.length === 0) return null

  const gathered = gather && !effectiveExpanded
  const justifyContent =
    side === "top" ? "flex-start" : "flex-end"
  const alignItems =
    align === "start" ? "flex-start" : align === "center" ? "center" : "flex-end"

  return (
    <anchored
      fill="window"
      deferred
      priority={5}
      occlude={false}
      style={{
        display: "flex",
        flexDirection: "column",
        justifyContent,
        alignItems,
        padding: offset,
        backgroundColor: "transparent",
        pointerEvents: "none",
      }}
    >
      <div
        role="region"
        aria-label={ariaLabel}
        onMouseEnter={() => {
          setPaused(true)
          if (records.length > 1) setIsExpanded(true)
        }}
        onMouseLeave={() => {
          setPaused(false)
          if (!forcedExpanded) setIsExpanded(false)
        }}
        style={{
          display: "flex",
          flexDirection: side === "top" ? "column" : "column-reverse",
          gap: gathered ? 4 : 8,
          width: 340,
          pointerEvents: "auto",
        }}
      >
        {(effectiveExpanded || records.length > 1) ? (
          <div
            style={{
              display: "flex",
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 8,
            }}
          >
            {title !== undefined ? (
              typeof title === "string" || typeof title === "number" ? (
                <text style={{ color: surface.textColor, fontSize: 12, fontWeight: "700" }}>
                  {String(title)}
                </text>
              ) : (
                title
              )
            ) : (
              <div />
            )}
            <div style={{ display: "flex", flexDirection: "row", gap: 6 }}>
              {effectiveExpanded && !forcedExpanded ? (
                <GlassButton size="sm" onClick={() => setIsExpanded(false)}>
                  {labels?.less ?? "Show less"}
                </GlassButton>
              ) : null}
              <GlassButton size="sm" onClick={() => store.clear()}>
                {labels?.clear ?? "Clear"}
              </GlassButton>
            </div>
          </div>
        ) : null}

        {visible.map((record, index) => {
          const itemMeta: GlassToastItemMeta = {
            index,
            expanded: effectiveExpanded,
            dismiss: () => store.dismiss(record.id, "user"),
          }
          return (
            <ToastItemContext.Provider
              key={record.id}
              value={{ record, toaster: store }}
            >
              {children ? (
                children(record, itemMeta)
              ) : (
                <GlassToast
                  tint={tint}
                  blur={blur}
                  optics={optics}
                  cohesion={0}
                />
              )}
            </ToastItemContext.Provider>
          )
        })}
      </div>
    </anchored>
  )
}

export interface GlassToastProps {
  icon?: ReactNode | null
  tint?: number
  blur?: number
  optics?: GlassProps["optics"]
  cohesion?: number
  cohesionGroup?: string
  style?: StyleDesc
  children?: ReactNode
}

export function GlassToast({
  icon,
  tint,
  blur,
  optics,
  cohesion,
  cohesionGroup,
  style,
  children,
}: GlassToastProps): ReactElement | null {
  const { surface, reducedMotion } = useGlassTheme()
  const ctx = useContext(ToastItemContext)
  if (!ctx) return null
  const { record, toaster } = ctx
  const badge = toastTypeBadge(record.type)
  const role = record.type === "error" || record.priority === "assertive" ? "alert" : "status"

  return (
    <GlassLayer
      defaults={GLASS_OPTICS_PRESETS.toast}
      variant="card"
      material="tinted"
      bendMode="radial"
      tintAlpha={tint}
      blur={blur}
      optics={optics}
      cohesion={cohesion}
      cohesionGroup={cohesionGroup}
      morphFrom={
        reducedMotion
          ? undefined
          : {
              mode: "morph",
              scaleX: 0.88,
              scaleY: 0.84,
              offsetY: -18,
              radius: GLASS_RADII.toast,
              anchor: "center",
            }
      }
      role={role}
      style={{
        display: "flex",
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        padding: 14,
        borderRadius: GLASS_RADII.toast,
        color: surface.textColor,
        ...style,
      }}
    >
      {icon !== null ? (
        icon !== undefined ? (
          icon
        ) : (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              width: 24,
              height: 24,
              borderRadius: GLASS_RADII.pill,
              backgroundColor: badge.color,
              flexShrink: 0,
            }}
          >
            <text style={{ color: "#ffffff", fontSize: 12, fontWeight: "700" }}>
              {badge.glyph}
            </text>
          </div>
        )
      ) : null}

      {children ?? (
        <>
          <div style={{ display: "flex", flexDirection: "column", gap: 2, flexGrow: 1 }}>
            {record.title !== undefined ? <GlassToastTitle /> : null}
            {record.description !== undefined ? <GlassToastDescription /> : null}
          </div>
          <div style={{ display: "flex", flexDirection: "row", alignItems: "center", gap: 6 }}>
            {record.cancel ? (
              <GlassToastClose action={record.cancel.onCancel}>
                {record.cancel.label as ReactNode}
              </GlassToastClose>
            ) : record.dismissible ? (
              <GlassButton
                size="sm"
                aria-label="Dismiss"
                onClick={() => toaster.dismiss(record.id, "user")}
                style={{ width: 28, height: 28, paddingLeft: 0, paddingRight: 0 }}
              >
                ✕
              </GlassButton>
            ) : null}
            {record.action ? (
              <GlassToastAction
                onAction={record.action.onAction}
                dismiss={record.action.dismiss}
              >
                {record.action.label as ReactNode}
              </GlassToastAction>
            ) : null}
          </div>
        </>
      )}
    </GlassLayer>
  )
}

export function GlassToastTitle({
  children,
  style,
}: {
  children?: ReactNode
  style?: StyleDesc
}): ReactElement | null {
  const ctx = useContext(ToastItemContext)
  const { surface } = useGlassTheme()
  const content = (children ?? ctx?.record.title) as ReactNode
  if (content === undefined || content === null) return null
  if (typeof content === "string" || typeof content === "number") {
    return (
      <text style={{ color: surface.textColor, fontSize: 14, fontWeight: "600", ...style }}>
        {String(content)}
      </text>
    )
  }
  return <div style={style}>{content}</div>
}

export function GlassToastDescription({
  children,
  style,
}: {
  children?: ReactNode
  style?: StyleDesc
}): ReactElement | null {
  const ctx = useContext(ToastItemContext)
  const { surface } = useGlassTheme()
  const content = (children ?? ctx?.record.description) as ReactNode
  if (content === undefined || content === null) return null
  if (typeof content === "string" || typeof content === "number") {
    return (
      <text style={{ color: surface.mutedTextColor, fontSize: 12, ...style }}>
        {String(content)}
      </text>
    )
  }
  return <div style={style}>{content}</div>
}

export function GlassToastAction({
  onAction,
  dismiss,
  children,
  style,
}: {
  onAction?: (event: unknown, details: { dismiss: () => void }) => unknown
  dismiss?: boolean
  children?: ReactNode
  style?: StyleDesc
}): ReactElement | null {
  const ctx = useContext(ToastItemContext)
  const [pending, setPending] = useState(false)
  if (!ctx) return null
  const { record, toaster } = ctx
  const handler = onAction ?? record.action?.onAction
  const shouldDismiss = dismiss ?? record.action?.dismiss ?? true

  return (
    <GlassButton
      size="sm"
      variant="prominent"
      loading={pending}
      style={style}
      onClick={(event) => {
        const details = { dismiss: () => toaster.dismiss(record.id, "action") }
        if (!handler) {
          if (shouldDismiss) details.dismiss()
          return
        }
        const res = handler(event, details)
        if (res && typeof (res as Promise<unknown>).then === "function") {
          setPending(true)
          void (res as Promise<unknown>).then(
            () => {
              setPending(false)
              if (shouldDismiss) details.dismiss()
            },
            () => setPending(false)
          )
          return
        }
        if (shouldDismiss) details.dismiss()
      }}
    >
      {children ?? (record.action?.label as ReactNode)}
    </GlassButton>
  )
}

export function GlassToastClose({
  action,
  children = "Close",
  style,
}: {
  action?: () => unknown
  children?: ReactNode
  style?: StyleDesc
}): ReactElement | null {
  const ctx = useContext(ToastItemContext)
  const [pending, setPending] = useState(false)
  if (!ctx) return null
  const { record, toaster } = ctx

  return (
    <GlassButton
      size="sm"
      loading={pending}
      style={style}
      onClick={() => {
        if (!action) {
          toaster.dismiss(record.id, "user")
          return
        }
        const res = action()
        if (res && typeof (res as Promise<unknown>).then === "function") {
          setPending(true)
          void (res as Promise<unknown>).then(
            () => {
              setPending(false)
              toaster.dismiss(record.id, "user")
            },
            () => setPending(false)
          )
          return
        }
        toaster.dismiss(record.id, "user")
      }}
    >
      {children}
    </GlassButton>
  )
}
