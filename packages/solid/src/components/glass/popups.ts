/**
 * Popup, Select, Popover, DropdownMenu, and Menu components for `@gpuix/solid`.
 */

import {
  createComponent,
  createContext,
  createEffect,
  createSignal,
  createUniqueId,
  mergeProps,
  onCleanup,
  splitProps,
  useContext,
  type JSX,
} from "solid-js"
import type { EventPayload } from "@gpuix/native"
import { glassDurationMs, isGlassActivateKey } from "@gpuix/native/glass"
import type { GlassTempo } from "@gpuix/native/glass"
import type { GlassProps, HostProps, KeyEvent, StyleDesc } from "@gpuix/native/host"
import type { HostElement } from "../../host.js"
import { useGpuixRequired } from "../../root.js"
import { jsx } from "../../jsx-runtime.js"
import { buttonProps } from "../button.js"
import {
  DismissableLayer,
  type FloatingAlign,
  type FloatingSide,
  renderSlot,
} from "../floating.js"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
  type SelectContentProps,
  type SelectItemData,
  type SelectItemProps,
  type SelectItemState,
  type SelectProps,
  type SelectTriggerProps,
  type SelectValueProps,
} from "../select.js"
import { motion } from "../motion.js"
import {
  renderFor,
  SolidShow,
  GLASS_OPTICS_PRESETS,
  GLASS_RADII,
  GlassButton,
  GlassLayer,
  type GlassButtonProps,
  textOr,
  useGlassTempo,
  useGlassTheme,
  type Ref,
} from "./core.js"

// ── Shared GlassPopup ────────────────────────────────────────────────

export type GlassPopupOpening = "stretch" | "morph" | "grow"
export type GlassPopupOver = "center" | "edge"
export type GlassPopupFrom = "top" | "bottom"

export interface UseGlassPopupOptions {
  open?: () => boolean | undefined
  defaultOpen?: boolean
  onOpenChange?: (open: boolean) => void
  opening?: GlassPopupOpening
  over?: GlassPopupOver
  from?: GlassPopupFrom
  matchWidth?: boolean
  tempo?: () => GlassTempo | undefined
}

export interface GlassPopup {
  open(): boolean
  readonly opening: GlassPopupOpening
  readonly over?: GlassPopupOver
  readonly from: GlassPopupFrom
  readonly matchWidth: boolean
  tempo(): GlassTempo
  readonly cohesionGroup: string
  anchorWidth(): number | undefined
  anchorHeight(): number | undefined
  readonly anchorRef: { current: HostElement | null }
  readonly triggerPressedWhileOpen: { current: boolean }
  readonly dismissedByOutsidePress: { current: boolean }
  setOpen(open: boolean, restoreFocus?: boolean): void
  setAnchorSize(width: number, height: number): void
}

export function useGlassPopup(options: UseGlassPopupOptions = {}): GlassPopup {
  const renderer = useGpuixRequired()
  const resolvedTempo = useGlassTempo(options.tempo)
  const [internalOpen, setInternalOpen] = createSignal(options.defaultOpen ?? false)
  const [anchorWidth, setAnchorWidth] = createSignal<number | undefined>()
  const [anchorHeight, setAnchorHeight] = createSignal<number | undefined>()
  const cohesionGroup = `glass-popup-${createUniqueId()}`
  const anchorRef: { current: HostElement | null } = { current: null }
  const triggerPressedWhileOpen = { current: false }
  const dismissedByOutsidePress = { current: false }

  const open = () => {
    const controlled = options.open?.()
    return controlled !== undefined ? controlled : internalOpen()
  }

  return {
    open,
    opening: options.opening ?? "stretch",
    over: options.over,
    from: options.from ?? "top",
    matchWidth: options.matchWidth ?? false,
    tempo: resolvedTempo,
    cohesionGroup,
    anchorWidth,
    anchorHeight,
    anchorRef,
    triggerPressedWhileOpen,
    dismissedByOutsidePress,
    setOpen(next, restoreFocus = true) {
      const prev = open()
      if (options.open?.() === undefined) setInternalOpen(next)
      if (prev !== next) options.onOpenChange?.(next)
      if (!next && restoreFocus && anchorRef.current) {
        renderer.focusElement?.(anchorRef.current.id)
      }
    },
    setAnchorSize(width, height) {
      const w = anchorWidth()
      if (w === undefined || Math.abs(w - width) >= 0.5) setAnchorWidth(width)
      const h = anchorHeight()
      if (h === undefined || Math.abs(h - height) >= 0.5) setAnchorHeight(height)
    },
  }
}

const GlassPopupContext = createContext<GlassPopup>()

export function useGlassPopupContext(): GlassPopup | undefined {
  return useContext(GlassPopupContext)
}

export interface GlassPopupAnchorProps extends HostProps {
  popup: GlassPopup
  children?: JSX.Element
  ref?: Ref
}

export function GlassPopupAnchor(props: GlassPopupAnchorProps): JSX.Element {
  return createComponent(GlassPopupContext.Provider, {
    value: props.popup,
    get children() {
      return jsx("div", {
        ref(el: HostElement) { props.ref?.(el) },
        onLayout(event: EventPayload & { width?: number; height?: number }) {
          if (typeof event.width === "number" && typeof event.height === "number") {
            props.popup.setAnchorSize(event.width, event.height)
          }
          props.onLayout?.(event)
        },
        get style(): StyleDesc {
          return {
            position: "relative",
            display: "flex",
            alignItems: "start",
            ...props.style,
          }
        },
        get children() { return props.children },
      })
    },
  })
}

export interface GlassPopupSurfaceProps extends HostProps {
  popup?: GlassPopup
  side?: FloatingSide
  align?: FloatingAlign
  sideOffset?: number
  alignOffset?: number
  collisionPadding?: number
  over?: GlassPopupOver
  tint?: number
  blur?: number
  material?: GlassProps["material"]
  optics?: GlassProps["optics"]
  surfaceStyle?: StyleDesc
  onEscapeKeyDown?: (event: KeyEvent) => void
  children?: JSX.Element
  ref?: Ref
}

export function GlassPopupSurface(props: GlassPopupSurfaceProps): JSX.Element {
  const ctxPopup = useContext(GlassPopupContext)
  const popup = () => props.popup ?? ctxPopup
  const theme = useGlassTheme()

  return createComponent(SolidShow, {
    get when() { return popup()?.open() ?? false },
    keyed: true,
    get children() {
      const p = popup()!
      const opening = p.opening
      const over = () => props.over ?? p.over
      const side = (): FloatingSide => props.side ?? "bottom"
      const align = (): FloatingAlign =>
        props.align ?? (over() === "center" ? "center" : "start")
      const gap = () => {
        if (props.sideOffset !== undefined) return props.sideOffset
        if (opening === "morph") {
          const ah = p.anchorHeight()
          return over() === "center" && ah ? -Math.round(ah) : 4
        }
        return opening === "stretch" ? 8 : 6
      }
      const alignOffset = () => props.alignOffset ?? 0
      const stretchCohesion = opening === "stretch" ? 12 : 0

      return createComponent(DismissableLayer, {
        onEscapeKeyDown(event: KeyEvent) {
          props.onEscapeKeyDown?.(event)
          if (!event.defaultPrevented) p.setOpen(false)
        },
        get children() {
          return jsx("anchored", {
            get side() { return side() },
            get align() { return align() },
            get gap() { return gap() },
            get offset() {
              const s = side()
              const ao = alignOffset()
              return s === "top" || s === "bottom" ? { x: ao, y: 0 } : { x: 0, y: ao }
            },
            fit: "snap",
            get snapMargin() { return props.collisionPadding ?? 8 },
            deferred: true,
            priority: 1,
            occlude: true,
            style: { backgroundColor: "transparent" },
            get children() {
              return jsx("div", {
                ref(el: HostElement) { props.ref?.(el) },
                get role() { return props.role ?? "dialog" },
                get tabIndex() { return props.tabIndex ?? -1 },
                autoFocus: props.autoFocus ?? true,
                onMouseDownOutside(event: EventPayload) {
                  props.onMouseDownOutside?.(event)
                  p.dismissedByOutsidePress.current = true
                  queueMicrotask(() => {
                    p.dismissedByOutsidePress.current = false
                  })
                  p.setOpen(false, false)
                },
                onKeyDown(event: KeyEvent) {
                  props.onKeyDown?.(event)
                  if (event.key === "tab") event.preventDefault()
                },
                get style(): StyleDesc {
                  return {
                    backgroundColor: "transparent",
                    keyboardFocusDim: false,
                    ...props.style,
                  }
                },
                get children() {
                  return createComponent(GlassLayer, {
                    defaults: GLASS_OPTICS_PRESETS.popup,
                    get variant() { return props.material ?? "clear" },
                    get material() { return props.material ?? "clear" },
                    bendMode: "radial",
                    get tintAlpha() { return props.tint },
                    get blur() { return props.blur },
                    get optics() { return props.optics },
                    cohesion: stretchCohesion,
                    get cohesionGroup() { return stretchCohesion > 0 ? p.cohesionGroup : undefined },
                    get style(): StyleDesc {
                      const aw = p.anchorWidth()
                      return {
                        display: "flex",
                        flexDirection: "column",
                        padding: 8,
                        borderRadius: GLASS_RADII.popup,
                        minWidth: p.matchWidth && aw !== undefined ? aw : 160,
                        color: theme.surface.textColor,
                        ...props.surfaceStyle,
                      }
                    },
                    get children() { return props.children },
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

export function GlassPopupText(props: {
  children?: JSX.Element
  tempo?: GlassTempo
  style?: StyleDesc
}): JSX.Element {
  const theme = useGlassTheme()
  const resolvedTempo = useGlassTempo(() => props.tempo)
  return createComponent(motion.div, {
    get initial() { return theme.reducedMotion ? false : { opacity: 0.5 } },
    animate: { opacity: 1 },
    get transition() {
      return {
        duration: theme.reducedMotion ? 0 : glassDurationMs(360, 250, resolvedTempo()) / 1000,
        ease: "easeOut" as const,
      }
    },
    get style(): StyleDesc {
      return { display: "flex", flexDirection: "row", alignItems: "center", ...props.style }
    },
    get children() {
      return textOr(props.children, () => ({
        color: theme.surface.textColor,
        fontSize: 14,
        ...props.style,
      }))
    },
  })
}

// ── Select ───────────────────────────────────────────────────────────

export interface GlassSelectOption {
  value: string
  label: JSX.Element
  disabled?: boolean
}

interface GlassSelectContextValue {
  readonly cohesionGroup: string
  tempo(): GlassTempo
  anchorWidth(): number | undefined
  setAnchorWidth(w: number): void
  disabled(): boolean
}

const GlassSelectContext = createContext<GlassSelectContextValue>()

export interface GlassSelectProps extends Omit<SelectProps, "items"> {
  label?: JSX.Element
  options?: readonly GlassSelectOption[]
  items?: readonly SelectItemData[]
  placeholder?: string
  tempo?: GlassTempo
}

export function GlassSelect(props: GlassSelectProps): JSX.Element {
  const [local, rest] = splitProps(props, [
    "label",
    "options",
    "items",
    "placeholder",
    "tempo",
    "children",
    "style",
  ])
  const theme = useGlassTheme()
  const resolvedTempo = useGlassTempo(() => local.tempo)
  const cohesionGroup = `glass-select-${createUniqueId()}`
  const [anchorWidth, setAnchorWidth] = createSignal<number | undefined>()

  const items = () => {
    if (local.items) return local.items
    if (!local.options) return undefined
    return local.options.map((o) => ({
      value: o.value,
      label: o.label,
      textValue: typeof o.label === "string" ? o.label : o.value,
    }))
  }

  const ctx: GlassSelectContextValue = {
    cohesionGroup,
    tempo: resolvedTempo,
    anchorWidth,
    setAnchorWidth,
    disabled: () => rest.disabled ?? false,
  }

  return createComponent(GlassSelectContext.Provider, {
    value: ctx,
    get children() {
      return jsx("div", {
        get style(): StyleDesc {
          return { display: "flex", flexDirection: "column", gap: 6, ...local.style }
        },
        get children() {
          const nodes: JSX.Element[] = []
          if (local.label !== undefined) {
            nodes.push(
              textOr(local.label, () => ({
                color: theme.surface.mutedTextColor,
                fontSize: 12,
                fontWeight: "600",
              }))
            )
          }
          nodes.push(
            createComponent(
              Select,
              mergeProps(rest, {
                get items() { return items() },
                get children() {
                  if (local.children !== undefined) return local.children
                  return [
                    createComponent(GlassSelectTrigger, {
                      get children() {
                        return createComponent(GlassSelectValue, {
                          get placeholder() { return local.placeholder ?? "Select..." },
                        })
                      },
                    }),
                    createComponent(GlassSelectContent, {
                      get children() {
                        return renderFor({
                          get each() { return local.options ?? [] },
                          children: (opt) =>
                            createComponent(GlassSelectItem, {
                              value: opt.value,
                              disabled: opt.disabled,
                              get children() { return opt.label },
                            }),
                        })
                      },
                    }),
                  ] as unknown as JSX.Element
                },
              })
            )
          )
          return nodes as unknown as JSX.Element
        },
      })
    },
  })
}

export interface GlassSelectTriggerProps extends Omit<SelectTriggerProps, "style"> {
  optics?: GlassProps["optics"]
  style?: StyleDesc
}

export function GlassSelectTrigger(props: GlassSelectTriggerProps): JSX.Element {
  const [local, rest] = splitProps(props, ["optics", "style", "children", "disabled", "onLayout"])
  const ctx = useContext(GlassSelectContext)
  const theme = useGlassTheme()
  const isDisabled = () => Boolean(local.disabled ?? ctx?.disabled())

  const glassTrigger = createComponent(GlassLayer, {
    defaults: GLASS_OPTICS_PRESETS.button,
    variant: "clear",
    material: "clear",
    get optics() { return local.optics },
    cohesion: 12,
    get cohesionGroup() { return ctx?.cohesionGroup },
    get interactive() { return !isDisabled() },
    get disabled() { return isDisabled() },
    get style(): StyleDesc {
      return {
        display: "flex",
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 10,
        minWidth: 200,
        height: 40,
        paddingLeft: 16,
        paddingRight: 14,
        borderRadius: GLASS_RADII.pill,
        color: theme.surface.textColor,
        opacity: isDisabled() ? 0.5 : 1,
        cursor: isDisabled() ? "default" : "pointer",
        ...local.style,
      }
    },
    get children() {
      return [
        jsx("div", {
          style: { flexGrow: 1, display: "flex", alignItems: "center" },
          get children() { return local.children },
        }),
        jsx("text", {
          get style() { return { color: theme.surface.mutedTextColor, fontSize: 12 } },
          children: "▾",
        }),
      ] as unknown as JSX.Element
    },
  })

  return createComponent(
    SelectTrigger,
    mergeProps(rest, {
      asChild: true,
      get disabled() { return isDisabled() },
      onLayout(event: EventPayload & { width?: number }) {
        local.onLayout?.(event)
        if (typeof event.width === "number" && ctx) ctx.setAnchorWidth(event.width)
      },
      children: glassTrigger,
    })
  )
}

export function GlassSelectValue(props: SelectValueProps): JSX.Element {
  const theme = useGlassTheme()
  return createComponent(
    SelectValue,
    mergeProps(props, {
      get style(): StyleDesc {
        return {
          color: theme.surface.textColor,
          fontSize: 14,
          fontWeight: "500",
          ...props.style,
        }
      },
    })
  )
}

export interface GlassSelectContentProps extends Omit<SelectContentProps, "style"> {
  tint?: number
  blur?: number
  optics?: GlassProps["optics"]
  surfaceStyle?: StyleDesc
  style?: StyleDesc
}

export function GlassSelectContent(props: GlassSelectContentProps): JSX.Element {
  const [local, rest] = splitProps(props, [
    "tint",
    "blur",
    "optics",
    "surfaceStyle",
    "style",
    "sideOffset",
    "children",
  ])
  const ctx = useContext(GlassSelectContext)
  const theme = useGlassTheme()
  return createComponent(
    SelectContent,
    mergeProps(rest, {
      get sideOffset() { return local.sideOffset ?? 8 },
      get style(): StyleDesc {
        return { backgroundColor: "transparent", padding: 0, ...local.style }
      },
      get children() {
        return createComponent(GlassLayer, {
          defaults: GLASS_OPTICS_PRESETS.popup,
          variant: "clear",
          material: "clear",
          bendMode: "radial",
          get tintAlpha() { return local.tint },
          get blur() { return local.blur },
          get optics() { return local.optics },
          cohesion: 12,
          get cohesionGroup() { return ctx?.cohesionGroup },
          get style(): StyleDesc {
            const w = ctx?.anchorWidth()
            return {
              display: "flex",
              flexDirection: "column",
              gap: 2,
              padding: 6,
              borderRadius: GLASS_RADII.popup,
              minWidth: w ? Math.max(w, 180) : 200,
              color: theme.surface.textColor,
              ...local.surfaceStyle,
            }
          },
          get children() { return local.children },
        })
      },
    })
  )
}

export function GlassSelectGroup(props: HostProps & { children?: JSX.Element }): JSX.Element {
  return createComponent(
    SelectGroup,
    mergeProps(props, {
      get style(): StyleDesc {
        return { display: "flex", flexDirection: "column", gap: 2, ...props.style }
      },
    })
  )
}

export function GlassSelectLabel(props: HostProps & { children?: JSX.Element }): JSX.Element {
  const theme = useGlassTheme()
  return createComponent(
    SelectLabel,
    mergeProps(props, {
      get style(): StyleDesc {
        return {
          paddingLeft: 10,
          paddingRight: 10,
          paddingTop: 4,
          paddingBottom: 4,
          ...props.style,
        }
      },
      get children() {
        return textOr(props.children, () => ({
          color: theme.surface.mutedTextColor,
          fontSize: 11,
          fontWeight: "600",
        }))
      },
    })
  )
}

export interface GlassSelectItemProps extends Omit<SelectItemProps, "style"> {
  style?: StyleDesc
}

export function GlassSelectItem(props: GlassSelectItemProps): JSX.Element {
  const [local, rest] = splitProps(props, ["children", "style"])
  const theme = useGlassTheme()
  return createComponent(
    SelectItem,
    mergeProps(rest, {
      style(state: SelectItemState): StyleDesc {
        const hoverBg =
          theme.appearance === "dark" ? "rgba(255, 255, 255, 0.14)" : "rgba(15, 23, 42, 0.08)"
        return {
          display: "flex",
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
          height: 32,
          paddingLeft: 10,
          paddingRight: 10,
          borderRadius: 12,
          backgroundColor: state.highlighted || state.selected ? hoverBg : "transparent",
          opacity: state.disabled ? 0.45 : 1,
          cursor: state.disabled ? "default" : "pointer",
          ...local.style,
        }
      },
      children: (state: SelectItemState) =>
        [
          typeof local.children === "function"
            ? local.children(state)
            : textOr(local.children, () => ({
                color: theme.surface.textColor,
                fontSize: 13,
                fontWeight: state.selected ? "600" : "500",
              })),
          jsx("text", {
            style: { color: "#0a84ff", fontSize: 12, fontWeight: "700" },
            children: state.selected ? "✓" : "",
          }),
        ] as unknown as JSX.Element,
    })
  )
}

export function GlassSelectSeparator(props: HostProps): JSX.Element {
  const theme = useGlassTheme()
  return createComponent(
    SelectSeparator,
    mergeProps(props, {
      get style(): StyleDesc {
        return {
          height: 1,
          marginTop: 4,
          marginBottom: 4,
          backgroundColor: theme.surface.outlineColor,
          ...props.style,
        }
      },
    })
  )
}

// ── Popover ──────────────────────────────────────────────────────────

const GlassPopoverContext = createContext<GlassPopup>()
function popoverContext(name: string): GlassPopup {
  const v = useContext(GlassPopoverContext)
  if (!v) throw new Error(`${name} must be used inside <GlassPopover>`)
  return v
}

export interface GlassPopoverProps {
  open?: boolean
  defaultOpen?: boolean
  onOpenChange?: (open: boolean) => void
  over?: GlassPopupOver
  tempo?: GlassTempo
  style?: StyleDesc
  children?: JSX.Element
}

export function GlassPopover(props: GlassPopoverProps): JSX.Element {
  const popup = useGlassPopup({
    open: () => props.open,
    defaultOpen: props.defaultOpen,
    onOpenChange: props.onOpenChange,
    opening: "morph",
    over: props.over ?? "center",
    tempo: () => props.tempo,
  })
  return createComponent(GlassPopoverContext.Provider, {
    value: popup,
    get children() {
      return createComponent(GlassPopupAnchor, {
        popup,
        get style() { return props.style },
        get children() { return props.children },
      })
    },
  })
}

export function GlassPopoverTrigger(props: HostProps & { asChild?: boolean; children?: JSX.Element; ref?: Ref }): JSX.Element {
  const [local, rest] = splitProps(props, ["asChild", "children", "onClick", "onMouseDown", "onKeyDown", "onKeyUp", "ref"])
  const popup = popoverContext("GlassPopoverTrigger")
  const behavior = buttonProps({
    onKeyDown: (e) => local.onKeyDown?.(e),
    onKeyUp: (e) => local.onKeyUp?.(e),
    onClick: (e) => {
      local.onClick?.(e)
      if (popup.dismissedByOutsidePress.current) {
        popup.dismissedByOutsidePress.current = false
        return
      }
      if (popup.triggerPressedWhileOpen.current) {
        popup.triggerPressedWhileOpen.current = false
        popup.setOpen(false)
        return
      }
      popup.setOpen(!popup.open())
    },
  })
  const triggerProps = mergeProps(rest, behavior, {
    ref(el: HostElement) {
      popup.anchorRef.current = el
      local.ref?.(el)
    },
    get "aria-expanded"() { return popup.open() },
    onMouseDown(e: EventPayload) {
      local.onMouseDown?.(e)
      popup.triggerPressedWhileOpen.current = popup.open()
    },
  })
  if (local.asChild) {
    return renderSlot({ asChild: true, children: local.children, props: triggerProps, defaultTabIndex: 0 })
  }
  return createComponent(GlassButton, mergeProps(triggerProps, { get children() { return local.children } }) as GlassButtonProps)
}

export interface GlassPopoverContentProps extends HostProps {
  over?: GlassPopupOver
  side?: FloatingSide
  align?: FloatingAlign
  sideOffset?: number
  tint?: number
  blur?: number
  optics?: GlassProps["optics"]
  surfaceStyle?: StyleDesc
  children?: JSX.Element
}

export function GlassPopoverContent(props: GlassPopoverContentProps): JSX.Element {
  const popup = popoverContext("GlassPopoverContent")
  return createComponent(
    GlassPopupSurface,
    mergeProps(props, {
      popup,
      get over() { return props.over ?? popup.over ?? "center" },
      get side() { return props.side ?? "bottom" },
      get align() {
        return props.align ?? ((props.over ?? popup.over) === "edge" ? "start" : "center")
      },
      get surfaceStyle(): StyleDesc {
        return {
          width: 288,
          padding: 16,
          borderRadius: GLASS_RADII.popover,
          gap: 10,
          ...props.surfaceStyle,
        }
      },
    })
  )
}

export function GlassPopoverTitle(props: HostProps & { children?: JSX.Element }): JSX.Element {
  const theme = useGlassTheme()
  return jsx("div", {
    role: "heading",
    "aria-level": 3,
    ...props,
    get children() {
      return textOr(props.children, () => ({
        color: theme.surface.textColor,
        fontSize: 15,
        fontWeight: "700",
        ...props.style,
      }))
    },
  })
}

export function GlassPopoverDescription(props: HostProps & { children?: JSX.Element }): JSX.Element {
  const theme = useGlassTheme()
  return jsx("div", {
    ...props,
    get children() {
      return textOr(props.children, () => ({
        color: theme.surface.mutedTextColor,
        fontSize: 13,
        ...props.style,
      }))
    },
  })
}

export function GlassPopoverClose(props: HostProps & { variant?: "quiet" | "solid"; asChild?: boolean; children?: JSX.Element }): JSX.Element {
  const [local, rest] = splitProps(props, ["variant", "asChild", "onClick", "children"])
  const popup = popoverContext("GlassPopoverClose")
  const handleClick = (e: EventPayload) => {
    local.onClick?.(e)
    popup.setOpen(false)
  }
  if (local.asChild) {
    return renderSlot({
      asChild: true,
      children: local.children,
      props: mergeProps(rest, buttonProps({ onClick: handleClick })),
      defaultTabIndex: 0,
    })
  }
  return createComponent(
    GlassButton,
    mergeProps(rest, {
      size: "sm" as const,
      get variant() { return local.variant === "solid" ? "prominent" as const : "clear" as const },
      onClick: handleClick,
      get children() { return local.children },
    })
  )
}

// ── Shared Menu Engine (DropdownMenu + Menu) ─────────────────────────

interface SolidMenuAction {
  id: number
  disabled: () => boolean
  trigger: () => void
}

interface SolidMenuState {
  popup: GlassPopup
  activeId(): number | null
  setActiveId(id: number | null): void
  register(item: SolidMenuAction): () => void
  move(delta: number): void
  activateHighlighted(): boolean
  closeAll(): void
}

let solidMenuSeq = 0

function createMenuState(
  popup: GlassPopup,
  parentCloseAll?: () => void
): SolidMenuState {
  const items: SolidMenuAction[] = []
  const [activeId, setActiveId] = createSignal<number | null>(null)
  createEffect(() => {
    if (!popup.open()) setActiveId(null)
  })
  return {
    popup,
    activeId,
    setActiveId,
    register(item) {
      items.push(item)
      return () => {
        const idx = items.indexOf(item)
        if (idx >= 0) items.splice(idx, 1)
      }
    },
    move(delta) {
      const enabled = items.filter((i) => !i.disabled())
      if (enabled.length === 0) return
      const cur = enabled.findIndex((i) => i.id === activeId())
      const next = cur < 0 ? (delta > 0 ? 0 : enabled.length - 1) : (cur + delta + enabled.length) % enabled.length
      setActiveId(enabled[next]!.id)
    },
    activateHighlighted() {
      const target = items.find((i) => i.id === activeId() && !i.disabled())
      if (!target) return false
      target.trigger()
      return true
    },
    closeAll() {
      popup.setOpen(false)
      parentCloseAll?.()
    },
  }
}

// ── DropdownMenu ─────────────────────────────────────────────────────

const GlassDropdownContext = createContext<SolidMenuState>()
function dropdownContext(name: string): SolidMenuState {
  const v = useContext(GlassDropdownContext)
  if (!v) throw new Error(`${name} must be used inside <GlassDropdownMenu>`)
  return v
}

export interface GlassDropdownMenuProps {
  open?: boolean
  defaultOpen?: boolean
  onOpenChange?: (open: boolean) => void
  over?: GlassPopupOver
  from?: GlassPopupFrom
  tempo?: GlassTempo
  style?: StyleDesc
  children?: JSX.Element
}

export function GlassDropdownMenu(props: GlassDropdownMenuProps): JSX.Element {
  const popup = useGlassPopup({
    open: () => props.open,
    defaultOpen: props.defaultOpen,
    onOpenChange: props.onOpenChange,
    opening: props.over ? "morph" : "stretch",
    over: props.over,
    from: props.from ?? "top",
    tempo: () => props.tempo,
  })
  const state = createMenuState(popup)
  return createComponent(GlassDropdownContext.Provider, {
    value: state,
    get children() {
      return createComponent(GlassPopupAnchor, {
        popup,
        get style() { return props.style },
        get children() { return props.children },
      })
    },
  })
}

export function GlassDropdownMenuTrigger(props: HostProps & { asChild?: boolean; children?: JSX.Element; ref?: Ref }): JSX.Element {
  const [local, rest] = splitProps(props, ["asChild", "children", "onClick", "onMouseDown", "onKeyDown", "onKeyUp", "ref"])
  const menu = dropdownContext("GlassDropdownMenuTrigger")
  const behavior = buttonProps({
    onKeyUp: (e) => local.onKeyUp?.(e),
    onKeyDown: (e) => {
      local.onKeyDown?.(e)
      if (e.key === "down" || e.key === "ArrowDown") {
        e.preventDefault()
        if (!menu.popup.open()) menu.popup.setOpen(true)
        else menu.move(1)
      } else if (e.key === "up" || e.key === "ArrowUp") {
        e.preventDefault()
        if (!menu.popup.open()) menu.popup.setOpen(true)
        else menu.move(-1)
      }
    },
    onClick: (e) => {
      local.onClick?.(e)
      if (menu.popup.dismissedByOutsidePress.current) {
        menu.popup.dismissedByOutsidePress.current = false
        return
      }
      if (menu.popup.triggerPressedWhileOpen.current) {
        menu.popup.triggerPressedWhileOpen.current = false
        menu.popup.setOpen(false)
        return
      }
      menu.popup.setOpen(!menu.popup.open())
    },
  })
  const triggerProps = mergeProps(rest, behavior, {
    ref(el: HostElement) {
      menu.popup.anchorRef.current = el
      local.ref?.(el)
    },
    get "aria-expanded"() { return menu.popup.open() },
    onMouseDown(e: EventPayload) {
      local.onMouseDown?.(e)
      menu.popup.triggerPressedWhileOpen.current = menu.popup.open()
    },
  })
  if (local.asChild) {
    return renderSlot({ asChild: true, children: local.children, props: triggerProps, defaultTabIndex: 0 })
  }
  return createComponent(GlassButton, mergeProps(triggerProps, { get children() { return local.children } }) as GlassButtonProps)
}

export interface GlassDropdownMenuContentProps extends HostProps {
  side?: FloatingSide
  align?: FloatingAlign
  sideOffset?: number
  tint?: number
  blur?: number
  optics?: GlassProps["optics"]
  surfaceStyle?: StyleDesc
  children?: JSX.Element
}

export function GlassDropdownMenuContent(props: GlassDropdownMenuContentProps): JSX.Element {
  const menu = dropdownContext("GlassDropdownMenuContent")
  return createComponent(
    GlassPopupSurface,
    mergeProps(props, {
      popup: menu.popup,
      role: "menu",
      get side() { return props.side ?? "bottom" },
      get align() { return props.align ?? "center" },
      get sideOffset() { return props.sideOffset ?? 12 },
      get surfaceStyle(): StyleDesc {
        return {
          padding: 6,
          gap: 2,
          minWidth: 180,
          borderRadius: GLASS_RADII.menu,
          ...props.surfaceStyle,
        }
      },
      onKeyDown(event: KeyEvent) {
        props.onKeyDown?.(event)
        if (event.key === "down" || event.key === "ArrowDown") {
          event.preventDefault()
          menu.move(1)
        } else if (event.key === "up" || event.key === "ArrowUp") {
          event.preventDefault()
          menu.move(-1)
        } else if (isGlassActivateKey(event.key)) {
          if (menu.activateHighlighted()) event.preventDefault()
        }
      },
    })
  )
}

export interface GlassDropdownMenuItemProps extends HostProps {
  onSelect?: () => void
  closeOnSelect?: boolean
  destructive?: boolean
  disabled?: boolean
  children?: JSX.Element
}

export function GlassDropdownMenuItem(props: GlassDropdownMenuItemProps): JSX.Element {
  const menu = dropdownContext("GlassDropdownMenuItem")
  const theme = useGlassTheme()
  const itemId = ++solidMenuSeq
  const trigger = () => {
    if (props.disabled) return
    props.onSelect?.()
    if (props.closeOnSelect ?? true) menu.closeAll()
  }
  onCleanup(menu.register({ id: itemId, disabled: () => Boolean(props.disabled), trigger }))

  return jsx("div", {
    role: "menuitem",
    get "aria-disabled"() { return props.disabled || undefined },
    onMouseEnter(e: EventPayload) {
      props.onMouseEnter?.(e)
      if (!props.disabled) menu.setActiveId(itemId)
    },
    onClick(e: EventPayload) {
      props.onClick?.(e)
      trigger()
    },
    get style(): StyleDesc {
      const highlighted = menu.activeId() === itemId
      const hoverBg = props.destructive
        ? "rgba(239, 68, 68, 0.16)"
        : theme.appearance === "dark"
          ? "rgba(255, 255, 255, 0.14)"
          : "rgba(15, 23, 42, 0.08)"
      return {
        display: "flex",
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 8,
        height: 32,
        paddingLeft: 10,
        paddingRight: 10,
        borderRadius: 12,
        backgroundColor: highlighted ? hoverBg : "transparent",
        opacity: props.disabled ? 0.45 : 1,
        cursor: props.disabled ? "default" : "pointer",
        userSelect: "none",
        ...props.style,
      }
    },
    get children() {
      return textOr(props.children, () => ({
        color: props.destructive
          ? theme.appearance === "dark"
            ? "#ff6961"
            : "#dc2626"
          : theme.surface.textColor,
        fontSize: 13,
        fontWeight: "500",
      }))
    },
  })
}

export function GlassDropdownMenuGroup(props: HostProps & { children?: JSX.Element }): JSX.Element {
  return jsx("div", {
    role: "group",
    ...props,
    get style(): StyleDesc {
      return { display: "flex", flexDirection: "column", gap: 2, ...props.style }
    },
  })
}

export function GlassDropdownMenuLabel(props: HostProps & { children?: JSX.Element }): JSX.Element {
  const theme = useGlassTheme()
  return jsx("div", {
    ...props,
    get style(): StyleDesc {
      return { paddingLeft: 10, paddingRight: 10, paddingTop: 4, paddingBottom: 4, ...props.style }
    },
    get children() {
      return textOr(props.children, () => ({
        color: theme.surface.mutedTextColor,
        fontSize: 11,
        fontWeight: "600",
      }))
    },
  })
}

export function GlassDropdownMenuSeparator(props: HostProps): JSX.Element {
  const theme = useGlassTheme()
  return jsx("div", {
    role: "separator",
    ...props,
    get style(): StyleDesc {
      return {
        height: 1,
        marginTop: 4,
        marginBottom: 4,
        backgroundColor: theme.surface.outlineColor,
        ...props.style,
      }
    },
  })
}

// ── Menu ─────────────────────────────────────────────────────────────

const GlassMenuContext = createContext<SolidMenuState>()
function menuContext(name: string): SolidMenuState {
  const v = useContext(GlassMenuContext)
  if (!v) throw new Error(`${name} must be used inside <GlassMenu>`)
  return v
}

export interface GlassMenuProps {
  open?: boolean
  defaultOpen?: boolean
  onOpenChange?: (open: boolean) => void
  tempo?: GlassTempo
  style?: StyleDesc
  children?: JSX.Element
}

export function GlassMenu(props: GlassMenuProps): JSX.Element {
  const popup = useGlassPopup({
    open: () => props.open,
    defaultOpen: props.defaultOpen,
    onOpenChange: props.onOpenChange,
    opening: "grow",
    tempo: () => props.tempo,
  })
  const state = createMenuState(popup)
  return createComponent(GlassMenuContext.Provider, {
    value: state,
    get children() {
      return createComponent(GlassPopupAnchor, {
        popup,
        get style() { return props.style },
        get children() { return props.children },
      })
    },
  })
}

export function GlassMenuTrigger(props: HostProps & { asChild?: boolean; children?: JSX.Element; ref?: Ref }): JSX.Element {
  const [local, rest] = splitProps(props, ["asChild", "children", "onClick", "onMouseDown", "onKeyDown", "onKeyUp", "ref"])
  const menu = menuContext("GlassMenuTrigger")
  const behavior = buttonProps({
    onKeyUp: (e) => local.onKeyUp?.(e),
    onKeyDown: (e) => {
      local.onKeyDown?.(e)
      if (e.key === "down" || e.key === "ArrowDown") {
        e.preventDefault()
        if (!menu.popup.open()) menu.popup.setOpen(true)
        else menu.move(1)
      }
    },
    onClick: (e) => {
      local.onClick?.(e)
      if (menu.popup.dismissedByOutsidePress.current) {
        menu.popup.dismissedByOutsidePress.current = false
        return
      }
      if (menu.popup.triggerPressedWhileOpen.current) {
        menu.popup.triggerPressedWhileOpen.current = false
        menu.popup.setOpen(false)
        return
      }
      menu.popup.setOpen(!menu.popup.open())
    },
  })
  const triggerProps = mergeProps(rest, behavior, {
    ref(el: HostElement) {
      menu.popup.anchorRef.current = el
      local.ref?.(el)
    },
    get "aria-expanded"() { return menu.popup.open() },
    onMouseDown(e: EventPayload) {
      local.onMouseDown?.(e)
      menu.popup.triggerPressedWhileOpen.current = menu.popup.open()
    },
  })
  if (local.asChild) {
    return renderSlot({ asChild: true, children: local.children, props: triggerProps, defaultTabIndex: 0 })
  }
  return createComponent(GlassButton, mergeProps(triggerProps, { size: "lg" as const, get children() { return local.children } }) as GlassButtonProps)
}

export interface GlassMenuContentProps extends HostProps {
  side?: FloatingSide
  align?: FloatingAlign
  sideOffset?: number
  tint?: number
  blur?: number
  optics?: GlassProps["optics"]
  surfaceStyle?: StyleDesc
  children?: JSX.Element
}

export function GlassMenuContent(props: GlassMenuContentProps): JSX.Element {
  const menu = menuContext("GlassMenuContent")
  return createComponent(
    GlassPopupSurface,
    mergeProps(props, {
      popup: menu.popup,
      role: "menu",
      get side() { return props.side ?? "bottom" },
      get align() { return props.align ?? "start" },
      get sideOffset() { return props.sideOffset ?? 8 },
      get surfaceStyle(): StyleDesc {
        return {
          padding: 6,
          gap: 2,
          minWidth: 200,
          borderRadius: GLASS_RADII.menu,
          ...props.surfaceStyle,
        }
      },
      onKeyDown(event: KeyEvent) {
        props.onKeyDown?.(event)
        if (event.key === "down" || event.key === "ArrowDown") {
          event.preventDefault()
          menu.move(1)
        } else if (event.key === "up" || event.key === "ArrowUp") {
          event.preventDefault()
          menu.move(-1)
        } else if (isGlassActivateKey(event.key)) {
          if (menu.activateHighlighted()) event.preventDefault()
        }
      },
    })
  )
}

export interface GlassMenuItemProps extends HostProps {
  onSelect?: () => void
  closeOnSelect?: boolean
  destructive?: boolean
  disabled?: boolean
  shortcut?: string
  children?: JSX.Element
}

export function GlassMenuItem(props: GlassMenuItemProps): JSX.Element {
  const menu = menuContext("GlassMenuItem")
  const theme = useGlassTheme()
  const itemId = ++solidMenuSeq
  const trigger = () => {
    if (props.disabled) return
    props.onSelect?.()
    if (props.closeOnSelect ?? true) menu.closeAll()
  }
  onCleanup(menu.register({ id: itemId, disabled: () => Boolean(props.disabled), trigger }))

  return jsx("div", {
    role: "menuitem",
    get "aria-disabled"() { return props.disabled || undefined },
    onMouseEnter(e: EventPayload) {
      props.onMouseEnter?.(e)
      if (!props.disabled) menu.setActiveId(itemId)
    },
    onClick(e: EventPayload) {
      props.onClick?.(e)
      trigger()
    },
    get style(): StyleDesc {
      const highlighted = menu.activeId() === itemId
      const hoverBg = props.destructive
        ? "rgba(239, 68, 68, 0.16)"
        : theme.appearance === "dark"
          ? "rgba(255, 255, 255, 0.14)"
          : "rgba(15, 23, 42, 0.08)"
      return {
        display: "flex",
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 10,
        height: 32,
        paddingLeft: 10,
        paddingRight: 10,
        borderRadius: 12,
        backgroundColor: highlighted ? hoverBg : "transparent",
        opacity: props.disabled ? 0.45 : 1,
        cursor: props.disabled ? "default" : "pointer",
        userSelect: "none",
        ...props.style,
      }
    },
    get children() {
      const label = textOr(props.children, () => ({
        color: props.destructive
          ? theme.appearance === "dark"
            ? "#ff6961"
            : "#dc2626"
          : theme.surface.textColor,
        fontSize: 13,
        fontWeight: "500",
      }))
      if (!props.shortcut) return label
      return [
        label,
        createComponent(GlassMenuShortcut, { get children() { return props.shortcut } }),
      ] as unknown as JSX.Element
    },
  })
}

export interface GlassMenuCheckboxItemProps extends HostProps {
  value: string
  checked?: boolean
  defaultChecked?: boolean
  onCheckedChange?: (checked: boolean) => void
  closeOnSelect?: boolean
  disabled?: boolean
  children?: JSX.Element
}

export function GlassMenuCheckboxItem(props: GlassMenuCheckboxItemProps): JSX.Element {
  const menu = menuContext("GlassMenuCheckboxItem")
  const theme = useGlassTheme()
  const itemId = ++solidMenuSeq
  const [internal, setInternal] = createSignal(props.defaultChecked ?? false)
  const checked = () => (props.checked !== undefined ? props.checked : internal())
  const trigger = () => {
    if (props.disabled) return
    const next = !checked()
    if (props.checked === undefined) setInternal(next)
    props.onCheckedChange?.(next)
    if (props.closeOnSelect) menu.closeAll()
  }
  onCleanup(menu.register({ id: itemId, disabled: () => Boolean(props.disabled), trigger }))

  return jsx("div", {
    role: "menuitemcheckbox",
    get "aria-checked"() { return checked() },
    get "aria-disabled"() { return props.disabled || undefined },
    onMouseEnter(e: EventPayload) {
      props.onMouseEnter?.(e)
      if (!props.disabled) menu.setActiveId(itemId)
    },
    onClick(e: EventPayload) {
      props.onClick?.(e)
      trigger()
    },
    get style(): StyleDesc {
      const highlighted = menu.activeId() === itemId
      const hoverBg =
        theme.appearance === "dark" ? "rgba(255, 255, 255, 0.14)" : "rgba(15, 23, 42, 0.08)"
      return {
        display: "flex",
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 10,
        height: 32,
        paddingLeft: 10,
        paddingRight: 10,
        borderRadius: 12,
        backgroundColor: highlighted ? hoverBg : "transparent",
        opacity: props.disabled ? 0.45 : 1,
        cursor: props.disabled ? "default" : "pointer",
        userSelect: "none",
        ...props.style,
      }
    },
    get children() {
      return [
        textOr(props.children, () => ({
          color: theme.surface.textColor,
          fontSize: 13,
          fontWeight: "500",
        })),
        jsx("text", {
          style: { color: "#0a84ff", fontSize: 12, fontWeight: "700" },
          get children() { return checked() ? "✓" : "" },
        }),
      ] as unknown as JSX.Element
    },
  })
}

const GlassMenuRadioContext = createContext<{
  value(): string | undefined
  onSelect(value: string): void
}>()

export interface GlassMenuRadioGroupProps extends HostProps {
  value?: string
  defaultValue?: string
  onValueChange?: (value: string) => void
  children?: JSX.Element
}

export function GlassMenuRadioGroup(props: GlassMenuRadioGroupProps): JSX.Element {
  const [internal, setInternal] = createSignal(props.defaultValue)
  const value = () => (props.value !== undefined ? props.value : internal())
  return createComponent(GlassMenuRadioContext.Provider, {
    value: {
      value,
      onSelect(next) {
        if (props.value === undefined) setInternal(next)
        props.onValueChange?.(next)
      },
    },
    get children() {
      return jsx("div", {
        role: "radiogroup",
        ...props,
        get style(): StyleDesc {
          return { display: "flex", flexDirection: "column", gap: 2, ...props.style }
        },
        get children() { return props.children },
      })
    },
  })
}

export interface GlassMenuRadioItemProps extends HostProps {
  value: string
  closeOnSelect?: boolean
  disabled?: boolean
  children?: JSX.Element
}

export function GlassMenuRadioItem(props: GlassMenuRadioItemProps): JSX.Element {
  const menu = menuContext("GlassMenuRadioItem")
  const radio = useContext(GlassMenuRadioContext)
  const theme = useGlassTheme()
  const itemId = ++solidMenuSeq
  const selected = () => radio?.value() === props.value
  const trigger = () => {
    if (props.disabled) return
    radio?.onSelect(props.value)
    if (props.closeOnSelect ?? true) menu.closeAll()
  }
  onCleanup(menu.register({ id: itemId, disabled: () => Boolean(props.disabled), trigger }))

  return jsx("div", {
    role: "menuitemradio",
    get "aria-checked"() { return selected() },
    get "aria-disabled"() { return props.disabled || undefined },
    onMouseEnter(e: EventPayload) {
      props.onMouseEnter?.(e)
      if (!props.disabled) menu.setActiveId(itemId)
    },
    onClick(e: EventPayload) {
      props.onClick?.(e)
      trigger()
    },
    get style(): StyleDesc {
      const highlighted = menu.activeId() === itemId
      const hoverBg =
        theme.appearance === "dark" ? "rgba(255, 255, 255, 0.14)" : "rgba(15, 23, 42, 0.08)"
      return {
        display: "flex",
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 10,
        height: 32,
        paddingLeft: 10,
        paddingRight: 10,
        borderRadius: 12,
        backgroundColor: highlighted ? hoverBg : "transparent",
        opacity: props.disabled ? 0.45 : 1,
        cursor: props.disabled ? "default" : "pointer",
        userSelect: "none",
        ...props.style,
      }
    },
    get children() {
      return [
        textOr(props.children, () => ({
          color: theme.surface.textColor,
          fontSize: 13,
          fontWeight: "500",
        })),
        jsx("text", {
          style: { color: "#0a84ff", fontSize: 11, fontWeight: "700" },
          get children() { return selected() ? "●" : "" },
        }),
      ] as unknown as JSX.Element
    },
  })
}

export function GlassMenuGroup(props: HostProps & { children?: JSX.Element }): JSX.Element {
  return jsx("div", {
    role: "group",
    ...props,
    get style(): StyleDesc {
      return { display: "flex", flexDirection: "column", gap: 2, ...props.style }
    },
  })
}

export function GlassMenuLabel(props: HostProps & { children?: JSX.Element }): JSX.Element {
  const theme = useGlassTheme()
  return jsx("div", {
    ...props,
    get style(): StyleDesc {
      return { paddingLeft: 10, paddingRight: 10, paddingTop: 4, paddingBottom: 4, ...props.style }
    },
    get children() {
      return textOr(props.children, () => ({
        color: theme.surface.mutedTextColor,
        fontSize: 11,
        fontWeight: "600",
      }))
    },
  })
}

export function GlassMenuSeparator(props: HostProps): JSX.Element {
  const theme = useGlassTheme()
  return jsx("div", {
    role: "separator",
    ...props,
    get style(): StyleDesc {
      return {
        height: 1,
        marginTop: 4,
        marginBottom: 4,
        backgroundColor: theme.surface.outlineColor,
        ...props.style,
      }
    },
  })
}

export function GlassMenuShortcut(props: HostProps & { children?: JSX.Element }): JSX.Element {
  const theme = useGlassTheme()
  return jsx("div", {
    ...props,
    get style(): StyleDesc {
      return { ...props.style }
    },
    get children() {
      return textOr(props.children, () => ({
        color: theme.surface.mutedTextColor,
        fontSize: 11,
        fontWeight: "500",
      }))
    },
  })
}

const GlassMenuSubContext = createContext<{
  popup: GlassPopup
  parentMenu: SolidMenuState
}>()

export interface GlassMenuSubProps {
  open?: boolean
  defaultOpen?: boolean
  onOpenChange?: (open: boolean) => void
  style?: StyleDesc
  children?: JSX.Element
}

export function GlassMenuSub(props: GlassMenuSubProps): JSX.Element {
  const parentMenu = menuContext("GlassMenuSub")
  const popup = useGlassPopup({
    open: () => props.open,
    defaultOpen: props.defaultOpen,
    onOpenChange: props.onOpenChange,
    opening: "grow",
    tempo: parentMenu.popup.tempo,
  })
  return createComponent(GlassMenuSubContext.Provider, {
    value: { popup, parentMenu },
    get children() {
      return createComponent(GlassPopupAnchor, {
        popup,
        get style() { return props.style },
        get children() { return props.children },
      })
    },
  })
}

export function GlassMenuSubTrigger(props: HostProps & { disabled?: boolean; children?: JSX.Element; ref?: Ref }): JSX.Element {
  const sub = useContext(GlassMenuSubContext)
  if (!sub) throw new Error("GlassMenuSubTrigger must be used inside <GlassMenuSub>")
  const theme = useGlassTheme()
  const itemId = ++solidMenuSeq
  const trigger = () => {
    if (!props.disabled) sub.popup.setOpen(true)
  }
  onCleanup(sub.parentMenu.register({ id: itemId, disabled: () => Boolean(props.disabled), trigger }))

  return jsx("div", {
    ref(el: HostElement) {
      sub.popup.anchorRef.current = el
      props.ref?.(el)
    },
    role: "menuitem",
    get "aria-expanded"() { return sub.popup.open() },
    get "aria-disabled"() { return props.disabled || undefined },
    onMouseEnter(e: EventPayload) {
      props.onMouseEnter?.(e)
      if (!props.disabled) {
        sub.parentMenu.setActiveId(itemId)
        sub.popup.setOpen(true)
      }
    },
    onClick(e: EventPayload) {
      props.onClick?.(e)
      if (!props.disabled) sub.popup.setOpen(!sub.popup.open())
    },
    get style(): StyleDesc {
      const highlighted = sub.parentMenu.activeId() === itemId || sub.popup.open()
      const hoverBg =
        theme.appearance === "dark" ? "rgba(255, 255, 255, 0.14)" : "rgba(15, 23, 42, 0.08)"
      return {
        display: "flex",
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 10,
        height: 32,
        paddingLeft: 10,
        paddingRight: 10,
        borderRadius: 12,
        width: "100%",
        backgroundColor: highlighted ? hoverBg : "transparent",
        opacity: props.disabled ? 0.45 : 1,
        cursor: props.disabled ? "default" : "pointer",
        userSelect: "none",
        ...props.style,
      }
    },
    get children() {
      return [
        textOr(props.children, () => ({
          color: theme.surface.textColor,
          fontSize: 13,
          fontWeight: "500",
        })),
        jsx("text", {
          get style() { return { color: theme.surface.mutedTextColor, fontSize: 12 } },
          children: "▸",
        }),
      ] as unknown as JSX.Element
    },
  })
}

export interface GlassMenuSubContentProps extends HostProps {
  side?: FloatingSide
  align?: FloatingAlign
  sideOffset?: number
  tint?: number
  blur?: number
  optics?: GlassProps["optics"]
  surfaceStyle?: StyleDesc
  children?: JSX.Element
}

export function GlassMenuSubContent(props: GlassMenuSubContentProps): JSX.Element {
  const sub = useContext(GlassMenuSubContext)
  if (!sub) throw new Error("GlassMenuSubContent must be used inside <GlassMenuSub>")
  const subState = createMenuState(sub.popup, sub.parentMenu.closeAll)

  return createComponent(GlassMenuContext.Provider, {
    value: subState,
    get children() {
      return createComponent(
        GlassPopupSurface,
        mergeProps(props, {
          popup: sub.popup,
          role: "menu",
          get side() { return props.side ?? "right" },
          get align() { return props.align ?? "start" },
          get sideOffset() { return props.sideOffset ?? 6 },
          get surfaceStyle(): StyleDesc {
            return {
              padding: 6,
              gap: 2,
              minWidth: 170,
              borderRadius: GLASS_RADII.menu,
              ...props.surfaceStyle,
            }
          },
          onKeyDown(event: KeyEvent) {
            props.onKeyDown?.(event)
            if (event.key === "left" || event.key === "ArrowLeft") {
              event.preventDefault()
              sub.popup.setOpen(false)
            } else if (event.key === "down" || event.key === "ArrowDown") {
              event.preventDefault()
              subState.move(1)
            } else if (event.key === "up" || event.key === "ArrowUp") {
              event.preventDefault()
              subState.move(-1)
            } else if (isGlassActivateKey(event.key)) {
              if (subState.activateHighlighted()) event.preventDefault()
            }
          },
        })
      )
    },
  })
}
