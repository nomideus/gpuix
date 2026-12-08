import {
  createContext,
  forwardRef,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react"
import type { ReactElement, ReactNode } from "react"
import { glassDurationMs } from "@gpuix/native/glass"
import type { EventPayload } from "@gpuix/native"
import type {
  GlassMorphFrom,
  GlassProps,
  KeyEvent,
  Props,
  PublicInstance,
  StyleDesc,
} from "../../types/host.js"
import { useGpuix } from "../../hooks/use-gpuix.js"
import { motion } from "../index.js"
import {
  DismissableLayer,
  resolveStyle,
  setRefs,
  useControllableState,
} from "../floating.js"
import type { FloatingAlign, FloatingSide, StateStyle } from "../floating.js"
import { GlassLayer } from "./glass-layer.js"
import { GLASS_OPTICS_PRESETS, GLASS_RADII, QUICK, useGlassTempo, useGlassTheme } from "./tokens.js"
import type { GlassTempo } from "./tokens.js"

export type GlassPopupOpening = "stretch" | "morph" | "grow"
export type GlassPopupOver = "center" | "edge"
export type GlassPopupFrom = "top" | "bottom"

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
  open?: boolean
  defaultOpen?: boolean
  onOpenChange?: (open: boolean) => void
  opening?: GlassPopupOpening
  over?: GlassPopupOver
  from?: GlassPopupFrom
  matchWidth?: boolean
  tempo?: GlassTempo
}

export interface GlassPopup {
  readonly open: boolean
  readonly opening: GlassPopupOpening
  readonly over?: GlassPopupOver
  readonly from: GlassPopupFrom
  readonly matchWidth: boolean
  readonly tempo: GlassTempo
  readonly cohesionGroup: string
  readonly anchorWidth: number | undefined
  readonly anchorHeight: number | undefined
  readonly anchorRef: React.MutableRefObject<PublicInstance | null>
  readonly isOpenRef: React.MutableRefObject<boolean>
  readonly surfaceBounds: React.MutableRefObject<{
    x: number
    y: number
    width: number
    height: number
  } | null>
  readonly pressedInside: React.MutableRefObject<boolean>
  readonly suppressNextSpaceKeyUp: React.MutableRefObject<boolean>
  readonly triggerPressedWhileOpen: React.MutableRefObject<boolean>
  readonly dismissedByOutsidePress: React.MutableRefObject<boolean>
  setOpen: (open: boolean, restoreFocus?: boolean) => void
  setAnchorSize: (width: number, height: number) => void
  registerChildPopup: (child: GlassPopup) => () => void
  containsPoint: (x: number, y: number) => boolean
  isEventInChildPopup: (event: EventPayload) => boolean
}

export function useGlassPopup(options: UseGlassPopupOptions = {}): GlassPopup {
  const {
    open: openProp,
    defaultOpen = false,
    onOpenChange,
    opening = "stretch",
    over,
    from = "top",
    matchWidth = false,
    tempo: tempoProp,
  } = options
  const { renderer } = useGpuix()
  const resolvedTempo = useGlassTempo(tempoProp)
  const cohesionGroup = useId()
  const [open, setOpenState] = useControllableState({
    value: openProp,
    defaultValue: defaultOpen,
    onChange: onOpenChange,
  })
  const [anchorWidth, setAnchorWidth] = useState<number | undefined>(undefined)
  const [anchorHeight, setAnchorHeight] = useState<number | undefined>(undefined)
  const anchorRef = useRef<PublicInstance | null>(null)
  const isOpenRef = useRef(open)
  isOpenRef.current = open
  const surfaceBounds = useRef<{ x: number; y: number; width: number; height: number } | null>(
    null
  )
  const pressedInside = useRef(false)
  const suppressNextSpaceKeyUp = useRef(false)
  const triggerPressedWhileOpen = useRef(false)
  const dismissedByOutsidePress = useRef(false)
  const childrenRef = useRef<Set<GlassPopup>>(new Set())

  const setOpen = useCallback(
    (nextOpen: boolean, restoreFocus = true) => {
      isOpenRef.current = nextOpen
      setOpenState(nextOpen)
      if (!nextOpen && restoreFocus && anchorRef.current) {
        renderer?.focusElement?.(anchorRef.current.id)
      }
    },
    [renderer, setOpenState]
  )

  const setAnchorSize = useCallback((width: number, height: number) => {
    setAnchorWidth((prev) => (prev !== undefined && Math.abs(prev - width) < 0.5 ? prev : width))
    setAnchorHeight((prev) => (prev !== undefined && Math.abs(prev - height) < 0.5 ? prev : height))
  }, [])

  const registerChildPopup = useCallback((child: GlassPopup) => {
    childrenRef.current.add(child)
    return () => {
      childrenRef.current.delete(child)
    }
  }, [])

  const containsPoint = useCallback((x: number, y: number): boolean => {
    if (!isOpenRef.current) return false
    const b = surfaceBounds.current
    if (b && x >= b.x && x <= b.x + b.width && y >= b.y && y <= b.y + b.height) {
      return true
    }
    for (const child of childrenRef.current) {
      if (child.containsPoint(x, y)) return true
    }
    return false
  }, [])

  const isEventInChildPopup = useCallback((event: EventPayload): boolean => {
    for (const child of childrenRef.current) {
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
  }, [])

  return useMemo<GlassPopup>(
    () => ({
      open,
      opening,
      over,
      from,
      matchWidth,
      tempo: resolvedTempo,
      cohesionGroup: `glass-popup-${cohesionGroup}`,
      anchorWidth,
      anchorHeight,
      anchorRef,
      isOpenRef,
      surfaceBounds,
      pressedInside,
      suppressNextSpaceKeyUp,
      triggerPressedWhileOpen,
      dismissedByOutsidePress,
      setOpen,
      setAnchorSize,
      registerChildPopup,
      containsPoint,
      isEventInChildPopup,
    }),
    [
      open,
      opening,
      over,
      from,
      matchWidth,
      resolvedTempo,
      cohesionGroup,
      anchorWidth,
      anchorHeight,
      setOpen,
      setAnchorSize,
      registerChildPopup,
      containsPoint,
      isEventInChildPopup,
    ]
  )
}

const GlassPopupContext = createContext<GlassPopup | null>(null)

export function useGlassPopupContext(): GlassPopup | null {
  return useContext(GlassPopupContext)
}

export interface GlassPopupAnchorProps extends Props {
  popup: GlassPopup
}

export const GlassPopupAnchor = forwardRef<PublicInstance, GlassPopupAnchorProps>(
  function GlassPopupAnchor({ popup, onLayout, style, children, ...props }, ref): ReactElement {
    return (
      <GlassPopupContext.Provider value={popup}>
        <div
          ref={ref}
          {...props}
          onLayout={(event: EventPayload) => {
            if (typeof event.width === "number" && typeof event.height === "number") {
              popup.setAnchorSize(event.width, event.height)
            }
            onLayout?.(event)
          }}
          style={{
            position: "relative",
            display: "flex",
            alignItems: "start",
            ...style,
          }}
        >
          {children}
        </div>
      </GlassPopupContext.Provider>
    )
  }
)

export interface GlassPopupSurfaceProps
  extends Omit<Props, "style" | "children"> {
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
  style?: StateStyle<{ opening: GlassPopupOpening; open: boolean }>
  onEscapeKeyDown?: (event: KeyEvent) => void
  children?: ReactNode
}

export const GlassPopupSurface = forwardRef<PublicInstance, GlassPopupSurfaceProps>(
  function GlassPopupSurface(
    {
      popup: popupProp,
      side: sideProp,
      align: alignProp,
      sideOffset: sideOffsetProp,
      alignOffset = 0,
      collisionPadding = 8,
      priority = 1,
      over: overProp,
      tint,
      blur,
      material = "clear",
      optics,
      surfaceStyle,
      style,
      onEscapeKeyDown,
      onMouseDownOutside,
      onMouseDown,
      onLayout,
      onKeyDown,
      tabIndex = -1,
      role = "dialog",
      children,
      ...rest
    },
    forwardedRef
  ): ReactElement | null {
    const contextPopup = useContext(GlassPopupContext)
    const popup = popupProp ?? contextPopup
    const { surface, reducedMotion } = useGlassTheme()

    // Keyed on the stable bounds ref, not the popup object: that object changes with
    // the anchor size, and native reports layout only when the surface size changes,
    // so clearing on every anchor change would leave the bounds empty.
    const surfaceBounds = popup?.surfaceBounds
    const open = Boolean(popup?.open)
    useEffect(() => {
      if (!surfaceBounds) return
      if (!open) {
        surfaceBounds.current = null
        return
      }
      return () => {
        surfaceBounds.current = null
      }
    }, [surfaceBounds, open])

    if (!popup || !popup.open) return null

    const opening = popup.opening
    const over = overProp ?? popup.over
    const side: FloatingSide =
      sideProp ?? (popup.from === "bottom" ? "top" : "bottom")
    const align: FloatingAlign = alignProp ?? (over === "center" ? "center" : "start")
    const defaultOffset =
      opening === "morph"
        ? popup.anchorHeight
          ? -Math.round(popup.anchorHeight)
          : -40
        : opening === "stretch"
          ? 12
          : 8
    const sideOffset = sideOffsetProp ?? defaultOffset
    const offset =
      side === "top" || side === "bottom"
        ? { x: alignOffset, y: 0 }
        : { x: 0, y: alignOffset }
    const popupCohesion = opening === "stretch" ? 50 : opening === "grow" ? 36 : 0
    const morphAnchor = morphAnchorFor(side, align)
    const morphFrom: GlassMorphFrom | undefined = reducedMotion
      ? undefined
      : (() => {
          const aw = popup.anchorWidth ?? 120
          const ah = popup.anchorHeight ?? 40
          const radius = Math.round(ah * 0.5)
          if (over === "center" && opening === "morph") {
            return {
              mode: opening,
              width: aw,
              height: ah,
              radius,
              offsetY: 0,
              anchor: side === "top" ? ("bottom" as const) : ("top" as const),
            }
          }
          if (side === "top") {
            return {
              mode: opening,
              width: aw,
              height: ah,
              radius,
              offsetY: sideOffset + ah,
              anchor: morphAnchor,
            }
          }
          if (side === "right") {
            return {
              mode: opening,
              width: aw,
              height: ah,
              radius,
              offsetX: -(sideOffset + aw),
              anchor: morphAnchor,
            }
          }
          if (side === "left") {
            return {
              mode: opening,
              width: aw,
              height: ah,
              radius,
              offsetX: sideOffset + aw,
              anchor: morphAnchor,
            }
          }
          return {
            mode: opening,
            width: aw,
            height: ah,
            radius,
            offsetY: -(sideOffset + ah),
            anchor: morphAnchor,
          }
        })()
    const userStyle = resolveStyle(style, { opening, open: popup.open })

    return (
      <DismissableLayer
        onEscapeKeyDown={(event) => {
          onEscapeKeyDown?.(event)
          if (!event.defaultPrevented) {
            popup.setOpen(false)
          }
        }}
      >
        <anchored
          side={side}
          align={align}
          gap={sideOffset}
          offset={offset}
          fit="snap"
          snapMargin={collisionPadding}
          deferred
          priority={priority}
          occlude
          style={{ backgroundColor: "transparent" }}
        >
          <div
            {...rest}
            ref={(node: PublicInstance | null) => setRefs(node, forwardedRef)}
            role={role}
            tabIndex={tabIndex}
            autoFocus
            onLayout={(event: EventPayload) => {
              if (
                typeof event.x === "number" &&
                typeof event.y === "number" &&
                typeof event.width === "number" &&
                typeof event.height === "number"
              ) {
                popup.surfaceBounds.current = {
                  x: event.x,
                  y: event.y,
                  width: event.width,
                  height: event.height,
                }
              }
              onLayout?.(event)
            }}
            onMouseDown={(event: EventPayload) => {
              popup.pressedInside.current = true
              queueMicrotask(() => {
                popup.pressedInside.current = false
              })
              onMouseDown?.(event)
            }}
            onMouseDownOutside={(event: EventPayload) => {
              if (popup.isEventInChildPopup(event)) return
              onMouseDownOutside?.(event)
              if ((event as { defaultPrevented?: boolean }).defaultPrevented) return
              popup.dismissedByOutsidePress.current = true
              queueMicrotask(() => {
                popup.dismissedByOutsidePress.current = false
              })
              popup.setOpen(false, false)
            }}
            onKeyDown={(event: KeyEvent) => {
              onKeyDown?.(event)
              if (event.key === "tab") {
                event.preventDefault()
              }
            }}
            style={{
              backgroundColor: "transparent",
              keyboardFocusDim: false,
              ...userStyle,
            }}
          >
            <GlassLayer
              defaults={GLASS_OPTICS_PRESETS.popup}
              variant={material}
              material={material}
              bendMode="radial"
              tintAlpha={tint}
              blur={blur}
              optics={optics}
              cohesion={popupCohesion}
              cohesionGroup={popup.cohesionGroup}
              cohesionMode={opening === "morph" ? undefined : "transient"}
              tempo={popup.tempo}
              morphFrom={morphFrom}
              style={{
                display: "flex",
                flexDirection: "column",
                padding: 8,
                borderRadius: GLASS_RADII.popup,
                minWidth:
                  popup.matchWidth && popup.anchorWidth !== undefined
                    ? popup.anchorWidth
                    : 160,
                color: surface.textColor,
                ...surfaceStyle,
              }}
            >
              <motion.div
                initial={reducedMotion ? false : { opacity: 0, top: side === "top" ? -4 : 4 }}
                animate={{ opacity: 1, top: 0 }}
                transition={{
                  duration: reducedMotion ? 0 : glassDurationMs(160, 100, popup.tempo) / 1000,
                  ease: [0.22, 1, 0.36, 1],
                }}
                style={{
                  position: "relative",
                  display: "flex",
                  flexDirection: "column",
                  width: "100%",
                  gap: surfaceStyle?.gap ?? 0,
                }}
              >
                {children}
              </motion.div>
            </GlassLayer>
          </div>
        </anchored>
      </DismissableLayer>
    )
  }
)

export interface GlassPopupTextProps {
  children?: ReactNode
  tempo?: GlassTempo
  style?: StyleDesc
}

export function GlassPopupText({
  children,
  tempo,
  style,
}: GlassPopupTextProps): ReactElement {
  const { surface, reducedMotion } = useGlassTheme()
  const resolvedTempo = useGlassTempo(tempo)
  const durationSec = reducedMotion ? 0 : glassDurationMs(180, QUICK.swapMs, resolvedTempo) / 1000

  return (
    <motion.div
      initial={reducedMotion ? false : { opacity: 0.5 }}
      animate={{ opacity: 1 }}
      transition={{ duration: durationSec, ease: "easeOut" }}
      style={{ display: "flex", flexDirection: "row", alignItems: "center", ...style }}
    >
      {typeof children === "string" || typeof children === "number" ? (
        <text style={{ color: surface.textColor, fontSize: 14, ...style }}>
          {String(children)}
        </text>
      ) : (
        children
      )}
    </motion.div>
  )
}
