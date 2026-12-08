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
import {
  QUICK,
  createGlassMenuNavigation,
  glassDurationMs,
  isGlassActivateKey,
} from "@gpuix/native/glass"
import type { GlassMenuNavEntry, GlassTempo } from "@gpuix/native/glass"
import type {
  GlassMorphFrom,
  GlassProps,
  HostProps,
  KeyEvent,
  StyleDesc,
} from "@gpuix/native/host"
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
  GlassPopupGroupContext,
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

type MaybeAccessor<T> = T | (() => T)

function readOption<T>(value: MaybeAccessor<T>): T {
  return typeof value === "function" ? (value as () => T)() : value
}

function morphAnchorFor(
  side: FloatingSide,
  align: FloatingAlign
): NonNullable<GlassMorphFrom["anchor"]> {
  if (side === "bottom") {
    return align === "start" ? "top-start" : align === "end" ? "top-end" : "top"
  }
  if (side === "top") {
    return align === "start" ? "bottom-start" : align === "end" ? "bottom-end" : "bottom"
  }
  return side === "right" ? "left" : "right"
}

export interface UseGlassPopupOptions {
  open?: () => boolean | undefined
  defaultOpen?: boolean
  onOpenChange?: (open: boolean) => void
  opening?: MaybeAccessor<GlassPopupOpening | undefined>
  over?: MaybeAccessor<GlassPopupOver | undefined>
  from?: MaybeAccessor<GlassPopupFrom | undefined>
  matchWidth?: MaybeAccessor<boolean | undefined>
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
  readonly surfaceBounds: {
    current: { x: number; y: number; width: number; height: number } | null
  }
  readonly pressedInside: { current: boolean }
  readonly suppressNextSpaceKeyUp: { current: boolean }
  readonly triggerPressedWhileOpen: { current: boolean }
  readonly dismissedByOutsidePress: { current: boolean }
  setOpen(open: boolean, restoreFocus?: boolean): void
  setAnchorSize(width: number, height: number): void
  registerChildPopup(child: GlassPopup): () => void
  containsPoint(x: number, y: number): boolean
  isEventInChildPopup(event: EventPayload): boolean
}

export function useGlassPopup(options: UseGlassPopupOptions = {}): GlassPopup {
  const renderer = useGpuixRequired()
  const resolvedTempo = useGlassTempo(options.tempo)
  const [internalOpen, setInternalOpen] = createSignal(options.defaultOpen ?? false)
  const [anchorWidth, setAnchorWidth] = createSignal<number | undefined>()
  const [anchorHeight, setAnchorHeight] = createSignal<number | undefined>()
  const cohesionGroup = `glass-popup-${createUniqueId()}`
  const anchorRef: { current: HostElement | null } = { current: null }
  const surfaceBounds: {
    current: { x: number; y: number; width: number; height: number } | null
  } = { current: null }
  const pressedInside = { current: false }
  const suppressNextSpaceKeyUp = { current: false }
  const triggerPressedWhileOpen = { current: false }
  const dismissedByOutsidePress = { current: false }
  const children = new Set<GlassPopup>()

  const open = () => {
    const controlled = options.open?.()
    return controlled !== undefined ? controlled : internalOpen()
  }

  const containsPoint = (x: number, y: number): boolean => {
    if (!open()) return false
    const b = surfaceBounds.current
    if (b && x >= b.x && x <= b.x + b.width && y >= b.y && y <= b.y + b.height) {
      return true
    }
    for (const child of children) {
      if (child.containsPoint(x, y)) return true
    }
    return false
  }

  const isEventInChildPopup = (event: EventPayload): boolean => {
    for (const child of children) {
      if (child.pressedInside.current) return true
      if (
        typeof event.x === "number" &&
        typeof event.y === "number" &&
        child.containsPoint(event.x, event.y)
      ) {
        return true
      }
      if (child.isEventInChildPopup(event)) return true
    }
    return false
  }

  return {
    open,
    get opening() { return readOption(options.opening) ?? "stretch" },
    get over() { return readOption(options.over) },
    get from() { return readOption(options.from) ?? "top" },
    get matchWidth() { return readOption(options.matchWidth) ?? false },
    tempo: resolvedTempo,
    cohesionGroup,
    anchorWidth,
    anchorHeight,
    anchorRef,
    surfaceBounds,
    pressedInside,
    suppressNextSpaceKeyUp,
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
    registerChildPopup(child) {
      children.add(child)
      return () => {
        children.delete(child)
      }
    },
    containsPoint,
    isEventInChildPopup,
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
  const [local, rest] = splitProps(props, ["popup", "onLayout", "style", "children", "ref"])
  return createComponent(GlassPopupContext.Provider, {
    value: local.popup,
    get children() {
      return createComponent(GlassPopupGroupContext.Provider, {
        value: {
          cohesionGroup: local.popup.cohesionGroup,
          get opening() { return local.popup.opening },
        },
        get children() {
          return jsx(
            "div",
            mergeProps(rest, {
              ref(el: HostElement) { local.ref?.(el) },
              onLayout(event: EventPayload & { width?: number; height?: number }) {
                if (typeof event.width === "number" && typeof event.height === "number") {
                  local.popup.setAnchorSize(event.width, event.height)
                }
                local.onLayout?.(event)
              },
              get style(): StyleDesc {
                return {
                  position: "relative",
                  display: "flex",
                  alignItems: "start",
                  ...local.style,
                }
              },
              get children() { return local.children },
            }) as Record<string, unknown>
          )
        },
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
  priority?: number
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
  const [local, rest] = splitProps(props, [
    "popup",
    "side",
    "align",
    "sideOffset",
    "alignOffset",
    "collisionPadding",
    "priority",
    "over",
    "tint",
    "blur",
    "material",
    "optics",
    "surfaceStyle",
    "onEscapeKeyDown",
    "onMouseDownOutside",
    "onMouseDown",
    "onLayout",
    "onKeyDown",
    "tabIndex",
    "role",
    "autoFocus",
    "style",
    "children",
    "ref",
  ])
  const ctxPopup = useContext(GlassPopupContext)
  const popup = () => local.popup ?? ctxPopup
  const theme = useGlassTheme()

  createEffect(() => {
    const p = popup()
    if (!p || !p.open()) {
      if (p) p.surfaceBounds.current = null
      return
    }
    onCleanup(() => {
      p.surfaceBounds.current = null
    })
  })

  return createComponent(SolidShow, {
    get when() { return popup()?.open() ?? false },
    keyed: true,
    get children() {
      const p = popup()!
      const opening = () => p.opening
      const over = () => local.over ?? p.over
      const side = (): FloatingSide =>
        local.side ?? (p.from === "bottom" ? "top" : "bottom")
      const align = (): FloatingAlign =>
        local.align ?? (over() === "center" ? "center" : "start")
      const gap = () => {
        if (local.sideOffset !== undefined) return local.sideOffset
        if (opening() === "morph") {
          const ah = p.anchorHeight()
          return ah ? -Math.round(ah) : -40
        }
        return opening() === "stretch" ? 12 : 8
      }
      const alignOffset = () => local.alignOffset ?? 0
      const popupCohesion = () => (opening() === "stretch" ? 50 : opening() === "grow" ? 36 : 0)
      const morphFrom = (): GlassMorphFrom | undefined => {
        if (theme.reducedMotion) return undefined
        const op = opening()
        const s = side()
        const a = align()
        const anchor = morphAnchorFor(s, a)
        const aw = p.anchorWidth() ?? 120
        const ah = p.anchorHeight() ?? 40
        const radius = Math.round(ah * 0.5)
        if (op === "morph" && over() === "center") {
          return {
            mode: op,
            width: aw,
            height: ah,
            radius,
            offsetY: 0,
            anchor: s === "top" ? "bottom" : "top",
          }
        }
        if (s === "top") {
          return {
            mode: op,
            width: aw,
            height: ah,
            radius,
            offsetY: gap() + ah,
            anchor,
          }
        }
        if (s === "right") {
          return {
            mode: op,
            width: aw,
            height: ah,
            radius,
            offsetX: -(gap() + aw),
            anchor,
          }
        }
        if (s === "left") {
          return {
            mode: op,
            width: aw,
            height: ah,
            radius,
            offsetX: gap() + aw,
            anchor,
          }
        }
        return {
          mode: op,
          width: aw,
          height: ah,
          radius,
          offsetY: -(gap() + ah),
          anchor,
        }
      }

      return createComponent(DismissableLayer, {
        onEscapeKeyDown(event: KeyEvent) {
          local.onEscapeKeyDown?.(event)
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
            get snapMargin() { return local.collisionPadding ?? 8 },
            deferred: true,
            get priority() { return local.priority ?? 1 },
            occlude: true,
            style: { backgroundColor: "transparent" },
            get children() {
              return jsx(
                "div",
                mergeProps(rest, {
                  ref(el: HostElement) { local.ref?.(el) },
                  get role() { return local.role ?? "dialog" },
                  get tabIndex() { return local.tabIndex ?? -1 },
                  get autoFocus() { return local.autoFocus ?? true },
                  onLayout(event: EventPayload) {
                    if (
                      typeof event.x === "number" &&
                      typeof event.y === "number" &&
                      typeof event.width === "number" &&
                      typeof event.height === "number"
                    ) {
                      p.surfaceBounds.current = {
                        x: event.x,
                        y: event.y,
                        width: event.width,
                        height: event.height,
                      }
                    }
                    local.onLayout?.(event)
                  },
                  onMouseDown(event: EventPayload) {
                    p.pressedInside.current = true
                    queueMicrotask(() => {
                      p.pressedInside.current = false
                    })
                    local.onMouseDown?.(event)
                  },
                  onMouseDownOutside(event: EventPayload) {
                    if (p.isEventInChildPopup(event)) return
                    local.onMouseDownOutside?.(event)
                    if ((event as { defaultPrevented?: boolean }).defaultPrevented) return
                    p.dismissedByOutsidePress.current = true
                    queueMicrotask(() => {
                      p.dismissedByOutsidePress.current = false
                    })
                    p.setOpen(false, false)
                  },
                  onKeyDown(event: KeyEvent) {
                    local.onKeyDown?.(event)
                    if (event.key === "tab") event.preventDefault()
                  },
                  get style(): StyleDesc {
                    return {
                      backgroundColor: "transparent",
                      keyboardFocusDim: false,
                      ...local.style,
                    }
                  },
                  get children() {
                    return createComponent(GlassLayer, {
                      defaults: GLASS_OPTICS_PRESETS.popup,
                      get variant() { return local.material ?? "clear" },
                      get material() { return local.material ?? "clear" },
                      bendMode: "radial",
                      get tintAlpha() { return local.tint },
                      get blur() { return local.blur },
                      get optics() { return local.optics },
                      get cohesion() { return popupCohesion() },
                      get cohesionGroup() { return p.cohesionGroup },
                      get cohesionMode() {
                        return opening() === "morph" ? undefined : ("transient" as const)
                      },
                      get tempo() { return p.tempo() },
                      get morphFrom() { return morphFrom() },
                      get style(): StyleDesc {
                        const aw = p.anchorWidth()
                        return {
                          display: "flex",
                          flexDirection: "column",
                          padding: 8,
                          borderRadius: GLASS_RADII.popup,
                          minWidth: p.matchWidth && aw !== undefined ? aw : 160,
                          color: theme.surface.textColor,
                          ...local.surfaceStyle,
                        }
                      },
                      get children() {
                        return createComponent(motion.div, {
                          get initial() {
                            return theme.reducedMotion
                              ? false
                              : { opacity: 0, top: side() === "top" ? -4 : 4 }
                          },
                          animate: { opacity: 1, top: 0 },
                          get transition() {
                            return {
                              duration: theme.reducedMotion
                                ? 0
                                : glassDurationMs(160, 100, p.tempo()) / 1000,
                              ease: [0.22, 1, 0.36, 1] as [number, number, number, number],
                            }
                          },
                          get style(): StyleDesc {
                            return {
                              position: "relative",
                              display: "flex",
                              flexDirection: "column",
                              width: "100%",
                              gap: local.surfaceStyle?.gap ?? 0,
                            }
                          },
                          get children() { return local.children },
                        })
                      },
                    })
                  },
                }) as Record<string, unknown>
              )
            },
          })
        },
      })
    },
  })
}

export function GlassPopupText(props: HostProps & {
  children?: JSX.Element
  tempo?: GlassTempo
  style?: StyleDesc
}): JSX.Element {
  const [local, rest] = splitProps(props, ["children", "tempo", "style"])
  const theme = useGlassTheme()
  const resolvedTempo = useGlassTempo(() => local.tempo)
  return createComponent(
    motion.div,
    mergeProps(rest, {
      get initial() { return theme.reducedMotion ? false : { opacity: 0.5 } },
      animate: { opacity: 1 },
      get transition() {
        return {
          duration: theme.reducedMotion
            ? 0
            : glassDurationMs(180, QUICK.swapMs, resolvedTempo()) / 1000,
          ease: "easeOut" as const,
        }
      },
      get style(): StyleDesc {
        return { display: "flex", flexDirection: "row", alignItems: "center", ...local.style }
      },
      get children() {
        return textOr(local.children, () => ({
          color: theme.surface.textColor,
          fontSize: 14,
          ...local.style,
        }))
      },
    })
  )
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
  anchorHeight(): number | undefined
  setAnchorHeight(h: number): void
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
  const [anchorHeight, setAnchorHeight] = createSignal<number | undefined>()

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
    anchorHeight,
    setAnchorHeight,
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
    cohesion: 50,
    get cohesionGroup() { return ctx?.cohesionGroup },
    get tempo() { return ctx?.tempo() },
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
      onLayout(event: EventPayload & { width?: number; height?: number }) {
        local.onLayout?.(event)
        if (ctx) {
          if (typeof event.width === "number") ctx.setAnchorWidth(event.width)
          if (typeof event.height === "number") ctx.setAnchorHeight(event.height)
        }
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
    "side",
    "sideOffset",
    "children",
  ])
  const ctx = useContext(GlassSelectContext)
  const theme = useGlassTheme()
  return createComponent(
    SelectContent,
    mergeProps(rest, {
      get side() { return local.side },
      get sideOffset() { return local.sideOffset ?? 12 },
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
          cohesion: 50,
          get cohesionGroup() { return ctx?.cohesionGroup },
          cohesionMode: "transient",
          get tempo() { return ctx?.tempo() },
          get morphFrom(): GlassMorphFrom | undefined {
            if (theme.reducedMotion) return undefined
            const offset = local.sideOffset ?? 12
            const ah = ctx?.anchorHeight() ?? 40
            const side = local.side ?? "bottom"
            return {
              mode: "stretch",
              width: ctx?.anchorWidth() ?? 200,
              height: ah,
              offsetY: side === "top" ? offset + ah : -(offset + ah),
              radius: Math.round(ah * 0.5),
              anchor: side === "top" ? "bottom-start" : "top-start",
            }
          },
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
          backgroundColor: state.highlighted ? hoverBg : "transparent",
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
    onOpenChange: (next) => props.onOpenChange?.(next),
    opening: "morph",
    over: () => props.over ?? "center",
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

  const handleMouseDown = (e: EventPayload) => {
    local.onMouseDown?.(e)
    popup.triggerPressedWhileOpen.current = popup.open()
  }

  const handleClick = (e: EventPayload) => {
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
  }

  if (local.asChild) {
    const behavior = buttonProps({
      get tabIndex() { return rest.tabIndex },
      onKeyDown: (e) => local.onKeyDown?.(e),
      onKeyUp: (e) => local.onKeyUp?.(e),
      onClick: handleClick,
    })
    const triggerProps = mergeProps(rest, behavior, {
      cohesionGroup: popup.cohesionGroup,
      ref(el: HostElement) {
        popup.anchorRef.current = el
        local.ref?.(el)
      },
      get "aria-expanded"() { return popup.open() },
      onMouseDown: handleMouseDown,
    })
    return renderSlot({ asChild: true, children: local.children, props: triggerProps, defaultTabIndex: 0 })
  }

  return createComponent(
    GlassButton,
    mergeProps(rest, {
      cohesion: 0,
      cohesionGroup: popup.cohesionGroup,
      ref(el: HostElement) {
        popup.anchorRef.current = el
        local.ref?.(el)
      },
      get "aria-expanded"() { return popup.open() },
      onMouseDown: handleMouseDown,
      onKeyDown: (e: KeyEvent) => local.onKeyDown?.(e),
      onKeyUp: (e: KeyEvent) => local.onKeyUp?.(e),
      onClick: handleClick,
      get children() { return local.children },
    }) as GlassButtonProps
  )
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
  const [local, rest] = splitProps(props, ["over", "side", "align", "surfaceStyle"])
  const popup = popoverContext("GlassPopoverContent")
  return createComponent(
    GlassPopupSurface,
    mergeProps(rest, {
      popup,
      get over() { return local.over ?? popup.over ?? "center" },
      get side() { return local.side ?? "bottom" },
      get align() {
        return local.align ?? ((local.over ?? popup.over) === "edge" ? "start" : "center")
      },
      get surfaceStyle(): StyleDesc {
        return {
          width: 288,
          padding: 16,
          borderRadius: GLASS_RADII.popover,
          gap: 10,
          ...local.surfaceStyle,
        }
      },
    })
  )
}

export function GlassPopoverTitle(props: HostProps & { children?: JSX.Element }): JSX.Element {
  const [local, rest] = splitProps(props, ["style", "role", "children"])
  const theme = useGlassTheme()
  return jsx(
    "div",
    mergeProps({ "aria-level": 3 }, rest, {
      get role() { return local.role ?? "heading" },
      get children() {
        return textOr(local.children, () => ({
          color: theme.surface.textColor,
          fontSize: 15,
          fontWeight: "700",
          ...local.style,
        }))
      },
    }) as Record<string, unknown>
  )
}

export function GlassPopoverDescription(props: HostProps & { children?: JSX.Element }): JSX.Element {
  const [local, rest] = splitProps(props, ["style", "children"])
  const theme = useGlassTheme()
  return jsx(
    "div",
    mergeProps(rest, {
      get children() {
        return textOr(local.children, () => ({
          color: theme.surface.mutedTextColor,
          fontSize: 13,
          ...local.style,
        }))
      },
    }) as Record<string, unknown>
  )
}

export function GlassPopoverClose(props: HostProps & { variant?: "quiet" | "solid"; asChild?: boolean; children?: JSX.Element }): JSX.Element {
  const [local, rest] = splitProps(props, ["variant", "asChild", "onClick", "style", "children"])
  const popup = popoverContext("GlassPopoverClose")
  const theme = useGlassTheme()
  const handleClick = (e: EventPayload) => {
    local.onClick?.(e)
    popup.setOpen(false)
  }
  if (local.asChild) {
    return renderSlot({
      asChild: true,
      children: local.children,
      props: mergeProps(rest, buttonProps({ get tabIndex() { return rest.tabIndex }, onClick: handleClick })),
      defaultTabIndex: 0,
    })
  }
  const behavior = buttonProps({
    get tabIndex() { return rest.tabIndex ?? 0 },
    onClick: handleClick,
  })
  return jsx(
    "div",
    mergeProps(rest, behavior, {
      get style(): StyleDesc {
        const solidBg = "#0a84ff"
        const quietBg =
          theme.appearance === "dark" ? "rgba(255, 255, 255, 0.14)" : "rgba(15, 23, 42, 0.08)"
        return {
          display: "flex",
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          alignSelf: "flex-start",
          height: 30,
          paddingLeft: 12,
          paddingRight: 12,
          borderRadius: GLASS_RADII.pill,
          backgroundColor: local.variant === "solid" ? solidBg : quietBg,
          cursor: "pointer",
          userSelect: "none",
          ...local.style,
        }
      },
      get children() {
        return textOr(local.children, () => ({
          color: local.variant === "solid" ? "#ffffff" : theme.surface.textColor,
          fontSize: 12,
          fontWeight: "600",
        }))
      },
    }) as Record<string, unknown>
  )
}

// ── Shared Menu Engine (DropdownMenu + Menu) ─────────────────────────

interface SolidMenuState {
  rootPopup: GlassPopup
  popup: GlassPopup
  activeId(): number | null
  setActiveId(id: number | null): void
  register(item: GlassMenuNavEntry): () => void
  move(delta: -1 | 1): void
  first(): void
  last(): void
  activateHighlighted(): boolean
  openSubmenu(): boolean
  closeAll(): void
}

let solidMenuSeq = 0

function createMenuState(
  popup: GlassPopup,
  parentCloseAll?: () => void,
  rootPopup: GlassPopup = popup
): SolidMenuState {
  const nav = createGlassMenuNavigation()
  const [activeId, setActiveIdState] = createSignal<number | null>(null)
  const setActiveId = (id: number | null) => {
    nav.closeOtherSubmenus(id)
    setActiveIdState(id)
  }
  createEffect(() => {
    if (!popup.open()) setActiveId(null)
  })
  return {
    rootPopup,
    popup,
    activeId,
    setActiveId,
    register(item) {
      return nav.register(item)
    },
    move(delta) {
      setActiveId(nav.move(activeId(), delta))
    },
    first() {
      setActiveId(nav.firstEnabled())
    },
    last() {
      setActiveId(nav.lastEnabled())
    },
    activateHighlighted() {
      return nav.activate(activeId())
    },
    openSubmenu() {
      return nav.openSubmenu(activeId())
    },
    closeAll() {
      popup.setOpen(false, !parentCloseAll)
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
    onOpenChange: (next) => props.onOpenChange?.(next),
    opening: () => (props.over ? "morph" : "stretch"),
    over: () => props.over,
    from: () => props.from ?? "top",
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

  const handleMouseDown = (e: EventPayload) => {
    menu.popup.suppressNextSpaceKeyUp.current = false
    local.onMouseDown?.(e)
    menu.popup.triggerPressedWhileOpen.current = menu.popup.open()
  }

  const handleKeyDown = (e: KeyEvent) => {
    menu.popup.suppressNextSpaceKeyUp.current = false
    local.onKeyDown?.(e)
    if (e.defaultPrevented) return
    if (e.key === "down" || e.key === "ArrowDown") {
      e.preventDefault()
      if (!menu.popup.open()) menu.popup.setOpen(true)
      else menu.move(1)
    } else if (e.key === "up" || e.key === "ArrowUp") {
      e.preventDefault()
      if (!menu.popup.open()) menu.popup.setOpen(true)
      else menu.move(-1)
    }
  }

  const handleKeyUp = (e: KeyEvent) => {
    if ((e.key === "space" || e.key === " ") && menu.popup.suppressNextSpaceKeyUp.current) {
      menu.popup.suppressNextSpaceKeyUp.current = false
      e.preventDefault()
      return
    }
    local.onKeyUp?.(e)
  }

  const handleClick = (e: EventPayload) => {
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
  }

  if (local.asChild) {
    const behavior = buttonProps({
      get tabIndex() { return rest.tabIndex },
      onKeyDown: handleKeyDown,
      onKeyUp: handleKeyUp,
      onClick: handleClick,
    })
    const triggerProps = mergeProps(rest, behavior, {
      cohesionGroup: menu.popup.cohesionGroup,
      ref(el: HostElement) {
        menu.popup.anchorRef.current = el
        local.ref?.(el)
      },
      get "aria-expanded"() { return menu.popup.open() },
      onMouseDown: handleMouseDown,
    })
    return renderSlot({ asChild: true, children: local.children, props: triggerProps, defaultTabIndex: 0 })
  }

  return createComponent(
    GlassButton,
    mergeProps(rest, {
      cohesion: 50,
      cohesionGroup: menu.popup.cohesionGroup,
      ref(el: HostElement) {
        menu.popup.anchorRef.current = el
        local.ref?.(el)
      },
      get "aria-expanded"() { return menu.popup.open() },
      onMouseDown: handleMouseDown,
      onKeyDown: handleKeyDown,
      onKeyUp: handleKeyUp,
      onClick: handleClick,
      get children() { return local.children },
    }) as GlassButtonProps
  )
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
  const [local, rest] = splitProps(props, ["side", "align", "sideOffset", "surfaceStyle", "onKeyDown"])
  const menu = dropdownContext("GlassDropdownMenuContent")
  return createComponent(
    GlassPopupSurface,
    mergeProps(rest, {
      popup: menu.popup,
      role: "menu",
      get side() { return local.side },
      get align() { return local.align ?? "center" },
      get sideOffset() { return local.sideOffset },
      get surfaceStyle(): StyleDesc {
        return {
          padding: 6,
          gap: 2,
          minWidth: 180,
          borderRadius: GLASS_RADII.menu,
          ...local.surfaceStyle,
        }
      },
      onKeyDown(event: KeyEvent) {
        local.onKeyDown?.(event)
        if (event.defaultPrevented) return
        if (event.key === "down" || event.key === "ArrowDown") {
          event.preventDefault()
          menu.move(1)
        } else if (event.key === "up" || event.key === "ArrowUp") {
          event.preventDefault()
          menu.move(-1)
        } else if (event.key === "Home" || event.key === "home") {
          event.preventDefault()
          menu.first()
        } else if (event.key === "End" || event.key === "end") {
          event.preventDefault()
          menu.last()
        } else if (!event.isHeld && isGlassActivateKey(event.key)) {
          const wasOpen = menu.popup.open()
          if (menu.activateHighlighted()) {
            if ((event.key === "space" || event.key === " ") && wasOpen && !menu.popup.open()) {
              menu.popup.suppressNextSpaceKeyUp.current = true
            }
            event.preventDefault()
          }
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
  const [local, rest] = splitProps(props, [
    "onSelect",
    "closeOnSelect",
    "destructive",
    "disabled",
    "style",
    "role",
    "onMouseEnter",
    "onClick",
    "children",
  ])
  const menu = dropdownContext("GlassDropdownMenuItem")
  const theme = useGlassTheme()
  const itemId = ++solidMenuSeq
  const trigger = () => {
    if (local.disabled) return
    local.onSelect?.()
    if (local.closeOnSelect ?? true) menu.closeAll()
  }
  onCleanup(menu.register({ id: itemId, isDisabled: () => Boolean(local.disabled), trigger }))

  const highlightSec = () =>
    theme.reducedMotion ? 0 : glassDurationMs(140, 90, menu.popup.tempo()) / 1000
  const hoverBg = () =>
    local.destructive
      ? "rgba(239, 68, 68, 0.16)"
      : theme.appearance === "dark"
        ? "rgba(255, 255, 255, 0.14)"
        : "rgba(15, 23, 42, 0.08)"

  return jsx(
    "div",
    mergeProps(rest, {
      get role() { return local.role ?? "menuitem" },
      get "aria-disabled"() { return local.disabled || undefined },
      onMouseEnter(e: EventPayload) {
        local.onMouseEnter?.(e)
        if (!local.disabled) menu.setActiveId(itemId)
      },
      onClick(e: EventPayload) {
        local.onClick?.(e)
        trigger()
      },
      get style(): StyleDesc {
        return {
          position: "relative",
          display: "flex",
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
          height: 32,
          paddingLeft: 10,
          paddingRight: 10,
          borderRadius: 12,
          backgroundColor: "transparent",
          opacity: local.disabled ? 0.45 : 1,
          cursor: local.disabled ? "default" : "pointer",
          userSelect: "none",
          ...local.style,
        }
      },
      get children() {
        return [
          createComponent(motion.div, {
            initial: false,
            get animate() { return { opacity: menu.activeId() === itemId ? 1 : 0 } },
            get transition() { return { duration: highlightSec(), ease: "easeOut" as const } },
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
          textOr(local.children, () => ({
            color: local.destructive
              ? theme.appearance === "dark"
                ? "#ff6961"
                : "#dc2626"
              : theme.surface.textColor,
            fontSize: 13,
            fontWeight: "500",
          })),
        ] as unknown as JSX.Element
      },
    }) as Record<string, unknown>
  )
}

export function GlassDropdownMenuGroup(props: HostProps & { children?: JSX.Element }): JSX.Element {
  const [local, rest] = splitProps(props, ["style", "role", "children"])
  return jsx(
    "div",
    mergeProps(rest, {
      get role() { return local.role ?? "group" },
      get style(): StyleDesc {
        return { display: "flex", flexDirection: "column", gap: 2, ...local.style }
      },
      get children() { return local.children },
    }) as Record<string, unknown>
  )
}

export function GlassDropdownMenuLabel(props: HostProps & { children?: JSX.Element }): JSX.Element {
  const [local, rest] = splitProps(props, ["style", "children"])
  const theme = useGlassTheme()
  return jsx(
    "div",
    mergeProps(rest, {
      get style(): StyleDesc {
        return { paddingLeft: 10, paddingRight: 10, paddingTop: 4, paddingBottom: 4, ...local.style }
      },
      get children() {
        return textOr(local.children, () => ({
          color: theme.surface.mutedTextColor,
          fontSize: 11,
          fontWeight: "600",
        }))
      },
    }) as Record<string, unknown>
  )
}

export function GlassDropdownMenuSeparator(props: HostProps): JSX.Element {
  const [local, rest] = splitProps(props, ["style", "role"])
  const theme = useGlassTheme()
  return jsx(
    "div",
    mergeProps(rest, {
      get role() { return local.role ?? "separator" },
      get style(): StyleDesc {
        return {
          height: 1,
          marginTop: 4,
          marginBottom: 4,
          backgroundColor: theme.surface.outlineColor,
          ...local.style,
        }
      },
    }) as Record<string, unknown>
  )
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
    onOpenChange: (next) => props.onOpenChange?.(next),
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

  const handleMouseDown = (e: EventPayload) => {
    menu.popup.suppressNextSpaceKeyUp.current = false
    local.onMouseDown?.(e)
    menu.popup.triggerPressedWhileOpen.current = menu.popup.open()
  }

  const handleKeyDown = (e: KeyEvent) => {
    menu.popup.suppressNextSpaceKeyUp.current = false
    local.onKeyDown?.(e)
    if (e.defaultPrevented) return
    if (e.key === "down" || e.key === "ArrowDown") {
      e.preventDefault()
      if (!menu.popup.open()) menu.popup.setOpen(true)
      else menu.move(1)
    } else if (e.key === "up" || e.key === "ArrowUp") {
      e.preventDefault()
      if (!menu.popup.open()) menu.popup.setOpen(true)
      else menu.move(-1)
    }
  }

  const handleKeyUp = (e: KeyEvent) => {
    if ((e.key === "space" || e.key === " ") && menu.popup.suppressNextSpaceKeyUp.current) {
      menu.popup.suppressNextSpaceKeyUp.current = false
      e.preventDefault()
      return
    }
    local.onKeyUp?.(e)
  }

  const handleClick = (e: EventPayload) => {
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
  }

  if (local.asChild) {
    const behavior = buttonProps({
      get tabIndex() { return rest.tabIndex },
      onKeyDown: handleKeyDown,
      onKeyUp: handleKeyUp,
      onClick: handleClick,
    })
    const triggerProps = mergeProps(rest, behavior, {
      cohesionGroup: menu.popup.cohesionGroup,
      ref(el: HostElement) {
        menu.popup.anchorRef.current = el
        local.ref?.(el)
      },
      get "aria-expanded"() { return menu.popup.open() },
      onMouseDown: handleMouseDown,
    })
    return renderSlot({ asChild: true, children: local.children, props: triggerProps, defaultTabIndex: 0 })
  }

  return createComponent(
    GlassButton,
    mergeProps(rest, {
      size: "lg" as const,
      cohesion: 36,
      cohesionGroup: menu.popup.cohesionGroup,
      ref(el: HostElement) {
        menu.popup.anchorRef.current = el
        local.ref?.(el)
      },
      get "aria-expanded"() { return menu.popup.open() },
      onMouseDown: handleMouseDown,
      onKeyDown: handleKeyDown,
      onKeyUp: handleKeyUp,
      onClick: handleClick,
      get children() { return local.children },
    }) as GlassButtonProps
  )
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
  const [local, rest] = splitProps(props, ["side", "align", "sideOffset", "surfaceStyle", "onKeyDown"])
  const menu = menuContext("GlassMenuContent")
  return createComponent(
    GlassPopupSurface,
    mergeProps(rest, {
      popup: menu.popup,
      role: "menu",
      get side() { return local.side ?? "bottom" },
      get align() { return local.align ?? "start" },
      get sideOffset() { return local.sideOffset ?? 8 },
      get surfaceStyle(): StyleDesc {
        return {
          padding: 6,
          gap: 2,
          minWidth: 200,
          borderRadius: GLASS_RADII.menu,
          ...local.surfaceStyle,
        }
      },
      onKeyDown(event: KeyEvent) {
        local.onKeyDown?.(event)
        if (event.defaultPrevented) return
        if (event.key === "down" || event.key === "ArrowDown") {
          event.preventDefault()
          menu.move(1)
        } else if (event.key === "up" || event.key === "ArrowUp") {
          event.preventDefault()
          menu.move(-1)
        } else if (event.key === "Home" || event.key === "home") {
          event.preventDefault()
          menu.first()
        } else if (event.key === "End" || event.key === "end") {
          event.preventDefault()
          menu.last()
        } else if (event.key === "right" || event.key === "ArrowRight") {
          if (menu.openSubmenu()) event.preventDefault()
        } else if (!event.isHeld && isGlassActivateKey(event.key)) {
          const wasRootOpen = menu.rootPopup.open()
          if (menu.activateHighlighted()) {
            if (
              (event.key === "space" || event.key === " ") &&
              wasRootOpen &&
              !menu.rootPopup.open()
            ) {
              menu.rootPopup.suppressNextSpaceKeyUp.current = true
            }
            event.preventDefault()
          }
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
  const [local, rest] = splitProps(props, [
    "onSelect",
    "closeOnSelect",
    "destructive",
    "disabled",
    "shortcut",
    "style",
    "role",
    "onMouseEnter",
    "onClick",
    "children",
  ])
  const menu = menuContext("GlassMenuItem")
  const theme = useGlassTheme()
  const itemId = ++solidMenuSeq
  const trigger = () => {
    if (local.disabled) return
    local.onSelect?.()
    if (local.closeOnSelect ?? true) menu.closeAll()
  }
  onCleanup(menu.register({ id: itemId, isDisabled: () => Boolean(local.disabled), trigger }))

  const highlightSec = () =>
    theme.reducedMotion ? 0 : glassDurationMs(140, 90, menu.popup.tempo()) / 1000
  const hoverBg = () =>
    local.destructive
      ? "rgba(239, 68, 68, 0.16)"
      : theme.appearance === "dark"
        ? "rgba(255, 255, 255, 0.14)"
        : "rgba(15, 23, 42, 0.08)"

  return jsx(
    "div",
    mergeProps(rest, {
      get role() { return local.role ?? "menuitem" },
      get "aria-disabled"() { return local.disabled || undefined },
      onMouseEnter(e: EventPayload) {
        local.onMouseEnter?.(e)
        if (!local.disabled) menu.setActiveId(itemId)
      },
      onClick(e: EventPayload) {
        local.onClick?.(e)
        trigger()
      },
      get style(): StyleDesc {
        return {
          position: "relative",
          display: "flex",
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 10,
          height: 32,
          paddingLeft: 10,
          paddingRight: 10,
          borderRadius: 12,
          backgroundColor: "transparent",
          opacity: local.disabled ? 0.45 : 1,
          cursor: local.disabled ? "default" : "pointer",
          userSelect: "none",
          ...local.style,
        }
      },
      get children() {
        const pill = createComponent(motion.div, {
          initial: false,
          get animate() { return { opacity: menu.activeId() === itemId ? 1 : 0 } },
          get transition() { return { duration: highlightSec(), ease: "easeOut" as const } },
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
        })
        const label = textOr(local.children, () => ({
          color: local.destructive
            ? theme.appearance === "dark"
              ? "#ff6961"
              : "#dc2626"
            : theme.surface.textColor,
          fontSize: 13,
          fontWeight: "500",
        }))
        if (!local.shortcut) return [pill, label] as unknown as JSX.Element
        return [
          pill,
          label,
          createComponent(GlassMenuShortcut, { get children() { return local.shortcut } }),
        ] as unknown as JSX.Element
      },
    }) as Record<string, unknown>
  )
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
  const [local, rest] = splitProps(props, [
    "value",
    "checked",
    "defaultChecked",
    "onCheckedChange",
    "closeOnSelect",
    "disabled",
    "style",
    "role",
    "onMouseEnter",
    "onClick",
    "children",
  ])
  const menu = menuContext("GlassMenuCheckboxItem")
  const theme = useGlassTheme()
  const itemId = ++solidMenuSeq
  const [internal, setInternal] = createSignal(local.defaultChecked ?? false)
  const checked = () => (local.checked !== undefined ? local.checked : internal())
  const trigger = () => {
    if (local.disabled) return
    const next = !checked()
    if (local.checked === undefined) setInternal(next)
    local.onCheckedChange?.(next)
    if (local.closeOnSelect) menu.closeAll()
  }
  onCleanup(menu.register({ id: itemId, isDisabled: () => Boolean(local.disabled), trigger }))

  const highlightSec = () =>
    theme.reducedMotion ? 0 : glassDurationMs(140, 90, menu.popup.tempo()) / 1000
  const hoverBg = () =>
    theme.appearance === "dark" ? "rgba(255, 255, 255, 0.14)" : "rgba(15, 23, 42, 0.08)"

  return jsx(
    "div",
    mergeProps(rest, {
      get role() { return local.role ?? "menuitemcheckbox" },
      get "aria-checked"() { return checked() },
      get "aria-disabled"() { return local.disabled || undefined },
      onMouseEnter(e: EventPayload) {
        local.onMouseEnter?.(e)
        if (!local.disabled) menu.setActiveId(itemId)
      },
      onClick(e: EventPayload) {
        local.onClick?.(e)
        trigger()
      },
      get style(): StyleDesc {
        return {
          position: "relative",
          display: "flex",
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 10,
          height: 32,
          paddingLeft: 10,
          paddingRight: 10,
          borderRadius: 12,
          backgroundColor: "transparent",
          opacity: local.disabled ? 0.45 : 1,
          cursor: local.disabled ? "default" : "pointer",
          userSelect: "none",
          ...local.style,
        }
      },
      get children() {
        return [
          createComponent(motion.div, {
            initial: false,
            get animate() { return { opacity: menu.activeId() === itemId ? 1 : 0 } },
            get transition() { return { duration: highlightSec(), ease: "easeOut" as const } },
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
          textOr(local.children, () => ({
            color: theme.surface.textColor,
            fontSize: 13,
            fontWeight: "500",
          })),
          createComponent(motion.div, {
            initial: false,
            get animate() { return { opacity: checked() ? 1 : 0 } },
            get transition() { return { duration: highlightSec(), ease: "easeOut" as const } },
            style: { pointerEvents: "none" },
            get children() {
              return jsx("text", {
                style: { color: "#0a84ff", fontSize: 12, fontWeight: "700" },
                children: "✓",
              })
            },
          }),
        ] as unknown as JSX.Element
      },
    }) as Record<string, unknown>
  )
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
  const [local, rest] = splitProps(props, [
    "value",
    "defaultValue",
    "onValueChange",
    "style",
    "role",
    "children",
  ])
  const [internal, setInternal] = createSignal(local.defaultValue)
  const value = () => (local.value !== undefined ? local.value : internal())
  return createComponent(GlassMenuRadioContext.Provider, {
    value: {
      value,
      onSelect(next) {
        if (local.value === undefined) setInternal(next)
        local.onValueChange?.(next)
      },
    },
    get children() {
      return jsx(
        "div",
        mergeProps(rest, {
          get role() { return local.role ?? "radiogroup" },
          get style(): StyleDesc {
            return { display: "flex", flexDirection: "column", gap: 2, ...local.style }
          },
          get children() { return local.children },
        }) as Record<string, unknown>
      )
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
  const [local, rest] = splitProps(props, [
    "value",
    "closeOnSelect",
    "disabled",
    "style",
    "role",
    "onMouseEnter",
    "onClick",
    "children",
  ])
  const menu = menuContext("GlassMenuRadioItem")
  const radio = useContext(GlassMenuRadioContext)
  const theme = useGlassTheme()
  const itemId = ++solidMenuSeq
  const selected = () => radio?.value() === local.value
  const trigger = () => {
    if (local.disabled) return
    radio?.onSelect(local.value)
    if (local.closeOnSelect ?? true) menu.closeAll()
  }
  onCleanup(menu.register({ id: itemId, isDisabled: () => Boolean(local.disabled), trigger }))

  const highlightSec = () =>
    theme.reducedMotion ? 0 : glassDurationMs(140, 90, menu.popup.tempo()) / 1000
  const hoverBg = () =>
    theme.appearance === "dark" ? "rgba(255, 255, 255, 0.14)" : "rgba(15, 23, 42, 0.08)"

  return jsx(
    "div",
    mergeProps(rest, {
      get role() { return local.role ?? "menuitemradio" },
      get "aria-checked"() { return selected() },
      get "aria-disabled"() { return local.disabled || undefined },
      onMouseEnter(e: EventPayload) {
        local.onMouseEnter?.(e)
        if (!local.disabled) menu.setActiveId(itemId)
      },
      onClick(e: EventPayload) {
        local.onClick?.(e)
        trigger()
      },
      get style(): StyleDesc {
        return {
          position: "relative",
          display: "flex",
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 10,
          height: 32,
          paddingLeft: 10,
          paddingRight: 10,
          borderRadius: 12,
          backgroundColor: "transparent",
          opacity: local.disabled ? 0.45 : 1,
          cursor: local.disabled ? "default" : "pointer",
          userSelect: "none",
          ...local.style,
        }
      },
      get children() {
        return [
          createComponent(motion.div, {
            initial: false,
            get animate() { return { opacity: menu.activeId() === itemId ? 1 : 0 } },
            get transition() { return { duration: highlightSec(), ease: "easeOut" as const } },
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
          textOr(local.children, () => ({
            color: theme.surface.textColor,
            fontSize: 13,
            fontWeight: "500",
          })),
          createComponent(motion.div, {
            initial: false,
            get animate() { return { opacity: selected() ? 1 : 0 } },
            get transition() { return { duration: highlightSec(), ease: "easeOut" as const } },
            style: { pointerEvents: "none" },
            get children() {
              return jsx("text", {
                style: { color: "#0a84ff", fontSize: 11, fontWeight: "700" },
                children: "●",
              })
            },
          }),
        ] as unknown as JSX.Element
      },
    }) as Record<string, unknown>
  )
}

export function GlassMenuGroup(props: HostProps & { children?: JSX.Element }): JSX.Element {
  const [local, rest] = splitProps(props, ["style", "role", "children"])
  return jsx(
    "div",
    mergeProps(rest, {
      get role() { return local.role ?? "group" },
      get style(): StyleDesc {
        return { display: "flex", flexDirection: "column", gap: 2, ...local.style }
      },
      get children() { return local.children },
    }) as Record<string, unknown>
  )
}

export function GlassMenuLabel(props: HostProps & { children?: JSX.Element }): JSX.Element {
  const [local, rest] = splitProps(props, ["style", "children"])
  const theme = useGlassTheme()
  return jsx(
    "div",
    mergeProps(rest, {
      get style(): StyleDesc {
        return { paddingLeft: 10, paddingRight: 10, paddingTop: 4, paddingBottom: 4, ...local.style }
      },
      get children() {
        return textOr(local.children, () => ({
          color: theme.surface.mutedTextColor,
          fontSize: 11,
          fontWeight: "600",
        }))
      },
    }) as Record<string, unknown>
  )
}

export function GlassMenuSeparator(props: HostProps): JSX.Element {
  const [local, rest] = splitProps(props, ["style", "role"])
  const theme = useGlassTheme()
  return jsx(
    "div",
    mergeProps(rest, {
      get role() { return local.role ?? "separator" },
      get style(): StyleDesc {
        return {
          height: 1,
          marginTop: 4,
          marginBottom: 4,
          backgroundColor: theme.surface.outlineColor,
          ...local.style,
        }
      },
    }) as Record<string, unknown>
  )
}

export function GlassMenuShortcut(props: HostProps & { children?: JSX.Element }): JSX.Element {
  const [local, rest] = splitProps(props, ["style", "children"])
  const theme = useGlassTheme()
  return jsx(
    "div",
    mergeProps(rest, {
      get style(): StyleDesc {
        return { ...local.style }
      },
      get children() {
        return textOr(local.children, () => ({
          color: theme.surface.mutedTextColor,
          fontSize: 11,
          fontWeight: "500",
        }))
      },
    }) as Record<string, unknown>
  )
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
    onOpenChange: (next) => props.onOpenChange?.(next),
    opening: "grow",
    tempo: () => parentMenu.popup.tempo(),
  })
  onCleanup(parentMenu.popup.registerChildPopup(popup))
  createEffect(() => {
    if (!parentMenu.popup.open() && popup.open()) {
      popup.setOpen(false, false)
    }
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
  const [local, rest] = splitProps(props, [
    "disabled",
    "style",
    "role",
    "onMouseEnter",
    "onMouseLeave",
    "onClick",
    "children",
    "ref",
  ])
  const sub = useContext(GlassMenuSubContext)
  if (!sub) throw new Error("GlassMenuSubTrigger must be used inside <GlassMenuSub>")
  const theme = useGlassTheme()
  const itemId = ++solidMenuSeq
  let hoverTimer: ReturnType<typeof setTimeout> | null = null
  const clearHover = () => {
    if (hoverTimer !== null) {
      clearTimeout(hoverTimer)
      hoverTimer = null
    }
  }
  const openSub = () => {
    clearHover()
    if (!local.disabled) sub.popup.setOpen(true)
  }
  const closeSub = () => {
    clearHover()
    sub.popup.setOpen(false, false)
  }
  onCleanup(clearHover)
  onCleanup(
    sub.parentMenu.register({
      id: itemId,
      isDisabled: () => Boolean(local.disabled),
      trigger: openSub,
      openSub,
      closeSub,
    })
  )

  const highlightSec = () =>
    theme.reducedMotion ? 0 : glassDurationMs(140, 90, sub.parentMenu.popup.tempo()) / 1000
  const hoverBg = () =>
    theme.appearance === "dark" ? "rgba(255, 255, 255, 0.14)" : "rgba(15, 23, 42, 0.08)"

  return jsx(
    "div",
    mergeProps(rest, {
      ref(el: HostElement) {
        sub.popup.anchorRef.current = el
        local.ref?.(el)
      },
      get role() { return local.role ?? "menuitem" },
      get "aria-expanded"() { return sub.popup.open() },
      get "aria-disabled"() { return local.disabled || undefined },
      // Focusable but not a tab stop: closing the submenu returns focus here, and
      // keys then bubble to the parent menu's content.
      get tabIndex() { return (rest as HostProps).tabIndex ?? -1 },
      onMouseEnter(e: EventPayload) {
        local.onMouseEnter?.(e)
        if (!local.disabled) {
          sub.parentMenu.setActiveId(itemId)
          clearHover()
          const delayMs = theme.reducedMotion ? 0 : 90
          if (delayMs <= 0) {
            sub.popup.setOpen(true)
          } else {
            hoverTimer = setTimeout(() => {
              hoverTimer = null
              if (!local.disabled) sub.popup.setOpen(true)
            }, delayMs)
          }
        }
      },
      onMouseLeave(e: EventPayload) {
        local.onMouseLeave?.(e)
        clearHover()
      },
      onClick(e: EventPayload) {
        clearHover()
        local.onClick?.(e)
        if (!local.disabled) sub.popup.setOpen(!sub.popup.open())
      },
      get style(): StyleDesc {
        return {
          position: "relative",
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
          backgroundColor: "transparent",
          opacity: local.disabled ? 0.45 : 1,
          cursor: local.disabled ? "default" : "pointer",
          userSelect: "none",
          ...local.style,
        }
      },
      get children() {
        return [
          createComponent(motion.div, {
            initial: false,
            get animate() {
              const highlighted = sub.parentMenu.activeId() === itemId || sub.popup.open()
              return { opacity: highlighted ? 1 : 0 }
            },
            get transition() { return { duration: highlightSec(), ease: "easeOut" as const } },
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
          textOr(local.children, () => ({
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
    }) as Record<string, unknown>
  )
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
  const [local, rest] = splitProps(props, ["side", "align", "sideOffset", "surfaceStyle", "onKeyDown"])
  const sub = useContext(GlassMenuSubContext)
  if (!sub) throw new Error("GlassMenuSubContent must be used inside <GlassMenuSub>")
  const subState = createMenuState(
    sub.popup,
    sub.parentMenu.closeAll,
    sub.parentMenu.rootPopup
  )

  return createComponent(GlassMenuContext.Provider, {
    value: subState,
    get children() {
      return createComponent(
        GlassPopupSurface,
        mergeProps(rest, {
          popup: sub.popup,
          role: "menu",
          priority: 2,
          get side() { return local.side ?? "right" },
          get align() { return local.align ?? "start" },
          get sideOffset() { return local.sideOffset ?? 6 },
          get surfaceStyle(): StyleDesc {
            return {
              padding: 6,
              gap: 2,
              minWidth: 170,
              borderRadius: GLASS_RADII.menu,
              ...local.surfaceStyle,
            }
          },
          onKeyDown(event: KeyEvent) {
            local.onKeyDown?.(event)
            if (event.defaultPrevented) return
            if (event.key === "left" || event.key === "ArrowLeft") {
              event.preventDefault()
              // Restore focus to the trigger, or the unmounted surface leaves nothing focused.
              sub.popup.setOpen(false)
            } else if (event.key === "right" || event.key === "ArrowRight") {
              if (subState.openSubmenu()) event.preventDefault()
            } else if (event.key === "down" || event.key === "ArrowDown") {
              event.preventDefault()
              subState.move(1)
            } else if (event.key === "up" || event.key === "ArrowUp") {
              event.preventDefault()
              subState.move(-1)
            } else if (event.key === "Home" || event.key === "home") {
              event.preventDefault()
              subState.first()
            } else if (event.key === "End" || event.key === "end") {
              event.preventDefault()
              subState.last()
            } else if (!event.isHeld && isGlassActivateKey(event.key)) {
              const wasRootOpen = subState.rootPopup.open()
              if (subState.activateHighlighted()) {
                if (
                  (event.key === "space" || event.key === " ") &&
                  wasRootOpen &&
                  !subState.rootPopup.open()
                ) {
                  subState.rootPopup.suppressNextSpaceKeyUp.current = true
                }
                event.preventDefault()
              }
            }
          },
        })
      )
    },
  })
}
