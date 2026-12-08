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
  DATE_REEL,
  GlassSlideDrag,
  composeDateReelValue,
  createAccordionController,
  createDateReelController,
  glassDurationMs,
  isGlassActivateKey,
  parseDateReelValue,
  rankGlassSearchItems,
  setGlassSweepPull,
  sweepFrom,
  sweepPage,
  toggleGlassAccordionValue,
} from "@gpuix/native/glass"
import type {
  AccordionController,
  DateReelColumnSnapshot,
  DateReelColumnType,
  GlassDateReelMode,
  GlassSearchItem,
  GlassSearchLayer,
  GlassSweepFrom,
  GlassSweepStyle,
  GlassTempo,
} from "@gpuix/native/glass"
import type {
  GlassDroplet,
  GlassMaterial,
  GlassProps,
  HostProps,
  KeyEvent,
  StyleDesc,
} from "@gpuix/native/host"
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
  GlassSwap,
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
  style?: GlassSweepStyle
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
  sweep?: boolean | GlassActionSweep
  children?: JSX.Element
}

const ACTION_METRICS = {
  sm: { height: 32, px: 14, fontSize: 13, dropletRadius: 16 },
  md: { height: 40, px: 18, fontSize: 14, dropletRadius: 20 },
  lg: { height: 48, px: 22, fontSize: 15, dropletRadius: 24 },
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
    "onMouseDown",
    "onMouseUp",
    "onMouseLeave",
    "onKeyDown",
    "onKeyUp",
    "onLayout",
    "tabIndex",
    "role",
  ])
  const theme = useGlassTheme()
  const [state, setState] = createSignal<GlassActionState>("idle")
  const [touched, setTouched] = createSignal(false)
  const [pressingIdle, setPressingIdle] = createSignal(false)
  const [pendingPhase, setPendingPhase] = createSignal(0)
  const [successCount, setSuccessCount] = createSignal(0)
  const initialEst = () => {
    const m = ACTION_METRICS[local.size ?? "md"]
    return typeof local.children === "string" || typeof local.children === "number"
      ? Math.max(88, Math.ceil(String(local.children).length * m.fontSize * 0.56) + m.px * 2)
      : 120
  }
  const [width, setWidth] = createSignal(initialEst())
  const [bounds, setBounds] = createSignal<{ x: number; y: number; width: number; height: number }>()
  let resetTimer: ReturnType<typeof setTimeout> | undefined
  let pending = false
  let runId = 0
  let alive = true
  onCleanup(() => {
    alive = false
    if (resetTimer !== undefined) clearTimeout(resetTimer)
  })

  createEffect(() => {
    if (local.disabled || state() !== "idle") setPressingIdle(false)
  })

  createEffect(() => {
    if (state() !== "pending" || theme.reducedMotion) {
      setPendingPhase(0)
      return
    }
    const timer = setInterval(() => setPendingPhase((p) => (p + 1) % 3), 180)
    onCleanup(() => clearInterval(timer))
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
      setPressingIdle(false)
      setState("idle")
    }
  })

  const runAction = (event: EventPayload) => {
    local.onClick?.(event)
    if (local.disabled || pending || state() === "success") return
    if (resetTimer !== undefined) {
      clearTimeout(resetTimer)
      resetTimer = undefined
    }
    const myRun = ++runId
    pending = true
    setPressingIdle(false)
    setTouched(true)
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
    const sweepCfg = local.sweep === true ? {} : local.sweep || undefined
    if (outcome && typeof (outcome as Promise<unknown>).then === "function") {
      setState("pending")
      const work = outcome as Promise<unknown>
      if (sweepCfg) {
        const b = bounds()
        sweepPage({
          ...(b
            ? sweepFrom(b, sweepCfg.from ?? "center")
            : { from: sweepCfg.from ?? "center" }),
          style: sweepCfg.style,
          colors: sweepCfg.colors,
          work,
          change: sweepCfg.change ?? (() => {}),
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
    if (sweepCfg) {
      const b = bounds()
      sweepPage({
        ...(b ? sweepFrom(b, sweepCfg.from ?? "center") : { from: sweepCfg.from ?? "center" }),
        style: sweepCfg.style,
        colors: sweepCfg.colors,
        work: Promise.resolve(outcome),
        change: sweepCfg.change ?? (() => {}),
        reducedMotion: theme.reducedMotion,
      })
    }
    settleSuccess()
  }

  const metrics = () => ACTION_METRICS[local.size ?? "md"]
  const merged = () => state() === "pending" || state() === "success"
  const arrowTucked = () => merged() || pressingIdle()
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

  const activeLabel = () => {
    const s = state()
    return s === "pending"
      ? (local.pendingLabel ?? "Working...")
      : s === "success"
        ? (local.successLabel ?? "Done")
        : s === "error"
          ? (local.errorLabel ?? "Try again")
          : local.children
  }

  const durLabel = () => (theme.reducedMotion ? 0 : 0.22)
  const durSlide = () => (theme.reducedMotion ? 0 : 0.28)
  const easeCurve: [number, number, number, number] = [0.22, 1, 0.36, 1]

  return jsx("div", {
    style: {
      position: "relative",
      display: "flex",
      flexDirection: "row",
      alignItems: "center",
      alignSelf: "flex-start",
    },
    get children() {
      const gap = 8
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
            get animateBounds() { return !theme.reducedMotion },
            get pulse() { return successCount() },
            pulseHold: 0.45,
            get droplets(): GlassDroplet[] | undefined {
              if (merged()) return undefined
              const r = metrics().dropletRadius
              return [{ x: width() * 0.5 + r + gap, y: 0, radius: r, softness: 32 }]
            },
            get interactive() { return !local.disabled && state() !== "pending" },
            get disabled() { return Boolean(local.disabled) },
            get role() { return local.role ?? "button" },
            get tabIndex() {
              return local.disabled ? -1 : (local.tabIndex ?? 0)
            },
            get "aria-disabled"() { return Boolean(local.disabled || state() === "pending") || undefined },
            onLayout: handleLayout,
            onMouseDown(e: EventPayload) {
              local.onMouseDown?.(e)
              if (!local.disabled && e.button === 0 && !merged()) setPressingIdle(true)
            },
            onMouseUp(e: EventPayload) {
              local.onMouseUp?.(e)
              setPressingIdle(false)
            },
            onMouseLeave(e: EventPayload) {
              local.onMouseLeave?.(e)
              setPressingIdle(false)
            },
            get style(): StyleDesc {
              const m = metrics()
              return {
                display: "flex",
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "center",
                gap: 0,
                height: m.height,
                paddingLeft: m.px,
                paddingRight: m.px,
                borderRadius: GLASS_RADII.pill,
                cursor: local.disabled || state() === "pending" || state() === "success" ? "default" : "pointer",
                opacity: local.disabled ? 0.52 : 1,
                userSelect: "none",
                ...local.style,
              }
            },
            get children() {
              const labelNode = () => textOr(activeLabel(), () => ({
                color: textColor(),
                fontSize: metrics().fontSize,
                fontWeight: "600",
              }))

              const labelSlot = createComponent(SolidShow, {
                get when() { return state() },
                keyed: true,
                children: () => createComponent(motion.div, {
                  get initial() { return touched() && !theme.reducedMotion ? { opacity: 0, top: 4 } : false },
                  animate: { opacity: 1, top: 0 },
                  get transition() { return { duration: theme.reducedMotion ? 0 : 0.2, ease: easeCurve } },
                  style: {
                    position: "relative",
                    display: "flex",
                    flexDirection: "row",
                    alignItems: "center",
                    flexShrink: 0,
                  },
                  get children() { return labelNode() },
                }),
              })

              const glyphSlot = createComponent(motion.div, {
                initial: false,
                get animate() {
                  const st = state()
                  const has = st === "pending" || st === "success" || st === "error"
                  return { width: has ? 22 : 0, opacity: has ? 1 : 0 }
                },
                get transition() { return { duration: durLabel(), ease: easeCurve } },
                style: {
                  display: "flex",
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "flex-end",
                  overflow: "hidden",
                  flexShrink: 0,
                },
                get children() {
                  const st = state()
                  if (st === "pending") {
                    return jsx("div", {
                      style: { display: "flex", flexDirection: "row", alignItems: "center", gap: 2 },
                      get children() {
                        return [0, 1, 2].map((idx) =>
                          jsx("div", {
                            get style(): StyleDesc {
                              return {
                                width: 3,
                                height: 3,
                                borderRadius: GLASS_RADII.pill,
                                backgroundColor: textColor(),
                                opacity: pendingPhase() === idx ? 1 : 0.35,
                              }
                            },
                          })
                        ) as unknown as JSX.Element
                      },
                    })
                  }
                  if (st === "success" || st === "error") {
                    return jsx("text", {
                      get style() { return { color: textColor(), fontSize: metrics().fontSize, fontWeight: "700" } },
                      children: st === "success" ? "✓" : "!",
                    })
                  }
                  return null
                },
              })

              return [labelSlot, glyphSlot] as unknown as JSX.Element
            },
          }) as GlassLayerProps
        ),
        createComponent(motion.div, {
          initial: false,
          get animate() {
            return { width: merged() ? 0 : metrics().dropletRadius * 2 + gap }
          },
          get transition() {
            return { duration: durSlide(), ease: easeCurve }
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
              right: arrowTucked() ? 14 : 0,
              opacity: arrowTucked() ? 0 : 1,
            }
          },
          get transition() {
            return { duration: theme.reducedMotion ? 0 : pressingIdle() ? 0.14 : durSlide(), ease: easeCurve }
          },
          get style(): StyleDesc {
            const mm = metrics()
            return {
              position: "absolute",
              right: 0,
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
  const resolvedTempo = useGlassTempo(() => props.tempo)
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

  const clearAfterAction = () => {
    setQuery("")
    props.onQueryChange?.("")
  }

  const triggerHit = (hit: SearchHit) => {
    if (hit.item.disabled || !props.onAction) return
    const res = props.onAction(hit.item, hit.layer)
    if (res && typeof (res as Promise<unknown>).then === "function") {
      setPendingItemValue(hit.item.value)
      void (res as Promise<unknown>).then(
        () => {
          setPendingItemValue(null)
          clearAfterAction()
        },
        () => setPendingItemValue(null)
      )
    } else {
      clearAfterAction()
    }
  }

  const mat = () => props.material ?? "clear"
  const hoverBg = () =>
    theme.appearance === "dark" ? "rgba(255, 255, 255, 0.14)" : "rgba(15, 23, 42, 0.08)"
  const showPopup = () => query().trim().length > 0 || (focused() && hits().length > 0)
  const exitMs = () => (theme.reducedMotion ? 0 : glassDurationMs(120, 80, resolvedTempo()))
  const [popupMounted, setPopupMounted] = createSignal(showPopup())
  createEffect(() => {
    if (showPopup()) {
      setPopupMounted(true)
      return
    }
    const ms = exitMs()
    if (ms <= 0) {
      setPopupMounted(false)
      return
    }
    const t = setTimeout(() => setPopupMounted(false), ms)
    onCleanup(() => clearTimeout(t))
  })
  const leavingPopup = () => popupMounted() && !showPopup()
  const rowHighlightSec = () =>
    theme.reducedMotion ? 0 : glassDurationMs(140, 90, resolvedTempo()) / 1000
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
                get tempo() { return resolvedTempo() },
                get animateBounds() { return !theme.reducedMotion },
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
                        } else if (
                          (event.key === "right" || event.key === "ArrowRight") &&
                          showPopup() &&
                          list.length > 0
                        ) {
                          const top = list[highlightedIndex()] ?? list[0]
                          if (top && top.item.label !== query()) {
                            event.preventDefault()
                            setQuery(top.item.label)
                            props.onQueryChange?.(top.item.label)
                          }
                        } else if (
                          (event.key === "backspace" || event.key === "Backspace") &&
                          query().length === 0 &&
                          activeLayerValue() !== null
                        ) {
                          event.preventDefault()
                          selectLayer(null)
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
                          duration: theme.reducedMotion
                            ? 0
                            : glassDurationMs(280, 180, resolvedTempo()) / 1000,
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
                            duration: theme.reducedMotion
                              ? 0
                              : glassDurationMs(300, 190, resolvedTempo()) / 1000,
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
          get when() { return popupMounted() },
          get children() {
            return jsx("anchored", {
              side: "bottom",
              align: "start",
              gap: 8,
              fit: "snap",
              snapMargin: 8,
              deferred: true,
              priority: 1,
              get occlude() { return !leavingPopup() },
              get style(): StyleDesc {
                return {
                  backgroundColor: "transparent",
                  pointerEvents: leavingPopup() ? "none" : undefined,
                }
              },
              get children() {
                return createComponent(motion.div, {
                  get initial() {
                    return theme.reducedMotion || props.arrive === false
                      ? false
                      : { opacity: 0, top: -4 }
                  },
                  get animate() {
                    return leavingPopup() ? { opacity: 0, top: -6 } : { opacity: 1, top: 0 }
                  },
                  get transition() {
                    return {
                      duration: leavingPopup() ? exitMs() / 1000 : rowHighlightSec(),
                      ease: [0.22, 1, 0.36, 1] as [number, number, number, number],
                    }
                  },
                  get style(): StyleDesc {
                    return {
                      position: "relative",
                      backgroundColor: "transparent",
                      pointerEvents: leavingPopup() ? "none" : undefined,
                    }
                  },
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
                      get role() { return leavingPopup() ? undefined : "listbox" },
                      get "aria-label"() {
                        return leavingPopup() ? undefined : (props.label ?? "Search results")
                      },
                      get "aria-hidden"() { return leavingPopup() || undefined },
                      cohesion: 48,
                      cohesionGroup,
                      cohesionMode: "transient",
                      get tempo() { return resolvedTempo() },
                      get morphFrom() {
                        return theme.reducedMotion || props.arrive === false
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
                                      position: "relative",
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
                                      backgroundColor: "transparent",
                                      opacity: hit.item.disabled ? 0.45 : 1,
                                      cursor: hit.item.disabled ? "default" : "pointer",
                                    }
                                  },
                                  get children() {
                                    return [
                                      createComponent(motion.div, {
                                        initial: false,
                                        get animate() {
                                          return { opacity: idx() === highlightedIndex() ? 1 : 0 }
                                        },
                                        get transition() {
                                          return { duration: rowHighlightSec(), ease: "easeOut" as const }
                                        },
                                        get style(): StyleDesc {
                                          return {
                                            position: "absolute",
                                            top: 0,
                                            right: 0,
                                            bottom: 0,
                                            left: 0,
                                            borderRadius: 12,
                                            backgroundColor: hoverBg(),
                                            pointerEvents: "none",
                                          }
                                        },
                                      }),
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
    "onMouseEnter",
    "onMouseLeave",
    "onFocus",
    "onBlur",
    "onKeyDown",
  ])
  const theme = useGlassTheme()
  const [state, setState] = createSignal<GlassSlideState>("idle")
  const [progress, setProgress] = createSignal(0)
  const [overshoot, setOvershoot] = createSignal(0)
  const [trackLayout, setTrackLayout] = createSignal<{ x: number; width: number } | null>(null)
  const [hoveredOrFocused, setHoveredOrFocused] = createSignal(false)
  const [hintPulse, setHintPulse] = createSignal(0)
  const [confirmPulse, setConfirmPulse] = createSignal(0)
  const drag = new GlassSlideDrag()
  let resetTimer: ReturnType<typeof setTimeout> | undefined
  let hintTimer: ReturnType<typeof setTimeout> | undefined
  let alive = true
  onCleanup(() => {
    alive = false
    if (resetTimer !== undefined) clearTimeout(resetTimer)
    if (hintTimer !== undefined) clearTimeout(hintTimer)
    setGlassSweepPull(0)
  })

  createEffect(() => {
    if (local.disabled && drag.isActive()) {
      drag.cancel()
      setProgress(0)
      setOvershoot(0)
      setGlassSweepPull(0)
      setState("idle")
    }
  })

  createEffect(() => {
    if (!local.hint || !hoveredOrFocused() || state() !== "idle" || local.disabled || theme.reducedMotion) {
      setHintPulse(0)
      return
    }
    setHintPulse(6)
    hintTimer = setTimeout(() => {
      if (alive) setHintPulse(0)
    }, 240)
    onCleanup(() => {
      if (hintTimer !== undefined) {
        clearTimeout(hintTimer)
        hintTimer = undefined
      }
    })
  })

  const metrics = () => SLIDE_METRICS[local.size ?? "md"]
  const trackWidth = () => {
    const sw = typeof local.style?.width === "number" && local.style.width > 0 ? local.style.width : undefined
    return trackLayout()?.width ?? sw ?? 280
  }
  const travelWidth = () => {
    const m = metrics()
    return Math.max(1, trackWidth() - m.thumbSize - m.pad * 2)
  }
  const threshold = () => local.threshold ?? 0.9
  const locked = () => Boolean(local.disabled) || state() === "pending" || state() === "success"
  const thumbLeft = () => metrics().pad + progress() * travelWidth()
  const visualThumbLeft = () =>
    thumbLeft() +
    (state() === "dragging" && !theme.reducedMotion ? overshoot() : 0) +
    (state() === "idle" && !theme.reducedMotion ? hintPulse() : 0)

  const triggerConfirm = () => {
    if (state() === "pending" || state() === "success") return
    setGlassSweepPull(0)
    setOvershoot(0)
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
      setConfirmPulse((n) => n + 1)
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
    setOvershoot(0)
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
      get pulse() { return confirmPulse() },
      pulseHold: 0.35,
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
        if (typeof e.x === "number" && typeof e.width === "number" && e.width > 0) {
          setTrackLayout((prev) =>
            prev && Math.abs(prev.x - e.x!) < 0.5 && Math.abs(prev.width - e.width!) < 0.5
              ? prev
              : { x: e.x!, width: e.width! }
          )
        }
      },
      onMouseEnter(e: EventPayload) {
        local.onMouseEnter?.(e)
        setHoveredOrFocused(true)
      },
      onMouseLeave(e: EventPayload) {
        local.onMouseLeave?.(e)
        setHoveredOrFocused(false)
      },
      onFocus(e: EventPayload) {
        local.onFocus?.(e)
        setHoveredOrFocused(true)
      },
      onBlur(e: EventPayload) {
        local.onBlur?.(e)
        setHoveredOrFocused(false)
      },
      onMouseDown(e: EventPayload) {
        local.onMouseDown?.(e)
        if (locked() || e.button !== 0 || typeof e.x !== "number") return
        const originX = trackLayout()?.x ?? 0
        const absThumbLeft = originX + thumbLeft()
        if (e.x < absThumbLeft - 12 || e.x > absThumbLeft + metrics().thumbSize + 12) return
        drag.start(e.x, progress())
        setState("dragging")
      },
      onMouseMove(e: EventPayload) {
        local.onMouseMove?.(e)
        if (locked() || !drag.isActive() || typeof e.x !== "number") return
        const next = drag.move(e.x, travelWidth())
        if (next === undefined) return
        setProgress(next)
        setOvershoot(drag.getOvershoot())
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
          const next = Math.min(1, Number((progress() + 0.1).toFixed(4)))
          setProgress(next)
          setGlassSweepPull(next)
          if (next >= threshold()) triggerConfirm()
        } else if (event.key === "pageup" || event.key === "PageUp") {
          event.preventDefault()
          const next = Math.min(1, Number((progress() + 0.25).toFixed(4)))
          setProgress(next)
          setGlassSweepPull(next)
          if (next >= threshold()) triggerConfirm()
        } else if (event.key === "left" || event.key === "ArrowLeft") {
          event.preventDefault()
          const next = Math.max(0, Number((progress() - 0.1).toFixed(4)))
          setProgress(next)
          setGlassSweepPull(next)
          if (next === 0) setState("idle")
        } else if (event.key === "pagedown" || event.key === "PageDown") {
          event.preventDefault()
          const next = Math.max(0, Number((progress() - 0.25).toFixed(4)))
          setProgress(next)
          setGlassSweepPull(next)
          if (next === 0) setState("idle")
        } else if (event.key === "home" || event.key === "Home") {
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
          cursor: locked() ? "default" : state() === "dragging" ? "grabbing" : "grab",
          opacity: local.disabled ? 0.5 : 1,
          overflow: "hidden",
          userSelect: "none",
          ...local.style,
        }
      },
      get children() {
        const showFill = () => (local.fill ?? true) || state() === "success"
        const easeCurve: [number, number, number, number] = [0.22, 1, 0.36, 1]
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
              return createComponent(motion.div, {
                initial: false,
                get animate() {
                  const m = metrics()
                  const s = state()
                  const p = progress()
                  const fw = Math.max(m.thumbSize, visualThumbLeft() + m.thumbSize - m.pad)
                  return {
                    width: s === "success" ? trackWidth() - m.pad * 2 : fw,
                    opacity: s === "success" ? 0.92 : p <= 0.02 ? 0 : Math.min(0.88, 0.16 + p * 0.72),
                  }
                },
                get transition() {
                  return {
                    duration: state() === "dragging" || theme.reducedMotion ? 0 : 0.24,
                    ease: easeCurve,
                  }
                },
                get style(): StyleDesc {
                  const m = metrics()
                  return {
                    position: "absolute",
                    left: m.pad,
                    top: m.pad,
                    height: m.thumbSize,
                    borderRadius: GLASS_RADII.pill,
                    backgroundColor: local.fillColor ?? "#3291FF",
                    pointerEvents: "none",
                  }
                },
              })
            },
          }),
          createComponent(motion.div, {
            initial: false,
            get animate() {
              const s = state()
              const p = progress()
              return {
                opacity: s === "dragging" ? Math.max(0.24, 1 - p * 0.76) : 1,
                left: s === "dragging" ? Math.round(p * 10) : 0,
              }
            },
            get transition() {
              return {
                duration: state() === "dragging" || theme.reducedMotion ? 0 : 0.2,
                ease: easeCurve,
              }
            },
            style: {
              position: "relative",
              display: "flex",
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "center",
              pointerEvents: "none",
            },
            get children() {
              return [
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
                  get when() {
                    return (
                      (local.shimmer ?? true) &&
                      state() === "idle" &&
                      !local.disabled &&
                      !theme.reducedMotion &&
                      hoveredOrFocused()
                    )
                  },
                  get children() {
                    return createComponent(motion.div, {
                      initial: { left: -48, opacity: 0.7 },
                      get animate() { return { left: trackWidth() - 60, opacity: 0 } },
                      transition: { duration: 0.75, ease: easeCurve },
                      get style(): StyleDesc {
                        return {
                          position: "absolute",
                          top: -4,
                          width: 48,
                          height: metrics().fontSize + 8,
                          borderRadius: GLASS_RADII.pill,
                          backgroundColor: "rgba(255, 255, 255, 0.22)",
                          pointerEvents: "none",
                        }
                      },
                    })
                  },
                }),
              ] as unknown as JSX.Element
            },
          }),
          jsx("div", {
            get style(): StyleDesc {
              const m = metrics()
              return {
                position: "absolute",
                left: visualThumbLeft(),
                top: m.pad,
                width: m.thumbSize,
                height: m.thumbSize,
                pointerEvents: "none",
              }
            },
            get children() {
              return [
                createComponent(motion.div, {
                  initial: false,
                  get animate() { return { opacity: state() === "success" ? 0 : 1 } },
                  get transition() { return { duration: theme.reducedMotion ? 0 : 0.22, ease: easeCurve } },
                  style: { position: "absolute", left: 0, right: 0, top: 0, bottom: 0, pointerEvents: "none" },
                  get children() {
                    return createComponent(GlassLayer, {
                      reducedTransparency: true,
                      openOpacity: 0,
                      surfaceColor: "#ffffff",
                      borderWidth: 0,
                      outlineWidth: 0,
                      shadowOpacity: 0.04,
                      shadowSoftness: 10,
                      shadowOffset: 4,
                      get motionPosition() { return { x: visualThumbLeft(), y: metrics().pad } },
                      get motionMode() { return state() === "dragging" ? "drag" : "slide" },
                      get pressed() { return state() === "dragging" },
                      get disabled() { return local.disabled },
                      interactive: false,
                      get style(): StyleDesc {
                        const m = metrics()
                        return {
                          width: m.thumbSize,
                          height: m.thumbSize,
                          borderRadius: GLASS_RADII.thumb,
                          pointerEvents: "none",
                        }
                      },
                    })
                  },
                }),
                createComponent(GlassLayer, {
                  defaults: GLASS_OPTICS_PRESETS.thumb,
                  variant: "lens",
                  bendMode: "bezel",
                  tintColor: "#ffffff",
                  restFrost: 0,
                  restOpacity: 0,
                  get openOpacity() { return state() === "success" ? 0 : 1 },
                  pressScale: 0.28,
                  travelScale: { x: 0.24, y: 0.24 },
                  get mirror() { return local.mirror ? 1.25 : 0.4 },
                  get pulse() { return confirmPulse() },
                  pulseHold: 0.28,
                  get motionPosition() { return { x: visualThumbLeft(), y: metrics().pad } },
                  get motionMode() { return state() === "dragging" ? "drag" : "slide" },
                  get pressed() { return state() === "dragging" },
                  cursorLight: true,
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
                    if (state() === "success") {
                      return jsx("text", {
                        get style() { return { color: "#ffffff", fontSize: metrics().fontSize, fontWeight: "700" } },
                        children: "✓",
                      })
                    }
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
                }),
              ] as unknown as JSX.Element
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
  bounce(): boolean
  keepMounted(): boolean
  tint(): number | undefined
  blur(): number | undefined
  optics(): GlassProps["optics"] | undefined
  tempo(): GlassTempo
  itemOrder(): string[]
  registerItemOrder(itemValue: string): () => void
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
  const [itemOrder, setItemOrder] = createSignal<string[]>([])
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
    bounce: () => props.bounce ?? true,
    keepMounted: () => props.keepMounted ?? false,
    tint: () => props.tint,
    blur: () => props.blur,
    optics: () => props.optics,
    tempo: resolvedTempo,
    itemOrder,
    registerItemOrder(itemValue: string) {
      setItemOrder((prev) => (prev.includes(itemValue) ? prev : [...prev, itemValue]))
      return () => {
        setItemOrder((prev) => prev.filter((v) => v !== itemValue))
      }
    },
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
            alignItems: state.variant() === "pills" ? "flex-start" : "stretch",
            gap: state.variant() === "pills" ? 12 : 2,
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
          alignItems: acc.variant() === "pills" ? "flex-start" : "stretch",
          gap: acc.variant() === "pills" ? 12 : 2,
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
  const theme = useGlassTheme()
  onCleanup(acc.registerItemOrder(local.value))
  const isOpen = () => acc.value().includes(local.value)
  const disabled = () => acc.disabled() || Boolean(local.disabled)
  const [togglePulse, setTogglePulse] = createSignal(0)
  let prevOpen = isOpen()
  createEffect(() => {
    const open = isOpen()
    if (open !== prevOpen) {
      prevOpen = open
      setTogglePulse((n) => n + 1)
    }
  })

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
          get tempo() { return acc.tempo() },
          get pulse() { return acc.bounce() ? togglePulse() : 0 },
          get animateBounds() { return !theme.reducedMotion },
          get disabled() { return disabled() },
          get style(): StyleDesc {
            const tiles = acc.variant() === "tiles"
            const r = tiles ? GLASS_RADII.accordionTile : GLASS_RADII.accordionPill
            let tl: number = r
            let tr: number = r
            let bl: number = r
            let br: number = r
            if (tiles && !isOpen()) {
              const order = acc.itemOrder()
              const idx = order.indexOf(local.value)
              const vals = acc.value()
              if (idx !== -1) {
                const prevTouching = idx > 0 && !vals.includes(order[idx - 1]!)
                const nextTouching = idx < order.length - 1 && !vals.includes(order[idx + 1]!)
                const topR = prevTouching ? 0 : r
                const bottomR = nextTouching ? 0 : r
                tl = topR
                tr = topR
                bl = bottomR
                br = bottomR
              }
            }
            return {
              display: "flex",
              flexDirection: "column",
              borderRadius: r,
              borderTopLeftRadius: tl,
              borderTopRightRadius: tr,
              borderBottomLeftRadius: bl,
              borderBottomRightRadius: br,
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
                  duration: theme.reducedMotion
                    ? 0
                    : glassDurationMs(240, 150, acc.tempo()) / 1000,
                  delay: theme.reducedMotion ? 0 : 0.04,
                  ease: (acc.bounce() ? [0.22, 1.14, 0.36, 1] : [0.22, 1, 0.36, 1]) as [
                    number,
                    number,
                    number,
                    number,
                  ],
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

// ── GlassDateReel ────────────────────────────────────────────────────

export { DATE_REEL }
export type { GlassDateReelMode }

export interface GlassDateReelProps {
  mode?: GlassDateReelMode
  value?: string
  defaultValue?: string
  onValueChange?: (value: string) => void
  min?: string
  max?: string
  hourCycle?: 12 | 24
  locale?: string
  minuteStep?: number
  disabled?: boolean
  readOnly?: boolean
  material?: GlassMaterial
  style?: StyleDesc
  "aria-label"?: string
}

const SOLID_COLUMN_MIN_WIDTH: Record<DateReelColumnType, number> = {
  month: 62,
  day: 44,
  year: 68,
  hour: 44,
  minute: 44,
  second: 44,
  dayPeriod: 54,
}

const SOLID_COLUMN_ARIA_LABEL: Record<DateReelColumnType, string> = {
  month: "Month",
  day: "Day",
  year: "Year",
  hour: "Hour",
  minute: "Minute",
  second: "Second",
  dayPeriod: "AM/PM",
}

export function GlassDateReel(props: GlassDateReelProps): JSX.Element {
  const theme = useGlassTheme()
  const mode = () => props.mode ?? "datetime"
  const minuteStep = () => props.minuteStep ?? 1
  const locale = () => props.locale ?? "en-US"
  const material = () => props.material ?? "tinted"
  const isControlled = () => props.value !== undefined
  const [internalValue, setInternalValue] = createSignal<string>(
    props.defaultValue ??
      composeDateReelValue(parseDateReelValue(undefined, mode(), minuteStep()), mode())
  )
  const resolvedValue = () => (isControlled() ? props.value! : internalValue())

  const thisYear = new Date().getFullYear()
  const years = createMemo<[number, number]>(() => {
    const minY = props.min ? Number(props.min.slice(0, 4)) || thisYear - 25 : thisYear - 25
    const maxY = props.max ? Number(props.max.slice(0, 4)) || thisYear + 15 : thisYear + 15
    return [minY, Math.max(minY, maxY)]
  })

  const [snapshots, setSnapshots] = createSignal<DateReelColumnSnapshot[]>([])
  const [focusedCol, setFocusedCol] = createSignal<DateReelColumnType | null>(null)
  const colCenterY: Record<string, number> = {}
  let draggingCol: DateReelColumnType | null = null

  const controller = createDateReelController({
    mode: mode(),
    value: resolvedValue(),
    locale: locale(),
    minuteStep: minuteStep(),
    years: years(),
    hourCycle: props.hourCycle,
    reducedMotion: theme.reducedMotion,
    onCommit(nextIso) {
      if (!isControlled()) setInternalValue(nextIso)
      props.onValueChange?.(nextIso)
    },
    onFrame(nextSnaps) {
      setSnapshots(nextSnaps)
    },
  })
  setSnapshots(controller.getSnapshots())
  onCleanup(() => controller.dispose())

  createEffect(() => {
    controller.sync({
      mode: mode(),
      value: resolvedValue(),
      locale: locale(),
      minuteStep: minuteStep(),
      years: years(),
      hourCycle: props.hourCycle,
      reducedMotion: theme.reducedMotion,
    })
  })

  const height = Math.round(2 * DATE_REEL.radius * DATE_REEL.row)
  const bandTop = Math.round(height * 0.5 - DATE_REEL.row * 0.5)

  return createComponent(GlassLayer, {
    defaults: GLASS_OPTICS_PRESETS.card,
    get variant() { return material() },
    get material() { return material() },
    bendMode: "radial",
    get tintAlpha() { return material() === "tinted" ? theme.surface.tintedAlpha : 0.06 },
    role: "group",
    get "aria-label"() { return props["aria-label"] ?? "Date and time" },
    get style(): StyleDesc {
      return {
        position: "relative",
        display: "flex",
        flexDirection: "row",
        alignItems: "center",
        alignSelf: "flex-start",
        paddingLeft: 10,
        paddingRight: 10,
        paddingTop: 4,
        paddingBottom: 4,
        borderRadius: 22,
        opacity: props.disabled ? 0.5 : 1,
        ...props.style,
      }
    },
    get children() {
      return [
        jsx("div", {
          "aria-hidden": true,
          get style(): StyleDesc {
            return {
              position: "absolute",
              left: 8,
              right: 8,
              top: bandTop + 4,
              height: DATE_REEL.row,
              borderRadius: 12,
              backgroundColor:
                theme.appearance === "dark" ? "rgba(255, 255, 255, 0.12)" : "rgba(15, 23, 42, 0.06)",
              pointerEvents: "none",
            }
          },
        }),
        renderFor({
          get each() { return snapshots().map((c) => c.type) },
          children(type) {
            const col = () => snapshots().find((c) => c.type === type)
            const drumColor = () =>
              theme.appearance === "dark" ? "rgba(226, 232, 240, 0.62)" : "rgba(51, 65, 85, 0.72)"
            return jsx("div", {
              role: "spinbutton",
              get tabIndex() { return props.disabled ? -1 : 0 },
              get "aria-label"() { return SOLID_COLUMN_ARIA_LABEL[type] },
              get "aria-valuenow"() { return col()?.spec.value },
              get "aria-valuetext"() {
                const c = col()
                return c ? c.spec.label(c.spec.value) : ""
              },
              get "aria-disabled"() { return props.disabled || undefined },
              onLayout(event: EventPayload) {
                if (typeof event.y === "number" && typeof event.height === "number") {
                  colCenterY[type] = event.y + event.height * 0.5
                }
              },
              onMouseDown(event: EventPayload) {
                if (props.disabled || props.readOnly || event.button !== 0 || typeof event.y !== "number") return
                draggingCol = type
                controller.startDrag(type, event.y)
              },
              onMouseMove(event: EventPayload) {
                if (draggingCol !== type || typeof event.y !== "number") return
                controller.moveDrag(type, event.y)
              },
              onMouseUp(event: EventPayload) {
                if (draggingCol !== type) return
                draggingCol = null
                controller.endDrag(type, typeof event.y === "number" ? event.y : 0, colCenterY[type])
              },
              onMouseLeave(event: EventPayload) {
                if (draggingCol !== type) return
                draggingCol = null
                controller.endDrag(type, typeof event.y === "number" ? event.y : 0, colCenterY[type])
              },
              onScroll(event: EventPayload) {
                if (props.disabled || props.readOnly || typeof event.deltaY !== "number" || event.deltaY === 0) {
                  return
                }
                controller.wheel(type, event.deltaY)
                ;(event as { preventDefault?: () => void }).preventDefault?.()
              },
              onFocus() { setFocusedCol(type) },
              onBlur() { setFocusedCol((p) => (p === type ? null : p)) },
              onKeyDown(event: KeyEvent) {
                if (props.disabled || props.readOnly) return
                let handled = true
                if (event.key === "up" || event.key === "arrowUp" || event.key === "ArrowUp") {
                  controller.stepBy(type, 1)
                } else if (event.key === "down" || event.key === "arrowDown" || event.key === "ArrowDown") {
                  controller.stepBy(type, -1)
                } else if (event.key === "pageUp" || event.key === "PageUp") {
                  controller.stepBy(type, type === "year" ? 5 : 3)
                } else if (event.key === "pageDown" || event.key === "PageDown") {
                  controller.stepBy(type, type === "year" ? -5 : -3)
                } else if (event.key === "home" || event.key === "Home") {
                  controller.setEdge(type, "first")
                } else if (event.key === "end" || event.key === "End") {
                  controller.setEdge(type, "last")
                } else {
                  handled = false
                }
                if (handled) event.preventDefault()
              },
              get style(): StyleDesc {
                const c = col()
                const focused = focusedCol() === type
                return {
                  position: "relative",
                  height,
                  minWidth: SOLID_COLUMN_MIN_WIDTH[type] ?? 48,
                  paddingLeft: 6,
                  paddingRight: 6,
                  overflow: "hidden",
                  cursor: props.disabled ? "default" : c?.dragging ? "grabbing" : "grab",
                  userSelect: "none",
                  borderRadius: 12,
                  borderWidth: focused ? 1 : 0,
                  borderColor: focused ? "#3291FF" : "transparent",
                }
              },
              get children() {
                const c = col()
                if (!c) return [] as unknown as JSX.Element
                const outerRows = c.rows
                  .filter((r) => r.visible)
                  .map((r) =>
                    jsx("div", {
                      style: {
                        position: "absolute",
                        left: 0,
                        right: 0,
                        top: bandTop + r.offsetY,
                        height: DATE_REEL.row,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        opacity: r.opacity,
                        pointerEvents: "none",
                      },
                      children: jsx("text", {
                        style: {
                          fontSize: Math.max(10.5, 16 * r.scaleX),
                          fontWeight: "500",
                          color: drumColor(),
                        },
                        children: r.text,
                      }),
                    })
                  )
                const lensRows = jsx("div", {
                  "aria-hidden": true,
                  style: {
                    position: "absolute",
                    left: 0,
                    right: 0,
                    top: bandTop,
                    height: DATE_REEL.row,
                    overflow: "hidden",
                    pointerEvents: "none",
                  },
                  children: c.rows
                    .filter((r) => r.visible && Math.abs(r.offsetY) < DATE_REEL.row * 1.15)
                    .map((r) =>
                      jsx("div", {
                        style: {
                          position: "absolute",
                          left: 0,
                          right: 0,
                          top: r.offsetY,
                          height: DATE_REEL.row,
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          opacity: r.lensOpacity,
                          pointerEvents: "none",
                        },
                        children: jsx("text", {
                          style: {
                            fontSize: 17,
                            fontWeight: "700",
                            color: theme.surface.textColor,
                          },
                          children: r.text,
                        }),
                      })
                    ) as unknown as JSX.Element,
                })
                return [...outerRows, lensRows] as unknown as JSX.Element
              },
            })
          },
        }),
      ] as unknown as JSX.Element
    },
  })
}
