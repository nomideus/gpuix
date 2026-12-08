/**
 * Core Liquid Glass components over the native `<glass>` element for `@gpuix/solid`.
 */

import {
  For,
  children as solidChildren,
  createComponent,
  createContext,
  createEffect,
  createMemo,
  createRenderEffect,
  createSignal,
  mergeProps,
  onCleanup,
  Show,
  splitProps,
  useContext,
  type JSX,
} from "solid-js"
import type { EventPayload } from "@gpuix/native"
import {
  GLASS_OPTICS_PRESETS,
  GLASS_RADII,
  GLASS_SURFACES,
  GLASS_TABS_TIMING,
  GlassSwitchDrag,
  QUICK,
  clampGlassSliderValue,
  computeTabDragLens,
  createAlertDialogController,
  createConfirm,
  createDialogController,
  glassDurationMs,
  glassSliderKeyValue,
  glassTabDirection,
  glassTempo,
  isGlassActivateKey,
  nextGlassTab,
  onGlassTempo,
  resolveGlassLayerProps,
  resolveGlassTempo,
  setGlassTempo,
} from "@gpuix/native/glass"
import type {
  DialogController,
  DialogOpenChangeDetails,
  GlassAppearance,
  GlassLayerVariant,
  GlassSurfaceTokens,
  GlassTempo,
  TabDragLensResult,
} from "@gpuix/native/glass"
import type {
  GlassDroplet,
  GlassGroupProps,
  GlassMorphFrom,
  GlassProps,
  HostProps,
  KeyEvent,
  StyleDesc,
} from "@gpuix/native/host"
import { isHostElement, setHostStyleOverlay, type HostElement } from "../../host.js"
import { useGpuixRequired } from "../../root.js"
import { jsx, type SolidHostProps } from "../../jsx-runtime.js"
import { buttonProps } from "../button.js"
import {
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogDescription,
  DialogPopup,
  DialogPortal,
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
import { renderSlot } from "../floating.js"
import { motion } from "../motion.js"

export {
  GLASS_OPTICS_PRESETS,
  GLASS_RADII,
  GLASS_SURFACES,
  QUICK,
  createAlertDialogController,
  createConfirm,
  createDialogController,
  glassDurationMs,
  glassTempo,
  onGlassTempo,
  resolveGlassTempo,
  setGlassTempo,
}
export type {
  DialogController,
  DialogOpenChangeDetails,
  GlassAppearance,
  GlassLayerVariant,
  GlassPresetName,
  GlassSurfaceTokens,
  GlassTempo,
  TabDragLensResult,
} from "@gpuix/native/glass"

export const SolidShow = Show as unknown as <T>(props: {
  when: T | undefined | null | false
  keyed?: boolean
  fallback?: JSX.Element
  children: JSX.Element | ((item: NonNullable<T>) => JSX.Element)
}) => JSX.Element

export const SolidFor = For as unknown as <T>(props: {
  each: readonly T[] | undefined | null | false
  fallback?: JSX.Element
  children: (item: T, index: () => number) => JSX.Element
}) => JSX.Element

export function renderFor<T>(props: {
  each: readonly T[] | undefined | null | false
  fallback?: JSX.Element
  children: (item: T, index: () => number) => JSX.Element
}): JSX.Element {
  return createComponent(
    For as unknown as (p: Record<string, any>) => JSX.Element,
    props as Record<string, any>
  )
}

export type Ref = (element: HostElement) => void

export function isPrimitive(value: unknown): value is string | number {
  return typeof value === "string" || typeof value === "number"
}

/** A string child becomes a styled `<text>`; anything else passes through. */
export function textOr(children: unknown, style: () => StyleDesc): JSX.Element {
  if (!isPrimitive(children)) return children as JSX.Element
  return jsx("text", { get style() { return style() }, children: String(children) })
}

// ── Theme & Tempo ────────────────────────────────────────────────────

export interface GlassThemeValue {
  readonly appearance: GlassAppearance
  readonly surface: GlassSurfaceTokens
  readonly reducedMotion: boolean
  readonly reducedTransparency: boolean
  readonly tempo?: GlassTempo
}

export const GlassThemeContext = createContext<GlassThemeValue>({
  appearance: "light",
  surface: GLASS_SURFACES.light,
  reducedMotion: false,
  reducedTransparency: false,
  tempo: undefined,
})

/** The nearest `GlassProvider`'s theme. Its fields are reactive getters. */
export function useGlassTheme(): GlassThemeValue {
  return useContext(GlassThemeContext)
}

export function useGlassTempo(override?: () => GlassTempo | undefined): () => GlassTempo {
  const theme = useGlassTheme()
  const [globalTempo, setGlobalTempo] = createSignal<GlassTempo>(glassTempo())
  const unsub = onGlassTempo((next) => setGlobalTempo(next))
  onCleanup(unsub)
  return () => override?.() ?? theme.tempo ?? resolveGlassTempo(globalTempo())
}

export interface GlassProviderProps {
  appearance?: GlassAppearance
  surface?: Partial<GlassSurfaceTokens>
  reducedMotion?: boolean
  reducedTransparency?: boolean
  tempo?: GlassTempo
  children?: JSX.Element
}

export function GlassProvider(props: GlassProviderProps): JSX.Element {
  const parent = useGlassTheme()
  const surface = createMemo(() => {
    const base = GLASS_SURFACES[props.appearance ?? "light"]
    return props.surface ? { ...base, ...props.surface } : base
  })
  const value: GlassThemeValue = {
    get appearance() { return props.appearance ?? "light" },
    get surface() { return surface() },
    get reducedMotion() { return parent.reducedMotion || props.reducedMotion === true },
    get reducedTransparency() { return parent.reducedTransparency || props.reducedTransparency === true },
    get tempo() { return props.tempo ?? parent.tempo },
  }
  return createComponent(GlassThemeContext.Provider, {
    value,
    get children() { return props.children },
  })
}

// ── Layer ────────────────────────────────────────────────────────────

export interface GlassPopupGroupContextValue {
  readonly cohesionGroup: string
  readonly opening: "stretch" | "morph" | "grow"
}

export const GlassPopupGroupContext = createContext<GlassPopupGroupContextValue>()

export interface GlassLayerProps extends GlassProps {
  variant?: GlassLayerVariant
  /**
   * Optics below `optics` and the explicit props. Components put their preset
   * here so a caller's `optics={{ refract: 50 }}` still wins over it.
   */
  defaults?: Partial<GlassProps>
  children?: JSX.Element
  ref?: Ref
}

export function GlassLayer(props: GlassLayerProps): JSX.Element {
  const [local, explicit] = splitProps(props, [
    "variant",
    "defaults",
    "optics",
    "style",
    "children",
    "ref",
  ])
  const theme = useGlassTheme()
  const resolved = createMemo(() =>
    resolveGlassLayerProps({
      variant: local.variant,
      defaults: local.defaults,
      optics: local.optics,
      explicit: { ...explicit, tempo: explicit.tempo ?? theme.tempo },
      surface: theme.surface,
    })
  )
  return jsx(
    "glass",
    // A function source keeps the key set live: `spread` re-reads it when the
    // resolved props change.
    mergeProps(() => resolved().props, {
      get droplets() { return resolved().props.droplets },
      get morphFrom() { return resolved().props.morphFrom },
      get blur() { return resolved().props.blur },
      get frost() { return resolved().props.frost },
      get cohesion() { return resolved().props.cohesion },
      get cohesionGroup() { return resolved().props.cohesionGroup },
      get cohesionMode() { return resolved().props.cohesionMode },
      get animateBounds() { return resolved().props.animateBounds },
      get tempo() { return resolved().props.tempo },
      get pulse() { return resolved().props.pulse },
      get sweep() { return resolved().props.sweep },
      get restFrost() { return resolved().props.restFrost },
      get restOpacity() { return resolved().props.restOpacity },
      get openOpacity() { return resolved().props.openOpacity },
      get motionMode() { return resolved().props.motionMode },
      get bud() { return resolved().props.bud },
      get travelScale() { return resolved().props.travelScale },
      get reducedMotion() { return theme.reducedMotion || resolved().props.reducedMotion },
      get reducedTransparency() { return theme.reducedTransparency || resolved().props.reducedTransparency },
      get role() { return resolved().props.role },
      get "aria-hidden"() { return resolved().props["aria-hidden"] },
      get style() { return { borderRadius: resolved().radius, ...local.style } },
      get children() { return local.children },
      ref(element: HostElement) { local.ref?.(element) },
    }) as Record<string, unknown>
  )
}

// ── Effect Container ─────────────────────────────────────────────────

export interface GlassEffectContainerProps extends SolidHostProps<GlassGroupProps> {}

/**
 * Groups descendant Liquid Glass surfaces so sibling lenses share one backdrop
 * snapshot and do not see each other, even when their blur and refraction
 * reach overlaps. A lens nested on something drawn inside the group, such as a
 * slider on a `GlassCard`, still takes a new snapshot so it shows the card.
 * Portaled/deferred overlays (`GlassDialog`, `GlassPopover`, `GlassMenu`,
 * `GlassSelect`, `GlassToaster`) still capture fresh snapshots on top.
 */
export function GlassEffectContainer(props: GlassEffectContainerProps): JSX.Element {
  return jsx("glassgroup", props as Record<string, unknown>)
}

export const GLASS_REVEAL = {
  duration: 0.32,
  quickDuration: 0.2,
  ease: [0.4, 0, 0.6, 1] as const,
} as const

export interface GlassSwapProps {
  children?: JSX.Element
  swapKey?: string | number
  enabled?: boolean
  perChar?: boolean
  tempo?: GlassTempo
  textStyle?: StyleDesc
  style?: StyleDesc
}

export function GlassSwap(props: GlassSwapProps): JSX.Element {
  const theme = useGlassTheme()
  const tempo = useGlassTempo(() => props.tempo)
  let turn = 0
  let prevSig: string | undefined

  const signature = createMemo(() => {
    const ch = props.children
    if (props.swapKey !== undefined) return `k:${String(props.swapKey)}`
    if (typeof ch === "string" || typeof ch === "number") return `t:${String(ch)}`
    return undefined
  })

  // Derive swap turn synchronously inside a memo so the first changed frame
  // mounts directly at animation start state (zero 1-frame flash or timer snap).
  const animatingTurn = createMemo(() => {
    const sig = signature()
    const enabled = props.enabled ?? true
    if (!enabled || theme.reducedMotion || sig === undefined) {
      prevSig = sig
      turn = 0
      return 0
    }
    if (prevSig === undefined) {
      prevSig = sig
      return 0
    }
    if (prevSig === sig) return turn
    prevSig = sig
    return ++turn
  })

  return createComponent(SolidShow, {
    get when() {
      const ch = props.children
      return ch !== undefined && ch !== null && typeof ch !== "boolean"
    },
    get children() {
      return createComponent(SolidShow, {
        get when() {
          const ch = props.children
          const isPrim = typeof ch === "string" || typeof ch === "number"
          const enabled = props.enabled ?? true
          const perChar = props.perChar ?? true
          return isPrim && perChar && enabled && !theme.reducedMotion && animatingTurn() > 0
        },
        get fallback() {
          const ch = props.children
          const isPrim = typeof ch === "string" || typeof ch === "number"
          if (isPrim) {
            return createComponent(SolidShow, {
              get when() {
                const enabled = props.enabled ?? true
                return enabled && !theme.reducedMotion && animatingTurn() > 0
              },
              get fallback() {
                return jsx("text", {
                  get style(): StyleDesc {
                    return { color: theme.surface.textColor, ...props.textStyle }
                  },
                  get children() {
                    const c = props.children
                    return c !== undefined && c !== null ? String(c) : ""
                  },
                })
              },
              get children() {
                const charDur = tempo() === "quick" ? 0.16 : 0.24
                return createComponent(motion.div, {
                  initial: { opacity: 0, top: 4 },
                  animate: { opacity: 1, top: 0 },
                  transition: { duration: charDur, ease: [0.22, 1, 0.36, 1] },
                  get style(): StyleDesc { return { ...props.style, position: "relative" } },
                  get children() {
                    return jsx("text", {
                      get style(): StyleDesc {
                        return { color: theme.surface.textColor, ...props.textStyle }
                      },
                      get children() {
                        const c = props.children
                        return c !== undefined && c !== null ? String(c) : ""
                      },
                    })
                  },
                })
              },
            })
          }
          return createComponent(SolidShow, {
            get when() {
              const enabled = props.enabled ?? true
              return enabled && !theme.reducedMotion && animatingTurn() > 0
            },
            get fallback() { return props.children },
            get children() {
              const charDur = tempo() === "quick" ? 0.18 : 0.28
              return createComponent(motion.div, {
                initial: { opacity: 0, top: 4 },
                animate: { opacity: 1, top: 0 },
                transition: { duration: charDur, ease: [0.22, 1, 0.36, 1] },
                get style(): StyleDesc { return { ...props.style, position: "relative" } },
                get children() { return props.children },
              })
            },
          })
        },
        get children() {
          const str = String(props.children ?? "")
          const charDur = tempo() === "quick" ? 0.18 : 0.28
          const charStagger = tempo() === "quick" ? 0.007 : 0.011
          const chars = Array.from(str)
          const textStyle: StyleDesc = { color: theme.surface.textColor, ...props.textStyle }
          return jsx("div", {
            "aria-label": str,
            style: {
              display: "flex",
              flexDirection: "row",
              alignItems: "center",
              ...props.style,
            },
            children: chars.map((c, idx) =>
              createComponent(motion.div, {
                initial: { opacity: 0, top: 4 },
                animate: { opacity: 1, top: 0 },
                transition: {
                  duration: charDur,
                  delay: Math.min(idx, 18) * charStagger,
                  ease: [0.22, 1, 0.36, 1],
                },
                style: { position: "relative" },
                children: jsx("text", { style: textStyle, children: c }),
              })
            ) as unknown as JSX.Element,
          })
        },
      })
    },
  })
}

export interface GlassRevealProps {
  open: boolean
  word: string
  keep?: boolean
  children?: JSX.Element
  gap?: number
  fontSize?: number
  color?: string
  tempo?: GlassTempo
  style?: StyleDesc
}

export function GlassReveal(props: GlassRevealProps): JSX.Element {
  const theme = useGlassTheme()
  const tempo = useGlassTempo(() => props.tempo)
  const gap = () => props.gap ?? 6
  const keep = () => props.keep ?? true
  const fontSize = () => props.fontSize ?? 13
  const padLeft = () => (keep() ? gap() : 0)
  const estimate = () =>
    Math.max(24, Math.ceil(props.word.length * fontSize() * 0.62 + 6 + padLeft()))
  const [measuredWidth, setMeasuredWidth] = createSignal<number>(estimate())
  let prevWord = props.word
  createEffect(() => {
    const w = props.word
    const est = estimate()
    if (prevWord !== w) {
      prevWord = w
      setMeasuredWidth(est)
    }
  })
  const duration = () =>
    theme.reducedMotion
      ? 0
      : tempo() === "quick"
        ? GLASS_REVEAL.quickDuration
        : GLASS_REVEAL.duration

  const wordSlot = createComponent(motion.div, {
    initial: false,
    get animate() {
      return {
        width: props.open ? measuredWidth() : 0,
        opacity: props.open ? 1 : 0,
      }
    },
    get transition() {
      return {
        duration: duration(),
        ease: GLASS_REVEAL.ease as unknown as [number, number, number, number],
      }
    },
    get style(): StyleDesc {
      return {
        display: "flex",
        flexDirection: "row",
        alignItems: "center",
        overflow: "hidden",
        flexShrink: 0,
        ...(keep() ? props.style : undefined),
      }
    },
    get children() {
      return jsx("div", {
        onLayout(event: EventPayload) {
          if (typeof event.width === "number" && event.width > 1) {
            setMeasuredWidth((prev) =>
              Math.abs(prev - event.width!) > 1 ? Math.ceil(event.width!) : prev
            )
          }
        },
        get style(): StyleDesc {
          return {
            display: "flex",
            flexDirection: "row",
            alignItems: "center",
            paddingLeft: padLeft(),
            flexShrink: 0,
          }
        },
        get children() {
          return jsx("text", {
            get style(): StyleDesc {
              return {
                color: props.color ?? theme.surface.textColor,
                fontSize: fontSize(),
                fontWeight: "600",
              }
            },
            get children() { return props.word },
          })
        },
      })
    },
  })

  if (props.keep === false && props.children !== undefined) {
    return jsx("div", {
      get style(): StyleDesc {
        return {
          display: "flex",
          flexDirection: "row",
          alignItems: "center",
          flexShrink: 0,
          ...props.style,
        }
      },
      get children() {
        return [
          createComponent(motion.div, {
            initial: false,
            get animate() {
              return {
                width: props.open ? 0 : fontSize() + 4,
                opacity: props.open ? 0 : 1,
              }
            },
            get transition() {
              return {
                duration: duration(),
                ease: GLASS_REVEAL.ease as unknown as [number, number, number, number],
              }
            },
            style: {
              display: "flex",
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "center",
              overflow: "hidden",
              flexShrink: 0,
            },
            get children() { return props.children },
          }),
          wordSlot,
        ] as unknown as JSX.Element
      },
    })
  }

  return wordSlot
}

// ── Button ───────────────────────────────────────────────────────────

export type GlassButtonVariant = "clear" | "tinted" | "prominent"
export type GlassButtonSize = "sm" | "md" | "lg" | "xl"

export interface GlassButtonProps extends Omit<GlassLayerProps, "variant" | "pull"> {
  variant?: GlassButtonVariant
  size?: GlassButtonSize
  accentColor?: string
  loading?: boolean
  icon?: JSX.Element
  iconPosition?: "start" | "end"
  asChild?: boolean
  tempo?: GlassTempo
  swap?: boolean
  tint?: number
  pull?: boolean | number
}

const SIZE_STYLES: Record<
  GlassButtonSize,
  { height: number; paddingLeft: number; paddingRight: number; fontSize: number; gap: number }
> = {
  sm: { height: 32, paddingLeft: 14, paddingRight: 14, fontSize: 13, gap: 6 },
  md: { height: 40, paddingLeft: 18, paddingRight: 18, fontSize: 14, gap: 8 },
  lg: { height: 48, paddingLeft: 24, paddingRight: 24, fontSize: 16, gap: 10 },
  xl: { height: 64, paddingLeft: 28, paddingRight: 28, fontSize: 18, gap: 12 },
}

export function GlassButton(props: GlassButtonProps): JSX.Element {
  const [local, rest] = splitProps(props, [
    "variant",
    "size",
    "accentColor",
    "loading",
    "icon",
    "iconPosition",
    "asChild",
    "tempo",
    "swap",
    "tint",
    "pull",
    "disabled",
    "interactive",
    "style",
    "onClick",
    "onKeyDown",
    "onKeyUp",
    "tabIndex",
    "role",
    "children",
  ])
  const theme = useGlassTheme()
  const resolvedTempo = useGlassTempo(() => local.tempo)
  const [pendingAsync, setPendingAsync] = createSignal(false)
  let pending = false
  let alive = true
  onCleanup(() => { alive = false })
  const variant = () => local.variant ?? "clear"
  const size = () => SIZE_STYLES[local.size ?? "md"]
  const isDisabled = () => Boolean(local.disabled || local.loading || pendingAsync())
  const textColor = () => (variant() === "prominent" ? "#ffffff" : theme.surface.textColor)
  // Like a DOM button: Enter clicks on press, Space on release, no repeat.
  const behavior = buttonProps({
    get disabled() { return isDisabled() },
    onClick(event) {
      if (local.disabled || local.loading || pending) return
      const res: unknown = local.onClick?.(event)
      if (res && typeof (res as Promise<unknown>).then === "function") {
        pending = true
        setPendingAsync(true)
        void (res as Promise<unknown>).finally(() => {
          pending = false
          if (alive) setPendingAsync(false)
        })
      }
    },
    onKeyDown: (event) => local.onKeyDown?.(event),
    onKeyUp: (event) => local.onKeyUp?.(event),
  })
  return createComponent(
    GlassLayer,
    mergeProps(
      { defaults: GLASS_OPTICS_PRESETS.button },
      rest,
      behavior,
      {
        get variant() { return variant() === "tinted" ? "tinted" as const : "clear" as const },
        get material() { return variant() === "tinted" ? "tinted" as const : "clear" as const },
        get tempo() { return resolvedTempo() },
        get bendMode() { return rest.bendMode ?? "edge" },
        get tintColor() {
          return rest.tintColor ?? rest.optics?.tintColor ??
            (variant() === "prominent"
              ? local.accentColor ?? "#0a84ff"
              : variant() === "tinted" ? theme.surface.tintColor : theme.surface.clearTintColor)
        },
        // The opaque reduced-transparency surface paints surfaceColor; a
        // prominent button keeps its accent there, or its white text vanishes.
        get surfaceColor() {
          return rest.surfaceColor ?? rest.optics?.surfaceColor ??
            (variant() === "prominent" ? local.accentColor ?? "#0a84ff" : undefined)
        },
        get tintAlpha() {
          return rest.tintAlpha ?? rest.optics?.tintAlpha ?? local.tint ??
            (variant() === "prominent"
              ? 0.44
              : variant() === "tinted" ? theme.surface.tintedButtonAlpha : 0.04)
        },
        get pull() {
          if (typeof local.pull === "number") return local.pull
          if (local.pull === false) return 0
          return GLASS_OPTICS_PRESETS.button.pull ?? 6
        },
        get interactive() { return local.interactive ?? !isDisabled() },
        get disabled() { return isDisabled() },
        get role() { return local.role ?? "button" },
        get "aria-disabled"() { return isDisabled() || undefined },
        get tabIndex() { return isDisabled() ? -1 : (local.tabIndex ?? 0) },
        get style(): StyleDesc {
          const metrics = size()
          return {
            display: "flex",
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "center",
            gap: metrics.gap,
            height: metrics.height,
            paddingLeft: metrics.paddingLeft,
            paddingRight: metrics.paddingRight,
            borderRadius: GLASS_RADII.pill,
            color: textColor(),
            fontSize: metrics.fontSize,
            fontWeight: "600",
            userSelect: "none",
            cursor: isDisabled() ? "default" : "pointer",
            opacity: isDisabled() ? 0.52 : 1,
            ...local.style,
          }
        },
        get children() {
          if (local.asChild) {
            const child = local.children
            if (isHostElement(child)) {
              setHostStyleOverlay(child, {
                display: "flex",
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "center",
                gap: size().gap,
              })
            }
            return child
          }
          const ch = local.children
          const label =
            typeof ch === "string" || typeof ch === "number"
              ? createComponent(GlassSwap, {
                  get enabled() { return local.swap ?? true },
                  perChar: true,
                  get tempo() { return resolvedTempo() },
                  get textStyle() {
                    return {
                      color: textColor(),
                      fontSize: size().fontSize,
                      fontWeight: "600" as const,
                    }
                  },
                  get children() { return ch },
                })
              : textOr(ch, () => ({
                  color: textColor(),
                  fontSize: size().fontSize,
                  fontWeight: "600",
                }))
          if (local.icon === undefined) return label
          const iconNode = createComponent(GlassSwap, {
            get enabled() { return local.swap ?? true },
            get swapKey() {
              const ic = local.icon
              return typeof ic === "string" || typeof ic === "number" ? String(ic) : undefined
            },
            get tempo() { return resolvedTempo() },
            get textStyle() {
              return {
                color: textColor(),
                fontSize: size().fontSize,
                fontWeight: "600" as const,
              }
            },
            get children() {
              return textOr(local.icon, () => ({
                color: textColor(),
                fontSize: size().fontSize,
                fontWeight: "600",
              }))
            },
          })
          return (local.iconPosition ?? "end") === "start"
            ? ([iconNode, label] as unknown as JSX.Element)
            : ([label, iconNode] as unknown as JSX.Element)
        },
      }
    ) as GlassLayerProps
  )
}

// ── Card ─────────────────────────────────────────────────────────────

export interface GlassCardProps extends Omit<GlassLayerProps, "variant"> {
  elevation?: "low" | "medium" | "high"
}

const ELEVATION_SHADOW = {
  low: { shadowOpacity: 0.1, shadowSoftness: 24, shadowOffset: 12 },
  medium: { shadowOpacity: 0.16, shadowSoftness: 38, shadowOffset: 24 },
  high: { shadowOpacity: 0.24, shadowSoftness: 50, shadowOffset: 30 },
} as const

export function GlassCard(props: GlassCardProps): JSX.Element {
  const [local, rest] = splitProps(props, ["elevation", "material", "bendMode", "style"])
  const theme = useGlassTheme()
  return createComponent(
    GlassLayer,
    mergeProps(
      {
        get defaults() {
          return { ...GLASS_OPTICS_PRESETS.card, ...ELEVATION_SHADOW[local.elevation ?? "medium"] }
        },
      },
      rest,
      {
        variant: "card" as const,
        get material() { return local.material ?? "clear" },
        get bendMode() { return local.bendMode ?? "radial" },
        get style(): StyleDesc {
          return {
            display: "flex",
            flexDirection: "column",
            gap: 12,
            padding: 20,
            borderRadius: GLASS_RADII.card,
            color: theme.surface.textColor,
            ...local.style,
          }
        },
      }
    ) as GlassLayerProps
  )
}

export interface GlassCardSectionProps {
  style?: StyleDesc
  children?: JSX.Element
}

function section(base: () => StyleDesc) {
  return (props: GlassCardSectionProps): JSX.Element =>
    jsx("div", {
      get style() { return { ...base(), ...props.style } },
      get children() { return props.children },
    })
}

function textSection(base: (surface: GlassSurfaceTokens) => StyleDesc) {
  return (props: GlassCardSectionProps): JSX.Element => {
    const theme = useGlassTheme()
    const style = () => ({ ...base(theme.surface), ...props.style })
    return createMemo(() => {
      const children = props.children
      if (isPrimitive(children)) {
        return jsx("text", { get style() { return style() }, children: String(children) })
      }
      return jsx("div", { get style() { return style() }, children })
    }) as unknown as JSX.Element
  }
}

export const GlassCardHeader = section(() => ({ display: "flex", flexDirection: "column", gap: 4 }))
export const GlassCardTitle = textSection((surface) => ({
  fontSize: 17,
  fontWeight: "700",
  color: surface.textColor,
}))
export const GlassCardDescription = textSection((surface) => ({
  fontSize: 13,
  color: surface.mutedTextColor,
}))
export const GlassCardContent = section(() => ({ display: "flex", flexDirection: "column", gap: 10 }))
export const GlassCardFooter = section(() => ({
  display: "flex",
  flexDirection: "row",
  alignItems: "center",
  justifyContent: "flex-end",
  gap: 8,
  paddingTop: 4,
}))

// ── Tabs ─────────────────────────────────────────────────────────────

interface TabRect {
  x: number
  y: number
  width: number
  height: number
}

export function layoutRect(event: EventPayload): TabRect | undefined {
  const { x, y, width, height } = event as EventPayload & { width?: number; height?: number }
  if (
    typeof x !== "number" ||
    typeof y !== "number" ||
    typeof width !== "number" ||
    typeof height !== "number"
  ) {
    return undefined
  }
  return { x, y, width, height }
}

function sameRect(a: TabRect | undefined, b: TabRect): boolean {
  return (
    !!a &&
    Math.abs(a.x - b.x) < 0.25 &&
    Math.abs(a.y - b.y) < 0.25 &&
    Math.abs(a.width - b.width) < 0.25 &&
    Math.abs(a.height - b.height) < 0.25
  )
}

interface GlassTabsState {
  value(): string | undefined
  select(value: string): void
  pressed(): boolean
  setPressed(pressed: boolean): void
  dragging(): boolean
  setDragging(dragging: boolean): void
  apart(): boolean
  setApart(apart: boolean): void
  byKey(): boolean
  setByKey(byKey: boolean): void
  restSnap(): boolean
  setRestSnap(snap: boolean): void
  motionMode(): "slide" | "drag" | "snap"
  setMotionMode(mode: "slide" | "drag" | "snap"): void
  bud(): number
  triggerBud(): void
  dragLens(): TabDragLensResult | null
  setDragLens(rect: TabDragLensResult | null): void
  listRect(): TabRect | undefined
  setListRect(rect: TabRect): void
  tabRect(value: string): TabRect | undefined
  setTabRect(value: string, rect: TabRect): void
  tabOrder(): ReadonlyArray<{ value: string; disabled: boolean; instance: HostElement | undefined; onClick?: () => void }>
  registerTab(value: string, disabled: boolean, instance: HostElement | undefined, onClick?: () => void): void
  unregisterTab(value: string): void
  navigate(current: string, direction: "prev" | "next" | "first" | "last"): void
  setSuppressNextClick(suppress: boolean): void
  consumeSuppressClick(): boolean
}

const GlassTabsContext = createContext<GlassTabsState>()

interface TabListSlot {
  registerLens(id: number, props: GlassLensProps): void
  unregisterLens(id: number): void
}

const GlassTabListSlotContext = createContext<TabListSlot>()

function tabsContext(component: string): GlassTabsState {
  const value = useContext(GlassTabsContext)
  if (!value) throw new Error(`${component} must be rendered inside <GlassTabs>`)
  return value
}

export interface GlassTabsProps {
  value?: string
  defaultValue?: string
  onValueChange?: (value: string) => void
  style?: StyleDesc
  children?: JSX.Element
}

export function GlassTabs(props: GlassTabsProps): JSX.Element {
  const renderer = useGpuixRequired()
  const [internal, setInternal] = createSignal(props.defaultValue)
  const [pressed, setPressed] = createSignal(false)
  const [dragging, setDragging] = createSignal(false)
  const [apart, setApart] = createSignal(false)
  const [byKey, setByKey] = createSignal(false)
  const [restSnap, setRestSnap] = createSignal(false)
  const [motionMode, setMotionMode] = createSignal<"slide" | "drag" | "snap">("slide")
  const [bud, setBud] = createSignal(0)
  const [dragLens, setDragLens] = createSignal<TabDragLensResult | null>(null)
  const [listRect, setListRect] = createSignal<TabRect>()
  const [tabRects, setTabRects] = createSignal<Record<string, TabRect>>({})
  let order: Array<{ value: string; disabled: boolean; instance: HostElement | undefined; onClick?: () => void }> = []
  let suppressNextClick = false
  const value = () => (props.value !== undefined ? props.value : internal())
  const select = (next: string) => {
    if (props.value === undefined) setInternal(next)
    props.onValueChange?.(next)
  }
  const state: GlassTabsState = {
    value,
    select,
    pressed,
    setPressed,
    dragging,
    setDragging,
    apart,
    setApart,
    byKey,
    setByKey,
    restSnap,
    setRestSnap,
    motionMode,
    setMotionMode,
    bud,
    triggerBud: () => setBud((b) => b + 1),
    dragLens,
    setDragLens,
    listRect,
    setListRect(rect) {
      if (!sameRect(listRect(), rect)) setListRect(rect)
    },
    tabRect: (tab) => tabRects()[tab],
    setTabRect(tab, rect) {
      if (!sameRect(tabRects()[tab], rect)) setTabRects((prev) => ({ ...prev, [tab]: rect }))
    },
    tabOrder: () => order,
    registerTab(tab, disabled, instance, onClick) {
      const existing = order.find((item) => item.value === tab)
      if (existing) {
        existing.disabled = disabled
        existing.instance = instance
        existing.onClick = onClick
      } else order.push({ value: tab, disabled, instance, onClick })
    },
    unregisterTab(tab) {
      order = order.filter((item) => item.value !== tab)
      setTabRects((prev) => {
        if (!(tab in prev)) return prev
        const next = { ...prev }
        delete next[tab]
        return next
      })
    },
    navigate(current, direction) {
      const target = nextGlassTab(order, current, direction)
      if (target === undefined) return
      setByKey(true)
      setRestSnap(true)
      setApart(false)
      setMotionMode("snap")
      select(target)
      const instance = order.find((tab) => tab.value === target)?.instance
      if (instance) renderer.focusElement?.(instance.id)
    },
    setSuppressNextClick(suppress) {
      suppressNextClick = suppress
    },
    consumeSuppressClick() {
      if (!suppressNextClick) return false
      suppressNextClick = false
      return true
    },
  }
  return createComponent(GlassTabsContext.Provider, {
    value: state,
    get children() {
      return jsx("div", {
        get style() { return { display: "flex", flexDirection: "column", gap: 12, ...props.style } },
        get children() { return props.children },
      })
    },
  })
}

export interface GlassTabListProps extends Omit<GlassLayerProps, "variant"> {}

export function GlassTabList(props: GlassTabListProps): JSX.Element {
  const [local, rest] = splitProps(props, [
    "style",
    "children",
    "onLayout",
    "onMouseDown",
    "onMouseMove",
    "onMouseUp",
    "onMouseLeave",
  ])
  const state = tabsContext("GlassTabList")
  const theme = useGlassTheme()
  const [lenses, setLenses] = createSignal<Array<{ id: number; props: GlassLensProps }>>([])
  const slot: TabListSlot = {
    registerLens(id, lensProps) {
      setLenses((prev) => {
        const idx = prev.findIndex((item) => item.id === id)
        if (idx >= 0) {
          const next = prev.slice()
          next[idx] = { id, props: lensProps }
          return next
        }
        return [...prev, { id, props: lensProps }]
      })
    },
    unregisterLens(id) {
      setLenses((prev) => prev.filter((item) => item.id !== id))
    },
  }

  let dragActive = false
  let dragDownX = 0
  let dragMoved = false
  let dragApart = false
  let lastLens: TabDragLensResult | null = null
  let holdTimer: ReturnType<typeof setTimeout> | undefined
  const clearHoldTimer = () => {
    if (holdTimer !== undefined) {
      clearTimeout(holdTimer)
      holdTimer = undefined
    }
  }
  onCleanup(clearHoldTimer)

  const computeAt = (pointerX: number): TabDragLensResult | null => {
    const list = state.listRect()
    if (!list) return null
    const items = state
      .tabOrder()
      .map((entry) => {
        const rect = state.tabRect(entry.value)
        if (!rect) return null
        return {
          value: entry.value,
          disabled: entry.disabled,
          left: rect.x - list.x,
          top: rect.y - list.y,
          width: rect.width,
          height: rect.height,
        }
      })
      .filter((item): item is NonNullable<typeof item> => item !== null)
    return computeTabDragLens(pointerX - list.x, items, state.value())
  }

  const hitTabAt = (x: number, y?: number) => {
    for (const entry of state.tabOrder()) {
      const rect = state.tabRect(entry.value)
      if (!rect) continue
      if (
        x >= rect.x &&
        x <= rect.x + rect.width &&
        (typeof y !== "number" || (y >= rect.y && y <= rect.y + rect.height))
      ) {
        return entry
      }
    }
    return undefined
  }

  const armSuppressClick = () => {
    state.setSuppressNextClick(true)
    queueMicrotask(() => state.setSuppressNextClick(false))
  }

  const appearApart = (pointerX: number) => {
    clearHoldTimer()
    if (!dragActive || dragApart) return
    const next = computeAt(pointerX)
    if (!next) return
    dragApart = true
    lastLens = next
    state.setApart(true)
    state.setRestSnap(false)
    state.setPressed(true)
    state.setDragging(true)
    state.setDragLens(next)
    state.setMotionMode("snap")
    state.triggerBud()
    queueMicrotask(() => {
      if (dragActive) state.setMotionMode("drag")
    })
  }

  const finishScrub = (commit: boolean, releaseEvent?: EventPayload) => {
    clearHoldTimer()
    if (!dragActive) return
    const wasMoved = dragMoved
    const wasApart = dragApart
    const finalLens = lastLens
    dragActive = false
    dragMoved = false
    dragApart = false
    lastLens = null
    state.setDragging(false)
    state.setDragLens(null)
    state.setPressed(false)
    state.setApart(false)
    state.setMotionMode("slide")
    if (commit && (wasMoved || wasApart) && finalLens) {
      armSuppressClick()
      state.setRestSnap(wasApart)
      state.select(finalLens.targetValue)
      if (!wasMoved) {
        const hit = state.tabOrder().find((t) => t.value === finalLens.targetValue)
        hit?.onClick?.()
      }
    } else if (commit && !wasMoved && !wasApart && releaseEvent && typeof releaseEvent.x === "number") {
      const hit = hitTabAt(releaseEvent.x, releaseEvent.y)
      if (hit && !hit.disabled) {
        armSuppressClick()
        state.setRestSnap(false)
        state.select(hit.value)
        hit.onClick?.()
      } else {
        state.setRestSnap(false)
      }
    } else {
      state.setRestSnap(false)
    }
  }

  return createComponent(GlassTabListSlotContext.Provider, {
    value: slot,
    get children() {
      return createComponent(
        GlassLayer,
        mergeProps({ defaults: { tintAlpha: 0.18, blur: 14, frost: 0.14 } }, rest, {
          variant: "tinted" as const,
          role: "tablist",
          onLayout(event: EventPayload) {
            const rect = layoutRect(event)
            if (rect) state.setListRect(rect)
            local.onLayout?.(event)
          },
          onMouseDown(event: EventPayload) {
            local.onMouseDown?.(event)
            if (event.button !== 0 || typeof event.x !== "number") return
            const hit = hitTabAt(event.x, event.y)
            if (hit?.disabled) return
            clearHoldTimer()
            state.setByKey(false)
            state.setRestSnap(false)
            dragActive = true
            dragDownX = event.x
            dragMoved = false
            dragApart = false
            lastLens = null
            state.setSuppressNextClick(false)
            const downOnSelected = hit ? hit.value === state.value() : true
            if (downOnSelected) {
              state.setApart(false)
              state.setPressed(true)
              state.setMotionMode("slide")
            } else {
              const x = event.x
              holdTimer = setTimeout(() => appearApart(x), GLASS_TABS_TIMING.holdMs)
            }
          },
          onMouseMove(event: EventPayload) {
            local.onMouseMove?.(event)
            if (!dragActive || typeof event.x !== "number") return
            if (!dragMoved) {
              if (Math.abs(event.x - dragDownX) < GLASS_TABS_TIMING.dragThresholdPx) return
              dragMoved = true
              state.setSuppressNextClick(true)
              if (holdTimer !== undefined) {
                clearHoldTimer()
                appearApart(event.x)
              } else {
                state.setDragging(true)
              }
            }
            const next = computeAt(event.x)
            if (next) {
              lastLens = next
              state.setDragLens(next)
              state.setMotionMode("drag")
            }
          },
          onMouseUp(event: EventPayload) {
            local.onMouseUp?.(event)
            finishScrub(true, event)
          },
          onMouseLeave(event: EventPayload) {
            local.onMouseLeave?.(event)
            if (dragActive) finishScrub(dragMoved)
          },
          get style(): StyleDesc {
            return {
              position: "relative",
              display: "flex",
              flexDirection: "row",
              alignItems: "center",
              gap: 4,
              padding: 4,
              borderRadius: GLASS_RADII.tabList,
              ...local.style,
            }
          },
          get children() {
            // Pass 1 resting pill beneath tabs + tabs + Pass 3 clear magnifying GlassLens above tabs.
            return [
              createComponent(SolidShow, {
                get when() { return lenses().length > 0 },
                get children() { return renderGlassRestingPill() },
              }),
              local.children,
              renderFor({
                get each() { return lenses() },
                children: (entry) => renderGlassLens(entry.props),
              }),
            ] as unknown as JSX.Element
          },
        }) as GlassLayerProps
      )
    },
  })
}

function renderGlassRestingPill(): JSX.Element {
  const state = tabsContext("GlassRestingPill")
  const theme = useGlassTheme()
  const restTarget = () => {
    const list = state.listRect()
    if (!list) return undefined
    if (state.apart()) {
      const value = state.value()
      const rect = value === undefined ? undefined : state.tabRect(value)
      if (!rect) return undefined
      return {
        left: rect.x - list.x,
        top: rect.y - list.y,
        width: rect.width,
        height: rect.height,
      }
    }
    const d = state.dragLens()
    if (d) return d
    const value = state.value()
    const rect = value === undefined ? undefined : state.tabRect(value)
    if (!rect) return undefined
    return {
      left: rect.x - list.x,
      top: rect.y - list.y,
      width: rect.width,
      height: rect.height,
    }
  }
  return createComponent(Show, {
    get when() { return restTarget() !== undefined && state.listRect() !== undefined },
    keyed: true,
    get children() {
      return jsx("div", {
        get style(): StyleDesc {
          const rect = restTarget()!
          return {
            position: "absolute",
            pointerEvents: "none",
            left: rect.left,
            top: rect.top,
            width: rect.width,
            height: rect.height,
          }
        },
        get children() {
          return createComponent(GlassLayer, {
            variant: "clear",
            bendMode: "edge",
            reducedTransparency: true,
            openOpacity: 0,
            animateBounds: true,
            get motionPosition() {
              const rect = restTarget()!
              return { x: rect.left + rect.width * 0.5, y: rect.top + rect.height * 0.5 }
            },
            get motionMode() {
              return state.byKey() || state.restSnap() ? "snap" : state.motionMode()
            },
            get pressed() { return state.pressed() || state.dragging() || state.apart() },
            pressScale: 0.14,
            travelScale: { x: 0.12, y: 0.35 },
            get surfaceColor() {
              return theme.appearance === "dark"
                ? "rgba(255, 255, 255, 0.22)"
                : "rgba(255, 255, 255, 0.90)"
            },
            borderWidth: 0,
            outlineWidth: 0,
            shadowOpacity: 0,
            style: {
              width: "100%",
              height: "100%",
              borderRadius: GLASS_RADII.tab,
              pointerEvents: "none",
            },
          })
        },
      })
    },
  })
}

export interface GlassLensProps extends Omit<GlassLayerProps, "variant" | "children"> {}

let nextLensId = 1

function renderGlassLens(props: GlassLensProps): JSX.Element {
  const [local, rest] = splitProps(props, ["style"])
  const state = tabsContext("GlassLens")
  const theme = useGlassTheme()
  const target = () => {
    const list = state.listRect()
    if (!list) return undefined
    const d = state.dragLens()
    if (d) return d
    const value = state.value()
    const rect = value === undefined ? undefined : state.tabRect(value)
    if (!rect) return undefined
    return {
      left: rect.x - list.x,
      top: rect.y - list.y,
      width: rect.width,
      height: rect.height,
    }
  }
  return createComponent(Show, {
    // Wait for the list too, or the lens springs in from (0, 0).
    get when() { return target() !== undefined && state.listRect() !== undefined },
    keyed: true,
    get children() {
      return jsx("div", {
        get style(): StyleDesc {
          const rect = target()!
          return {
            position: "absolute",
            pointerEvents: "none",
            left: rect.left,
            top: rect.top,
            width: rect.width,
            height: rect.height,
          }
        },
        get children() {
          return createComponent(
            GlassLayer,
            mergeProps({ defaults: GLASS_OPTICS_PRESETS.lens }, {
              get pressed() { return state.pressed() || state.dragging() || state.apart() },
              restOpacity: 0,
              restFrost: 0,
              travelScale: { x: 0.12, y: 0.35 },
              saturation: 1.25,
              cursorLight: true,
            }, rest, {
              variant: "lens" as const,
              bendMode: "bezel" as const,
              animateBounds: true,
              get motionPosition() {
                const rect = target()!
                return { x: rect.left + rect.width * 0.5, y: rect.top + rect.height * 0.5 }
              },
              get motionMode() { return state.motionMode() },
              get bud() { return state.bud() },
              get style(): StyleDesc {
                return {
                  width: "100%",
                  height: "100%",
                  borderRadius: GLASS_RADII.tab,
                  pointerEvents: "none",
                  ...local.style,
                }
              },
            }) as GlassLayerProps
          )
        },
      })
    },
  })
}

export function GlassLens(props: GlassLensProps): JSX.Element {
  const slot = useContext(GlassTabListSlotContext)
  if (!slot) return renderGlassLens(props)
  const id = nextLensId++
  slot.registerLens(id, props)
  onCleanup(() => slot.unregisterLens(id))
  return [] as unknown as JSX.Element
}

export interface GlassTabProps {
  value: string
  disabled?: boolean
  style?: StyleDesc
  children?: JSX.Element
  onClick?: () => void
}

export function GlassTab(props: GlassTabProps): JSX.Element {
  const state = tabsContext("GlassTab")
  const theme = useGlassTheme()
  const selected = () => state.value() === props.value
  const disabled = () => props.disabled ?? false
  const [tab, setTab] = createSignal<HostElement>()
  createRenderEffect(() => state.registerTab(props.value, disabled(), tab(), props.onClick))
  onCleanup(() => state.unregisterTab(props.value))
  const activate = () => {
    state.select(props.value)
    props.onClick?.()
  }
  const isHighlighted = () => {
    const d = state.dragLens()
    return d ? d.targetValue === props.value : selected()
  }
  const labelDuration = () =>
    theme.reducedMotion || state.byKey()
      ? 0
      : state.dragging() || state.apart()
        ? 0.14
        : 0.24
  return jsx("div", {
    ref: setTab,
    role: "tab",
    get "aria-selected"() { return selected() },
    get "aria-disabled"() { return disabled() || undefined },
    get tabIndex() { return disabled() ? -1 : selected() ? 0 : -1 },
    onLayout(event: EventPayload) {
      const rect = layoutRect(event)
      if (rect) state.setTabRect(props.value, rect)
    },
    onClick() {
      if (disabled()) return
      if (state.consumeSuppressClick()) return
      state.setByKey(false)
      state.setRestSnap(false)
      state.setMotionMode("slide")
      activate()
    },
    onKeyDown(event: KeyEvent) {
      if (disabled()) return
      const direction = glassTabDirection(event.key)
      if (direction) state.navigate(props.value, direction)
      else if (isGlassActivateKey(event.key)) {
        state.setByKey(true)
        state.setRestSnap(true)
        state.setMotionMode("snap")
        activate()
      }
    },
    get style(): StyleDesc {
      return {
        position: "relative",
        display: "flex",
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        paddingLeft: 16,
        paddingRight: 16,
        height: 34,
        borderRadius: GLASS_RADII.tab,
        cursor: disabled() ? "default" : state.dragging() ? "grabbing" : "pointer",
        opacity: disabled() ? 0.45 : 1,
        userSelect: "none",
        ...props.style,
      }
    },
    get children() {
      return createComponent(motion.div, {
        initial: false,
        get animate() { return { opacity: isHighlighted() ? 1 : 0.56 } },
        get transition() {
          return {
            duration: labelDuration(),
            ease: [0.22, 1, 0.36, 1] as [number, number, number, number],
          }
        },
        style: {
          display: "flex",
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
        },
        get children() {
          return textOr(props.children, () => ({
            color: theme.surface.textColor,
            fontSize: 13,
            fontWeight: "600",
          }))
        },
      })
    },
  })
}

export interface GlassTabPanelProps {
  value: string
  style?: StyleDesc
  children?: JSX.Element
}

export function GlassTabPanel(props: GlassTabPanelProps): JSX.Element {
  const state = tabsContext("GlassTabPanel")
  return createComponent(Show, {
    get when() { return state.value() === props.value },
    keyed: true,
    get children() {
      return jsx("div", {
        role: "tabpanel",
        get style() { return { display: "flex", flexDirection: "column", ...props.style } },
        get children() { return props.children },
      })
    },
  })
}

// ── Switch ───────────────────────────────────────────────────────────

export type GlassSwitchSize = "sm" | "md" | "lg"

export interface GlassSwitchProps {
  checked?: boolean
  defaultChecked?: boolean
  onCheckedChange?: (checked: boolean) => void
  disabled?: boolean
  size?: GlassSwitchSize
  accentColor?: string
  style?: StyleDesc
  tabIndex?: number
  testId?: string
  ref?: Ref
  "aria-label"?: string
  "aria-labelledby"?: string
  "aria-describedby"?: string
}

const SWITCH_METRICS: Record<
  GlassSwitchSize,
  { width: number; height: number; pad: number; knobWidth: number; knobHeight: number }
> = {
  sm: { width: 42, height: 24, pad: 2, knobWidth: 24, knobHeight: 20 },
  md: { width: 56, height: 30, pad: 2, knobWidth: 32, knobHeight: 26 },
  lg: { width: 68, height: 36, pad: 3, knobWidth: 38, knobHeight: 30 },
}

export function GlassSwitch(props: GlassSwitchProps): JSX.Element {
  const theme = useGlassTheme()
  const [internal, setInternal] = createSignal(props.defaultChecked ?? false)
  const [pressed, setPressed] = createSignal(false)
  const drag = new GlassSwitchDrag()
  const [dragState, setDragState] = createSignal<{ left: number; overshoot: number } | undefined>()
  const checked = () => (props.checked !== undefined ? props.checked : internal())
  const disabled = () => props.disabled ?? false
  const metrics = () => SWITCH_METRICS[props.size ?? "md"]
  const minLeft = () => metrics().pad
  const maxLeft = () => metrics().width - metrics().knobWidth - metrics().pad
  const travelSpan = () => Math.max(1, maxLeft() - minLeft())
  createRenderEffect(() => {
    if (!disabled()) return
    drag.cancel()
    setPressed(false)
    setDragState(undefined)
  })
  const commit = (next: boolean) => {
    if (disabled() || next === checked()) return
    if (props.checked === undefined) setInternal(next)
    props.onCheckedChange?.(next)
  }
  const toggle = () => commit(!checked())
  const settledLeft = () => (checked() ? maxLeft() : minLeft())
  const isDragging = () => !disabled() && dragState() !== undefined
  const thumbLeft = () => (isDragging() ? dragState()!.left : settledLeft())
  const visualLeft = () => thumbLeft() + (isDragging() && !theme.reducedMotion ? dragState()!.overshoot : 0)
  const trackFraction = () =>
    isDragging()
      ? Math.max(0, Math.min(1, (thumbLeft() - minLeft()) / travelSpan()))
      : checked()
        ? 1
        : 0

  return jsx("div", {
    ref(element: HostElement) { props.ref?.(element) },
    role: "switch",
    get testId() { return props.testId },
    get "aria-checked"() { return checked() },
    get "aria-disabled"() { return disabled() || undefined },
    get "aria-label"() { return props["aria-label"] },
    get "aria-labelledby"() { return props["aria-labelledby"] },
    get "aria-describedby"() { return props["aria-describedby"] },
    get tabIndex() { return disabled() ? -1 : (props.tabIndex ?? 0) },
    onClick() { if (drag.takeClick()) toggle() },
    onKeyDown(event: KeyEvent) {
      if (event.isHeld) return
      if (isGlassActivateKey(event.key)) toggle()
    },
    onMouseDown(event: EventPayload) {
      if (disabled() || event.button !== 0 || typeof event.x !== "number") return
      drag.start(event.x, settledLeft())
      setPressed(true)
    },
    // Down + move on one node arms pointer capture, so the release still
    // arrives after the pointer leaves the switch.
    onMouseMove(event: EventPayload) {
      if (disabled() || typeof event.x !== "number") return
      const next = drag.move(event.x, minLeft(), maxLeft())
      if (next === undefined) return
      setDragState({ left: next, overshoot: drag.getOvershoot() })
    },
    onMouseUp(event: EventPayload) {
      if (event.button !== 0) return
      const m = metrics()
      if (!disabled() && typeof event.x === "number") {
        drag.move(event.x, minLeft(), maxLeft())
      }
      const position = drag.end({ min: minLeft(), max: maxLeft() })
      setPressed(false)
      setDragState(undefined)
      if (position !== undefined) commit(position > (m.width - m.knobWidth) / 2)
    },
    get style(): StyleDesc {
      const m = metrics()
      return {
        position: "relative",
        display: "flex",
        flexDirection: "row",
        alignItems: "center",
        width: m.width,
        height: m.height,
        borderRadius: GLASS_RADII.pill,
        backgroundColor: theme.surface.trackColor,
        cursor: disabled() ? "default" : "pointer",
        opacity: disabled() ? 0.5 : 1,
        userSelect: "none",
        ...props.style,
      }
    },
    get children() {
      return [
        createComponent(motion.div, {
          initial: false,
          get animate() { return { opacity: trackFraction() } },
          get transition() {
            return {
              duration: isDragging() || theme.reducedMotion ? 0 : 0.22,
              ease: [0.22, 1, 0.36, 1] as [number, number, number, number],
            }
          },
          get style(): StyleDesc {
            return {
              position: "absolute",
              left: 0,
              right: 0,
              top: 0,
              bottom: 0,
              borderRadius: GLASS_RADII.pill,
              backgroundColor: props.accentColor ?? "#34c759",
              pointerEvents: "none",
            }
          },
        }),
        jsx("div", {
          get style(): StyleDesc {
            const m = metrics()
            return {
              position: "absolute",
              left: visualLeft(),
              top: m.pad,
              width: m.knobWidth,
              height: m.knobHeight,
              pointerEvents: "none",
            }
          },
          get children() {
            return [
              createComponent(GlassLayer, {
                reducedTransparency: true,
                openOpacity: 0,
                surfaceColor: "#ffffff",
                borderWidth: 0,
                outlineWidth: 0,
                shadowOpacity: 0.04,
                shadowSoftness: 10,
                shadowOffset: 4,
                get motionPosition() {
                  const m = metrics()
                  return { x: visualLeft(), y: m.pad }
                },
                get motionMode() { return isDragging() ? "drag" : "slide" },
                get pressed() { return pressed() },
                get disabled() { return disabled() },
                interactive: false,
                style: {
                  position: "absolute",
                  left: 0,
                  right: 0,
                  top: 0,
                  bottom: 0,
                  borderRadius: GLASS_RADII.thumb,
                  pointerEvents: "none",
                },
              }),
              createComponent(GlassLayer, {
                defaults: { ...GLASS_OPTICS_PRESETS.knob, shadowOpacity: 0.16 },
                variant: "lens",
                bendMode: "bezel",
                tintColor: "#ffffff",
                restFrost: 0,
                restOpacity: 0,
                get motionPosition() {
                  const m = metrics()
                  return { x: visualLeft(), y: m.pad }
                },
                get motionMode() { return isDragging() ? "drag" : "slide" },
                get pressed() { return pressed() },
                cursorLight: true,
                get disabled() { return disabled() },
                interactive: false,
                get style(): StyleDesc {
                  const m = metrics()
                  return {
                    width: m.knobWidth,
                    height: m.knobHeight,
                    borderRadius: GLASS_RADII.thumb,
                    pointerEvents: "none",
                  }
                },
              }),
            ] as unknown as JSX.Element
          },
        }),
      ] as unknown as JSX.Element
    },
  })
}

export { GlassSwitch as Switch }

// ── Range slider ─────────────────────────────────────────────────────

export interface GlassRangeSliderProps {
  value?: number
  defaultValue?: number
  min?: number
  max?: number
  step?: number
  onValueChange?: (value: number) => void
  disabled?: boolean
  accentColor?: string
  style?: StyleDesc
  tabIndex?: number
  testId?: string
  ref?: Ref
  "aria-label"?: string
  "aria-labelledby"?: string
  "aria-describedby"?: string
}

const THUMB_WIDTH = 36
const THUMB_HEIGHT = 24

export function GlassRangeSlider(props: GlassRangeSliderProps): JSX.Element {
  const theme = useGlassTheme()
  const min = () => props.min ?? 0
  const max = () => props.max ?? 100
  const step = () => props.step ?? 1
  const disabled = () => props.disabled ?? false
  const [internal, setInternal] = createSignal(
    clampGlassSliderValue(props.defaultValue ?? 0, min(), max(), step())
  )
  const [dragging, setDragging] = createSignal(false)
  let grabOffset = 0
  // Disabling ends the drag, like GlassSwitch: re-enabling before release must
  // not resume a press that started before.
  createRenderEffect(() => {
    if (disabled()) {
      grabOffset = 0
      setDragging(false)
    }
  })
  const [track, setTrack] = createSignal<{ x: number; width: number }>()
  const value = () =>
    clampGlassSliderValue(
      props.value !== undefined ? props.value : internal(),
      min(),
      max(),
      step()
    )
  const styleWidth = () => {
    const width = props.style?.width
    return typeof width === "number" && width > 0 ? width : undefined
  }
  const width = () => track()?.width ?? styleWidth() ?? 200
  // Before the first layout the 200px guess is only a placeholder. Springing from it
  // would fly the thumb across a wider track once the real width arrives.
  const widthMeasured = () => track() !== undefined || styleWidth() !== undefined
  const ratio = () => {
    const span = max() > min() ? max() - min() : 1
    return Math.min(1, Math.max(0, (value() - min()) / span))
  }
  const thumbLeft = () => Math.max(0, (width() - THUMB_WIDTH) * ratio())
  const commit = (raw: number) => {
    if (disabled()) return
    const next = clampGlassSliderValue(raw, min(), max(), step())
    if (next === value()) return
    if (props.value === undefined) setInternal(next)
    props.onValueChange?.(next)
  }
  const updateFromX = (clientX: number, offset = 0) => {
    const usable = Math.max(1, width() - THUMB_WIDTH)
    const local = clientX - offset - (track()?.x ?? 0) - THUMB_WIDTH * 0.5
    const t = Math.min(1, Math.max(0, local / usable))
    const span = max() > min() ? max() - min() : 1
    commit(min() + t * span)
  }
  return jsx("div", {
    ref(element: HostElement) { props.ref?.(element) },
    role: "slider",
    get testId() { return props.testId },
    get "aria-valuemin"() { return min() },
    get "aria-valuemax"() { return max() },
    get "aria-valuenow"() { return value() },
    get "aria-disabled"() { return disabled() || undefined },
    get "aria-label"() { return props["aria-label"] },
    get "aria-labelledby"() { return props["aria-labelledby"] },
    get "aria-describedby"() { return props["aria-describedby"] },
    get tabIndex() { return disabled() ? -1 : (props.tabIndex ?? 0) },
    onLayout(event: EventPayload) {
      const rect = layoutRect(event)
      if (rect) {
        setTrack((prev) =>
          prev && Math.abs(prev.x - rect.x) < 0.5 && Math.abs(prev.width - rect.width) < 0.5
            ? prev
            : { x: rect.x, width: rect.width }
        )
      }
    },
    onMouseDown(event: EventPayload) {
      if (disabled() || event.button !== 0) return
      setDragging(true)
      if (typeof event.x === "number") {
        const absThumbLeft = (track()?.x ?? 0) + thumbLeft()
        if (event.x >= absThumbLeft - 8 && event.x <= absThumbLeft + THUMB_WIDTH + 8) {
          grabOffset = event.x - (absThumbLeft + THUMB_WIDTH * 0.5)
        } else {
          grabOffset = 0
          updateFromX(event.x, 0)
        }
      }
    },
    onMouseMove(event: EventPayload) {
      if (disabled() || !dragging()) return
      if (typeof event.x === "number") updateFromX(event.x, grabOffset)
    },
    onMouseUp(event: EventPayload) {
      if (event.button === 0) {
        grabOffset = 0
        setDragging(false)
      }
    },
    onKeyDown(event: KeyEvent) {
      if (disabled()) return
      const span = max() > min() ? max() - min() : 1
      if (event.key === "pageup" || event.key === "PageUp") {
        commit(value() + Math.max(step(), span / 10))
        return
      }
      if (event.key === "pagedown" || event.key === "PageDown") {
        commit(value() - Math.max(step(), span / 10))
        return
      }
      const next = glassSliderKeyValue(event.key, value(), min(), max(), step())
      if (next !== undefined) commit(next)
    },
    get style(): StyleDesc {
      return {
        position: "relative",
        display: "flex",
        flexDirection: "row",
        alignItems: "center",
        width: 220,
        height: 32,
        cursor: disabled() ? "default" : dragging() ? "grabbing" : "grab",
        opacity: disabled() ? 0.5 : 1,
        userSelect: "none",
        ...props.style,
      }
    },
    get children() {
      return [
        jsx("div", {
          get style(): StyleDesc {
            return {
              position: "relative",
              width: "100%",
              height: 6,
              borderRadius: GLASS_RADII.pill,
              backgroundColor: theme.surface.trackColor,
              overflow: "hidden",
              pointerEvents: "none",
            }
          },
          children: createComponent(motion.div, {
            initial: false,
            get animate() {
              const r = ratio()
              const w = width()
              return { width: r <= 0 ? 0 : r >= 1 ? w : thumbLeft() + THUMB_WIDTH * 0.5 }
            },
            get transition() {
              return {
                duration: dragging() || theme.reducedMotion || !widthMeasured() ? 0 : 0.24,
                ease: [0.22, 1, 0.36, 1] as [number, number, number, number],
              }
            },
            get style(): StyleDesc {
              return {
                height: "100%",
                borderRadius: GLASS_RADII.pill,
                backgroundColor: props.accentColor ?? "#0a84ff",
                pointerEvents: "none",
              }
            },
          }),
        }),
        jsx("div", {
          get style(): StyleDesc {
            return {
              position: "absolute",
              top: 4,
              left: thumbLeft(),
              width: THUMB_WIDTH,
              height: THUMB_HEIGHT,
              pointerEvents: "none",
            }
          },
          get children() {
            return [
              createComponent(GlassLayer, {
                reducedTransparency: true,
                openOpacity: 0,
                surfaceColor: "#ffffff",
                borderWidth: 0,
                outlineWidth: 0,
                shadowOpacity: 0.04,
                shadowSoftness: 10,
                shadowOffset: 4,
                get motionPosition() { return widthMeasured() ? { x: thumbLeft(), y: 4 } : undefined },
                get motionMode() { return dragging() ? "drag" : "slide" },
                get pressed() { return dragging() },
                get disabled() { return disabled() },
                interactive: false,
                style: {
                  position: "absolute",
                  left: 0,
                  right: 0,
                  top: 0,
                  bottom: 0,
                  borderRadius: GLASS_RADII.thumb,
                  pointerEvents: "none",
                },
              }),
              createComponent(GlassLayer, {
                defaults: GLASS_OPTICS_PRESETS.thumb,
                variant: "lens",
                bendMode: "bezel",
                tintColor: "#ffffff",
                restFrost: 0,
                restOpacity: 0,
                pressScale: 0.58,
                travelScale: { x: 0.58, y: 0.58 },
                get motionPosition() { return widthMeasured() ? { x: thumbLeft(), y: 4 } : undefined },
                get motionMode() { return dragging() ? "drag" : "slide" },
                get pressed() { return dragging() },
                cursorLight: true,
                get disabled() { return disabled() },
                interactive: false,
                style: {
                  width: THUMB_WIDTH,
                  height: THUMB_HEIGHT,
                  borderRadius: GLASS_RADII.thumb,
                  pointerEvents: "none",
                },
              }),
            ] as unknown as JSX.Element
          },
        }),
      ] as unknown as JSX.Element
    },
  })
}

export { GlassRangeSlider as RangeSlider }

// ── Dialog ───────────────────────────────────────────────────────────

interface GlassDialogMetaContextValue {
  open(): boolean
  alert(): boolean
  dismissible(): boolean
  disablePointerDismissal(): boolean
  onDismissAttempt?: (reason: "escape" | "outside-press") => void
  setPendingReason(reason?: DialogOpenChangeDetails["reason"]): void
  setPendingReturnValue(returnValue?: string): void
  closeWith(returnValue?: string, reason?: DialogOpenChangeDetails["reason"]): void
}

const GlassDialogMetaContext = createContext<GlassDialogMetaContextValue>({
  open: () => false,
  alert: () => false,
  dismissible: () => true,
  disablePointerDismissal: () => false,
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
  variant?: GlassButtonVariant
  size?: GlassButtonSize
}
export type GlassDialogPortalProps = DialogPortalProps
export interface GlassDialogBackdropProps extends DialogBackdropProps {
  dim?: number
  inline?: boolean
}
export type GlassDialogTextProps = HostProps & { children?: JSX.Element }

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

export function GlassDialog(props: GlassDialogProps): JSX.Element {
  const [local, rest] = splitProps(props, [
    "open",
    "defaultOpen",
    "onOpenChange",
    "alert",
    "dismissible",
    "onDismissAttempt",
    "controller",
    "disablePointerDismissal",
    "modal",
    "children",
  ])
  const [ctrlOpen, setCtrlOpen] = createSignal(
    local.controller?.isOpen() ?? local.defaultOpen ?? false
  )
  const [internalOpen, setInternalOpen] = createSignal(local.defaultOpen ?? false)
  let pendingReason: DialogOpenChangeDetails["reason"] | undefined
  let pendingReturnValue: string | undefined

  createEffect(() => {
    const c = local.controller
    if (!c) return
    setCtrlOpen(c.isOpen())
    const unsub = c.subscribe((next, details) => {
      const reason = pendingReason ?? details.reason
      const returnValue = next
        ? undefined
        : (pendingReturnValue ?? details.returnValue ?? c.getReturnValue())
      pendingReason = undefined
      pendingReturnValue = undefined
      setCtrlOpen(next)
      if (local.open === undefined) {
        local.onOpenChange?.(next, { reason, returnValue })
      }
    })
    onCleanup(unsub)
  })

  const open = () =>
    local.open !== undefined
      ? local.open
      : local.controller
        ? ctrlOpen()
        : internalOpen()

  const closeWith = (
    returnValue?: string,
    reason: DialogOpenChangeDetails["reason"] = "close-button"
  ) => {
    pendingReason = reason
    pendingReturnValue = returnValue
    if (local.controller) {
      local.controller.close(returnValue)
      pendingReason = undefined
      pendingReturnValue = undefined
      return
    }
    pendingReason = undefined
    pendingReturnValue = undefined
    if (local.open === undefined) {
      setInternalOpen(false)
    }
    local.onOpenChange?.(false, { reason, returnValue })
  }

  const meta: GlassDialogMetaContextValue = {
    open,
    alert: () => local.alert ?? false,
    dismissible: () => local.dismissible ?? true,
    disablePointerDismissal: () =>
      Boolean(local.disablePointerDismissal || (local.alert ?? false) || !(local.dismissible ?? true)),
    onDismissAttempt: (reason) => local.onDismissAttempt?.(reason),
    setPendingReason: (reason) => {
      pendingReason = reason
    },
    setPendingReturnValue: (returnValue?: string) => {
      pendingReturnValue = returnValue
    },
    closeWith,
  }

  return createComponent(GlassDialogMetaContext.Provider, {
    value: meta,
    get children() {
      return createComponent(
        Dialog,
        mergeProps(rest, {
          get open() { return open() },
          get defaultOpen() { return local.defaultOpen },
          get modal() { return meta.alert() ? true : (local.modal ?? true) },
          get disablePointerDismissal() { return meta.disablePointerDismissal() },
          onOpenChange(next: boolean) {
            const reason = pendingReason ?? (next ? "trigger" : "escape")
            if (!next && !meta.dismissible() && (reason === "escape" || reason === "outside-press")) {
              pendingReason = undefined
              pendingReturnValue = undefined
              local.onDismissAttempt?.(reason)
              return
            }
            const rv = next ? undefined : (pendingReturnValue ?? local.controller?.getReturnValue())
            pendingReason = reason
            if (local.controller) {
              if (next) local.controller.open()
              else local.controller.close(rv)
              pendingReason = undefined
              pendingReturnValue = undefined
              return
            }
            pendingReason = undefined
            pendingReturnValue = undefined
            if (local.open === undefined) {
              setInternalOpen(next)
            }
            local.onOpenChange?.(next, { reason, returnValue: rv })
          },
          get children() { return local.children },
        })
      )
    },
  })
}

export function GlassDialogTrigger(props: GlassDialogTriggerProps): JSX.Element {
  const meta = useContext(GlassDialogMetaContext)
  const [local, rest] = splitProps(props, ["asChild", "children", "variant", "size", "onClick"])
  const handleClick = (event: EventPayload) => {
    local.onClick?.(event)
    meta.setPendingReason("trigger")
  }
  if (local.asChild) {
    return createComponent(
      DialogTrigger,
      mergeProps(rest, {
        asChild: true,
        onClick: handleClick,
        get children() { return local.children },
      })
    )
  }
  // Built once: DialogTrigger spreads its props, which would run a getter twice.
  const button = createComponent(GlassButton, {
    get variant() { return local.variant },
    get size() { return local.size },
    get children() { return local.children },
  })
  return createComponent(
    DialogTrigger,
    mergeProps(rest, { asChild: true, onClick: handleClick, children: button })
  )
}

export function GlassDialogPortal(props: GlassDialogPortalProps): JSX.Element {
  return createComponent(DialogPortal, props)
}

export function GlassDialogBackdrop(props: GlassDialogBackdropProps): JSX.Element {
  const [local, rest] = splitProps(props, ["dim", "inline", "style", "onMouseDown"])
  const theme = useGlassTheme()
  const resolvedTempo = useGlassTempo()
  const meta = useContext(GlassDialogMetaContext)
  return createComponent(motion.div, {
    get initial() { return theme.reducedMotion ? false : { opacity: 0 } },
    animate: { opacity: 1 },
    get transition() {
      return {
        duration: theme.reducedMotion
          ? 0
          : glassDurationMs(200, 140, resolvedTempo()) / 1000,
        ease: [0.22, 1, 0.36, 1] as [number, number, number, number],
      }
    },
    style: {
      position: "absolute",
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
      backgroundColor: "transparent",
    },
    get children() {
      return createComponent(
        DialogBackdrop,
        mergeProps(rest, {
          onMouseDown(event: EventPayload) {
            if (meta.alert() || !meta.dismissible()) {
              meta.onDismissAttempt?.("outside-press")
            } else if (!meta.disablePointerDismissal()) {
              meta.setPendingReason("outside-press")
            }
            local.onMouseDown?.(event)
          },
          get style(): StyleDesc {
            const bg =
              local.dim !== undefined
                ? local.dim <= 0
                  ? "transparent"
                  : theme.appearance === "dark"
                    ? `rgba(2, 6, 23, ${local.dim})`
                    : `rgba(15, 23, 42, ${local.dim})`
                : theme.surface.backdropScrim
            return {
              position: "absolute",
              top: 0,
              right: 0,
              bottom: 0,
              left: 0,
              backgroundColor: bg,
              borderRadius: local.inline ? GLASS_RADII.card : undefined,
              ...local.style,
            }
          },
        })
      )
    },
  })
}

export function GlassDialogPopup(props: GlassDialogPopupProps): JSX.Element {
  const [local, rest] = splitProps(props, [
    "optics",
    "frost",
    "blur",
    "tint",
    "inline",
    "surfaceStyle",
    "style",
    "role",
    "onKeyDown",
    "children",
  ])
  const theme = useGlassTheme()
  const resolvedTempo = useGlassTempo()
  const meta = useContext(GlassDialogMetaContext)
  return createComponent(
    DialogPopup,
    mergeProps(rest, {
      get role() { return local.role ?? (meta.alert() ? "alertdialog" : "dialog") },
      get "aria-modal"() { return meta.alert() || undefined },
      onKeyDown(event: KeyEvent) {
        local.onKeyDown?.(event)
        if (event.defaultPrevented) return
        const isCmdDot = Boolean(event.modifiers?.cmd && (event.key === "." || event.keyChar === "."))
        if ((event.key === "escape" || isCmdDot) && !meta.dismissible()) {
          event.preventDefault()
          meta.onDismissAttempt?.("escape")
          return
        }
        if (isCmdDot && meta.dismissible()) {
          event.preventDefault()
          meta.closeWith(undefined, "escape")
        }
      },
      get style(): StyleDesc {
        return {
          position: local.inline ? "absolute" : "fixed",
          top: 0,
          right: 0,
          bottom: 0,
          left: 0,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: "transparent",
          ...local.style,
        }
      },
      get children() {
        return createComponent(GlassLayer, {
          defaults: GLASS_OPTICS_PRESETS.dialog,
          variant: "card",
          material: "clear",
          bendMode: "radial",
          get frost() { return local.frost },
          get blur() { return local.blur ?? 10.25 },
          get tintAlpha() { return local.tint },
          get optics() { return local.optics },
          get morphFrom(): GlassMorphFrom | undefined {
            return theme.reducedMotion
              ? undefined
              : { mode: "morph", scaleX: 0.86, scaleY: 0.82, offsetY: 14, radius: 34, anchor: "center" }
          },
          get style(): StyleDesc {
            return {
              display: "flex",
              flexDirection: "column",
              gap: 14,
              width: meta.alert() ? 320 : 400,
              maxWidth: "90%",
              padding: 24,
              borderRadius: GLASS_RADII.dialog,
              color: theme.surface.textColor,
              pointerEvents: "auto",
              ...local.surfaceStyle,
            }
          },
          get children() {
            return createComponent(motion.div, {
              get initial() { return theme.reducedMotion ? false : { opacity: 0, top: 8 } },
              animate: { opacity: 1, top: 0 },
              get transition() {
                return {
                  duration: theme.reducedMotion
                    ? 0
                    : glassDurationMs(180, 120, resolvedTempo()) / 1000,
                  delay: theme.reducedMotion ? 0 : 0.04,
                  ease: "easeOut" as const,
                }
              },
              get style(): StyleDesc {
                return {
                  position: "relative",
                  display: "flex",
                  flexDirection: "column",
                  width: "100%",
                  gap: local.surfaceStyle?.gap ?? 14,
                }
              },
              get children() { return local.children },
            })
          },
        })
      },
    })
  )
}

export function GlassDialogContent(props: GlassDialogContentProps): JSX.Element {
  const [local, popupProps] = splitProps(props, ["dim", "inline"])
  const meta = useContext(GlassDialogMetaContext)
  return createComponent(Show, {
    get when() { return meta.open() },
    keyed: true,
    get children() {
      if (local.inline) {
        return jsx("div", {
          style: {
            position: "absolute",
            top: 0,
            right: 0,
            bottom: 0,
            left: 0,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 40,
          },
          get children() {
            return [
              createComponent(GlassDialogBackdrop, {
                get dim() { return local.dim ?? 0.3 },
                inline: true,
              }),
              createComponent(GlassDialogPopup, mergeProps(popupProps, { inline: true })),
            ] as unknown as JSX.Element
          },
        })
      }
      return createComponent(GlassDialogPortal, {
        get children() {
          return [
            createComponent(GlassDialogBackdrop, {
              get dim() { return local.dim ?? 0.3 },
            }),
            createComponent(GlassDialogPopup, popupProps),
          ] as unknown as JSX.Element
        },
      })
    },
  })
}

export function GlassDialogIcon(props: HostProps & { children?: JSX.Element }): JSX.Element {
  const [local, rest] = splitProps(props, ["style", "children"])
  const theme = useGlassTheme()
  return jsx(
    "div",
    mergeProps(rest, {
      get style(): StyleDesc {
        const tintBg =
          theme.appearance === "dark" ? "rgba(255, 255, 255, 0.14)" : "rgba(15, 23, 42, 0.08)"
        return {
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          width: 44,
          height: 44,
          borderRadius: 22,
          backgroundColor: tintBg,
          marginBottom: 2,
          ...local.style,
        }
      },
      get children() { return local.children },
    }) as Record<string, unknown>
  )
}

function dialogText(
  Base: (props: GlassDialogTextProps) => JSX.Element,
  base: (surface: GlassSurfaceTokens) => StyleDesc
) {
  return (props: GlassDialogTextProps): JSX.Element => {
    const [local, rest] = splitProps(props, ["style", "children"])
    const theme = useGlassTheme()
    return createComponent(
      Base,
      mergeProps(rest, {
        get style() { return { ...base(theme.surface), ...local.style } },
        get children() { return textOr(local.children, () => base(theme.surface)) },
      })
    )
  }
}

export const GlassDialogTitle = dialogText(DialogTitle, (surface) => ({
  fontSize: 18,
  fontWeight: "700",
  color: surface.textColor,
}))

export const GlassDialogDescription = dialogText(DialogDescription, (surface) => ({
  fontSize: 14,
  color: surface.mutedTextColor,
}))

export interface GlassDialogFooterProps extends HostProps {
  stack?: boolean
  children?: JSX.Element
}

export function GlassDialogFooter(props: GlassDialogFooterProps): JSX.Element {
  const [local, rest] = splitProps(props, ["stack", "style", "children"])
  const resolvedChildren = solidChildren(() => local.children)
  const shouldStack = () => local.stack ?? resolvedChildren.toArray().length >= 3
  return jsx(
    "div",
    mergeProps(rest, {
      get style(): StyleDesc {
        const stack = shouldStack()
        return {
          display: "flex",
          flexDirection: stack ? "column" : "row",
          alignItems: stack ? "stretch" : "center",
          justifyContent: "flex-end",
          gap: 8,
          paddingTop: 4,
          ...local.style,
        }
      },
      get children() { return resolvedChildren() },
    }) as Record<string, unknown>
  )
}

export interface GlassDialogCloseProps extends DialogCloseProps {
  variant?: "quiet" | "solid" | "destructive"
  value?: string
  action?: () => unknown
  disabled?: boolean
}

export function GlassDialogClose(props: GlassDialogCloseProps): JSX.Element {
  const [local, rest] = splitProps(props, [
    "asChild",
    "variant",
    "value",
    "action",
    "disabled",
    "onClick",
    "style",
    "children",
  ])
  const theme = useGlassTheme()
  const resolvedTempo = useGlassTempo()
  const meta = useContext(GlassDialogMetaContext)
  const [pending, setPending] = createSignal(false)
  let running = false
  let alive = true
  onCleanup(() => {
    alive = false
  })

  const handleClick = (event: EventPayload) => {
    if (local.disabled || running) return
    local.onClick?.(event)
    if (!local.action) {
      meta.setPendingReason("close-button")
      meta.setPendingReturnValue(local.value)
      return
    }
    try {
      const res = local.action()
      if (res && typeof (res as Promise<unknown>).then === "function") {
        running = true
        setPending(true)
        void (res as Promise<unknown>).then(
          () => {
            running = false
            if (alive) setPending(false)
            meta.closeWith(local.value)
          },
          () => {
            running = false
            if (alive) setPending(false)
          }
        )
        return
      }
      meta.closeWith(local.value)
    } catch {
      running = false
      if (alive) setPending(false)
    }
  }

  if (local.asChild && local.action) {
    const behavior = buttonProps({
      get tabIndex() { return rest.tabIndex },
      get disabled() { return Boolean(local.disabled || pending()) },
      onKeyDown: (event) => rest.onKeyDown?.(event),
      onKeyUp: (event) => rest.onKeyUp?.(event),
      onClick: handleClick,
    })
    return renderSlot({
      asChild: true,
      get children() { return local.children },
      props: mergeProps(rest, behavior, {
        get style() { return local.style },
      }),
      defaultTabIndex: 0,
    })
  }

  if (local.asChild) {
    return createComponent(
      DialogClose,
      mergeProps(rest, {
        asChild: true,
        get style() { return local.style },
        onClick: handleClick,
        get children() { return local.children },
      })
    )
  }

  if (local.action) {
    return createComponent(
      GlassButton,
      mergeProps(rest, {
        size: "sm" as const,
        get variant() { return local.variant === "solid" ? "prominent" : "clear" },
        get loading() { return pending() },
        get disabled() { return local.disabled },
        get accentColor() { return local.variant === "destructive" ? "#ef4444" : "#0a84ff" },
        get style(): StyleDesc | undefined {
          return local.variant === "destructive"
            ? { color: theme.appearance === "dark" ? "#ff6961" : "#dc2626", ...local.style }
            : local.style
        },
        onClick: handleClick,
        get children() { return pending() ? ("Working..." as unknown as JSX.Element) : local.children },
      })
    )
  }

  const button = createComponent(GlassButton, {
    size: "sm",
    get variant() { return local.variant === "solid" ? "prominent" : "clear" },
    get disabled() { return local.disabled },
    get accentColor() { return local.variant === "destructive" ? "#ef4444" : "#0a84ff" },
    get style(): StyleDesc | undefined {
      return local.variant === "destructive"
        ? { color: theme.appearance === "dark" ? "#ff6961" : "#dc2626", ...local.style }
        : local.style
    },
    get children() { return local.children },
  })
  return createComponent(
    DialogClose,
    mergeProps(rest, { asChild: true, onClick: handleClick, children: button })
  )
}

export { renderSlot }
