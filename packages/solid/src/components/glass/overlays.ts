/**
 * Window-level Liquid Glass overlays for `@gpuix/solid`:
 * GlassToaster / GlassToast and GlassSweepHost / sweepPage.
 */

import {
  createComponent,
  createContext,
  createEffect,
  createMemo,
  createSignal,
  onCleanup,
  useContext,
  type JSX,
} from "solid-js"
import {
  GATHER,
  SWEEP,
  cancelGlassGather,
  cancelGlassSweep,
  createToaster,
  gatherPage,
  getGlassGatherState,
  getGlassSweepState,
  glassDurationMs,
  leanPage,
  registerGlassGatherHost,
  registerGlassSweepHost,
  releaseGlassGather,
  setGlassSweepPull,
  subscribeGlassGather,
  subscribeGlassSweep,
  sweepFrom,
  sweepPage,
  toast,
} from "@gpuix/native/glass"
import type {
  GlassGatherOptions,
  GlassGatherState,
  GlassLeanOptions,
  GlassSweepControlBounds,
  GlassSweepFrom,
  GlassSweepOptions,
  GlassSweepState,
  GlassSweepStyle,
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
import type { EventPayload } from "@gpuix/native"
import type { GlassProps, StyleDesc } from "@gpuix/native/host"
import { createWindowSize } from "../../primitives.js"
import { jsx } from "../../jsx-runtime.js"
import { motion } from "../motion.js"
import {
  renderFor,
  SolidShow,
  GLASS_OPTICS_PRESETS,
  GLASS_RADII,
  GlassButton,
  GlassLayer,
  textOr,
  useGlassTempo,
  useGlassTheme,
} from "./core.js"

export {
  SWEEP,
  cancelGlassSweep,
  createToaster,
  setGlassSweepPull,
  sweepFrom,
  sweepPage,
  toast,
}
export type {
  GlassSweepControlBounds,
  GlassSweepFrom,
  GlassSweepOptions,
  GlassSweepState,
  GlassSweepStyle,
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

// ── GlassToaster & GlassToast ────────────────────────────────────────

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
  title?: JSX.Element
  labels?: { less?: string; clear?: string }
  offset?: number
  "aria-label"?: string
  tint?: number
  blur?: number
  optics?: GlassProps["optics"]
  children?: (record: ToastRecord, item: GlassToastItemMeta) => JSX.Element
}

const ToastItemContext = createContext<{
  id: string
  record: () => ToastRecord | undefined
  toaster: () => Toaster
  side: () => "top" | "bottom"
  index: () => number
  expanded: () => boolean
  leaving: () => boolean
  exitDir: () => number
  onSwipeDismiss: (dir: number) => void
}>()

function badgeFor(type: ToastType): { glyph: string; color: string } {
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

export function GlassToaster(props: GlassToasterProps): JSX.Element {
  const store = () => props.toaster ?? toast
  const theme = useGlassTheme()
  const resolvedTempo = useGlassTempo()
  const windowSize = createWindowSize()
  const [records, setRecords] = createSignal<ToastRecord[]>(store().getToasts())
  const [expanded, setExpanded] = createSignal(Boolean(props.expanded))
  const [leavingList, setLeavingList] = createSignal<
    Array<{ record: ToastRecord; dir: number }>
  >([])
  let seenIds = new Set<string>(store().getToasts().map((r) => r.id))
  let prevActiveMap = new Map<string, ToastRecord>(store().getToasts().map((r) => [r.id, r]))
  const swipeDirs: Record<string, number> = {}
  const exitTimers = new Map<string, ReturnType<typeof setTimeout>>()
  const exitMs = () => (theme.reducedMotion ? 0 : glassDurationMs(140, 95, resolvedTempo()))

  onCleanup(() => {
    for (const timer of exitTimers.values()) clearTimeout(timer)
    exitTimers.clear()
  })

  // This toaster's own hover pause; it releases only that, never another toaster's.
  let pausedHere = false
  const setPaused = (paused: boolean) => {
    if (pausedHere === paused) return
    pausedHere = paused
    if (paused) store().pauseTimers()
    else store().resumeTimers()
  }

  createEffect(() => {
    const s = store()
    s.setMaxVisible(props.maxVisible ?? 3)
    const initial = s.getToasts()
    seenIds = new Set(initial.map((r) => r.id))
    prevActiveMap = new Map(initial.map((r) => [r.id, r]))
    setRecords(initial)
    const unsub = s.subscribe((next) => {
      const nextIds = new Set(next.map((r) => r.id))
      const nextMap = new Map(next.map((r) => [r.id, r]))
      let hasNew = false
      for (const r of next) {
        if (!seenIds.has(r.id)) {
          hasNew = true
          break
        }
      }
      const newlyLeft: Array<{ record: ToastRecord; dir: number }> = []
      for (const [id, rec] of prevActiveMap.entries()) {
        if (!nextMap.has(id)) {
          const dir = swipeDirs[id] ?? 0
          delete swipeDirs[id]
          newlyLeft.push({ record: rec, dir })
        }
      }
      seenIds = nextIds
      prevActiveMap = nextMap
      setRecords(next)

      const ms = exitMs()
      if (ms <= 0) {
        for (const timer of exitTimers.values()) clearTimeout(timer)
        exitTimers.clear()
        setLeavingList([])
      } else {
        setLeavingList((prev) => {
          const kept = prev.filter((item) => !nextMap.has(item.record.id))
          for (const activeId of nextMap.keys()) {
            const t = exitTimers.get(activeId)
            if (t) {
              clearTimeout(t)
              exitTimers.delete(activeId)
            }
          }
          if (newlyLeft.length === 0 && kept.length === prev.length) return prev
          const existing = new Set(kept.map((item) => item.record.id))
          const merged = [...kept]
          for (const item of newlyLeft) {
            if (!existing.has(item.record.id)) {
              merged.push(item)
              const timer = setTimeout(() => {
                exitTimers.delete(item.record.id)
                setLeavingList((cur) => cur.filter((x) => x.record.id !== item.record.id))
              }, ms)
              exitTimers.set(item.record.id, timer)
            }
          }
          return merged
        })
      }

      if (hasNew && (props.gather ?? true) && !theme.reducedMotion) {
        const w = windowSize()
        const vw = Math.max(320, w.width || 1000)
        const vh = Math.max(240, w.height || 720)
        const offset = props.offset ?? 16
        const side = props.side ?? "top"
        const align = props.align ?? "end"
        const x = align === "start" ? offset + 170 : align === "center" ? vw * 0.5 : vw - offset - 170
        const y = side === "top" ? offset + 32 : vh - offset - 32
        gatherPage({ at: { x, y }, reducedMotion: theme.reducedMotion })
      }
    })
    onCleanup(() => {
      unsub()
      // An unmounted region never receives mouseLeave.
      if (pausedHere) s.resumeTimers()
      pausedHere = false
    })
  })

  createEffect(() => {
    if (records().length === 0) {
      // The store drops every pause once it is empty.
      pausedHere = false
      if (!props.expanded) setExpanded(false)
    }
  })

  const effectiveExpanded = () => Boolean(props.expanded) || expanded()
  const gathered = () => (props.gather ?? true) && !effectiveExpanded()
  const visible = createMemo(() =>
    effectiveExpanded() ? records() : records().slice(0, props.maxVisible ?? 3)
  )
  const visibleIds = createMemo(() => visible().map((r) => r.id))
  const recordById = createMemo(() => new Map(records().map((r) => [r.id, r])))
  const activeLeaving = createMemo(() => {
    const ids = new Set(visibleIds())
    return leavingList().filter((item) => !ids.has(item.record.id))
  })
  const leavingIds = createMemo(() => activeLeaving().map((x) => x.record.id))
  const leavingById = createMemo(() => new Map(activeLeaving().map((x) => [x.record.id, x])))

  return createComponent(SolidShow, {
    get when() { return visibleIds().length > 0 || leavingIds().length > 0 },
    get children() {
      return jsx("anchored", {
        fill: "window",
        deferred: true,
        priority: 5,
        occlude: false,
        get style(): StyleDesc {
          const s = props.side ?? "top"
          const a = props.align ?? "end"
          return {
            display: "flex",
            flexDirection: "column",
            justifyContent: s === "top" ? "flex-start" : "flex-end",
            alignItems: a === "start" ? "flex-start" : a === "center" ? "center" : "flex-end",
            padding: props.offset ?? 16,
            backgroundColor: "transparent",
            pointerEvents: "none",
          }
        },
        get children() {
          return jsx("div", {
            role: "region",
            get "aria-label"() { return props["aria-label"] ?? "Notifications" },
            onMouseEnter() {
              setPaused(true)
              if (records().length > 1) setExpanded(true)
            },
            onMouseLeave() {
              setPaused(false)
              if (!props.expanded) setExpanded(false)
            },
            get style(): StyleDesc {
              return {
                display: "flex",
                flexDirection: (props.side ?? "top") === "top" ? "column" : "column-reverse",
                gap: gathered() && visibleIds().length > 1 ? 0 : gathered() ? 4 : 8,
                width: 340,
                pointerEvents: "auto",
              }
            },
            get children() {
              return [
                createComponent(SolidShow, {
                  get when() { return effectiveExpanded() || records().length > 1 },
                  get children() {
                    return jsx("div", {
                      get style(): StyleDesc {
                        const s = props.side ?? "top"
                        const stackPad = gathered() && visibleIds().length > 1
                        return {
                          display: "flex",
                          flexDirection: "row",
                          alignItems: "center",
                          justifyContent: "space-between",
                          gap: 8,
                          marginBottom: s === "top" && stackPad ? 6 : 0,
                          marginTop: s === "bottom" && stackPad ? 6 : 0,
                        }
                      },
                      get children() {
                        return [
                          props.title !== undefined
                            ? textOr(props.title, () => ({
                                color: theme.surface.textColor,
                                fontSize: 12,
                                fontWeight: "700",
                              }))
                            : jsx("div", {}),
                          jsx("div", {
                            style: { display: "flex", flexDirection: "row", gap: 6 },
                            get children() {
                              const btns: JSX.Element[] = []
                              if (effectiveExpanded() && !props.expanded) {
                                btns.push(
                                  createComponent(GlassButton, {
                                    size: "sm",
                                    onClick: () => setExpanded(false),
                                    get children() { return (props.labels?.less ?? "Show less") as unknown as JSX.Element },
                                  })
                                )
                              }
                              btns.push(
                                createComponent(GlassButton, {
                                  size: "sm",
                                  onClick: () => store().clear(),
                                  get children() { return (props.labels?.clear ?? "Clear") as unknown as JSX.Element },
                                })
                              )
                              return btns as unknown as JSX.Element
                            },
                          }),
                        ] as unknown as JSX.Element
                      },
                    })
                  },
                }),
                renderFor({
                  get each() { return visibleIds() },
                  children: (id, idx) => {
                    const rec = () => recordById().get(id)
                    return createComponent(ToastItemContext.Provider, {
                      value: {
                        id,
                        record: rec,
                        toaster: store,
                        side: () => props.side ?? "top",
                        index: idx,
                        expanded: effectiveExpanded,
                        leaving: () => false,
                        exitDir: () => 0,
                        onSwipeDismiss(dir: number) {
                          swipeDirs[id] = dir
                          store().dismiss(id, "swipe")
                        },
                      },
                      get children() {
                        if (props.children) {
                          return (() => {
                            const r = rec()
                            if (!r) return null
                            return props.children!(r, {
                              index: idx(),
                              expanded: effectiveExpanded(),
                              dismiss: () => store().dismiss(id, "user"),
                            })
                          }) as unknown as JSX.Element
                        }
                        return createComponent(GlassToast, {
                          get tint() { return props.tint },
                          get blur() { return props.blur },
                          get optics() { return props.optics },
                          cohesion: 0,
                        })
                      },
                    })
                  },
                }),
                renderFor({
                  get each() { return leavingIds() },
                  children: (id) => {
                    const entry = () => leavingById().get(id)
                    const rec = () => entry()?.record
                    return createComponent(ToastItemContext.Provider, {
                      value: {
                        id,
                        record: rec,
                        toaster: store,
                        side: () => props.side ?? "top",
                        index: () => 0,
                        expanded: () => true,
                        leaving: () => true,
                        exitDir: () => entry()?.dir ?? 0,
                        onSwipeDismiss: () => {},
                      },
                      get children() {
                        if (props.children) {
                          return (() => {
                            const r = rec()
                            if (!r) return null
                            return props.children!(r, {
                              index: 0,
                              expanded: true,
                              dismiss: () => {},
                            })
                          }) as unknown as JSX.Element
                        }
                        return createComponent(GlassToast, {
                          get tint() { return props.tint },
                          get blur() { return props.blur },
                          get optics() { return props.optics },
                          cohesion: 0,
                        })
                      },
                    })
                  },
                }),
              ] as unknown as JSX.Element
            },
          })
        },
      })
    },
  })
}

export interface GlassToastProps {
  icon?: JSX.Element | null
  tint?: number
  blur?: number
  optics?: GlassProps["optics"]
  cohesion?: number
  cohesionGroup?: string
  style?: StyleDesc
  children?: JSX.Element
}

export function GlassToast(props: GlassToastProps): JSX.Element {
  const ctx = useContext(ToastItemContext)
  const theme = useGlassTheme()
  const resolvedTempo = useGlassTempo()
  if (!ctx) return jsx("div", {})
  const rec = ctx.record
  const toaster = ctx.toaster
  const [dragX, setDragX] = createSignal(0)
  const [dragging, setDragging] = createSignal(false)
  let swipeStartX: number | null = null
  const badge = () => badgeFor(rec()?.type ?? "default")
  const stacked = () => !ctx.expanded() && !ctx.leaving() && ctx.index() > 0
  const stackOpacity = () => (stacked() ? Math.max(0.72, 1 - ctx.index() * 0.12) : 1)
  const stackInset = () => (stacked() ? Math.min(18, ctx.index() * 6) : 0)
  const overlapPx = () => (stacked() ? -12 : 0)
  const exitSec = () => (theme.reducedMotion ? 0 : glassDurationMs(140, 95, resolvedTempo()) / 1000)

  const handleMouseDown = (event: EventPayload) => {
    const r = rec()
    if (ctx.leaving() || !r?.dismissible || event.button !== 0 || typeof event.x !== "number") return
    swipeStartX = event.x
    setDragging(true)
  }

  const handleMouseMove = (event: EventPayload) => {
    if (swipeStartX === null || typeof event.x !== "number") return
    setDragX(event.x - swipeStartX)
  }

  const finishSwipe = (endX?: number) => {
    if (swipeStartX === null) return
    const dx = typeof endX === "number" ? endX - swipeStartX : dragX()
    swipeStartX = null
    setDragging(false)
    setDragX(0)
    if (Math.abs(dx) >= 64 && rec()?.dismissible) {
      ctx.onSwipeDismiss(dx >= 0 ? 1 : -1)
    }
  }

  const iconSlot = () => {
    if (props.icon === null) return null
    if (props.icon !== undefined) return props.icon
    return jsx("div", {
      get style(): StyleDesc {
        return {
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          width: 24,
          height: 24,
          borderRadius: GLASS_RADII.pill,
          backgroundColor: badge().color,
          flexShrink: 0,
        }
      },
      children: jsx("text", {
        style: { color: "#ffffff", fontSize: 12, fontWeight: "700" },
        get children() { return badge().glyph },
      }),
    })
  }

  const cancelShow = createComponent(SolidShow, {
    get when() { return Boolean(rec()?.cancel) },
    get children() {
      return createComponent(GlassToastClose, {
        action: () => rec()?.cancel?.onCancel?.(),
        get children() { return rec()?.cancel?.label as JSX.Element },
      })
    },
  })

  const dismissShow = createComponent(SolidShow, {
    get when() { return Boolean(!rec()?.cancel && rec()?.dismissible) },
    get children() {
      return createComponent(GlassButton, {
        size: "sm",
        "aria-label": "Dismiss",
        onClick: () => toaster().dismiss(ctx.id, "user"),
        style: { width: 28, height: 28, paddingLeft: 0, paddingRight: 0 },
        children: "✕" as unknown as JSX.Element,
      })
    },
  })

  const actionShow = createComponent(SolidShow, {
    get when() { return Boolean(rec()?.action) },
    get children() {
      return createComponent(GlassToastAction, {})
    },
  })

  const bodyNodes =
    props.children !== undefined
      ? [props.children]
      : [
          jsx("div", {
            style: { display: "flex", flexDirection: "column", gap: 2, flexGrow: 1 },
            children: [
              createComponent(GlassToastTitle, {}),
              createComponent(GlassToastDescription, {}),
            ] as unknown as JSX.Element,
          }),
          jsx("div", {
            style: { display: "flex", flexDirection: "row", alignItems: "center", gap: 6 },
            children: [cancelShow, dismissShow, actionShow] as unknown as JSX.Element,
          }),
        ]

  return createComponent(motion.div, {
    initial: false,
    get animate() {
      return {
        opacity: ctx.leaving() ? 0 : stackOpacity(),
        left: ctx.leaving() ? ctx.exitDir() * 48 : dragX(),
      }
    },
    get transition() {
      return {
        duration: dragging() ? 0 : ctx.leaving() ? exitSec() : theme.reducedMotion ? 0 : 0.18,
        ease: "easeOut" as const,
      }
    },
    get style(): StyleDesc {
      const s = ctx.side()
      const inset = stackInset()
      const ov = overlapPx()
      return {
        position: "relative",
        marginTop: s === "top" ? ov : 0,
        marginBottom: s === "bottom" ? ov : 0,
        marginLeft: inset,
        marginRight: inset,
        pointerEvents: ctx.leaving() ? "none" : undefined,
      }
    },
    get children() {
      return createComponent(GlassLayer, {
        defaults: GLASS_OPTICS_PRESETS.toast,
        variant: "card",
        material: "tinted",
        bendMode: "radial",
        get tintAlpha() { return props.tint },
        get blur() { return props.blur },
        get optics() { return props.optics },
        get cohesion() { return props.cohesion },
        get cohesionGroup() { return props.cohesionGroup },
        onMouseDown: handleMouseDown,
        onMouseMove: handleMouseMove,
        onMouseUp: (e: EventPayload) => finishSwipe(typeof e.x === "number" ? e.x : undefined),
        onMouseLeave: (e: EventPayload) => finishSwipe(typeof e.x === "number" ? e.x : undefined),
        get morphFrom() {
          return theme.reducedMotion
            ? undefined
            : {
                mode: "morph" as const,
                scaleX: 0.88,
                scaleY: 0.84,
                offsetY: ctx.side() === "bottom" ? 18 : -18,
                radius: GLASS_RADII.toast,
                anchor: "center" as const,
              }
        },
        get role() {
          if (ctx.leaving()) return undefined
          const r = rec()
          return r && (r.type === "error" || r.priority === "assertive") ? "alert" : "status"
        },
        get "aria-hidden"() { return ctx.leaving() || undefined },
        get style(): StyleDesc {
          return {
            display: "flex",
            flexDirection: "row",
            alignItems: "center",
            gap: 12,
            padding: 14,
            borderRadius: GLASS_RADII.toast,
            color: theme.surface.textColor,
            ...props.style,
          }
        },
        children: [iconSlot, ...bodyNodes] as unknown as JSX.Element,
      })
    },
  })
}

export function GlassToastTitle(props: { children?: JSX.Element; style?: StyleDesc }): JSX.Element {
  const ctx = useContext(ToastItemContext)
  const theme = useGlassTheme()
  const content = () => (props.children !== undefined ? props.children : ctx?.record()?.title) as JSX.Element
  return (() => {
    const value = content()
    if (value === undefined || value === null) return null
    return textOr(value, () => ({
      color: theme.surface.textColor,
      fontSize: 14,
      fontWeight: "600",
      ...props.style,
    }))
  }) as unknown as JSX.Element
}

export function GlassToastDescription(props: { children?: JSX.Element; style?: StyleDesc }): JSX.Element {
  const ctx = useContext(ToastItemContext)
  const theme = useGlassTheme()
  const content = () =>
    (props.children !== undefined ? props.children : ctx?.record()?.description) as JSX.Element
  return (() => {
    const value = content()
    if (value === undefined || value === null) return null
    return textOr(value, () => ({
      color: theme.surface.mutedTextColor,
      fontSize: 12,
      ...props.style,
    }))
  }) as unknown as JSX.Element
}

export function GlassToastAction(props: {
  onAction?: (event: unknown, details: { dismiss: () => void }) => unknown
  dismiss?: boolean
  children?: JSX.Element
  style?: StyleDesc
}): JSX.Element {
  const ctx = useContext(ToastItemContext)
  if (!ctx) return jsx("div", {})
  const { id, record, toaster } = ctx
  const [pending, setPending] = createSignal(false)
  let alive = true
  onCleanup(() => {
    alive = false
  })

  return createComponent(GlassButton, {
    size: "sm",
    variant: "prominent",
    get loading() { return pending() },
    get style() { return props.style },
    onClick(event) {
      const rec = record()
      const store = toaster()
      const handler = props.onAction ?? rec?.action?.onAction
      const shouldDismiss = props.dismiss ?? rec?.action?.dismiss ?? true
      const details = { dismiss: () => store.dismiss(id, "action") }
      if (!handler) {
        if (shouldDismiss) details.dismiss()
        return
      }
      const res = handler(event, details)
      if (res && typeof (res as Promise<unknown>).then === "function") {
        setPending(true)
        void (res as Promise<unknown>).then(
          () => {
            if (alive) setPending(false)
            if (shouldDismiss) details.dismiss()
          },
          () => {
            if (alive) setPending(false)
          }
        )
        return
      }
      if (shouldDismiss) details.dismiss()
    },
    get children() { return (props.children ?? record()?.action?.label) as JSX.Element },
  })
}

export function GlassToastClose(props: {
  action?: () => unknown
  children?: JSX.Element
  style?: StyleDesc
}): JSX.Element {
  const ctx = useContext(ToastItemContext)
  if (!ctx) return jsx("div", {})
  const { id, toaster } = ctx
  const [pending, setPending] = createSignal(false)
  let alive = true
  onCleanup(() => {
    alive = false
  })

  return createComponent(GlassButton, {
    size: "sm",
    get loading() { return pending() },
    get style() { return props.style },
    onClick() {
      const store = toaster()
      if (!props.action) {
        store.dismiss(id, "user")
        return
      }
      const res = props.action()
      if (res && typeof (res as Promise<unknown>).then === "function") {
        setPending(true)
        void (res as Promise<unknown>).then(
          () => {
            if (alive) setPending(false)
            store.dismiss(id, "user")
          },
          () => {
            if (alive) setPending(false)
          }
        )
        return
      }
      store.dismiss(id, "user")
    },
    get children() { return (props.children ?? "Close") as JSX.Element },
  })
}

// ── GlassSweepHost ───────────────────────────────────────────────────

export function GlassSweepHost(): JSX.Element {
  const theme = useGlassTheme()
  const windowSize = createWindowSize()
  const [state, setState] = createSignal<GlassSweepState>(getGlassSweepState())

  onCleanup(registerGlassSweepHost())
  onCleanup(subscribeGlassSweep(setState))

  createEffect(() => {
    if (theme.reducedMotion && state().phase !== "idle") cancelGlassSweep()
  })

  return createComponent(SolidShow, {
    get when() {
      const s = state()
      return !theme.reducedMotion && (s.phase !== "idle" || s.pullProgress > 0)
    },
    get children() {
      return jsx("anchored", {
        fill: "window",
        deferred: true,
        priority: 6,
        occlude: false,
        style: { pointerEvents: "none", backgroundColor: "transparent" },
        get children() {
          return jsx("div", {
            style: { position: "relative", width: "100%", height: "100%", pointerEvents: "none" },
            get children() {
              return createComponent(SolidShow, {
                get when() { return state().phase === "sweep" },
                get fallback() {
                  return createComponent(SolidShow, {
                    get when() { return state().style === "wave" },
                    get fallback() {
                      return createComponent(GlassLayer, {
                        defaults: GLASS_OPTICS_PRESETS.sweep,
                        variant: "clear",
                        material: "clear",
                        bendMode: "radial",
                        get refract() { return Math.min(state().refract, 28) },
                        get blur() { return Math.min(state().blur, 6) },
                        get tintColor() { return state().colors[1] ?? "#0a6cff" },
                        get tintAlpha() {
                          const cur = state()
                          return cur.phase === "gather" ? 0.26 : Math.max(0.1, cur.pullProgress * 0.24)
                        },
                        get borderColor() { return state().colors[2] ?? "#5aa9ff" },
                        shadowFlush: true,
                        morphFrom: { mode: "morph", scaleX: 0.45, scaleY: 0.45, anchor: "center" },
                        get style(): StyleDesc {
                          const cur = state()
                          const w = windowSize()
                          const vw = Math.max(320, w.width || 1000)
                          const vh = Math.max(240, w.height || 720)
                          const pull = cur.pullProgress
                          let left = 0
                          let top = 0
                          let width = vw
                          let height = 72
                          let borderRadius = 36
                          if (cur.from === "center") {
                            const size = 84 + pull * 36
                            const cx = cur.at?.x ?? vw * 0.5
                            const cy = cur.at?.y ?? vh * 0.5
                            left = cx - size * 0.5
                            top = cy - size * 0.5
                            width = size
                            height = size
                            borderRadius = GLASS_RADII.pill
                          } else if (cur.from === "bottom") {
                            top = vh - 64
                          } else if (cur.from === "left") {
                            left = -16
                            width = 72
                            height = vh
                          } else if (cur.from === "right") {
                            left = vw - 56
                            width = 72
                            height = vh
                          } else {
                            top = -16
                          }
                          return {
                            position: "absolute",
                            left,
                            top,
                            width,
                            height,
                            borderRadius,
                            pointerEvents: "none",
                          }
                        },
                      })
                    },
                    get children() {
                      return createComponent(GlassLayer, {
                        variant: "clear",
                        material: "clear",
                        bendMode: "gather",
                        get tintColor() { return state().colors[1] ?? "#0a6cff" },
                        tintAlpha: 0,
                        shadowFlush: true,
                        get gather() {
                          const cur = state()
                          const w = windowSize()
                          const vw = Math.max(320, w.width || 1000)
                          const vh = Math.max(240, w.height || 720)
                          let originX = cur.at?.x ?? vw * 0.5
                          let originY = cur.at?.y ?? vh * 0.5
                          if (!cur.at) {
                            if (cur.from === "top") { originX = vw * 0.5; originY = 0 }
                            else if (cur.from === "bottom") { originX = vw * 0.5; originY = vh }
                            else if (cur.from === "left") { originX = 0; originY = vh * 0.5 }
                            else if (cur.from === "right") { originX = vw; originY = vh * 0.5 }
                          }
                          return {
                            kind: "lean" as const,
                            atX: originX,
                            atY: originY,
                            strength: cur.phase === "gather" ? 0.85 : Math.max(0.05, cur.pullProgress),
                          }
                        },
                        style: {
                          position: "absolute",
                          left: 0,
                          top: 0,
                          width: "100%",
                          height: "100%",
                          pointerEvents: "none",
                        },
                      })
                    },
                  })
                },
                get children() {
                  return createComponent(SolidShow, {
                    get when() { return state().style === "wave" },
                    get fallback() {
                      return createComponent(GlassLayer, {
                        defaults: GLASS_OPTICS_PRESETS.sweep,
                        variant: "clear",
                        material: "clear",
                        bendMode: "bezel",
                        bezelDepth: 56,
                        bezelZoom: 1,
                        refract: 36,
                        dispersion: 0.42,
                        blur: 0,
                        blurMix: 0,
                        frost: 0,
                        rim: 1.5,
                        get tintColor() { return state().colors[1] ?? "#0a6cff" },
                        tintAlpha: 0.1,
                        get borderColor() { return state().colors[2] ?? "#5aa9ff" },
                        shadowFlush: true,
                        get sweep() {
                          const cur = state()
                          return {
                            style: "orb" as const,
                            from: cur.from,
                            durationMs: cur.duration,
                            atX: cur.at?.x,
                            atY: cur.at?.y,
                            bandWidth: Math.min(cur.bandWidth, 160),
                          }
                        },
                        style: {
                          position: "absolute",
                          left: 0,
                          top: 0,
                          width: "100%",
                          height: "100%",
                          pointerEvents: "none",
                        },
                      })
                    },
                    get children() {
                      return createComponent(GlassLayer, {
                        defaults: GLASS_OPTICS_PRESETS.sweep,
                        variant: "clear",
                        material: "clear",
                        bendMode: "wave",
                        get refract() { return state().refract },
                        dispersion: 0.44,
                        blur: 0,
                        blurMix: 0,
                        frost: 0,
                        get tintColor() { return state().colors[1] ?? "#0a6cff" },
                        tintAlpha: 0.1,
                        get borderColor() { return state().colors[2] ?? "#5aa9ff" },
                        shadowFlush: true,
                        get sweep() {
                          const cur = state()
                          return {
                            style: "wave" as const,
                            from: cur.from,
                            durationMs: cur.duration,
                            atX: cur.at?.x,
                            atY: cur.at?.y,
                            bandWidth: Math.min(cur.bandWidth, 190),
                            colors: cur.colors,
                          }
                        },
                        style: {
                          position: "absolute",
                          left: 0,
                          top: 0,
                          width: "100%",
                          height: "100%",
                          pointerEvents: "none",
                        },
                      })
                    },
                  })
                },
              })
            },
          })
        },
      })
    },
  })
}

// ── GlassGatherHost ──────────────────────────────────────────────────

export {
  GATHER,
  cancelGlassGather,
  gatherPage,
  leanPage,
  releaseGlassGather,
}
export type { GlassGatherOptions, GlassGatherState, GlassLeanOptions }

let solidGatherRenderSeq = 0
const solidMountedGatherHostIds: number[] = []

export function GlassGatherHost(): JSX.Element {
  const theme = useGlassTheme()
  const hostId = ++solidGatherRenderSeq
  solidMountedGatherHostIds.push(hostId)
  const [isPrimary, setIsPrimary] = createSignal(solidMountedGatherHostIds[0] === hostId)
  const [state, setState] = createSignal<GlassGatherState>(getGlassGatherState())

  onCleanup(() => {
    const idx = solidMountedGatherHostIds.indexOf(hostId)
    if (idx !== -1) solidMountedGatherHostIds.splice(idx, 1)
  })
  onCleanup(registerGlassGatherHost())
  onCleanup(
    subscribeGlassGather((next) => {
      setState(next)
      setIsPrimary(solidMountedGatherHostIds[0] === hostId)
    })
  )

  createEffect(() => {
    if (theme.reducedMotion && state().phase !== "idle") cancelGlassGather()
  })

  return createComponent(SolidShow, {
    get when() {
      return !theme.reducedMotion && state().phase !== "idle" && isPrimary()
    },
    get children() {
      return jsx("anchored", {
        fill: "window",
        deferred: true,
        priority: 4,
        occlude: false,
        style: { pointerEvents: "none", backgroundColor: "transparent" },
        get children() {
          return jsx("div", {
            style: { position: "relative", width: "100%", height: "100%", pointerEvents: "none" },
            get children() {
              return createComponent(GlassLayer, {
                variant: "clear",
                material: "clear",
                bendMode: "gather",
                tintColor: "#5aa9ff",
                tintAlpha: 0,
                shadowFlush: true,
                get gather() {
                  const cur = state()
                  return {
                    kind: (cur.phase === "lean" || cur.phase === "releasing" ? "lean" : "ripple") as
                      | "lean"
                      | "ripple",
                    atX: cur.at?.x,
                    atY: cur.at?.y,
                    holdMs: cur.holdMs,
                    durationMs: cur.durationMs,
                    speed: cur.speed,
                    decay: cur.decay,
                    band: cur.band,
                    crest: cur.crest,
                    trough: cur.trough,
                    split: cur.split,
                    strength: cur.strength,
                    seq: cur.seq,
                  }
                },
                get style(): StyleDesc {
                  return {
                    position: "absolute",
                    left: 0,
                    top: 0,
                    width: "100%",
                    height: "100%",
                    pointerEvents: "none",
                  }
                },
              })
            },
          })
        },
      })
    },
  })
}
