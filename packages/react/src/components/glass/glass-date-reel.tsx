import { useEffect, useMemo, useRef, useState } from "react"
import type { ReactElement } from "react"
import {
  DATE_REEL,
  composeDateReelValue,
  createDateReelController,
  parseDateReelValue,
} from "@gpuix/native/glass"
import type {
  DateReelColumnSnapshot,
  DateReelColumnType,
  GlassDateReelMode,
} from "@gpuix/native/glass"
import type { EventPayload } from "@gpuix/native"
import type { KeyEvent, StyleDesc } from "../../types/host.js"
import type { GlassMaterial } from "@gpuix/native/host"
import { GlassLayer } from "./glass-layer.js"
import { GLASS_OPTICS_PRESETS, useGlassTheme } from "./tokens.js"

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

const COLUMN_MIN_WIDTH: Record<DateReelColumnType, number> = {
  month: 62,
  day: 44,
  year: 68,
  hour: 44,
  minute: 44,
  second: 44,
  dayPeriod: 54,
}

const COLUMN_ARIA_LABEL: Record<DateReelColumnType, string> = {
  month: "Month",
  day: "Day",
  year: "Year",
  hour: "Hour",
  minute: "Minute",
  second: "Second",
  dayPeriod: "AM/PM",
}

export function GlassDateReel({
  mode = "datetime",
  value,
  defaultValue,
  onValueChange,
  min,
  max,
  hourCycle,
  locale = "en-US",
  minuteStep = 1,
  disabled = false,
  readOnly = false,
  material = "tinted",
  style,
  "aria-label": ariaLabel = "Date and time",
}: GlassDateReelProps): ReactElement {
  const { surface, appearance, reducedMotion } = useGlassTheme()
  const isControlled = value !== undefined
  const [internalValue, setInternalValue] = useState<string>(
    () =>
      defaultValue ??
      composeDateReelValue(parseDateReelValue(undefined, mode, minuteStep), mode)
  )
  const resolvedValue = isControlled ? value! : internalValue

  const thisYear = new Date().getFullYear()
  const years = useMemo<[number, number]>(() => {
    const minY = min ? Number(min.slice(0, 4)) || thisYear - 25 : thisYear - 25
    const maxY = max ? Number(max.slice(0, 4)) || thisYear + 15 : thisYear + 15
    return [minY, Math.max(minY, maxY)]
  }, [max, min, thisYear])

  const onValueChangeRef = useRef(onValueChange)
  onValueChangeRef.current = onValueChange
  const isControlledRef = useRef(isControlled)
  isControlledRef.current = isControlled

  const controllerRef = useRef<ReturnType<typeof createDateReelController> | null>(null)
  if (!controllerRef.current) {
    controllerRef.current = createDateReelController({
      mode,
      value: resolvedValue,
      locale,
      minuteStep,
      years,
      hourCycle,
      reducedMotion,
      onCommit: (nextIso) => {
        if (!isControlledRef.current) {
          setInternalValue(nextIso)
        }
        onValueChangeRef.current?.(nextIso)
      },
      onFrame: (nextSnaps) => {
        setSnapshots(nextSnaps)
      },
    })
  }
  const controller = controllerRef.current

  const [snapshots, setSnapshots] = useState<DateReelColumnSnapshot[]>(() =>
    controller.getSnapshots()
  )
  const [focusedCol, setFocusedCol] = useState<DateReelColumnType | null>(null)
  const colCenterYRef = useRef<Record<string, number>>({})
  const draggingColRef = useRef<DateReelColumnType | null>(null)

  useEffect(() => {
    controller.sync({
      mode,
      value: resolvedValue,
      locale,
      minuteStep,
      years,
      hourCycle,
      reducedMotion,
    })
  }, [controller, hourCycle, locale, minuteStep, mode, reducedMotion, resolvedValue, years])

  useEffect(() => () => controller.dispose(), [controller])

  const height = Math.round(2 * DATE_REEL.radius * DATE_REEL.row)
  const bandTop = Math.round(height * 0.5 - DATE_REEL.row * 0.5)
  const bandFill =
    appearance === "dark" ? "rgba(255, 255, 255, 0.12)" : "rgba(15, 23, 42, 0.06)"
  const drumColor =
    appearance === "dark" ? "rgba(226, 232, 240, 0.62)" : "rgba(51, 65, 85, 0.72)"

  const handleColLayout = (type: DateReelColumnType) => (event: EventPayload) => {
    if (typeof event.y === "number" && typeof event.height === "number") {
      colCenterYRef.current[type] = event.y + event.height * 0.5
    }
  }

  const handleMouseDown = (type: DateReelColumnType) => (event: EventPayload) => {
    if (disabled || readOnly || event.button !== 0 || typeof event.y !== "number") return
    draggingColRef.current = type
    controller.startDrag(type, event.y)
  }

  const handleMouseMove = (type: DateReelColumnType) => (event: EventPayload) => {
    if (draggingColRef.current !== type || typeof event.y !== "number") return
    controller.moveDrag(type, event.y)
  }

  const handleMouseUp = (type: DateReelColumnType) => (event: EventPayload) => {
    if (draggingColRef.current !== type) return
    draggingColRef.current = null
    const y = typeof event.y === "number" ? event.y : 0
    controller.endDrag(type, y, colCenterYRef.current[type])
  }

  const handleMouseLeave = (type: DateReelColumnType) => (event: EventPayload) => {
    if (draggingColRef.current !== type) return
    draggingColRef.current = null
    const y = typeof event.y === "number" ? event.y : 0
    controller.endDrag(type, y, colCenterYRef.current[type])
  }

  const handleScroll = (type: DateReelColumnType) => (event: EventPayload) => {
    if (disabled || readOnly || typeof event.deltaY !== "number" || event.deltaY === 0) return
    controller.wheel(type, event.deltaY)
    ;(event as { preventDefault?: () => void }).preventDefault?.()
  }

  const handleKeyDown = (type: DateReelColumnType) => (event: KeyEvent) => {
    if (disabled || readOnly) return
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
    if (handled) {
      event.preventDefault()
    }
  }

  return (
    <GlassLayer
      defaults={GLASS_OPTICS_PRESETS.card}
      variant={material}
      material={material}
      bendMode="radial"
      tintAlpha={material === "tinted" ? surface.tintedAlpha : 0.06}
      role="group"
      aria-label={ariaLabel}
      style={{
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
        opacity: disabled ? 0.5 : 1,
        ...style,
      }}
    >
      {/* Central translucent lens band behind all active reel entries */}
      <div
        aria-hidden
        style={{
          position: "absolute",
          left: 8,
          right: 8,
          top: bandTop + 4,
          height: DATE_REEL.row,
          borderRadius: 12,
          backgroundColor: bandFill,
          pointerEvents: "none",
        }}
      />

      {snapshots.map((col) => {
        const minW = COLUMN_MIN_WIDTH[col.type] ?? 48
        const isFocused = focusedCol === col.type
        return (
          <div
            key={col.type}
            data-reel={col.type}
            role="spinbutton"
            tabIndex={disabled ? -1 : 0}
            aria-label={COLUMN_ARIA_LABEL[col.type]}
            aria-valuenow={col.spec.value}
            aria-valuetext={col.spec.label(col.spec.value)}
            aria-disabled={disabled || undefined}
            onLayout={handleColLayout(col.type)}
            onMouseDown={handleMouseDown(col.type)}
            onMouseMove={handleMouseMove(col.type)}
            onMouseUp={handleMouseUp(col.type)}
            onMouseLeave={handleMouseLeave(col.type)}
            onScroll={handleScroll(col.type)}
            onFocus={() => setFocusedCol(col.type)}
            onBlur={() => setFocusedCol((prev) => (prev === col.type ? null : prev))}
            onKeyDown={handleKeyDown(col.type)}
            style={{
              position: "relative",
              height,
              minWidth: minW,
              paddingLeft: 6,
              paddingRight: 6,
              overflow: "hidden",
              cursor: disabled ? "default" : col.dragging ? "grabbing" : "grab",
              userSelect: "none",
              borderRadius: 12,
              borderWidth: isFocused ? 1 : 0,
              borderColor: isFocused ? "#3291FF" : "transparent",
            }}
          >
            {/* Outer curved cylinder drum rows (faded with angle) */}
            {col.rows.map((row) =>
              row.visible ? (
                <div
                  key={`d-${row.slot}`}
                  style={{
                    position: "absolute",
                    left: 0,
                    right: 0,
                    top: bandTop + row.offsetY,
                    height: DATE_REEL.row,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    opacity: row.opacity,
                    pointerEvents: "none",
                  }}
                >
                  <text
                    style={{
                      fontSize: Math.max(10.5, 16 * row.scaleX),
                      fontWeight: "500",
                      color: drumColor,
                    }}
                  >
                    {row.text}
                  </text>
                </div>
              ) : null
            )}

            {/* Central crisp optical lens window clipped to DATE_REEL.row */}
            <div
              aria-hidden
              style={{
                position: "absolute",
                left: 0,
                right: 0,
                top: bandTop,
                height: DATE_REEL.row,
                overflow: "hidden",
                pointerEvents: "none",
              }}
            >
              {col.rows.map((row) =>
                row.visible && Math.abs(row.offsetY) < DATE_REEL.row * 1.15 ? (
                  <div
                    key={`l-${row.slot}`}
                    style={{
                      position: "absolute",
                      left: 0,
                      right: 0,
                      top: row.offsetY,
                      height: DATE_REEL.row,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      opacity: row.lensOpacity,
                      pointerEvents: "none",
                    }}
                  >
                    <text
                      style={{
                        fontSize: 17,
                        fontWeight: "700",
                        color: surface.textColor,
                      }}
                    >
                      {row.text}
                    </text>
                  </div>
                ) : null
              )}
            </div>
          </div>
        )
      })}
    </GlassLayer>
  )
}
