/**
 * Advanced interactive Liquid Glass components for `@gpuix/solid`:
 * GlassActionButton, GlassSearch, GlassSlideToConfirm, and GlassAccordion.
 */

import {
  createComponent,
  createContext,
  createEffect,
  createMemo,
  createSignal,
  createUniqueId,
  mergeProps,
  onCleanup,
  splitProps,
  useContext,
  type JSX,
} from "solid-js"
import type { EventPayload } from "@gpuix/native"
import {
  GlassSlideDrag,
  createAccordionController,
  isGlassActivateKey,
  rankGlassSearchItems,
  setGlassSweepPull,
  sweepFrom,
  sweepPage,
  toggleGlassAccordionValue,
} from "@gpuix/native/glass"
import type {
  AccordionController,
  GlassSearchItem,
  GlassSearchLayer,
  GlassSweepFrom,
  GlassTempo,
} from "@gpuix/native/glass"
import type { GlassDroplet, GlassProps, HostProps, KeyEvent, StyleDesc } from "@gpuix/native/host"
import type { HostElement } from "../../host.js"
import { useGpuixRequired } from "../../root.js"
import { jsx } from "../../jsx-runtime.js"
import { buttonProps } from "../button.js"
import { motion } from "../motion.js"
import {
  renderFor,
  SolidShow,
  GLASS_OPTICS_PRESETS,
  GLASS_RADII,
  GlassButton,
  GlassLayer,
  type GlassButtonProps,
  type GlassLayerProps,
  layoutRect,
  textOr,
  useGlassTempo,
  useGlassTheme,
  type Ref,
} from "./core.js"

export { createAccordionController }
export type { AccordionController, GlassSearchItem, GlassSearchLayer }

// ── GlassActionButton ────────────────────────────────────────────────

export type GlassActionState = "idle" | "pending" | "success" | "error"

export interface GlassActionSweep {
  from?: GlassSweepFrom
  colors?: string[] | null
  change?: () => unknown
}

export interface GlassActionButtonProps
  extends Omit<GlassLayerProps, "variant" | "children" | "sweep"> {
  onAction: () => unknown
  onActionError?: (error: unknown) => void
  pendingLabel?: JSX.Element
  successLabel?: JSX.Element
  errorLabel?: JSX.Element
  resetAfter?: number
  resetKey?: unknown
  icon?: JSX.Element
  size?: "sm" | "md" | "lg"
  tint?: number
  accentColor?: string
  sweep?: GlassActionSweep
  children?: JSX.Element
}

const ACTION_METRICS = {
  sm: { height: 32, px: 14, fontSize: 13, dropletRadius: 14 },
  md: { height: 40, px: 18, fontSize: 14, dropletRadius: 17 },
  lg: { height: 48, px: 22, fontSize: 15, dropletRadius: 21 },
} as const

export function GlassActionButton(props: GlassActionButtonProps): JSX.Element {
  const [local, rest] = splitProps(props, [
    "onAction",
    "onActionError",
    "pendingLabel",
    "successLabel",
    "errorLabel",
    "resetAfter",
    "resetKey",
    "icon",
    "material",
    "size",
    "tint",
    "accentColor",
    "sweep",
    "disabled",
    "optics",
    "style",
    "children",
    "ref",
    "onClick",
    "onKeyDown",
    "onKeyUp",
    "onLayout",
    "tabIndex",
    "role",
  ])
  const theme = useGlassTheme()
  const [state, setState] = createSignal<GlassActionState>("idle")
  const [successCount, setSuccessCount] = createSignal(0)
  const [width, setWidth] = createSignal(160)
  const [bounds, setBounds] = createSignal<{ x: number; y: number; width: number; height: number }>()
  let resetTimer: ReturnType<typeof setTimeout> | undefined
  let pending = false
  let runId = 0
  let alive = true
  onCleanup(() => {
    alive = false
    if (resetTimer !== undefined) clearTimeout(resetTimer)
  })

  let prevResetKey = local.resetKey
  createEffect(() => {
    const key = local.resetKey
    if (key !== undefined && !Object.is(key, prevResetKey)) {
      prevResetKey = key
      runId += 1
      pending = false
      if (resetTimer !== undefined) {
        clearTimeout(resetTimer)
        resetTimer = undefined
      }
      setState("idle")
    }
  })

  const runAction = (event: EventPayload) => {
    local.onClick?.(event)
    if (local.disabled || pending) return
    if (resetTimer !== undefined) {
      clearTimeout(resetTimer)
      resetTimer = undefined
    }
    const myRun = ++runId
    pending = true
    let outcome: unknown
    try {
      outcome = local.onAction()
    } catch (err) {
      pending = false
      setState("error")
      local.onActionError?.(err)
      return
    }
    const settleSuccess = () => {
      if (!alive || myRun !== runId) return
      pending = false
      setState("success")
      setSuccessCount((c) => c + 1)
      const after = local.resetAfter ?? 0
      if (after > 0) {
        resetTimer = setTimeout(() => {
          if (alive && myRun === runId) setState("idle")
        }, after)
      }
    }
    if (outcome && typeof (outcome as Promise<unknown>).then === "function") {
      setState("pending")
      const work = outcome as Promise<unknown>
      if (local.sweep) {
        const b = bounds()
        sweepPage({
          ...(b
            ? sweepFrom(b, local.sweep.from ?? "center")
            : { from: local.sweep.from ?? "center" }),
          colors: local.sweep.colors,
          work,
          change: local.sweep.change ?? (() => {}),
          reducedMotion: theme.reducedMotion,
        })
      }
      void work.then(settleSuccess, (err) => {
        if (!alive || myRun !== runId) return
        pending = false
        setState("error")
        local.onActionError?.(err)
      })
      return
    }
    settleSuccess()
  }

  const metrics = () => ACTION_METRICS[local.size ?? "md"]
  const merged = () => state() === "pending" || state() === "success"
  const mat = () => local.material ?? "clear"
  const accent = () => local.accentColor ?? "#0a84ff"
  const textColor = () => (mat() === "tinted" ? "#ffffff" : theme.surface.textColor)
  const behavior = buttonProps({
    get disabled() { return Boolean(local.disabled || state() === "pending") },
    get tabIndex() { return local.tabIndex },
    onClick: runAction,
    onKeyDown: (e) => local.onKeyDown?.(e),
    onKeyUp: (e) => local.onKeyUp?.(e),
  })

  const handleLayout = (event: EventPayload) => {
    local.onLayout?.(event)
    const rect = layoutRect(event)
    if (!rect) return
    if (Math.abs(width() - rect.width) >= 0.5) setWidth(rect.width)
    const prev = bounds()
    if (
      !prev ||
      Math.abs(prev.x - rect.x) >= 0.5 ||
      Math.abs(prev.y - rect.y) >= 0.5 ||
      Math.abs(prev.width - rect.width) >= 0.5 ||
      Math.abs(prev.height - rect.height) >= 0.5
    ) {
      setBounds(rect)
    }
  }

  return jsx("div", {
    style: {
      position: "relative",
      display: "flex",
      flexDirection: "row",
      alignItems: "center",
    },
    get children() {
      return [
        createComponent(
          GlassLayer,
          mergeProps({ defaults: GLASS_OPTICS_PRESETS.button }, rest, behavior, {
            ref(el: HostElement) { local.ref?.(el) },
            get variant() { return mat() },
            get material() { return mat() },
            get tintColor() {
              return rest.tintColor ?? (mat() === "tinted" ? accent() : theme.surface.clearTintColor)
            },
            get tintAlpha() {
              return rest.tintAlpha ?? local.tint ?? (mat() === "tinted" ? 0.84 : 0.08)
            },
            get surfaceColor() {
              return rest.surfaceColor ?? (mat() === "tinted" ? accent() : undefined)
            },
            get optics() { return local.optics },
            animateBounds: true,
            get pulse() { return successCount() },
            get droplets(): GlassDroplet[] | undefined {
              if (merged()) return undefined
              const r = metrics().dropletRadius
              return [{ x: width() * 0.5 + r + 8, y: 0, radius: r, softness: 36 }]
            },
            get interactive() { return !local.disabled && state() !== "pending" },
            get disabled() { return Boolean(local.disabled) },
            get role() { return local.role ?? "button" },
            get tabIndex() {
              // Pending keeps the tab stop, as React does: focus must not fall off a
              // button the user just activated.
              return local.disabled ? -1 : (local.tabIndex ?? 0)
            },
            get "aria-disabled"() { return Boolean(local.disabled || state() === "pending") || undefined },
            onLayout: handleLayout,
            get style(): StyleDesc {
              const m = metrics()
              return {
                display: "flex",
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "center",
                gap: 8,
                height: m.height,
                paddingLeft: m.px,
                paddingRight: m.px,
                borderRadius: GLASS_RADII.pill,
                cursor: local.disabled || state() === "pending" ? "default" : "pointer",
                opacity: local.disabled ? 0.52 : 1,
                userSelect: "none",
                ...local.style,
              }
            },
            get children() {
              const s = state()
              const rawLabel =
                s === "pending"
                  ? (local.pendingLabel ?? "Working...")
                  : s === "success"
                    ? (local.successLabel ?? "Done")
                    : s === "error"
                      ? (local.errorLabel ?? "Try again")
                      : local.children
              const label = textOr(rawLabel, () => ({
                color: textColor(),
                fontSize: metrics().fontSize,
                fontWeight: "600",
              }))
              const glyph = s === "pending" ? "◌" : s === "success" ? "✓" : s === "error" ? "!" : null
              if (!glyph) return label
              return [
                label,
                jsx("text", {
                  get style() { return { color: textColor(), fontSize: metrics().fontSize, fontWeight: "700" } },
                  children: glyph,
                }),
              ] as unknown as JSX.Element
            },
          }) as GlassLayerProps
        ),
        createComponent(motion.div, {
          initial: false,
          get animate() {
            return { width: merged() ? 0 : metrics().dropletRadius * 2 + 8 }
          },
          get transition() {
            return { duration: theme.reducedMotion ? 0 : 0.34, ease: [0.22, 1.16, 0.36, 1] as [number, number, number, number] }
          },
          style: {
            height: 1,
            flexShrink: 0,
            pointerEvents: "none",
          },
        }),
        createComponent(motion.div, {
          initial: false,
          get animate() {
            return {
              left: merged() ? Math.max(8, width() - metrics().dropletRadius * 2 - 4) : width() + 8,
              opacity: merged() ? 0 : 1,
            }
          },
          get transition() {
            return { duration: theme.reducedMotion ? 0 : 0.34, ease: [0.22, 1.16, 0.36, 1] as [number, number, number, number] }
          },
          get style(): StyleDesc {
            const mm = metrics()
            return {
              position: "absolute",
              left: width() + 8,
              top: Math.round((mm.height - mm.dropletRadius * 2) * 0.5),
              width: mm.dropletRadius * 2,
              height: mm.dropletRadius * 2,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              pointerEvents: "none",
            }
          },
          get children() {
            const m = metrics()
            if (local.icon !== undefined) {
              return textOr(local.icon, () => ({
                color: textColor(),
                fontSize: metrics().fontSize,
                fontWeight: "700",
              }))
            }
            return jsx("text", {
              get style() { return { color: textColor(), fontSize: m.fontSize, fontWeight: "700" } },
              children: "→",
            })
          },
        }),
      ] as unknown as JSX.Element
    },
  })
}

// ── GlassSearch ──────────────────────────────────────────────────────

export interface GlassSearchProps {
  layers: readonly GlassSearchLayer<JSX.Element>[]
  label?: string
  placeholder?: string
  onAction?: (item: GlassSearchItem, layer: GlassSearchLayer<JSX.Element>) => unknown
  onQueryChange?: (query: string) => void
  defaultLayer?: string | null
  onLayerChange?: (layer: string | null) => void
  layersAfter?: number
  arrive?: boolean
  empty?: JSX.Element
  limit?: number
  material?: GlassProps["material"]
  tint?: number
  blur?: number
  tempo?: GlassTempo
  style?: StyleDesc
  ref?: Ref
}

interface SearchHit {
  item: GlassSearchItem
  layer: GlassSearchLayer<JSX.Element>
}

export function GlassSearch(props: GlassSearchProps): JSX.Element {
  const theme = useGlassTheme()
  useGlassTempo(() => props.tempo)
  const cohesionGroup = `search-${createUniqueId()}`
  const [query, setQuery] = createSignal("")
  const [activeLayerValue, setActiveLayerValue] = createSignal<string | null>(props.defaultLayer ?? null)
  const [focused, setFocused] = createSignal(false)
  const [hovered, setHovered] = createSignal(false)
  const [showLayers, setShowLayers] = createSignal(props.defaultLayer !== undefined && props.defaultLayer !== null)
  const [highlightedIndex, setHighlightedIndex] = createSignal(0)
  const [pendingItemValue, setPendingItemValue] = createSignal<string | null>(null)
  const [asyncResults, setAsyncResults] = createSignal<Record<string, GlassSearchItem[]>>({})
  const [anchorWidth, setAnchorWidth] = createSignal(320)
  const [pillWidths, setPillWidths] = createSignal<Record<string, number>>({})
  let abort: AbortController | null = null

  const targetLayers = createMemo(() => {
    const v = activeLayerValue()
    return v === null ? props.layers : props.layers.filter((l) => l.value === v)
  })

  createEffect(() => {
    if (query().trim().length > 0) {
      setShowLayers(false)
      return
    }
    const active = activeLayerValue()
    if (active !== null) {
      setShowLayers(true)
      return
    }
    if (!(focused() || hovered()) || props.layers.length <= 1) {
      setShowLayers(false)
      return
    }
    const delay = props.layersAfter ?? 2000
    if (delay <= 0) {
      setShowLayers(true)
      return
    }
    const t = setTimeout(() => setShowLayers(true), delay)
    onCleanup(() => clearTimeout(t))
  })

  createEffect(() => {
    abort?.abort()
    const q = query().trim()
    const lim = props.limit ?? 50
    const layers = targetLayers()
    if (!q) {
      setAsyncResults({})
      return
    }
    const asyncLayers = layers.filter((l) => typeof l.search === "function")
    if (asyncLayers.length === 0) {
      setAsyncResults({})
      return
    }
    const ctrl = new AbortController()
    abort = ctrl
    for (const layer of asyncLayers) {
      void layer.search!(q, ctrl.signal).then(
        (items) => {
          if (ctrl.signal.aborted) return
          setAsyncResults((prev) => ({
            ...prev,
            [layer.value]: rankGlassSearchItems(items, q, lim),
          }))
        },
        () => {}
      )
    }
    onCleanup(() => ctrl.abort())
  })

  const hits = createMemo<SearchHit[]>(() => {
    const q = query().trim()
    const lim = props.limit ?? 50
    if (!q && activeLayerValue() === null) return []
    const out: SearchHit[] = []
    for (const layer of targetLayers()) {
      const sHits = layer.items ? rankGlassSearchItems(layer.items, q, lim) : []
      const dHits = asyncResults()[layer.value] ?? []
      const seen = new Set<string>()
      for (const item of [...sHits, ...dHits]) {
        if (seen.has(item.value)) continue
        seen.add(item.value)
        out.push({ item, layer })
        if (out.length >= lim) return out
      }
    }
    return out
  })

  const activeLayer = createMemo(() =>
    props.layers.find((l) => l.value === activeLayerValue()) ?? null
  )

  const selectLayer = (val: string | null) => {
    setActiveLayerValue(val)
    props.onLayerChange?.(val)
    setHighlightedIndex(0)
  }

  const triggerHit = (hit: SearchHit) => {
    if (hit.item.disabled || !props.onAction) return
    const res = props.onAction(hit.item, hit.layer)
    if (res && typeof (res as Promise<unknown>).then === "function") {
      setPendingItemValue(hit.item.value)
      void (res as Promise<unknown>).then(
        () => setPendingItemValue(null),
        () => setPendingItemValue(null)
      )
    }
  }

  const mat = () => props.material ?? "clear"
  const hoverBg = () =>
    theme.appearance === "dark" ? "rgba(255, 255, 255, 0.14)" : "rgba(15, 23, 42, 0.08)"
  const showPopup = () => query().trim().length > 0 || (focused() && hits().length > 0)
  const chipButton = buttonProps({ tabIndex: 0, onClick: () => selectLayer(null) })
  const clearButton = buttonProps({
    tabIndex: 0,
    onClick() {
      setQuery("")
      props.onQueryChange?.("")
    },
  })

  const searchDroplets = createMemo<GlassDroplet[]>(() => {
    const aw = anchorWidth()
    const list: GlassDroplet[] = []
    if (query().length > 0) {
      list.push({
        x: aw * 0.5 + 6 + 16,
        y: 0,
        radius: 16,
        cornerRadius: 16,
        softness: 20,
      })
    }
    if (showLayers() && props.layers.length > 0) {
      const pw = pillWidths()
      const maxPills = Math.min(props.layers.length, 4 - list.length)
      let cursorX = 0
      for (let i = 0; i < maxPills; i += 1) {
        const layer = props.layers[i]!
        const w = pw[layer.value] ?? Math.max(64, layer.label.length * 8 + 26)
        list.push({
          x: cursorX + w * 0.5 - aw * 0.5,
          y: 47,
          width: w,
          height: 30,
          cornerRadius: 15,
          softness: 22,
        })
        cursorX += w + 6
      }
    }
    return list
  })

  return jsx("div", {
    onMouseEnter: () => setHovered(true),
    onMouseLeave: () => setHovered(false),
    get style(): StyleDesc {
      return {
        position: "relative",
        display: "flex",
        flexDirection: "column",
        gap: 8,
        width: 320,
        ...props.style,
      }
    },
    get children() {
      return [
        jsx("div", {
          style: {
            display: "flex",
            flexDirection: "row",
            alignItems: "center",
            width: "100%",
            minWidth: 0,
            gap: 6,
          },
          get children() {
            return [
              createComponent(GlassLayer, {
                defaults: GLASS_OPTICS_PRESETS.input,
                get variant() { return mat() },
                get material() { return mat() },
                get tintAlpha() { return props.tint ?? 0.74 },
                get blur() { return props.blur ?? 3.5 },
                cohesion: 48,
                cohesionGroup,
                get droplets() { return searchDroplets() },
                animateBounds: true,
                onLayout(e: EventPayload & { width?: number }) {
                  if (typeof e.width === "number") setAnchorWidth(e.width)
                },
                style: {
                  display: "flex",
                  flexDirection: "row",
                  alignItems: "center",
                  flexGrow: 1,
                  flexShrink: 1,
                  flexBasis: 0,
                  minWidth: 0,
                  height: 48,
                  gap: 8,
                  paddingLeft: 16,
                  paddingRight: 14,
                  borderRadius: GLASS_RADII.pill,
                },
                get children() {
                  return [
                    jsx("text", {
                      get style() { return { color: theme.surface.mutedTextColor, fontSize: 15, flexShrink: 0 } },
                      children: "⌕",
                    }),
                    createComponent(SolidShow, {
                      get when() { return activeLayer() !== null },
                      get children() {
                        return jsx(
                          "div",
                          mergeProps(chipButton, {
                            get "aria-label"() { return `Remove ${activeLayer()!.label} filter` },
                            get style(): StyleDesc {
                              return {
                                display: "flex",
                                flexDirection: "row",
                                alignItems: "center",
                                flexShrink: 0,
                                gap: 5,
                                paddingLeft: 10,
                                paddingRight: 8,
                                height: 26,
                                borderRadius: GLASS_RADII.pill,
                                backgroundColor: hoverBg(),
                                cursor: "pointer",
                              }
                            },
                            get children() {
                              return [
                                jsx("text", {
                                  get style() {
                                    return {
                                      color: theme.surface.textColor,
                                      fontSize: 12,
                                      fontWeight: "600",
                                      whiteSpace: "nowrap",
                                      flexShrink: 0,
                                    }
                                  },
                                  get children() { return activeLayer()!.label },
                                }),
                                jsx("text", {
                                  get style() {
                                    return {
                                      color: theme.surface.mutedTextColor,
                                      fontSize: 10,
                                      fontWeight: "700",
                                      whiteSpace: "nowrap",
                                      flexShrink: 0,
                                    }
                                  },
                                  children: "✕",
                                }),
                              ]
                            },
                          }) as Record<string, unknown>
                        )
                      },
                    }),
                    jsx("input", {
                      ref(el: HostElement) { props.ref?.(el) },
                      role: "combobox",
                      get "aria-expanded"() { return showPopup() },
                      get "aria-label"() { return props.label ?? "Search" },
                      get value() { return query() },
                      get placeholder() { return props.placeholder ?? "Search..." },
                      onFocus: () => setFocused(true),
                      onBlur: () => setFocused(false),
                      onChange(event: EventPayload) {
                        const next = typeof event.value === "string" ? event.value : ""
                        setQuery(next)
                        setHighlightedIndex(0)
                        props.onQueryChange?.(next)
                      },
                      onKeyDown(event: KeyEvent) {
                        const list = hits()
                        if (event.key === "down" || event.key === "ArrowDown") {
                          event.preventDefault()
                          if (list.length > 0) setHighlightedIndex((i) => (i + 1) % list.length)
                        } else if (event.key === "up" || event.key === "ArrowUp") {
                          event.preventDefault()
                          if (list.length > 0) setHighlightedIndex((i) => (i - 1 + list.length) % list.length)
                        } else if (event.key === "enter" && !event.isHeld) {
                          const chosen = list[highlightedIndex()]
                          if (chosen) {
                            event.preventDefault()
                            triggerHit(chosen)
                          }
                        } else if (event.key === "escape") {
                          setQuery("")
                          props.onQueryChange?.("")
                        }
                      },
                      get style(): StyleDesc {
                        return {
                          flexGrow: 1,
                          flexShrink: 1,
                          flexBasis: 0,
                          minWidth: 0,
                          height: 36,
                          backgroundColor: "transparent",
                          color: theme.surface.textColor,
                          fontSize: 14,
                        }
                      },
                    }),
                  ] as unknown as JSX.Element
                },
              }),
              createComponent(SolidShow, {
                get when() { return query().length > 0 },
                get children() {
                  return createComponent(
                    motion.div,
                    mergeProps(clearButton as Partial<Parameters<typeof motion.div>[0]>, {
                      get initial() { return theme.reducedMotion ? false : { opacity: 0, left: -24 } },
                      animate: { opacity: 1, left: 0 },
                      get transition() {
                        return {
                          duration: theme.reducedMotion ? 0 : 0.28,
                          ease: [0.22, 1.14, 0.36, 1] as [number, number, number, number],
                        }
                      },
                      "aria-label": "Clear search",
                      style: {
                        position: "relative",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        flexShrink: 0,
                        width: 32,
                        height: 32,
                        borderRadius: GLASS_RADII.pill,
                        backgroundColor: "transparent",
                        cursor: "pointer",
                      } as StyleDesc,
                      get children(): JSX.Element {
                        return jsx("text", {
                          get style() { return { color: theme.surface.mutedTextColor, fontSize: 12, fontWeight: "700" } },
                          children: "✕",
                        })
                      },
                    })
                  )
                },
              }),
            ] as unknown as JSX.Element
          },
        }),
        createComponent(SolidShow, {
          get when() { return showLayers() && props.layers.length > 0 },
          get children() {
            return jsx("div", {
              style: { display: "flex", flexDirection: "row", flexWrap: "wrap", gap: 6 },
              get children() {
                return renderFor({
                  get each() { return props.layers },
                  children: (layer) => {
                    const selected = () => activeLayerValue() === layer.value
                    const pillBehavior = buttonProps({
                      tabIndex: 0,
                      onClick: () => selectLayer(selected() ? null : layer.value),
                    })
                    return createComponent(
                      motion.div,
                      mergeProps(pillBehavior as Partial<Parameters<typeof motion.div>[0]>, {
                        get initial() { return theme.reducedMotion ? false : { opacity: 0, top: -32 } },
                        animate: { opacity: 1, top: 0 },
                        get transition() {
                          return {
                            duration: theme.reducedMotion ? 0 : 0.3,
                            ease: [0.22, 1.12, 0.36, 1] as [number, number, number, number],
                          }
                        },
                        onLayout(e: EventPayload & { width?: number }) {
                          if (typeof e.width === "number") {
                            const w = e.width
                            setPillWidths((prev) => (prev[layer.value] === w ? prev : { ...prev, [layer.value]: w }))
                          }
                        },
                        get style(): StyleDesc {
                          return {
                            position: "relative",
                            display: "flex",
                            flexDirection: "row",
                            alignItems: "center",
                            gap: 6,
                            height: 30,
                            paddingLeft: 12,
                            paddingRight: 12,
                            borderRadius: GLASS_RADII.pill,
                            backgroundColor: selected() ? hoverBg() : "transparent",
                            cursor: "pointer",
                          }
                        },
                        get children(): JSX.Element {
                          return [
                            layer.icon,
                            jsx("text", {
                              get style() { return { color: theme.surface.textColor, fontSize: 12, fontWeight: "600" } },
                              children: layer.label,
                            }),
                          ] as unknown as JSX.Element
                        },
                      })
                    )
                  },
                })
              },
            })
          },
        }),
        createComponent(SolidShow, {
          get when() { return showPopup() },
          get children() {
            return jsx("anchored", {
              side: "bottom",
              align: "start",
              gap: 8,
              fit: "snap",
              snapMargin: 8,
              deferred: true,
              priority: 1,
              occlude: true,
              style: { backgroundColor: "transparent" },
              get children() {
                return createComponent(GlassLayer, {
                  defaults: GLASS_OPTICS_PRESETS.popup,
                  variant: "clear",
                  material: "clear",
                  bendMode: "radial",
                  get tintAlpha() {
                    const t = props.tint ?? 0.74
                    return mat() === "clear" ? Math.min(t, 0.52) : t
                  },
                  role: "listbox",
                  get "aria-label"() { return props.label ?? "Search results" },
                  cohesion: 48,
                  cohesionGroup,
                  cohesionMode: "transient",
                  get morphFrom() {
                    return theme.reducedMotion
                      ? undefined
                      : {
                          mode: "stretch" as const,
                          width: anchorWidth(),
                          height: 40,
                          offsetY: -(8 + 40),
                          radius: 20,
                          anchor: "top-start" as const,
                        }
                  },
                  get style(): StyleDesc {
                    return {
                      display: "flex",
                      flexDirection: "column",
                      gap: 4,
                      padding: 8,
                      width: anchorWidth(),
                      maxHeight: 280,
                      overflowY: "scroll",
                      borderRadius: GLASS_RADII.popup,
                    }
                  },
                  get children() {
                    return createComponent(SolidShow, {
                      get when() { return hits().length > 0 },
                      get fallback() {
                        return jsx("div", {
                          style: { padding: 12 },
                          get children() {
                            return textOr(props.empty ?? "No results", () => ({
                              color: theme.surface.mutedTextColor,
                              fontSize: 13,
                            }))
                          },
                        })
                      },
                      get children() {
                        return renderFor({
                          get each() { return hits() },
                          children: (hit, idx) =>
                            jsx("div", {
                              role: "option",
                              get "aria-selected"() { return idx() === highlightedIndex() },
                              get "aria-disabled"() { return hit.item.disabled || undefined },
                              onMouseEnter: () => setHighlightedIndex(idx()),
                              onClick: () => triggerHit(hit),
                              get style(): StyleDesc {
                                return {
                                  display: "flex",
                                  flexDirection: "row",
                                  alignItems: "center",
                                  justifyContent: "space-between",
                                  gap: 8,
                                  paddingLeft: 10,
                                  paddingRight: 10,
                                  paddingTop: 7,
                                  paddingBottom: 7,
                                  borderRadius: 12,
                                  backgroundColor: idx() === highlightedIndex() ? hoverBg() : "transparent",
                                  opacity: hit.item.disabled ? 0.45 : 1,
                                  cursor: hit.item.disabled ? "default" : "pointer",
                                }
                              },
                              get children() {
                                return [
                                  jsx("div", {
                                    style: { display: "flex", flexDirection: "column", gap: 2 },
                                    get children() {
                                      const parts: JSX.Element[] = [
                                        jsx("text", {
                                          get style() { return { color: theme.surface.textColor, fontSize: 13, fontWeight: "600" } },
                                          children: hit.item.label,
                                        }),
                                      ]
                                      if (hit.item.description) {
                                        parts.push(
                                          jsx("text", {
                                            get style() { return { color: theme.surface.mutedTextColor, fontSize: 11 } },
                                            children: hit.item.description,
                                          })
                                        )
                                      }
                                      return parts as unknown as JSX.Element
                                    },
                                  }),
                                  jsx("text", {
                                    get style() { return { color: theme.surface.mutedTextColor, fontSize: 11 } },
                                    get children() { return pendingItemValue() === hit.item.value ? "◌" : hit.layer.label },
                                  }),
                                ] as unknown as JSX.Element
                              },
                            }),
                        })
                      },
                    })
                  },
                })
              },
            })
          },
        }),
      ] as unknown as JSX.Element
    },
  })
}

// ── GlassSlideToConfirm ──────────────────────────────────────────────

export type GlassSlideState = "idle" | "dragging" | "pending" | "success" | "error"
export type GlassSlideSize = "sm" | "md" | "lg" | "xl" | "compact"

export interface GlassSlideToConfirmProps extends Omit<GlassProps, "children" | "variant" | "mirror"> {
  children: string
  onConfirm: () => unknown
  onConfirmError?: (error: unknown) => void
  pendingLabel?: string
  successLabel?: string
  errorLabel?: string
  threshold?: number
  resetAfter?: number
  hint?: boolean
  shimmer?: boolean
  icon?: JSX.Element
  size?: GlassSlideSize
  fill?: boolean
  fillColor?: string
  mirror?: boolean
  disabled?: boolean
  style?: StyleDesc
  tabIndex?: number
  ref?: Ref
}

const SLIDE_METRICS = {
  compact: { height: 36, thumbSize: 30, fontSize: 12, pad: 3 },
  sm: { height: 40, thumbSize: 32, fontSize: 13, pad: 4 },
  md: { height: 48, thumbSize: 40, fontSize: 14, pad: 4 },
  lg: { height: 56, thumbSize: 48, fontSize: 15, pad: 4 },
  xl: { height: 96, thumbSize: 80, fontSize: 18, pad: 8 },
} as const

export function GlassSlideToConfirm(props: GlassSlideToConfirmProps): JSX.Element {
  const [local, rest] = splitProps(props, [
    "children",
    "onConfirm",
    "onConfirmError",
    "pendingLabel",
    "successLabel",
    "errorLabel",
    "threshold",
    "resetAfter",
    "hint",
    "shimmer",
    "icon",
    "size",
    "fill",
    "fillColor",
    "mirror",
    "disabled",
    "style",
    "tabIndex",
    "role",
    "ref",
    "onLayout",
    "onMouseDown",
    "onMouseMove",
    "onMouseUp",
    "onKeyDown",
  ])
  const theme = useGlassTheme()
  const [state, setState] = createSignal<GlassSlideState>("idle")
  const [progress, setProgress] = createSignal(0)
  const [trackWidth, setTrackWidth] = createSignal(280)
  const drag = new GlassSlideDrag()
  let resetTimer: ReturnType<typeof setTimeout> | undefined
  let alive = true
  onCleanup(() => {
    alive = false
    if (resetTimer !== undefined) clearTimeout(resetTimer)
    setGlassSweepPull(0)
  })

  createEffect(() => {
    if (local.disabled && drag.isActive()) {
      drag.cancel()
      setProgress(0)
      setGlassSweepPull(0)
      setState("idle")
    }
  })

  const metrics = () => SLIDE_METRICS[local.size ?? "md"]
  const travelWidth = () => {
    const m = metrics()
    return Math.max(1, trackWidth() - m.thumbSize - m.pad * 2)
  }
  const threshold = () => local.threshold ?? 0.9
  const locked = () => Boolean(local.disabled) || state() === "pending" || state() === "success"

  const triggerConfirm = () => {
    if (state() === "pending" || state() === "success") return
    setGlassSweepPull(0)
    let res: unknown
    try {
      res = local.onConfirm()
    } catch (err) {
      setProgress(0)
      setState("error")
      local.onConfirmError?.(err)
      return
    }
    const handleSuccess = () => {
      if (!alive) return
      setProgress(1)
      setState("success")
      const after = local.resetAfter ?? 0
      if (after > 0) {
        resetTimer = setTimeout(() => {
          if (alive) {
            setProgress(0)
            setState("idle")
          }
        }, after)
      }
    }
    if (res && typeof (res as Promise<unknown>).then === "function") {
      setProgress(1)
      setState("pending")
      void (res as Promise<unknown>).then(handleSuccess, (err) => {
        if (!alive) return
        setProgress(0)
        setState("error")
        local.onConfirmError?.(err)
      })
      return
    }
    handleSuccess()
  }

  const finishDrag = () => {
    if (!drag.isActive()) return
    const res = drag.end(threshold())
    if (res.confirmed) {
      triggerConfirm()
    } else {
      setProgress(0)
      setGlassSweepPull(0)
      setState("idle")
    }
  }

  return createComponent(
    GlassLayer,
    mergeProps({ defaults: GLASS_OPTICS_PRESETS.slideTrack }, rest, {
      ref(el: HostElement) { local.ref?.(el) },
      variant: "clear" as const,
      material: "clear" as const,
      get disabled() { return local.disabled },
      get role() { return local.role ?? "slider" },
      get "aria-label"() { return rest["aria-label"] ?? local.children },
      "aria-valuemin": 0,
      "aria-valuemax": 100,
      get "aria-valuenow"() { return Math.round(progress() * 100) },
      get "aria-disabled"() { return local.disabled || undefined },
      get tabIndex() { return local.disabled ? -1 : (local.tabIndex ?? 0) },
      onLayout(e: EventPayload & { width?: number }) {
        local.onLayout?.(e)
        if (typeof e.width === "number" && e.width > 0) setTrackWidth(e.width)
      },
      onMouseDown(e: EventPayload) {
        local.onMouseDown?.(e)
        if (locked() || e.button !== 0 || typeof e.x !== "number") return
        drag.start(e.x, progress())
        setState("dragging")
      },
      onMouseMove(e: EventPayload) {
        local.onMouseMove?.(e)
        if (locked() || !drag.isActive() || typeof e.x !== "number") return
        const next = drag.move(e.x, travelWidth())
        if (next === undefined) return
        setProgress(next)
        setGlassSweepPull(next)
        if (next >= 0.995) {
          drag.cancel()
          triggerConfirm()
        }
      },
      onMouseUp(e: EventPayload) {
        local.onMouseUp?.(e)
        if (e.button !== undefined && e.button !== 0) return
        finishDrag()
      },
      onKeyDown(event: KeyEvent) {
        local.onKeyDown?.(event)
        if (locked() || event.defaultPrevented) return
        if (event.key === "right" || event.key === "ArrowRight") {
          event.preventDefault()
          const next = Math.min(1, progress() + 0.25)
          setProgress(next)
          setGlassSweepPull(next)
          if (next >= threshold()) triggerConfirm()
        } else if (event.key === "left" || event.key === "ArrowLeft" || event.key === "home" || event.key === "Home") {
          event.preventDefault()
          setProgress(0)
          setGlassSweepPull(0)
          setState("idle")
        } else if (
          (event.key === "end" || event.key === "End" || isGlassActivateKey(event.key)) &&
          !event.isHeld
        ) {
          event.preventDefault()
          triggerConfirm()
        }
      },
      get style(): StyleDesc {
        const m = metrics()
        return {
          position: "relative",
          display: "flex",
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          width: 280,
          height: m.height,
          borderRadius: GLASS_RADII.slideTrack,
          cursor: locked() ? "default" : "pointer",
          opacity: local.disabled ? 0.5 : 1,
          userSelect: "none",
          ...local.style,
        }
      },
      get children() {
        const showFill = () => (local.fill ?? true) || state() === "success"
        const thumbLeft = () => metrics().pad + progress() * travelWidth()
        const displayLabel = () => {
          const s = state()
          if (s === "pending") return local.pendingLabel ?? "Confirming..."
          if (s === "success") return local.successLabel ?? "Confirmed"
          if (s === "error") return local.errorLabel ?? "Failed — slide again"
          return local.children
        }
        return [
          createComponent(SolidShow, {
            get when() { return showFill() },
            get children() {
              return jsx("div", {
                get style(): StyleDesc {
                  const m = metrics()
                  const s = state()
                  return {
                    position: "absolute",
                    left: m.pad,
                    top: m.pad,
                    width: s === "success" ? trackWidth() - m.pad * 2 : Math.max(m.thumbSize, thumbLeft() + m.thumbSize - m.pad),
                    height: m.thumbSize,
                    borderRadius: GLASS_RADII.pill,
                    backgroundColor: local.fillColor ?? "#3291FF",
                    opacity: s === "success" ? 0.92 : Math.max(0.18, progress() * 0.85),
                    pointerEvents: "none",
                  }
                },
              })
            },
          }),
          jsx("text", {
            get style(): StyleDesc {
              return {
                color: state() === "success" ? "#ffffff" : theme.surface.textColor,
                fontSize: metrics().fontSize,
                fontWeight: "600",
              }
            },
            get children() { return displayLabel() },
          }),
          createComponent(SolidShow, {
            get when() { return state() !== "success" },
            get children() {
              return jsx("div", {
                get style(): StyleDesc {
                  const m = metrics()
                  return {
                    position: "absolute",
                    left: thumbLeft(),
                    top: m.pad,
                    width: m.thumbSize,
                    height: m.thumbSize,
                    pointerEvents: "none",
                  }
                },
                get children() {
                  return createComponent(GlassLayer, {
                    defaults: GLASS_OPTICS_PRESETS.thumb,
                    variant: "lens",
                    bendMode: "bezel",
                    get mirror() { return local.mirror ? 1.25 : 0.4 },
                    get motionPosition() { return { x: thumbLeft(), y: metrics().pad } },
                    get pressed() { return state() === "dragging" },
                    get disabled() { return local.disabled },
                    interactive: false,
                    get style(): StyleDesc {
                      const m = metrics()
                      return {
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        width: m.thumbSize,
                        height: m.thumbSize,
                        borderRadius: GLASS_RADII.thumb,
                        pointerEvents: "none",
                      }
                    },
                    get children() {
                      if (state() === "pending") {
                        return jsx("text", {
                          get style() { return { color: theme.surface.textColor, fontSize: metrics().fontSize, fontWeight: "700" } },
                          children: "◌",
                        })
                      }
                      return local.icon ?? jsx("text", {
                        get style() { return { color: theme.surface.textColor, fontSize: metrics().fontSize, fontWeight: "700" } },
                        children: "›",
                      })
                    },
                  })
                },
              })
            },
          }),
        ] as unknown as JSX.Element
      },
    }) as GlassLayerProps
  )
}

// ── GlassAccordion ───────────────────────────────────────────────────

export type GlassAccordionVariant = "pills" | "tiles"

interface AccordionItemRecord {
  value: string
  disabled: () => boolean
  instance: () => HostElement | undefined
}

interface GlassAccordionState {
  variant(): GlassAccordionVariant
  value(): string[]
  disabled(): boolean
  keepMounted(): boolean
  tint(): number | undefined
  blur(): number | undefined
  optics(): GlassProps["optics"] | undefined
  tempo(): GlassTempo
  toggleItem(itemValue: string): void
  openAdjacent(currentValue: string, delta: -1 | 1): void
  registerItem(record: AccordionItemRecord): () => void
  focusTrigger(currentValue: string, key: string | undefined): boolean
}

const GlassAccordionContext = createContext<GlassAccordionState>()
const GlassAccordionItemContext = createContext<{
  value: string
  isOpen(): boolean
  disabled(): boolean
}>()

function accordionContext(name: string): GlassAccordionState {
  const v = useContext(GlassAccordionContext)
  if (!v) throw new Error(`${name} must be used inside <GlassAccordion>`)
  return v
}

function accordionItemContext(name: string) {
  const v = useContext(GlassAccordionItemContext)
  if (!v) throw new Error(`${name} must be used inside <GlassAccordionItem>`)
  return v
}

export interface GlassAccordionProps {
  variant?: GlassAccordionVariant
  value?: string[]
  defaultValue?: string[]
  onValueChange?: (value: string[]) => void
  multiple?: boolean
  collapsible?: boolean
  disabled?: boolean
  bounce?: boolean
  tint?: number
  blur?: number
  optics?: GlassProps["optics"]
  keepMounted?: boolean
  controller?: AccordionController
  tempo?: GlassTempo
  style?: StyleDesc
  children?: JSX.Element
}

export function GlassAccordion(props: GlassAccordionProps): JSX.Element {
  const renderer = useGpuixRequired()
  const resolvedTempo = useGlassTempo(() => props.tempo)
  const items: AccordionItemRecord[] = []
  const [ctrlVal, setCtrlVal] = createSignal<string[]>(
    props.controller?.getValue() ?? props.defaultValue ?? []
  )
  const [internalVal, setInternalVal] = createSignal<string[]>(props.defaultValue ?? [])

  createEffect(() => {
    const c = props.controller
    if (!c) return
    setCtrlVal(c.getValue())
    onCleanup(c.subscribe(setCtrlVal))
  })

  const value = () =>
    props.value !== undefined
      ? props.value
      : props.controller
        ? ctrlVal()
        : internalVal()

  const commit = (next: string[]) => {
    props.controller?.setValue(next)
    if (props.value === undefined) setInternalVal(next)
    props.onValueChange?.(next)
  }

  const state: GlassAccordionState = {
    variant: () => props.variant ?? "pills",
    value,
    disabled: () => props.disabled ?? false,
    keepMounted: () => props.keepMounted ?? false,
    tint: () => props.tint,
    blur: () => props.blur,
    optics: () => props.optics,
    tempo: resolvedTempo,
    toggleItem(itemValue) {
      if (state.disabled()) return
      commit(
        toggleGlassAccordionValue(value(), itemValue, {
          multiple: props.multiple ?? false,
          collapsible: props.collapsible ?? true,
        })
      )
    },
    openAdjacent(currentValue, delta) {
      const enabled = items.filter((i) => !i.disabled())
      if (enabled.length === 0) return
      const idx = enabled.findIndex((i) => i.value === currentValue)
      const target = enabled[(idx + delta + enabled.length) % enabled.length]
      if (target) commit([target.value])
    },
    registerItem(record) {
      items.push(record)
      return () => {
        const idx = items.indexOf(record)
        if (idx >= 0) items.splice(idx, 1)
      }
    },
    focusTrigger(currentValue, key) {
      const enabled = items.filter((i) => !i.disabled())
      if (enabled.length === 0) return false
      const idx = enabled.findIndex((i) => i.value === currentValue)
      let targetIdx = -1
      if (key === "down" || key === "ArrowDown") targetIdx = (idx + 1) % enabled.length
      else if (key === "up" || key === "ArrowUp") targetIdx = (idx - 1 + enabled.length) % enabled.length
      else if (key === "home" || key === "Home") targetIdx = 0
      else if (key === "end" || key === "End") targetIdx = enabled.length - 1
      if (targetIdx < 0) return false
      const el = enabled[targetIdx]?.instance()
      if (el) renderer.focusElement?.(el.id)
      return true
    },
  }

  return createComponent(GlassAccordionContext.Provider, {
    value: state,
    get children() {
      return jsx("div", {
        get style(): StyleDesc {
          return {
            display: "flex",
            flexDirection: "column",
            gap: state.variant() === "pills" ? 12 : 4,
            ...props.style,
          }
        },
        get children() { return props.children },
      })
    },
  })
}

export function GlassAccordionList(props: HostProps & { children?: JSX.Element }): JSX.Element {
  const [local, rest] = splitProps(props, ["style", "children"])
  const acc = accordionContext("GlassAccordionList")
  return jsx(
    "div",
    mergeProps(rest, {
      get style(): StyleDesc {
        return {
          display: "flex",
          flexDirection: "column",
          gap: acc.variant() === "pills" ? 12 : 4,
          ...local.style,
        }
      },
      get children() { return local.children },
    }) as Record<string, unknown>
  )
}

export function GlassAccordionItem(props: HostProps & { value: string; disabled?: boolean; children?: JSX.Element; ref?: Ref }): JSX.Element {
  const [local, rest] = splitProps(props, ["value", "disabled", "style", "children"])
  const acc = accordionContext("GlassAccordionItem")
  const isOpen = () => acc.value().includes(local.value)
  const disabled = () => acc.disabled() || Boolean(local.disabled)

  return createComponent(GlassAccordionItemContext.Provider, {
    value: { value: local.value, isOpen, disabled },
    get children() {
      return createComponent(
        GlassLayer,
        mergeProps({ defaults: GLASS_OPTICS_PRESETS.accordion }, rest, {
          variant: "card" as const,
          material: "clear" as const,
          bendMode: "radial" as const,
          get tintAlpha() { return acc.tint() },
          get blur() { return acc.blur() },
          get optics() { return acc.optics() },
          animateBounds: true,
          get disabled() { return disabled() },
          get style(): StyleDesc {
            const tiles = acc.variant() === "tiles"
            return {
              display: "flex",
              flexDirection: "column",
              borderRadius: tiles ? GLASS_RADII.accordionTile : GLASS_RADII.accordionPill,
              marginTop: tiles && isOpen() ? 10 : 0,
              marginBottom: tiles && isOpen() ? 10 : 0,
              opacity: disabled() ? 0.52 : 1,
              ...local.style,
            }
          },
          get children() { return local.children },
        }) as GlassLayerProps
      )
    },
  })
}

export function GlassAccordionTrigger(props: HostProps & { children?: JSX.Element; ref?: Ref }): JSX.Element {
  const [local, rest] = splitProps(props, [
    "ref",
    "role",
    "tabIndex",
    "onClick",
    "onKeyDown",
    "style",
    "children",
  ])
  const acc = accordionContext("GlassAccordionTrigger")
  const item = accordionItemContext("GlassAccordionTrigger")
  const theme = useGlassTheme()
  const [el, setEl] = createSignal<HostElement>()
  onCleanup(acc.registerItem({ value: item.value, disabled: item.disabled, instance: el }))

  return jsx(
    "div",
    mergeProps(rest, {
      ref(node: HostElement) {
        setEl(node)
        local.ref?.(node)
      },
      get role() { return local.role ?? "button" },
      get "aria-expanded"() { return item.isOpen() },
      get "aria-disabled"() { return item.disabled() || undefined },
      get tabIndex() { return item.disabled() ? -1 : (local.tabIndex ?? 0) },
      onClick(e: EventPayload) {
        local.onClick?.(e)
        if (!item.disabled() && !(e as { defaultPrevented?: boolean }).defaultPrevented) {
          acc.toggleItem(item.value)
        }
      },
      onKeyDown(event: KeyEvent) {
        local.onKeyDown?.(event)
        if (event.defaultPrevented || item.disabled()) return
        if (acc.focusTrigger(item.value, event.key)) event.preventDefault()
        else if (!event.isHeld && isGlassActivateKey(event.key)) {
          event.preventDefault()
          acc.toggleItem(item.value)
        }
      },
      get style(): StyleDesc {
        return {
          display: "flex",
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          height: 52,
          paddingLeft: 18,
          paddingRight: 18,
          cursor: item.disabled() ? "default" : "pointer",
          userSelect: "none",
          ...local.style,
        }
      },
      get children() {
        return [
          textOr(local.children, () => ({
            color: theme.surface.textColor,
            fontSize: 15,
            fontWeight: "600",
          })),
          jsx("text", {
            get style() { return { color: theme.surface.mutedTextColor, fontSize: 14, fontWeight: "600" } },
            get children() { return item.isOpen() ? "−" : "+" },
          }),
        ] as unknown as JSX.Element
      },
    }) as Record<string, unknown>
  )
}

export function GlassAccordionContent(props: HostProps & { keepMounted?: boolean; children?: JSX.Element }): JSX.Element {
  const [local, rest] = splitProps(props, ["keepMounted", "style", "children"])
  const acc = accordionContext("GlassAccordionContent")
  const item = accordionItemContext("GlassAccordionContent")
  const theme = useGlassTheme()
  const keep = () => local.keepMounted ?? acc.keepMounted()
  return createComponent(SolidShow, {
    get when() { return item.isOpen() || keep() },
    get children() {
      return jsx(
        "div",
        mergeProps(rest, {
          get style(): StyleDesc {
            return {
              display: item.isOpen() ? "flex" : "none",
              flexDirection: "column",
              gap: 10,
              paddingLeft: 18,
              paddingRight: 18,
              paddingBottom: 18,
              ...local.style,
            }
          },
          get children() {
            return createComponent(motion.div, {
              get initial() { return theme.reducedMotion ? false : { opacity: 0, top: 10 } },
              get animate() { return { opacity: item.isOpen() ? 1 : 0, top: item.isOpen() ? 0 : 10 } },
              get transition() {
                return {
                  duration: theme.reducedMotion ? 0 : 0.24,
                  delay: theme.reducedMotion ? 0 : 0.04,
                  ease: [0.22, 1.14, 0.36, 1] as [number, number, number, number],
                }
              },
              style: {
                position: "relative",
                display: "flex",
                flexDirection: "column",
                gap: 10,
              },
              get children() {
                return textOr(local.children, () => ({
                  color: theme.surface.mutedTextColor,
                  fontSize: 14,
                }))
              },
            })
          },
        }) as Record<string, unknown>
      )
    },
  })
}

export function GlassAccordionPrevious(props: HostProps & { children?: JSX.Element }): JSX.Element {
  const [local, rest] = splitProps(props, ["onClick", "style", "children", "aria-label"])
  const acc = accordionContext("GlassAccordionPrevious")
  const item = accordionItemContext("GlassAccordionPrevious")
  return createComponent(
    GlassButton,
    mergeProps(rest, {
      size: "sm" as const,
      get "aria-label"() { return local["aria-label"] ?? "Previous" },
      onClick(event: EventPayload) {
        local.onClick?.(event)
        if (!(event as { defaultPrevented?: boolean }).defaultPrevented) acc.openAdjacent(item.value, -1)
      },
      get style(): StyleDesc {
        return { width: 34, paddingLeft: 0, paddingRight: 0, ...local.style }
      },
      get children() { return local.children ?? "‹" },
    }) as GlassButtonProps
  )
}

export function GlassAccordionNext(props: HostProps & { children?: JSX.Element }): JSX.Element {
  const [local, rest] = splitProps(props, ["onClick", "style", "children", "aria-label"])
  const acc = accordionContext("GlassAccordionNext")
  const item = accordionItemContext("GlassAccordionNext")
  return createComponent(
    GlassButton,
    mergeProps(rest, {
      size: "sm" as const,
      get "aria-label"() { return local["aria-label"] ?? "Next" },
      onClick(event: EventPayload) {
        local.onClick?.(event)
        if (!(event as { defaultPrevented?: boolean }).defaultPrevented) acc.openAdjacent(item.value, 1)
      },
      get style(): StyleDesc {
        return { width: 34, paddingLeft: 0, paddingRight: 0, ...local.style }
      },
      get children() { return local.children ?? "›" },
    }) as GlassButtonProps
  )
}

export function GlassAccordionClose(props: HostProps & { children?: JSX.Element }): JSX.Element {
  const [local, rest] = splitProps(props, ["onClick", "style", "children", "aria-label"])
  const acc = accordionContext("GlassAccordionClose")
  const item = accordionItemContext("GlassAccordionClose")
  return createComponent(
    GlassButton,
    mergeProps(rest, {
      size: "sm" as const,
      get "aria-label"() { return local["aria-label"] ?? "Close" },
      onClick(event: EventPayload) {
        local.onClick?.(event)
        if (!(event as { defaultPrevented?: boolean }).defaultPrevented) acc.toggleItem(item.value)
      },
      get style(): StyleDesc {
        return { width: 34, paddingLeft: 0, paddingRight: 0, ...local.style }
      },
      get children() { return local.children ?? "✕" },
    }) as GlassButtonProps
  )
}
