import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react"
import type { ReactElement, ReactNode } from "react"
import { createToaster, gatherPage, toast } from "@gpuix/native/glass"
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
import { useWindowSize } from "../../hooks/use-window-size.js"
import { GlassButton } from "./glass-button.js"
import { GlassLayer } from "./glass-layer.js"
import { motion } from "../index.js"
import type { EventPayload } from "@gpuix/native"
import { GLASS_OPTICS_PRESETS, GLASS_RADII, glassDurationMs, useGlassTempo, useGlassTheme } from "./tokens.js"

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
  side: "top" | "bottom"
  index: number
  expanded: boolean
  leaving: boolean
  exitDir: number
  onSwipeDismiss: (dir: number) => void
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
  const { surface, reducedMotion } = useGlassTheme()
  const resolvedTempo = useGlassTempo()
  const windowSize = useWindowSize()
  const [records, setRecords] = useState<ToastRecord[]>(() => store.getToasts())
  const [isExpanded, setIsExpanded] = useState(forcedExpanded)
  const [leavingList, setLeavingList] = useState<
    Array<{ record: ToastRecord; dir: number }>
  >([])
  const seenIdsRef = useRef<Set<string>>(new Set(records.map((r) => r.id)))
  const prevActiveRef = useRef<Map<string, ToastRecord>>(new Map(records.map((r) => [r.id, r])))
  const swipeDirsRef = useRef<Record<string, number>>({})
  const exitTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map())
  const exitMs = reducedMotion ? 0 : glassDurationMs(140, 95, resolvedTempo)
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
    const nextIds = new Set(records.map((r) => r.id))
    let hasNew = false
    for (const r of records) {
      if (!seenIdsRef.current.has(r.id)) {
        hasNew = true
        break
      }
    }
    seenIdsRef.current = nextIds
    if (hasNew && gather && !reducedMotion) {
      const vw = Math.max(320, windowSize.width || 1000)
      const vh = Math.max(240, windowSize.height || 720)
      const x = align === "start" ? offset + 170 : align === "center" ? vw * 0.5 : vw - offset - 170
      const y = side === "top" ? offset + 32 : vh - offset - 32
      gatherPage({ at: { x, y }, reducedMotion })
    }
  }, [align, gather, offset, records, reducedMotion, side, windowSize.height, windowSize.width])

  // Track dismissed records briefly so exits fade smoothly over 140ms.
  useEffect(() => {
    const activeById = new Map(records.map((r) => [r.id, r]))
    const prevById = prevActiveRef.current
    const newlyLeft: Array<{ record: ToastRecord; dir: number }> = []
    for (const [id, rec] of prevById.entries()) {
      if (!activeById.has(id)) {
        const dir = swipeDirsRef.current[id] ?? 0
        delete swipeDirsRef.current[id]
        newlyLeft.push({ record: rec, dir })
      }
    }
    prevActiveRef.current = activeById

    if (exitMs <= 0) {
      for (const t of exitTimersRef.current.values()) clearTimeout(t)
      exitTimersRef.current.clear()
      setLeavingList((prev) => (prev.length === 0 ? prev : []))
      return
    }

    setLeavingList((prev) => {
      const kept = prev.filter((item) => !activeById.has(item.record.id))
      for (const activeId of activeById.keys()) {
        const timer = exitTimersRef.current.get(activeId)
        if (timer) {
          clearTimeout(timer)
          exitTimersRef.current.delete(activeId)
        }
      }
      if (newlyLeft.length === 0 && kept.length === prev.length) return prev
      const existingLeftIds = new Set(kept.map((item) => item.record.id))
      const merged = [...kept]
      for (const item of newlyLeft) {
        if (!existingLeftIds.has(item.record.id)) {
          merged.push(item)
          const timer = setTimeout(() => {
            exitTimersRef.current.delete(item.record.id)
            setLeavingList((cur) => cur.filter((x) => x.record.id !== item.record.id))
          }, exitMs)
          exitTimersRef.current.set(item.record.id, timer)
        }
      }
      return merged
    })
  }, [exitMs, records])

  useEffect(
    () => () => {
      for (const timer of exitTimersRef.current.values()) clearTimeout(timer)
      exitTimersRef.current.clear()
    },
    []
  )

  useEffect(() => {
    if (records.length === 0) {
      // The store drops every pause once it is empty.
      pausedRef.current = false
      if (!forcedExpanded) setIsExpanded(false)
    }
  }, [forcedExpanded, records.length])

  const effectiveExpanded = forcedExpanded || isExpanded
  const visible = effectiveExpanded ? records : records.slice(0, maxVisible)
  const visibleIds = new Set(visible.map((r) => r.id))
  const activeLeaving = leavingList.filter((item) => !visibleIds.has(item.record.id))
  if (visible.length === 0 && activeLeaving.length === 0) return null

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
          gap: gathered && visible.length > 1 ? 0 : gathered ? 4 : 8,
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
              marginBottom: side === "top" && gathered && visible.length > 1 ? 6 : 0,
              marginTop: side === "bottom" && gathered && visible.length > 1 ? 6 : 0,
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
              value={{
                record,
                toaster: store,
                side,
                index,
                expanded: effectiveExpanded,
                leaving: false,
                exitDir: 0,
                onSwipeDismiss: (dir: number) => {
                  swipeDirsRef.current[record.id] = dir
                  store.dismiss(record.id, "swipe")
                },
              }}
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
        {activeLeaving.map(({ record, dir }) => (
          <ToastItemContext.Provider
            key={`leaving-${record.id}`}
            value={{
              record,
              toaster: store,
              side,
              index: 0,
              expanded: true,
              leaving: true,
              exitDir: dir,
              onSwipeDismiss: () => {},
            }}
          >
            {children ? (
              children(record, {
                index: 0,
                expanded: true,
                dismiss: () => {},
              })
            ) : (
              <GlassToast tint={tint} blur={blur} optics={optics} cohesion={0} />
            )}
          </ToastItemContext.Provider>
        ))}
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
  const resolvedTempo = useGlassTempo()
  const ctx = useContext(ToastItemContext)
  const [dragX, setDragX] = useState(0)
  const [dragging, setDragging] = useState(false)
  const swipeStartRef = useRef<number | null>(null)
  if (!ctx) return null
  const { record, toaster, side, index, expanded, leaving, exitDir, onSwipeDismiss } = ctx
  const badge = toastTypeBadge(record.type)
  const role = record.type === "error" || record.priority === "assertive" ? "alert" : "status"
  const stacked = !expanded && !leaving && index > 0
  const stackOpacity = stacked ? Math.max(0.72, 1 - index * 0.12) : 1
  const stackInset = stacked ? Math.min(18, index * 6) : 0
  const overlapPx = stacked ? -12 : 0
  const exitSec = reducedMotion ? 0 : glassDurationMs(140, 95, resolvedTempo) / 1000

  const handleMouseDown = (event: EventPayload) => {
    if (leaving || !record.dismissible || event.button !== 0 || typeof event.x !== "number") return
    swipeStartRef.current = event.x
    setDragging(true)
  }

  const handleMouseMove = (event: EventPayload) => {
    if (swipeStartRef.current === null || typeof event.x !== "number") return
    setDragX(event.x - swipeStartRef.current)
  }

  const finishSwipe = (endX?: number) => {
    if (swipeStartRef.current === null) return
    const dx = typeof endX === "number" ? endX - swipeStartRef.current : dragX
    swipeStartRef.current = null
    setDragging(false)
    if (Math.abs(dx) >= 64 && record.dismissible) {
      setDragX(0)
      onSwipeDismiss(dx >= 0 ? 1 : -1)
    } else {
      setDragX(0)
    }
  }

  return (
    <motion.div
      initial={false}
      animate={{
        opacity: leaving ? 0 : stackOpacity,
        left: leaving ? exitDir * 48 : dragX,
      }}
      transition={{
        duration: dragging ? 0 : leaving ? exitSec : reducedMotion ? 0 : 0.18,
        ease: "easeOut",
      }}
      style={{
        position: "relative",
        marginTop: side === "top" ? overlapPx : 0,
        marginBottom: side === "bottom" ? overlapPx : 0,
        marginLeft: stackInset,
        marginRight: stackInset,
        pointerEvents: leaving ? "none" : undefined,
      }}
    >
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
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={(e) => finishSwipe(typeof e.x === "number" ? e.x : undefined)}
        onMouseLeave={(e) => finishSwipe(typeof e.x === "number" ? e.x : undefined)}
        morphFrom={
          reducedMotion
            ? undefined
            : {
                mode: "morph",
                scaleX: 0.88,
                scaleY: 0.84,
                offsetY: side === "bottom" ? 18 : -18,
                radius: GLASS_RADII.toast,
                anchor: "center",
              }
        }
        role={leaving ? undefined : role}
        aria-hidden={leaving || undefined}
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
    </motion.div>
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
