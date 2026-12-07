/**
 * Window-level Liquid Glass overlays for `@gpuix/solid`:
 * GlassToaster / GlassToast and GlassSweepHost / sweepPage.
 */

import {
  createComponent,
  createContext,
  createEffect,
  createSignal,
  onCleanup,
  useContext,
  type JSX,
} from "solid-js"
import {
  SWEEP,
  cancelGlassSweep,
  createToaster,
  getGlassSweepState,
  pullPage,
  registerGlassSweepHost,
  subscribeGlassSweep,
  sweepFrom,
  sweepPage,
  toast,
  warmSweep,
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
  pullPage,
  sweepFrom,
  sweepPage,
  toast,
  warmSweep,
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
  shortcut?: string | null
  "aria-label"?: string
  tint?: number
  blur?: number
  optics?: GlassProps["optics"]
  children?: (record: ToastRecord, item: GlassToastItemMeta) => JSX.Element
}

const ToastItemContext = createContext<{
  record: ToastRecord
  toaster: Toaster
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
  const [records, setRecords] = createSignal<ToastRecord[]>(store().getToasts())
  const [expanded, setExpanded] = createSignal(Boolean(props.expanded))

  createEffect(() => {
    const s = store()
    s.setMaxVisible(props.maxVisible ?? 3)
    setRecords(s.getToasts())
    onCleanup(s.subscribe(setRecords))
  })

  const effectiveExpanded = () => Boolean(props.expanded) || expanded()
  const visible = () =>
    effectiveExpanded() ? records() : records().slice(0, props.maxVisible ?? 3)

  return createComponent(SolidShow, {
    get when() { return visible().length > 0 },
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
              store().pauseTimers()
              if (records().length > 1) setExpanded(true)
            },
            onMouseLeave() {
              store().resumeTimers()
              if (!props.expanded) setExpanded(false)
            },
            get style(): StyleDesc {
              return {
                display: "flex",
                flexDirection: (props.side ?? "top") === "top" ? "column" : "column-reverse",
                gap: 8,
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
                  get each() { return visible() },
                  children: (record, idx) =>
                    createComponent(ToastItemContext.Provider, {
                      value: { record, toaster: store() },
                      get children() {
                        if (props.children) {
                          return props.children(record, {
                            index: idx(),
                            expanded: effectiveExpanded(),
                            dismiss: () => store().dismiss(record.id, "user"),
                          })
                        }
                        return createComponent(GlassToast, {
                          get tint() { return props.tint ?? 0.6 },
                          get blur() { return props.blur ?? 10.25 },
                          get optics() { return props.optics },
                        })
                      },
                    }),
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
  style?: StyleDesc
  children?: JSX.Element
}

export function GlassToast(props: GlassToastProps): JSX.Element {
  const ctx = useContext(ToastItemContext)
  if (!ctx) return jsx("div", {})
  const { record, toaster } = ctx
  const theme = useGlassTheme()
  const badge = badgeFor(record.type)

  return createComponent(GlassLayer, {
    defaults: GLASS_OPTICS_PRESETS.toast,
    variant: "card",
    material: "clear",
    bendMode: "radial",
    get tintAlpha() { return props.tint ?? 0.6 },
    get blur() { return props.blur ?? 10.25 },
    get optics() { return props.optics },
    role: "status",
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
    get children() {
      const nodes: JSX.Element[] = []
      if (props.icon !== null) {
        nodes.push(
          props.icon !== undefined
            ? props.icon
            : jsx("div", {
                style: {
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  width: 24,
                  height: 24,
                  borderRadius: GLASS_RADII.pill,
                  backgroundColor: badge.color,
                  flexShrink: 0,
                },
                children: jsx("text", {
                  style: { color: "#ffffff", fontSize: 12, fontWeight: "700" },
                  children: badge.glyph,
                }),
              })
        )
      }
      if (props.children !== undefined) {
        nodes.push(props.children)
      } else {
        nodes.push(
          jsx("div", {
            style: { display: "flex", flexDirection: "column", gap: 2, flexGrow: 1 },
            get children() {
              return [
                record.title !== undefined ? createComponent(GlassToastTitle, {}) : null,
                record.description !== undefined ? createComponent(GlassToastDescription, {}) : null,
              ] as unknown as JSX.Element
            },
          }),
          jsx("div", {
            style: { display: "flex", flexDirection: "row", alignItems: "center", gap: 6 },
            get children() {
              const actions: JSX.Element[] = []
              if (record.cancel) {
                actions.push(
                  createComponent(GlassToastClose, {
                    action: record.cancel.onCancel,
                    children: record.cancel.label as JSX.Element,
                  })
                )
              } else if (record.dismissible) {
                actions.push(
                  createComponent(GlassButton, {
                    size: "sm",
                    "aria-label": "Dismiss",
                    onClick: () => toaster.dismiss(record.id, "user"),
                    style: { width: 28, height: 28, paddingLeft: 0, paddingRight: 0 },
                    children: "✕" as unknown as JSX.Element,
                  })
                )
              }
              if (record.action) {
                actions.push(
                  createComponent(GlassToastAction, {
                    onAction: record.action.onAction,
                    dismiss: record.action.dismiss,
                    children: record.action.label as JSX.Element,
                  })
                )
              }
              return actions as unknown as JSX.Element
            },
          })
        )
      }
      return nodes as unknown as JSX.Element
    },
  })
}

export function GlassToastTitle(props: { children?: JSX.Element; style?: StyleDesc }): JSX.Element {
  const ctx = useContext(ToastItemContext)
  const theme = useGlassTheme()
  const content = () => (props.children ?? ctx?.record.title) as JSX.Element
  return createComponent(SolidShow, {
    get when() { return content() !== undefined && content() !== null },
    get children() {
      return textOr(content(), () => ({
        color: theme.surface.textColor,
        fontSize: 14,
        fontWeight: "600",
        ...props.style,
      }))
    },
  })
}

export function GlassToastDescription(props: { children?: JSX.Element; style?: StyleDesc }): JSX.Element {
  const ctx = useContext(ToastItemContext)
  const theme = useGlassTheme()
  const content = () => (props.children ?? ctx?.record.description) as JSX.Element
  return createComponent(SolidShow, {
    get when() { return content() !== undefined && content() !== null },
    get children() {
      return textOr(content(), () => ({
        color: theme.surface.mutedTextColor,
        fontSize: 12,
        ...props.style,
      }))
    },
  })
}

export function GlassToastAction(props: {
  onAction?: (event: unknown, details: { dismiss: () => void }) => unknown
  dismiss?: boolean
  children?: JSX.Element
  style?: StyleDesc
}): JSX.Element {
  const ctx = useContext(ToastItemContext)
  if (!ctx) return jsx("div", {})
  const { record, toaster } = ctx
  const [pending, setPending] = createSignal(false)

  return createComponent(GlassButton, {
    size: "sm",
    variant: "prominent",
    get loading() { return pending() },
    get style() { return props.style },
    onClick(event) {
      const handler = props.onAction ?? record.action?.onAction
      const shouldDismiss = props.dismiss ?? record.action?.dismiss ?? true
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
    },
    get children() { return (props.children ?? record.action?.label) as JSX.Element },
  })
}

export function GlassToastClose(props: {
  action?: () => unknown
  children?: JSX.Element
  style?: StyleDesc
}): JSX.Element {
  const ctx = useContext(ToastItemContext)
  if (!ctx) return jsx("div", {})
  const { record, toaster } = ctx
  const [pending, setPending] = createSignal(false)

  return createComponent(GlassButton, {
    size: "sm",
    get loading() { return pending() },
    get style() { return props.style },
    onClick() {
      if (!props.action) {
        toaster.dismiss(record.id, "user")
        return
      }
      const res = props.action()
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
