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
  GlassSwitchDrag,
  QUICK,
  clampGlassSliderValue,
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
      get reducedMotion() { return theme.reducedMotion || resolved().props.reducedMotion },
      get reducedTransparency() { return theme.reducedTransparency || resolved().props.reducedTransparency },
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
  const variant = () => local.variant ?? "clear"
  const size = () => SIZE_STYLES[local.size ?? "md"]
  const isDisabled = () => Boolean(local.disabled || local.loading)
  const textColor = () => (variant() === "prominent" ? "#ffffff" : theme.surface.textColor)
  // Like a DOM button: Enter clicks on press, Space on release, no repeat.
  const behavior = buttonProps({
    get disabled() { return isDisabled() },
    onClick: (event) => local.onClick?.(event),
    onKeyDown: (event) => local.onKeyDown?.(event),
    onKeyUp: (event) => local.onKeyUp?.(event),
  })
  return createComponent(
    GlassLayer,
    mergeProps(
      {
        get defaults() {
          return {
            ...GLASS_OPTICS_PRESETS.button,
            ...(resolvedTempo() === "quick"
              ? { pressScale: 0.045 * (QUICK.pressMs / 140) }
              : undefined),
          }
        },
      },
      rest,
      behavior,
      {
        get variant() { return variant() === "tinted" ? "tinted" as const : "clear" as const },
        get material() { return variant() === "tinted" ? "tinted" as const : "clear" as const },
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
          const label = textOr(local.children, () => ({
            color: textColor(),
            fontSize: size().fontSize,
            fontWeight: "600",
          }))
          if (local.icon === undefined) return label
          const iconNode = textOr(local.icon, () => ({
            color: textColor(),
            fontSize: size().fontSize,
            fontWeight: "600",
          }))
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
  listRect(): TabRect | undefined
  setListRect(rect: TabRect): void
  tabRect(value: string): TabRect | undefined
  setTabRect(value: string, rect: TabRect): void
  registerTab(value: string, disabled: boolean, instance: HostElement | undefined): void
  unregisterTab(value: string): void
  navigate(current: string, direction: "prev" | "next" | "first" | "last"): void
}

const GlassTabsContext = createContext<GlassTabsState>()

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
  const [listRect, setListRect] = createSignal<TabRect>()
  const [tabRects, setTabRects] = createSignal<Record<string, TabRect>>({})
  let order: Array<{ value: string; disabled: boolean; instance: HostElement | undefined }> = []
  const value = () => (props.value !== undefined ? props.value : internal())
  const select = (next: string) => {
    if (props.value === undefined) setInternal(next)
    props.onValueChange?.(next)
  }
  const state: GlassTabsState = {
    value,
    select,
    listRect,
    setListRect(rect) {
      if (!sameRect(listRect(), rect)) setListRect(rect)
    },
    tabRect: (tab) => tabRects()[tab],
    setTabRect(tab, rect) {
      if (!sameRect(tabRects()[tab], rect)) setTabRects((prev) => ({ ...prev, [tab]: rect }))
    },
    registerTab(tab, disabled, instance) {
      const existing = order.find((item) => item.value === tab)
      if (existing) {
        existing.disabled = disabled
        existing.instance = instance
      } else order.push({ value: tab, disabled, instance })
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
      select(target)
      const instance = order.find((tab) => tab.value === target)?.instance
      if (instance) renderer.focusElement?.(instance.id)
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
  const [local, rest] = splitProps(props, ["style", "onLayout"])
  const state = tabsContext("GlassTabList")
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
    }) as GlassLayerProps
  )
}

export interface GlassLensProps extends Omit<GlassLayerProps, "variant" | "children"> {}

export function GlassLens(props: GlassLensProps): JSX.Element {
  const [local, rest] = splitProps(props, ["style"])
  const state = tabsContext("GlassLens")
  const theme = useGlassTheme()
  const active = () => {
    const value = state.value()
    return value === undefined ? undefined : state.tabRect(value)
  }
  return createComponent(Show, {
    // Wait for the list too, or the lens springs in from (0, 0).
    get when() { return active() !== undefined && state.listRect() !== undefined },
    keyed: true,
    get children() {
      return createComponent(motion.div, {
        get animate() { return { width: active()!.width, height: active()!.height } },
        get transition() {
          return {
            duration: theme.reducedMotion || props.reducedMotion ? 0 : 0.28,
            ease: [0.22, 1.18, 0.36, 1] as [number, number, number, number],
          }
        },
        get style(): StyleDesc {
          const rect = active()!
          const list = state.listRect()
          return {
            position: "absolute",
            pointerEvents: "none",
            left: list ? rect.x - list.x : 0,
            top: list ? rect.y - list.y : 0,
          }
        },
        get children() {
          return createComponent(
            GlassLayer,
            mergeProps({ defaults: GLASS_OPTICS_PRESETS.lens }, rest, {
              variant: "lens" as const,
              bendMode: "bezel" as const,
              get motionPosition() {
                const rect = active()!
                const list = state.listRect()
                return { x: list ? rect.x - list.x : 0, y: list ? rect.y - list.y : 0 }
              },
              get style(): StyleDesc {
                return { width: "100%", height: "100%", borderRadius: GLASS_RADII.tab, ...local.style }
              },
            }) as GlassLayerProps
          )
        },
      })
    },
  })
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
  createRenderEffect(() => state.registerTab(props.value, disabled(), tab()))
  onCleanup(() => state.unregisterTab(props.value))
  const activate = () => {
    state.select(props.value)
    props.onClick?.()
  }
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
      if (!disabled()) activate()
    },
    onKeyDown(event: KeyEvent) {
      if (disabled()) return
      const direction = glassTabDirection(event.key)
      if (direction) state.navigate(props.value, direction)
      else if (isGlassActivateKey(event.key)) activate()
    },
    get style(): StyleDesc {
      return {
        display: "flex",
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        paddingLeft: 16,
        paddingRight: 16,
        height: 34,
        borderRadius: GLASS_RADII.tab,
        cursor: disabled() ? "default" : "pointer",
        opacity: disabled() ? 0.45 : 1,
        userSelect: "none",
        ...props.style,
      }
    },
    get children() {
      return textOr(props.children, () => ({
        color: selected() ? theme.surface.textColor : theme.surface.mutedTextColor,
        fontSize: 13,
        fontWeight: selected() ? "600" : "500",
      }))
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
  const [dragLeft, setDragLeft] = createSignal<number | undefined>()
  const checked = () => (props.checked !== undefined ? props.checked : internal())
  const disabled = () => props.disabled ?? false
  const metrics = () => SWITCH_METRICS[props.size ?? "md"]
  createRenderEffect(() => {
    if (!disabled()) return
    drag.cancel()
    setPressed(false)
    setDragLeft(undefined)
  })
  const commit = (next: boolean) => {
    if (disabled() || next === checked()) return
    if (props.checked === undefined) setInternal(next)
    props.onCheckedChange?.(next)
  }
  const toggle = () => commit(!checked())
  const settledLeft = () => {
    const m = metrics()
    return checked() ? m.width - m.knobWidth - m.pad : m.pad
  }
  const thumbLeft = () => !disabled() && dragLeft() !== undefined ? dragLeft()! : settledLeft()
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
      const m = metrics()
      setDragLeft(drag.move(event.x, m.pad, m.width - m.knobWidth - m.pad))
    },
    onMouseUp(event: EventPayload) {
      if (event.button !== 0) return
      const m = metrics()
      if (!disabled() && typeof event.x === "number") {
        drag.move(event.x, m.pad, m.width - m.knobWidth - m.pad)
      }
      const position = drag.end()
      setPressed(false)
      setDragLeft(undefined)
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
        backgroundColor: checked() ? props.accentColor ?? "#34c759" : theme.surface.trackColor,
        cursor: disabled() ? "default" : "pointer",
        opacity: disabled() ? 0.5 : 1,
        userSelect: "none",
        ...props.style,
      }
    },
    get children() {
      return jsx("div", {
        get style(): StyleDesc {
          const m = metrics()
          return {
            position: "absolute",
            left: thumbLeft(),
            top: m.pad,
            width: m.knobWidth,
            height: m.knobHeight,
            pointerEvents: "none",
          }
        },
        get children() {
          return createComponent(GlassLayer, {
            defaults: { ...GLASS_OPTICS_PRESETS.knob, shadowOpacity: 0.16 },
            variant: "lens",
            bendMode: "bezel",
            get motionPosition() {
              const m = metrics()
              return { x: thumbLeft(), y: m.pad }
            },
            get pressed() { return pressed() },
            get disabled() { return disabled() },
            // Not interactive: a hitbox on the knob would hide the press from
            // the switch underneath. The switch drives `pressed` instead.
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
          })
        },
      })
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
  // Disabling ends the drag, like GlassSwitch: re-enabling before release must
  // not resume a press that started before.
  createRenderEffect(() => {
    if (disabled()) setDragging(false)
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
  const commit = (raw: number) => {
    if (disabled()) return
    const next = clampGlassSliderValue(raw, min(), max(), step())
    if (next === value()) return
    if (props.value === undefined) setInternal(next)
    props.onValueChange?.(next)
  }
  const updateFromX = (clientX: number) => {
    const usable = Math.max(1, width() - THUMB_WIDTH)
    const local = clientX - (track()?.x ?? 0) - THUMB_WIDTH * 0.5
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
      if (typeof event.x === "number") updateFromX(event.x)
    },
    onMouseMove(event: EventPayload) {
      if (disabled() || !dragging()) return
      if (typeof event.x === "number") updateFromX(event.x)
    },
    onMouseUp(event: EventPayload) {
      if (event.button === 0) setDragging(false)
    },
    onKeyDown(event: KeyEvent) {
      if (disabled()) return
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
        cursor: disabled() ? "default" : "pointer",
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
          children: jsx("div", {
            get style(): StyleDesc {
              return {
                width: `${(ratio() * 100).toFixed(2)}%` as `${number}%`,
                height: "100%",
                borderRadius: GLASS_RADII.pill,
                backgroundColor: props.accentColor ?? "#0a84ff",
              }
            },
          }),
        }),
        jsx("div", {
          get style(): StyleDesc {
            return {
              position: "absolute",
              top: 4,
              left: Math.max(0, (width() - THUMB_WIDTH) * ratio()),
              width: THUMB_WIDTH,
              height: THUMB_HEIGHT,
              pointerEvents: "none",
            }
          },
          children: createComponent(GlassLayer, {
            defaults: GLASS_OPTICS_PRESETS.thumb,
            variant: "lens",
            bendMode: "bezel",
            get motionPosition() { return widthMeasured() ? { x: Math.max(0, (width() - THUMB_WIDTH) * ratio()), y: 4 } : undefined },
            get pressed() { return dragging() },
            get disabled() { return disabled() },
            // Not interactive: a hitbox on the thumb would hide the press from
            // the slider underneath. The slider drives `pressed` instead.
            interactive: false,
            style: {
              width: THUMB_WIDTH,
              height: THUMB_HEIGHT,
              borderRadius: GLASS_RADII.thumb,
              pointerEvents: "none",
            },
          }),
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
  closeWith(returnValue?: string): void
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

  const closeWith = (returnValue?: string) => {
    pendingReason = "close-button"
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
    local.onOpenChange?.(false, { reason: "close-button", returnValue })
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
        if (event.key === "escape" && !event.defaultPrevented && !meta.dismissible()) {
          event.preventDefault()
          meta.onDismissAttempt?.("escape")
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
                    : glassDurationMs(180, QUICK.swapMs, resolvedTempo()) / 1000,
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
  return jsx(
    "div",
    mergeProps(rest, {
      get style(): StyleDesc {
        return {
          display: "flex",
          alignItems: "center",
          justifyContent: "flex-start",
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
