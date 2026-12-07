import {
  createContext,
  forwardRef,
  useCallback,
  useContext,
  useId,
  useMemo,
  useRef,
  useState,
} from "react"
import type { ReactElement, ReactNode } from "react"
import { glassDurationMs } from "@gpuix/native/glass"
import type { EventPayload } from "@gpuix/native"
import type { GlassProps, KeyEvent, Props, PublicInstance, StyleDesc } from "../../types/host.js"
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
import { GLASS_OPTICS_PRESETS, GLASS_RADII, useGlassTempo, useGlassTheme } from "./tokens.js"
import type { GlassTempo } from "./tokens.js"

export type GlassPopupOpening = "stretch" | "morph" | "grow"
export type GlassPopupOver = "center" | "edge"
export type GlassPopupFrom = "top" | "bottom"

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
  readonly triggerPressedWhileOpen: React.MutableRefObject<boolean>
  readonly dismissedByOutsidePress: React.MutableRefObject<boolean>
  setOpen: (open: boolean, restoreFocus?: boolean) => void
  setAnchorSize: (width: number, height: number) => void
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
  const triggerPressedWhileOpen = useRef(false)
  const dismissedByOutsidePress = useRef(false)

  const setOpen = useCallback(
    (nextOpen: boolean, restoreFocus = true) => {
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
      triggerPressedWhileOpen,
      dismissedByOutsidePress,
      setOpen,
      setAnchorSize,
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
      over: overProp,
      tint,
      blur,
      material = "clear",
      optics,
      surfaceStyle,
      style,
      onEscapeKeyDown,
      onMouseDownOutside,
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
    const { surface } = useGlassTheme()

    if (!popup || !popup.open) return null

    const opening = popup.opening
    const over = overProp ?? popup.over
    const side: FloatingSide =
      sideProp ?? (over === "edge" ? "bottom" : "bottom")
    const align: FloatingAlign = alignProp ?? (over === "center" ? "center" : "start")
    const defaultOffset =
      opening === "morph"
        ? over === "center" && popup.anchorHeight
          ? -Math.round(popup.anchorHeight)
          : 4
        : opening === "stretch"
          ? 8
          : 6
    const sideOffset = sideOffsetProp ?? defaultOffset
    const offset =
      side === "top" || side === "bottom"
        ? { x: alignOffset, y: 0 }
        : { x: 0, y: alignOffset }
    const stretchCohesion = opening === "stretch" ? 12 : 0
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
          priority={1}
          occlude
          style={{ backgroundColor: "transparent" }}
        >
          <div
            {...rest}
            ref={(node: PublicInstance | null) => setRefs(node, forwardedRef)}
            role={role}
            tabIndex={tabIndex}
            autoFocus
            onMouseDownOutside={(event: EventPayload) => {
              onMouseDownOutside?.(event)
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
              cohesion={stretchCohesion}
              cohesionGroup={stretchCohesion > 0 ? popup.cohesionGroup : undefined}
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
              {children}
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
  const durationSec = reducedMotion ? 0 : glassDurationMs(360, 250, resolvedTempo) / 1000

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
