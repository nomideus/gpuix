/**
 * Base interactive Liquid Glass controls for `@gpuix/solid`.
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
  Show,
  splitProps,
  untrack,
  useContext,
  type JSX,
} from "solid-js"
import type { EventPayload } from "@gpuix/native"
import {
  GLASS_OPTICS_PRESETS,
  GLASS_RADII,
  GLASS_SURFACES,
  glassGroupDirection,
  isGlassActivateKey,
  nextGlassGroupIndex,
} from "@gpuix/native/glass"
import type {
  GlassAppearance,
  GlassTempo,
} from "@gpuix/native/glass"
import type { GlassProps, HostProps, KeyEvent, StyleDesc } from "@gpuix/native/host"
import type { HostElement } from "../../host.js"
import { useGpuixRequired } from "../../root.js"
import { jsx } from "../../jsx-runtime.js"
import { buttonProps } from "../button.js"
import { renderSlot } from "../floating.js"
import { motion } from "../motion.js"
import {
  GlassLayer,
  GlassReveal,
  GlassSwap,
  type GlassLayerProps,
  GlassPopupGroupContext,
  SolidShow,
  textOr,
  useGlassTempo,
  useGlassTheme,
  type Ref,
} from "./core.js"
import type { GlassDroplet } from "@gpuix/native/host"

// ── Checkbox ─────────────────────────────────────────────────────────

export type GlassCheckboxSize = "sm" | "md" | "lg"
export type GlassCheckboxShape = "rounded" | "circle"

export interface GlassCheckboxProps
  extends Omit<
    HostProps,
    | "style"
    | "children"
    | "onChange"
  > {
  checked?: boolean
  defaultChecked?: boolean
  indeterminate?: boolean
  onChange?: (checked: boolean) => void
  onCheckedChange?: (checked: boolean) => void
  label?: JSX.Element
  description?: JSX.Element
  shape?: GlassCheckboxShape
  size?: GlassCheckboxSize
  color?: string
  theme?: GlassAppearance
  disabled?: boolean
  swell?: number
  optics?: GlassProps["optics"]
  style?: StyleDesc
  tabIndex?: number
  ref?: Ref
  "aria-label"?: string
  "aria-labelledby"?: string
  "aria-describedby"?: string
}

const BOX_METRICS: Record<
  GlassCheckboxSize,
  { box: number; radius: number; fontSize: number; checkSize: number }
> = {
  sm: { box: 18, radius: 5, fontSize: 13, checkSize: 11 },
  md: { box: 22, radius: 7, fontSize: 14, checkSize: 13 },
  lg: { box: 28, radius: 9, fontSize: 16, checkSize: 16 },
}

export function Checkbox(props: GlassCheckboxProps): JSX.Element {
  const [local, rest] = splitProps(props, [
    "checked",
    "defaultChecked",
    "indeterminate",
    "onChange",
    "onCheckedChange",
    "label",
    "description",
    "shape",
    "size",
    "color",
    "theme",
    "disabled",
    "swell",
    "optics",
    "style",
    "tabIndex",
    "role",
    "ref",
    "aria-label",
    "aria-labelledby",
    "aria-describedby",
    "onClick",
    "onMouseDown",
    "onMouseUp",
    "onMouseLeave",
    "onKeyDown",
  ])
  const ctxTheme = useGlassTheme()
  const surface = () => (local.theme ? GLASS_SURFACES[local.theme] : ctxTheme.surface)
  const [internal, setInternal] = createSignal(local.defaultChecked ?? false)
  const [pressed, setPressed] = createSignal(false)
  const [pulseCount, setPulseCount] = createSignal(0)

  const checked = () => (local.checked !== undefined ? local.checked : internal())
  const indeterminate = () => local.indeterminate ?? false
  const disabled = () => local.disabled ?? false
  const metrics = () => BOX_METRICS[local.size ?? "md"]
  const color = () => local.color ?? "#3291FF"
  const showMark = () => indeterminate() || checked()

  const commit = (next: boolean) => {
    if (disabled()) return
    if (next !== checked()) setPulseCount((n) => n + 1)
    if (local.checked === undefined) setInternal(next)
    local.onChange?.(next)
    local.onCheckedChange?.(next)
  }

  createEffect(() => {
    if (disabled()) setPressed(false)
  })

  const toggle = () => commit(!checked())

  return jsx(
    "div",
    mergeProps(rest, {
      ref(el: HostElement) { local.ref?.(el) },
      get role() { return local.role ?? "checkbox" },
      get "aria-checked"() { return indeterminate() ? "mixed" : checked() },
      get "aria-disabled"() { return disabled() || undefined },
      get "aria-label"() {
        return local["aria-label"] ?? (typeof local.label === "string" ? local.label : undefined)
      },
      get "aria-labelledby"() { return local["aria-labelledby"] },
      get "aria-describedby"() { return local["aria-describedby"] },
      get tabIndex() { return disabled() ? -1 : (local.tabIndex ?? 0) },
      onClick(event: EventPayload) {
        local.onClick?.(event)
        toggle()
      },
      onMouseDown(event: EventPayload) {
        local.onMouseDown?.(event)
        if (!disabled() && event.button === 0) setPressed(true)
      },
      onMouseUp(event: EventPayload) {
        local.onMouseUp?.(event)
        setPressed(false)
      },
      onMouseLeave(event: EventPayload) {
        local.onMouseLeave?.(event)
        setPressed(false)
      },
      onKeyDown(event: KeyEvent) {
        local.onKeyDown?.(event)
        if (disabled() || event.defaultPrevented || event.isHeld) return
        if (isGlassActivateKey(event.key)) {
          event.preventDefault()
          toggle()
        }
      },
      get style(): StyleDesc {
        return {
          display: "flex",
          flexDirection: "row",
          alignItems: local.description !== undefined ? "flex-start" : "center",
          gap: 10,
          cursor: disabled() ? "default" : "pointer",
          opacity: disabled() ? 0.5 : 1,
          userSelect: "none",
          ...local.style,
        }
      },
      get children() {
        const m = metrics()
        const cap = jsx("div", {
          get style(): StyleDesc {
            const mm = metrics()
            const r = local.shape === "circle" ? GLASS_RADII.pill : mm.radius
            return {
              position: "relative",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              width: mm.box,
              height: mm.box,
              borderRadius: r,
              pointerEvents: "none",
            }
          },
          get children() {
            const r = () => (local.shape === "circle" ? GLASS_RADII.pill : metrics().radius)
            const fillDur = () => (ctxTheme.reducedMotion ? 0 : 0.18)
            return [
              jsx("div", {
                get style(): StyleDesc {
                  return {
                    position: "absolute",
                    left: 0,
                    right: 0,
                    top: 0,
                    bottom: 0,
                    borderRadius: r(),
                    backgroundColor: surface().surfaceColor,
                    borderWidth: 1,
                    borderColor: surface().borderColor,
                    pointerEvents: "none",
                  }
                },
              }),
              createComponent(motion.div, {
                initial: false,
                get animate() { return { opacity: showMark() ? 1 : 0 } },
                get transition() { return { duration: fillDur(), ease: [0.22, 1, 0.36, 1] as [number, number, number, number] } },
                get style(): StyleDesc {
                  return {
                    position: "absolute",
                    left: 0,
                    right: 0,
                    top: 0,
                    bottom: 0,
                    borderRadius: r(),
                    backgroundColor: color(),
                    pointerEvents: "none",
                  }
                },
              }),
              createComponent(motion.div, {
                initial: false,
                get animate() {
                  return {
                    opacity: showMark() ? 1 : 0,
                    top: showMark() ? 0 : 2,
                  }
                },
                get transition() { return { duration: fillDur(), ease: [0.22, 1, 0.36, 1] as [number, number, number, number] } },
                style: {
                  position: "relative",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  pointerEvents: "none",
                },
                get children() {
                  return jsx("text", {
                    get style(): StyleDesc {
                      return {
                        color: "#ffffff",
                        fontSize: metrics().checkSize,
                        fontWeight: "700",
                        lineHeight: 1,
                      }
                    },
                    get children() { return indeterminate() ? "—" : "✓" },
                  })
                },
              }),
              createComponent(GlassLayer, {
                defaults: GLASS_OPTICS_PRESETS.checkbox,
                variant: "lens",
                bendMode: "bezel",
                material: "clear",
                get tintColor() { return surface().clearTintColor },
                get tintAlpha() { return showMark() ? 0.06 : 0.14 },
                get borderColor() { return showMark() ? color() : surface().borderColor },
                get pressScale() {
                  return Math.max(0.08, Math.min(0.3, (local.swell ?? 1.18) - 1))
                },
                get pulse() { return pulseCount() },
                get pressed() { return pressed() },
                cursorLight: true,
                interactive: false,
                get disabled() { return disabled() },
                get optics() { return local.optics },
                get style(): StyleDesc {
                  return {
                    position: "absolute",
                    left: -1,
                    right: -1,
                    top: -1,
                    bottom: -1,
                    borderRadius: r() + 1,
                    pointerEvents: "none",
                  }
                },
              }),
            ] as unknown as JSX.Element
          },
        })

        if (local.label === undefined && local.description === undefined) return cap

        return [
          cap,
          jsx("div", {
            style: { display: "flex", flexDirection: "column", gap: 2 },
            get children() {
              const items: JSX.Element[] = []
              if (local.label !== undefined && local.label !== "") {
                items.push(
                  textOr(local.label, () => ({
                    color: surface().textColor,
                    fontSize: m.fontSize,
                    fontWeight: "500",
                  }))
                )
              }
              if (local.description !== undefined) {
                items.push(
                  textOr(local.description, () => ({
                    color: surface().mutedTextColor,
                    fontSize: m.fontSize - 2,
                  }))
                )
              }
              return items as unknown as JSX.Element
            },
          }),
        ] as unknown as JSX.Element
      },
    }) as Record<string, unknown>
  )
}

export { Checkbox as GlassCheckbox }

// ── ButtonGroup ──────────────────────────────────────────────────────

export type GlassButtonGroupSize = "sm" | "md" | "lg"
export type GlassButtonGroupOrientation = "horizontal" | "vertical"

interface GroupItemRecord {
  id: number
  disabled: () => boolean
  instance: () => HostElement | undefined
}

interface GroupPopupCohesion {
  id: number
  group: string
  opening: "stretch" | "morph" | "grow"
}

interface GlassButtonGroupContextValue {
  orientation: () => GlassButtonGroupOrientation
  size: () => GlassButtonGroupSize
  disabled: () => boolean
  tempo: () => GlassTempo
  activeId: () => number | null
  setActiveId: (id: number) => void
  registerItem: (record: GroupItemRecord) => () => void
  registerPopupCohesion: (group: string, opening: "stretch" | "morph" | "grow") => () => void
  registerNestedGroup: () => () => void
  moveFocus: (currentId: number, directionKey: string | undefined) => boolean
}

const GlassButtonGroupContext = createContext<GlassButtonGroupContextValue>()

const GROUP_METRICS: Record<
  GlassButtonGroupSize,
  { height: number; px: number; fontSize: number; gap: number }
> = {
  sm: { height: 32, px: 10, fontSize: 12, gap: 5 },
  md: { height: 40, px: 14, fontSize: 13, gap: 6 },
  lg: { height: 48, px: 18, fontSize: 15, gap: 8 },
}

export interface GlassButtonGroupProps extends Omit<HostProps, "style" | "children"> {
  orientation?: GlassButtonGroupOrientation
  size?: GlassButtonGroupSize
  material?: "tinted" | "clear"
  tint?: number
  disabled?: boolean
  loop?: boolean
  tempo?: GlassTempo
  optics?: GlassProps["optics"]
  cohesion?: number
  cohesionGroup?: string
  style?: StyleDesc
  children?: JSX.Element
  ref?: Ref
}

export function GlassButtonGroup(props: GlassButtonGroupProps): JSX.Element {
  const [local, rest] = splitProps(props, [
    "orientation",
    "size",
    "material",
    "tint",
    "disabled",
    "loop",
    "tempo",
    "optics",
    "cohesion",
    "cohesionGroup",
    "style",
    "role",
    "children",
  ])
  const renderer = useGpuixRequired()
  const theme = useGlassTheme()
  const parentGroup = useContext(GlassButtonGroupContext)
  const popup = useContext(GlassPopupGroupContext)
  const resolvedTempo = useGlassTempo(() => local.tempo)
  const orientation = () => local.orientation ?? "horizontal"
  const size = () => local.size ?? "md"
  const disabled = () => local.disabled ?? false
  const items: GroupItemRecord[] = []
  const [activeId, setActiveId] = createSignal<number | null>(null)
  const [popupCohesions, setPopupCohesions] = createSignal<GroupPopupCohesion[]>([])
  const [nestedCount, setNestedCount] = createSignal(0)
  let nextCohesionId = 0

  if (parentGroup) {
    onCleanup(parentGroup.registerNestedGroup())
  }

  const ctx: GlassButtonGroupContextValue = {
    orientation,
    size,
    disabled,
    tempo: resolvedTempo,
    activeId,
    setActiveId,
    registerPopupCohesion(group, opening) {
      const id = ++nextCohesionId
      setPopupCohesions((prev) => [...prev, { id, group, opening }])
      return () => {
        setPopupCohesions((prev) => prev.filter((item) => item.id !== id))
      }
    },
    registerNestedGroup() {
      setNestedCount((n) => n + 1)
      return () => setNestedCount((n) => Math.max(0, n - 1))
    },
    registerItem(record) {
      items.push(record)
      if (activeId() === null && !record.disabled()) setActiveId(record.id)
      return () => {
        const idx = items.indexOf(record)
        if (idx >= 0) items.splice(idx, 1)
        if (activeId() === record.id) {
          const next = items.find((i) => !i.disabled())
          setActiveId(next ? next.id : null)
        }
      }
    },
    moveFocus(currentId, directionKey) {
      const dir = glassGroupDirection(directionKey, orientation())
      if (!dir) return false
      const currentIdx = items.findIndex((i) => i.id === currentId)
      const targetIdx = nextGlassGroupIndex(
        items.map((i) => ({ disabled: i.disabled() })),
        currentIdx,
        dir,
        local.loop ?? true
      )
      if (targetIdx < 0) return false
      const target = items[targetIdx]
      if (!target) return false
      setActiveId(target.id)
      const el = target.instance()
      if (el) renderer.focusElement?.(el.id)
      return true
    },
  }

  return createComponent(GlassButtonGroupContext.Provider, {
    value: ctx,
    get children() {
      return createComponent(SolidShow, {
        get when() { return nestedCount() === 0 },
        get fallback() {
          return jsx("div", {
            get role() { return local.role ?? "group" },
            get "aria-disabled"() { return disabled() || undefined },
            get style(): StyleDesc {
              const vert = orientation() === "vertical"
              return {
                display: "flex",
                flexDirection: vert ? "column" : "row",
                alignItems: vert ? "stretch" : "center",
                gap: 8,
                opacity: disabled() ? 0.55 : 1,
                color: theme.surface.textColor,
                ...local.style,
              }
            },
            get children() { return local.children },
          })
        },
        get children() {
          const verticalShadow = () =>
            orientation() === "vertical"
              ? {
                  shadowOffset: (GLASS_OPTICS_PRESETS.group.shadowOffset ?? 16) * 0.35,
                  shadowSoftness: (GLASS_OPTICS_PRESETS.group.shadowSoftness ?? 28) * 0.35,
                }
              : undefined
          return createComponent(
            GlassLayer,
            mergeProps(
              { get defaults() { return { ...GLASS_OPTICS_PRESETS.group, ...verticalShadow() } } },
              rest,
              {
                get variant() { return (local.material ?? "tinted") as "tinted" | "clear" },
                get material() { return (local.material ?? "tinted") as "tinted" | "clear" },
                get tintAlpha() {
                  return (local.material ?? "tinted") === "tinted"
                    ? (local.tint ?? theme.surface.tintedAlpha)
                    : (local.tint ?? 0.04)
                },
                get optics() { return local.optics },
                get cohesionGroup() {
                  const childPopup = popupCohesions()[popupCohesions().length - 1]
                  return local.cohesionGroup ?? popup?.cohesionGroup ?? childPopup?.group
                },
                get cohesion() {
                  if (local.cohesion !== undefined) return local.cohesion
                  const childPopup = popupCohesions()[popupCohesions().length - 1]
                  const activePopup = popup ?? childPopup
                  if (!activePopup) return undefined
                  return activePopup.opening === "morph" ? 0 : 50
                },
                animateBounds: true,
                get interactive() { return !disabled() },
                get disabled() { return disabled() },
                get role() { return local.role ?? "group" },
                get "aria-disabled"() { return disabled() || undefined },
                get style(): StyleDesc {
                  const m = GROUP_METRICS[size()]
                  const vert = orientation() === "vertical"
                  const vertRadius = size() === "sm" ? 16 : size() === "lg" ? 24 : 20
                  return {
                    display: "flex",
                    flexDirection: vert ? "column" : "row",
                    alignItems: vert ? "stretch" : "center",
                    height: vert ? undefined : m.height,
                    paddingLeft: 4,
                    paddingRight: 4,
                    paddingTop: vert ? 4 : 0,
                    paddingBottom: vert ? 4 : 0,
                    borderRadius: vert ? vertRadius : GLASS_RADII.pill,
                    gap: 2,
                    opacity: disabled() ? 0.55 : 1,
                    color: theme.surface.textColor,
                    ...local.style,
                  }
                },
                get children() { return local.children },
              }
            ) as GlassLayerProps
          )
        },
      })
    },
  })
}

export interface GlassButtonGroupItemProps extends HostProps {
  asChild?: boolean
  disabled?: boolean
  active?: boolean
  icon?: JSX.Element
  reveal?: string
  children?: JSX.Element
  ref?: Ref
}

let solidGroupItemSeq = 0

export function GlassButtonGroupItem(props: GlassButtonGroupItemProps): JSX.Element {
  const [local, rest] = splitProps(props, [
    "asChild",
    "disabled",
    "active",
    "icon",
    "reveal",
    "children",
    "style",
    "onClick",
    "onMouseDown",
    "onMouseUp",
    "onMouseEnter",
    "onMouseLeave",
    "onFocus",
    "onBlur",
    "onKeyDown",
    "onKeyUp",
    "tabIndex",
    "role",
    "ref",
  ])
  const group = useContext(GlassButtonGroupContext)
  const itemPopup = useContext(GlassPopupGroupContext)
  const theme = useGlassTheme()
  const itemId = ++solidGroupItemSeq
  const [hovered, setHovered] = createSignal(false)
  const [focused, setFocused] = createSignal(false)
  const [pressed, setPressed] = createSignal(false)
  const [el, setEl] = createSignal<HostElement>()
  const isDisabled = () => Boolean(group?.disabled() || local.disabled)

  if (group) {
    onCleanup(
      group.registerItem({
        id: itemId,
        disabled: isDisabled,
        instance: el,
      })
    )
    if (itemPopup?.cohesionGroup) {
      onCleanup(group.registerPopupCohesion(itemPopup.cohesionGroup, itemPopup.opening))
    }
  }

  const metrics = () => GROUP_METRICS[group?.size() ?? "md"]
  const orientation = () => group?.orientation() ?? "horizontal"
  const isTabStop = () =>
    !isDisabled() && (!group || group.activeId() === null || group.activeId() === itemId)

  const slotProps = mergeProps(rest, {
    ref(node: HostElement) {
      setEl(node)
      local.ref?.(node)
    },
    get role() { return local.role ?? "button" },
    get tabIndex() { return local.tabIndex ?? (isTabStop() ? 0 : -1) },
    get "aria-disabled"() { return isDisabled() || undefined },
    get style(): StyleDesc {
      const m = metrics()
      const vert = orientation() === "vertical"
      const showRev = Boolean(local.reveal && (hovered() || focused()))
      const pad =
        local.reveal !== undefined && local.children === undefined && !showRev
          ? Math.max(6, Math.round((m.height - 8 - m.fontSize) * 0.5))
          : m.px
      const r = vert ? Math.max(10, (m.height - 10) * 0.5) : GLASS_RADII.pill
      return {
        position: "relative",
        display: "flex",
        flexDirection: "row",
        alignItems: "center",
        justifyContent: vert ? "flex-start" : "center",
        gap: m.gap,
        height: m.height - 8,
        paddingLeft: pad,
        paddingRight: pad,
        borderRadius: r,
        backgroundColor: "transparent",
        color: theme.surface.textColor,
        fontSize: m.fontSize,
        fontWeight: "600",
        cursor: isDisabled() ? "default" : "pointer",
        opacity: isDisabled() ? 0.45 : 1,
        userSelect: "none",
        ...local.style,
      }
    },
    onMouseDown(e: EventPayload) {
      if (!isDisabled() && e.button === 0) setPressed(true)
      local.onMouseDown?.(e)
    },
    onMouseUp(e: EventPayload) {
      setPressed(false)
      local.onMouseUp?.(e)
    },
    onMouseEnter(e: EventPayload) {
      setHovered(true)
      local.onMouseEnter?.(e)
    },
    onMouseLeave(e: EventPayload) {
      setHovered(false)
      setPressed(false)
      local.onMouseLeave?.(e)
    },
    onFocus(e: EventPayload) {
      setFocused(true)
      group?.setActiveId(itemId)
      local.onFocus?.(e)
    },
    onBlur(e: EventPayload) {
      setFocused(false)
      local.onBlur?.(e)
    },
    onClick(e: EventPayload) {
      if (!isDisabled()) local.onClick?.(e)
    },
    onKeyDown(e: KeyEvent) {
      local.onKeyDown?.(e)
      if (e.defaultPrevented) return
      if (group?.moveFocus(itemId, e.key)) {
        e.preventDefault()
        return
      }
      if (local.asChild || isDisabled()) return
      if (e.key === "enter" && !e.isHeld) {
        local.onClick?.(e as unknown as EventPayload)
      }
      if (e.key === "space") e.preventDefault()
    },
    onKeyUp(e: KeyEvent) {
      local.onKeyUp?.(e)
      if (
        !local.asChild &&
        !isDisabled() &&
        !e.defaultPrevented &&
        isGlassActivateKey(e.key) &&
        e.key !== "enter"
      ) {
        local.onClick?.(e as unknown as EventPayload)
      }
    },
  })

  return renderSlot({
    asChild: local.asChild,
    get children() {
      if (local.asChild) return local.children
      const vert = orientation() === "vertical"
      const r = () => (vert ? Math.max(10, (metrics().height - 10) * 0.5) : GLASS_RADII.pill)
      const highlighted = () => Boolean(local.active || hovered() || focused() || pressed())
      const highlightBg = () =>
        pressed()
          ? theme.appearance === "dark"
            ? "rgba(255, 255, 255, 0.22)"
            : "rgba(15, 23, 42, 0.14)"
          : theme.appearance === "dark"
            ? "rgba(255, 255, 255, 0.14)"
            : "rgba(15, 23, 42, 0.08)"
      const parts: JSX.Element[] = [
        createComponent(motion.div, {
          initial: false,
          get animate() { return { opacity: highlighted() ? 1 : 0 } },
          get transition() {
            return {
              duration: theme.reducedMotion ? 0 : 0.16,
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
              borderRadius: r(),
              backgroundColor: highlightBg(),
              pointerEvents: "none",
            }
          },
        }),
      ]
      const wrapSwap = (node: JSX.Element) =>
        typeof node === "string" || typeof node === "number"
          ? createComponent(GlassSwap, {
              enabled: !local.reveal,
              get tempo() { return group?.tempo() },
              get textStyle() {
                return {
                  color: theme.surface.textColor,
                  fontSize: metrics().fontSize,
                  fontWeight: "600" as const,
                }
              },
              children: node,
            })
          : node
      if (local.icon !== undefined) parts.push(wrapSwap(local.icon))
      if (local.children !== undefined) parts.push(wrapSwap(local.children))
      if (local.reveal !== undefined) {
        parts.push(
          createComponent(GlassReveal, {
            get open() { return hovered() || focused() },
            get word() { return local.reveal! },
            keep: true,
            get gap() { return metrics().gap },
            get fontSize() { return metrics().fontSize },
            get color() { return theme.surface.textColor },
            get tempo() { return group?.tempo() },
          })
        )
      }
      return parts as unknown as JSX.Element
    },
    props: slotProps,
    defaultTabIndex: 0,
  })
}

export function GlassButtonGroupSeparator(props: HostProps): JSX.Element {
  const [local, rest] = splitProps(props, ["style"])
  const group = useContext(GlassButtonGroupContext)
  const theme = useGlassTheme()
  return jsx(
    "div",
    mergeProps({ role: "separator" }, rest, {
      get style(): StyleDesc {
        const vert = group?.orientation() === "vertical"
        return {
          width: vert ? "85%" : 1,
          height: vert ? 1 : 20,
          alignSelf: "center",
          backgroundColor: theme.surface.outlineColor,
          flexShrink: 0,
          ...local.style,
        }
      },
    }) as Record<string, unknown>
  )
}

export function GlassButtonGroupText(props: HostProps & { children?: JSX.Element }): JSX.Element {
  const [local, rest] = splitProps(props, ["style", "children"])
  const group = useContext(GlassButtonGroupContext)
  const theme = useGlassTheme()
  return jsx(
    "div",
    mergeProps(rest, {
      get style(): StyleDesc {
        const m = GROUP_METRICS[group?.size() ?? "md"]
        return {
          display: "flex",
          alignItems: "center",
          paddingLeft: m.px,
          paddingRight: m.px,
          color: theme.surface.mutedTextColor,
          fontSize: m.fontSize,
          fontWeight: "500",
          ...local.style,
        }
      },
      get children() {
        return textOr(local.children, () => ({
          color: theme.surface.mutedTextColor,
          fontSize: GROUP_METRICS[group?.size() ?? "md"].fontSize,
        }))
      },
    }) as Record<string, unknown>
  )
}

// ── Input ────────────────────────────────────────────────────────────

export type GlassInputSize = "sm" | "md" | "lg"

const INPUT_METRICS: Record<
  GlassInputSize,
  { height: number; px: number; fontSize: number; clearSize: number }
> = {
  sm: { height: 32, px: 12, fontSize: 13, clearSize: 22 },
  md: { height: 40, px: 16, fontSize: 14, clearSize: 26 },
  lg: { height: 48, px: 18, fontSize: 15, clearSize: 30 },
}

export interface GlassInputProps extends Omit<GlassProps, "children" | "onChange" | "onSubmit"> {
  size?: GlassInputSize
  start?: JSX.Element
  end?: JSX.Element
  clearable?: boolean
  clearLabel?: string
  shake?: boolean
  invalid?: boolean
  value?: string
  defaultValue?: string
  placeholder?: string
  readOnly?: boolean
  disabled?: boolean
  autoFocus?: boolean
  tint?: number
  blur?: number
  inputStyle?: StyleDesc
  onValueChange?: (value: string) => void
  onChange?: (event: EventPayload) => void
  onSubmit?: (event: EventPayload) => void
  ref?: Ref
}

export function GlassInput(props: GlassInputProps): JSX.Element {
  const [local, rest] = splitProps(props, [
    "size",
    "start",
    "end",
    "clearable",
    "clearLabel",
    "shake",
    "invalid",
    "value",
    "defaultValue",
    "placeholder",
    "readOnly",
    "disabled",
    "autoFocus",
    "tint",
    "blur",
    "tintAlpha",
    "material",
    "optics",
    "style",
    "inputStyle",
    "onValueChange",
    "onChange",
    "onSubmit",
    "ref",
  ])
  const theme = useGlassTheme()
  const [internal, setInternal] = createSignal(local.defaultValue ?? "")
  const [shakeStep, setShakeStep] = createSignal(0)
  const [inputWidth, setInputWidth] = createSignal(288)
  let wasInvalid = false
  const value = () => (local.value !== undefined ? local.value : internal())
  const disabled = () => local.disabled ?? false
  const readOnly = () => local.readOnly ?? false
  const metrics = () => INPUT_METRICS[local.size ?? "md"]
  const material = () => local.material ?? "clear"

  createEffect(() => {
    const inv = Boolean(local.invalid)
    if (inv && !wasInvalid && local.shake !== false && !theme.reducedMotion) {
      setShakeStep(1)
    }
    wasInvalid = inv
  })

  const showClear = () =>
    (local.clearable ?? true) && value().length > 0 && !disabled() && !readOnly()

  // Keep the <input> node fixed across start/end/size changes so focus and
  // caret position survive adornments updating dynamically (#8).
  const inputNode = jsx("input", {
    ref(el: HostElement) { local.ref?.(el) },
    get value() { return value() },
    get placeholder() { return local.placeholder },
    get readOnly() { return readOnly() || disabled() },
    get autoFocus() { return local.autoFocus },
    onChange(event: EventPayload) {
      local.onChange?.(event)
      const next = typeof event.value === "string" ? event.value : ""
      if (local.value === undefined) setInternal(next)
      local.onValueChange?.(next)
    },
    onSubmit(event: EventPayload) {
      local.onSubmit?.(event)
    },
    get style(): StyleDesc {
      return {
        flexGrow: 1,
        flexShrink: 1,
        flexBasis: 0,
        minWidth: 0,
        height: metrics().height - 8,
        backgroundColor: "transparent",
        color: theme.surface.textColor,
        fontSize: metrics().fontSize,
        ...local.inputStyle,
      }
    },
  })

  const startSlot = () =>
    local.start !== undefined
      ? textOr(local.start, () => ({
          color: theme.surface.mutedTextColor,
          fontSize: metrics().fontSize,
        }))
      : null

  const endSlot = () =>
    local.end !== undefined
      ? textOr(local.end, () => ({
          color: theme.surface.mutedTextColor,
          fontSize: metrics().fontSize,
        }))
      : null

  const clearDroplets = (): GlassDroplet[] | undefined => {
    if (!showClear()) return undefined
    const r = metrics().clearSize * 0.5
    return [{ x: inputWidth() * 0.5 + 6 + r, y: 0, radius: r, softness: 20 }]
  }

  const inputLayer = createComponent(
    GlassLayer,
    mergeProps({ defaults: GLASS_OPTICS_PRESETS.input }, rest, {
      get variant() { return material() },
      get material() { return material() },
      get tintAlpha() { return local.tint ?? local.tintAlpha },
      get blur() { return local.blur },
      get optics() { return local.optics },
      get droplets() { return clearDroplets() },
      get animateBounds() { return !theme.reducedMotion },
      get disabled() { return disabled() },
      onLayout(event: EventPayload) {
        if (typeof event.width === "number" && event.width > 0) {
          setInputWidth((prev) => (Math.abs(prev - event.width!) < 0.5 ? prev : event.width!))
        }
      },
      get style(): StyleDesc {
        const mm = metrics()
        return {
          display: "flex",
          flexDirection: "row",
          alignItems: "center",
          flexGrow: 1,
          flexShrink: 1,
          flexBasis: 0,
          minWidth: 0,
          gap: 8,
          height: mm.height,
          paddingLeft: mm.px,
          paddingRight: mm.px,
          borderRadius: GLASS_RADII.input,
          borderWidth: local.invalid ? 1.5 : undefined,
          borderColor: local.invalid ? "#ef4444" : undefined,
          opacity: disabled() ? 0.52 : 1,
        }
      },
      children: [startSlot, inputNode, endSlot] as unknown as JSX.Element,
    }) as GlassLayerProps
  )

  const clearBehavior = buttonProps({
    tabIndex: 0,
    get disabled() { return disabled() || readOnly() },
    onClick() {
      if (disabled() || readOnly()) return
      if (local.value === undefined) setInternal("")
      local.onValueChange?.("")
    },
  })

  const clearSpacer = createComponent(motion.div, {
    initial: false,
    get animate() { return { width: showClear() ? metrics().clearSize + 6 : 0 } },
    get transition() {
      return {
        duration: theme.reducedMotion ? 0 : 0.24,
        ease: [0.22, 1, 0.36, 1] as [number, number, number, number],
      }
    },
    style: { height: 1, flexShrink: 0, pointerEvents: "none" },
  })

  const clearSlot = createComponent(SolidShow, {
    get when() { return showClear() },
    get children() {
      return createComponent(
        motion.div,
        mergeProps(clearBehavior as Partial<Parameters<typeof motion.div>[0]>, {
          get initial() { return theme.reducedMotion ? false : { opacity: 0, left: -10 } },
          animate: { opacity: 1, left: 0 },
          get transition() {
            return {
              duration: theme.reducedMotion ? 0 : 0.22,
              ease: [0.22, 1, 0.36, 1] as [number, number, number, number],
            }
          },
          get "aria-label"() { return local.clearLabel ?? "Clear" },
          get style(): StyleDesc {
            const sz = metrics().clearSize
            return {
              position: "relative",
              marginLeft: -sz,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              width: sz,
              height: sz,
              borderRadius: GLASS_RADII.pill,
              backgroundColor: "transparent",
              cursor: "pointer",
              flexShrink: 0,
            }
          },
          get children(): JSX.Element {
            return jsx("text", {
              get style() { return { color: theme.surface.mutedTextColor, fontSize: 12, fontWeight: "700" } },
              children: "✕",
            })
          },
        })
      )
    },
  })

  return createComponent(motion.div, {
    initial: false,
    get animate() {
      const s = shakeStep()
      return { left: s === 1 ? -7 : s === 2 ? 5 : 0 }
    },
    get transition() {
      return {
        duration: theme.reducedMotion ? 0 : 0.08,
        ease: [0.22, 1, 0.36, 1] as [number, number, number, number],
      }
    },
    onMotionComplete() {
      setShakeStep((s) => (s === 1 ? 2 : s === 2 ? 0 : 0))
    },
    get style(): StyleDesc {
      return {
        position: "relative",
        display: "flex",
        flexDirection: "row",
        alignItems: "center",
        width: 288,
        ...local.style,
      }
    },
    children: [inputLayer, clearSpacer, clearSlot] as unknown as JSX.Element,
  })
}

export interface GlassInputErrorProps extends HostProps {
  match?: boolean
  hideAfter?: number
  onShownChange?: (shown: boolean) => void
  children?: JSX.Element
}

export function GlassInputError(props: GlassInputErrorProps): JSX.Element {
  const [local, rest] = splitProps(props, [
    "match",
    "hideAfter",
    "onShownChange",
    "style",
    "role",
    "children",
  ])
  const theme = useGlassTheme()
  const [visible, setVisible] = createSignal(Boolean(local.match))
  const [mounted, setMounted] = createSignal(Boolean(local.match))
  const exitMs = () => {
    if (theme.reducedMotion) return 0
    const hideAfter = local.hideAfter ?? 2000
    return hideAfter > 0 ? Math.min(140, Math.floor(hideAfter * 0.3)) : 140
  }
  createEffect(() => {
    const next = Boolean(local.match)
    setVisible(next)
    if (next) setMounted(true)
    untrack(() => local.onShownChange?.(next))
    const hideAfter = local.hideAfter ?? 2000
    if (!next || hideAfter <= 0) return
    const t = setTimeout(() => {
      setVisible(false)
      untrack(() => local.onShownChange?.(false))
    }, hideAfter)
    onCleanup(() => clearTimeout(t))
  })
  createEffect(() => {
    if (visible()) {
      setMounted(true)
      return
    }
    const ms = exitMs()
    if (ms <= 0) {
      setMounted(false)
      return
    }
    const t = setTimeout(() => setMounted(false), ms)
    onCleanup(() => clearTimeout(t))
  })

  return createComponent(SolidShow, {
    get when() { return mounted() },
    get children() {
      const leaving = () => !visible()
      return createComponent(motion.div, {
        get initial() { return theme.reducedMotion ? false : { opacity: 0, top: 8 } },
        get animate() { return leaving() ? { opacity: 0, top: -6 } : { opacity: 1, top: 0 } },
        get transition() {
          return {
            duration: theme.reducedMotion ? 0 : leaving() ? exitMs() / 1000 : 0.2,
            ease: [0.22, 1, 0.36, 1] as [number, number, number, number],
          }
        },
        get style(): StyleDesc {
          return {
            position: "relative",
            pointerEvents: leaving() ? "none" : undefined,
          }
        },
        get children() {
          return createComponent(
            GlassLayer,
            mergeProps({ defaults: GLASS_OPTICS_PRESETS.tinted }, rest, {
              variant: "tinted" as const,
              material: "tinted" as const,
              tintColor: "#ef4444",
              surfaceColor: "#dc2626",
              tintAlpha: 0.78,
              get role() { return leaving() ? undefined : (local.role ?? "alert") },
              get "aria-hidden"() { return leaving() || undefined },
              get style(): StyleDesc {
                return {
                  display: "flex",
                  alignItems: "center",
                  paddingLeft: 12,
                  paddingRight: 12,
                  paddingTop: 6,
                  paddingBottom: 6,
                  borderRadius: GLASS_RADII.pill,
                  ...local.style,
                }
              },
              get children() {
                return textOr(local.children, () => ({ color: "#ffffff", fontSize: 12, fontWeight: "600" }))
              },
            }) as GlassLayerProps
          )
        },
      })
    },
  })
}

// ── Badge ────────────────────────────────────────────────────────────

export type GlassBadgeSize = "sm" | "md"

export interface GlassBadgeProps extends Omit<GlassProps, "variant"> {
  children?: JSX.Element
  dotColor?: string
  speed?: number
  tint?: number
  accentColor?: string
  size?: GlassBadgeSize
  style?: StyleDesc
  ref?: Ref
}

export function GlassBadge(props: GlassBadgeProps): JSX.Element {
  const [local, rest] = splitProps(props, [
    "children",
    "dotColor",
    "speed",
    "tint",
    "material",
    "accentColor",
    "size",
    "optics",
    "style",
  ])
  const theme = useGlassTheme()
  const [tick, setTick] = createSignal(0)
  const [hovered, setHovered] = createSignal(false)
  const isText = () =>
    typeof local.children === "string" || typeof local.children === "number"
  const shouldAnimate = () =>
    // Off by default: GPUI redraws the whole window for each step of the flow,
    // so every glass on screen pays for it.
    isText() && (local.speed ?? 0) > 0 && !theme.reducedMotion

  createEffect(() => {
    if (!shouldAnimate()) {
      setTick(0)
      return
    }
    const base = local.speed ?? 0
    const rate = hovered() ? base * 1.5 : base
    const ms = Math.max(40, Math.round(1000 / Math.max(0.1, rate * 8)))
    const timer = setInterval(() => setTick((t) => (t + 1) % 64), ms)
    onCleanup(() => clearInterval(timer))
  })

  return createComponent(
    GlassLayer,
    mergeProps({ defaults: GLASS_OPTICS_PRESETS.badge }, rest, {
      get variant() { return local.material ?? "clear" },
      get material() { return local.material ?? "clear" },
      get tintColor() { return local.accentColor ?? rest.tintColor },
      get tintAlpha() { return local.tint },
      get optics() { return local.optics },
      onMouseEnter(e: EventPayload) {
        rest.onMouseEnter?.(e)
        setHovered(true)
      },
      onMouseLeave(e: EventPayload) {
        rest.onMouseLeave?.(e)
        setHovered(false)
      },
      get style(): StyleDesc {
        return {
          display: "flex",
          flexDirection: "row",
          alignItems: "center",
          justifyContent: shouldAnimate() ? "flex-start" : "center",
          height: local.size === "sm" ? 24 : 28,
          paddingLeft: 10,
          paddingRight: 10,
          borderRadius: GLASS_RADII.badge,
          overflow: "hidden",
          ...local.style,
        }
      },
      get children() {
        const raw = local.children
        if (typeof raw !== "string" && typeof raw !== "number") return raw
        const label = String(raw)
        const textColor =
          typeof local.style?.color === "string" ? local.style.color : theme.surface.textColor
        const dot = local.dotColor ?? textColor
        const fontSize = local.size === "sm" ? 11 : 12
        const loopSpan = Math.max(48, label.length * 7 + 20)
        return jsx("div", {
          get style(): StyleDesc {
            return {
              display: "flex",
              flexDirection: "row",
              alignItems: "center",
              gap: shouldAnimate() ? 14 : 6,
              marginLeft: shouldAnimate() ? -((tick() * 2) % loopSpan) : 0,
            }
          },
          get children() {
            const copy = (hidden = false) =>
              jsx("div", {
                "aria-hidden": hidden || undefined,
                style: {
                  display: "flex",
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 6,
                  flexShrink: 0,
                },
                children: [
                  jsx("div", {
                    style: { width: 5, height: 5, borderRadius: GLASS_RADII.pill, backgroundColor: dot },
                  }),
                  jsx("text", {
                    style: { color: textColor, fontSize, fontWeight: "700" },
                    children: label,
                  }),
                ] as unknown as JSX.Element,
              })
            return shouldAnimate()
              ? ([copy(false), copy(true)] as unknown as JSX.Element)
              : (copy(false) as unknown as JSX.Element)
          },
        })
      },
    }) as GlassLayerProps
  )
}
