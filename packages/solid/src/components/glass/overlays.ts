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
  createUniqueId,
  onCleanup,
  useContext,
  type JSX,
} from "solid-js"
import {
  SWEEP,
  cancelGlassSweep,
  createToaster,
  getGlassSweepState,
  registerGlassSweepHost,
  setGlassSweepPull,
  subscribeGlassSweep,
  sweepFrom,
  sweepPage,
  toast,
} from "@gpuix/native/glass"
import type {
  GlassSweepControlBounds,
  GlassSweepFrom,
  GlassSweepOptions,
  GlassSweepState,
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
import type { GlassProps, StyleDesc } from "@gpuix/native/host"
import { createWindowSize } from "../../primitives.js"
import { jsx } from "../../jsx-runtime.js"
import {
  renderFor,
  SolidShow,
  GLASS_OPTICS_PRESETS,
  GLASS_RADII,
  GlassButton,
  GlassLayer,
  textOr,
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
  const toastGroup = `glass-toaster-${createUniqueId()}`
  const [records, setRecords] = createSignal<ToastRecord[]>(store().getToasts())
  const [expanded, setExpanded] = createSignal(Boolean(props.expanded))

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
    setRecords(s.getToasts())
    const unsub = s.subscribe(setRecords)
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

  return createComponent(SolidShow, {
    get when() { return visibleIds().length > 0 },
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
                gap: gathered() ? 4 : 8,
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
                      style: {
                        display: "flex",
                        flexDirection: "row",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 8,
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
                      value: { id, record: rec, toaster: store },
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
                          get tint() { return props.tint ?? 0.6 },
                          get blur() { return props.blur ?? 10.25 },
                          get optics() { return props.optics },
                          get cohesion() { return gathered() && visibleIds().length > 1 ? 10 : 0 },
                          get cohesionGroup() {
                            return gathered() && visibleIds().length > 1 ? toastGroup : undefined
                          },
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
  if (!ctx) return jsx("div", {})
  const rec = ctx.record
  const toaster = ctx.toaster
  const badge = () => badgeFor(rec()?.type ?? "default")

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

  return createComponent(GlassLayer, {
    defaults: GLASS_OPTICS_PRESETS.toast,
    variant: "card",
    material: "clear",
    bendMode: "radial",
    get tintAlpha() { return props.tint ?? 0.6 },
    get blur() { return props.blur ?? 10.25 },
    get optics() { return props.optics },
    get cohesion() { return props.cohesion },
    get cohesionGroup() { return props.cohesionGroup },
    get role() {
      const r = rec()
      return r && (r.type === "error" || r.priority === "assertive") ? "alert" : "status"
    },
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
              return createComponent(GlassLayer, {
                defaults: GLASS_OPTICS_PRESETS.sweep,
                variant: "clear",
                material: "clear",
                bendMode: "radial",
                get refract() { return state().refract },
                get blur() { return state().blur },
                get tintColor() { return state().colors[1] ?? "#0a6cff" },
                get tintAlpha() {
                  const s = state()
                  const p = s.phase === "sweep" ? s.progress : s.pullProgress * 0.14
                  return s.phase === "gather" ? 0.22 : Math.max(0.08, Math.sin(Math.min(1, p) * Math.PI) * 0.42)
                },
                get borderColor() { return state().colors[2] ?? "#5aa9ff" },
                shadowFlush: true,
                get style(): StyleDesc {
                  const s = state()
                  const ws = windowSize()
                  const vw = Math.max(320, ws.width || 1000)
                  const vh = Math.max(240, ws.height || 720)
                  const bandW = s.bandWidth
                  const p = s.phase === "sweep" ? s.progress : s.pullProgress * 0.14

                  let left = 0
                  let top = 0
                  let width = vw
                  let height = bandW
                  let borderRadius = 32

                  if (s.from === "center") {
                    const maxDim = Math.hypot(vw, vh)
                    const size = Math.max(72, p * maxDim)
                    const cx = s.at?.x ?? vw * 0.5
                    const cy = s.at?.y ?? vh * 0.5
                    left = cx - size * 0.5
                    top = cy - size * 0.5
                    width = size
                    height = size
                    borderRadius = GLASS_RADII.pill
                  } else if (s.from === "bottom") {
                    top = vh - bandW * 0.4 - p * (vh + bandW)
                  } else if (s.from === "left") {
                    left = -bandW * 0.6 + p * (vw + bandW)
                    width = bandW
                    height = vh
                  } else if (s.from === "right") {
                    left = vw - bandW * 0.4 - p * (vw + bandW)
                    width = bandW
                    height = vh
                  } else {
                    top = -bandW * 0.6 + p * (vh + bandW)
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
          })
        },
      })
    },
  })
}
