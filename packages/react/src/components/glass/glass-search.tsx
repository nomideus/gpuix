import {
  forwardRef,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react"
import type { ReactElement, ReactNode } from "react"
import { rankGlassSearchItems } from "@gpuix/native/glass"
import type { GlassSearchItem, GlassSearchLayer } from "@gpuix/native/glass"
import type { EventPayload } from "@gpuix/native"
import type { GlassDroplet, GlassProps, KeyEvent, PublicInstance, StyleDesc } from "../../types/host.js"
import { buttonProps } from "../button.js"
import { motion } from "../index.js"
import { GlassLayer } from "./glass-layer.js"
import { GLASS_OPTICS_PRESETS, GLASS_RADII, useGlassTempo, useGlassTheme } from "./tokens.js"
import type { GlassTempo } from "./tokens.js"

export type { GlassSearchItem, GlassSearchLayer }

export interface GlassSearchProps {
  layers: readonly GlassSearchLayer<ReactNode>[]
  label?: string
  placeholder?: string
  onAction?: (item: GlassSearchItem, layer: GlassSearchLayer<ReactNode>) => unknown
  onQueryChange?: (query: string) => void
  defaultLayer?: string | null
  onLayerChange?: (layer: string | null) => void
  layersAfter?: number
  arrive?: boolean
  empty?: ReactNode
  limit?: number
  material?: GlassProps["material"]
  tint?: number
  blur?: number
  tempo?: GlassTempo
  style?: StyleDesc
}

interface SearchHit {
  item: GlassSearchItem
  layer: GlassSearchLayer<ReactNode>
}

export const GlassSearch = forwardRef<PublicInstance, GlassSearchProps>(
  function GlassSearch(
    {
      layers,
      label = "Search",
      placeholder = "Search...",
      onAction,
      onQueryChange,
      defaultLayer = null,
      onLayerChange,
      layersAfter = 2000,
      empty = "No results",
      limit = 50,
      material = "clear",
      tint = 0.74,
      blur = 3.5,
      tempo: tempoProp,
      style,
    },
    ref
  ): ReactElement {
    const { surface, appearance, reducedMotion } = useGlassTheme()
    useGlassTempo(tempoProp)
    const cohesionGroup = `search-${useId()}`
    const [query, setQuery] = useState("")
    const [activeLayerValue, setActiveLayerValue] = useState<string | null>(defaultLayer)
    const [focused, setFocused] = useState(false)
    const [hovered, setHovered] = useState(false)
    const [showLayers, setShowLayers] = useState(defaultLayer !== null)
    const [highlightedIndex, setHighlightedIndex] = useState(0)
    const [pendingItemValue, setPendingItemValue] = useState<string | null>(null)
    const [asyncResults, setAsyncResults] = useState<Record<string, GlassSearchItem[]>>({})
    const abortRef = useRef<AbortController | null>(null)
    const [anchorWidth, setAnchorWidth] = useState(320)
    const [pillWidths, setPillWidths] = useState<Record<string, number>>({})

    const targetLayers = useMemo(() => {
      if (activeLayerValue === null) return layers
      return layers.filter((layer) => layer.value === activeLayerValue)
    }, [activeLayerValue, layers])

    // Budding layer pills appear after idle focus/hover when query is empty.
    useEffect(() => {
      if (activeLayerValue !== null) {
        setShowLayers(true)
        return
      }
      if (!(focused || hovered) || query.trim().length > 0 || layers.length <= 1) {
        setShowLayers(false)
        return
      }
      if (layersAfter <= 0) {
        setShowLayers(true)
        return
      }
      const timer = setTimeout(() => setShowLayers(true), layersAfter)
      return () => clearTimeout(timer)
    }, [activeLayerValue, focused, hovered, layers.length, layersAfter, query])

    // Async layer queries with AbortController cancellation.
    useEffect(() => {
      abortRef.current?.abort()
      const q = query.trim()
      if (!q) {
        setAsyncResults({})
        return
      }
      const asyncLayers = targetLayers.filter((layer) => typeof layer.search === "function")
      if (asyncLayers.length === 0) {
        setAsyncResults({})
        return
      }
      const controller = new AbortController()
      abortRef.current = controller

      for (const layer of asyncLayers) {
        void layer.search!(q, controller.signal).then(
          (items) => {
            if (controller.signal.aborted) return
            setAsyncResults((prev) => ({
              ...prev,
              [layer.value]: rankGlassSearchItems(items, q, limit),
            }))
          },
          () => {}
        )
      }
      return () => controller.abort()
    }, [limit, query, targetLayers])

    const hits = useMemo<SearchHit[]>(() => {
      const q = query.trim()
      if (!q && activeLayerValue === null) return []
      const collected: SearchHit[] = []
      for (const layer of targetLayers) {
        const staticHits = layer.items
          ? rankGlassSearchItems(layer.items, q, limit)
          : []
        const dynamicHits = asyncResults[layer.value] ?? []
        const seen = new Set<string>()
        for (const item of [...staticHits, ...dynamicHits]) {
          if (seen.has(item.value)) continue
          seen.add(item.value)
          collected.push({ item, layer })
          if (collected.length >= limit) return collected
        }
      }
      return collected
    }, [activeLayerValue, asyncResults, limit, query, targetLayers])

    const activeLayer = useMemo(
      () => layers.find((l) => l.value === activeLayerValue) ?? null,
      [activeLayerValue, layers]
    )

    const selectLayer = useCallback(
      (value: string | null) => {
        setActiveLayerValue(value)
        onLayerChange?.(value)
        setHighlightedIndex(0)
      },
      [onLayerChange]
    )

    const handleQueryInput = useCallback(
      (event: EventPayload) => {
        const next = typeof event.value === "string" ? event.value : ""
        setQuery(next)
        setHighlightedIndex(0)
        onQueryChange?.(next)
      },
      [onQueryChange]
    )

    const triggerHit = useCallback(
      (hit: SearchHit) => {
        if (hit.item.disabled || !onAction) return
        const result = onAction(hit.item, hit.layer)
        if (result && typeof (result as Promise<unknown>).then === "function") {
          setPendingItemValue(hit.item.value)
          void (result as Promise<unknown>).then(
            () => setPendingItemValue(null),
            () => setPendingItemValue(null)
          )
        }
      },
      [onAction]
    )

    const effectiveShowLayers =
      query.trim().length === 0 &&
      (activeLayerValue !== null ||
        ((focused || hovered) &&
          layers.length > 1 &&
          (layersAfter <= 0 || showLayers)))
    const showPopup = query.trim().length > 0 || (focused && hits.length > 0)
    const hoverBg =
      appearance === "dark" ? "rgba(255, 255, 255, 0.14)" : "rgba(15, 23, 42, 0.08)"

    const searchDroplets = useMemo<GlassDroplet[]>(() => {
      const list: GlassDroplet[] = []
      if (query.length > 0) {
        list.push({
          x: anchorWidth * 0.5 + 6 + 16,
          y: 0,
          radius: 16,
          cornerRadius: 16,
          softness: 20,
        })
      }
      if (effectiveShowLayers && layers.length > 0) {
        const maxPills = Math.min(layers.length, 4 - list.length)
        let cursorX = 0
        for (let i = 0; i < maxPills; i += 1) {
          const layer = layers[i]!
          const w = pillWidths[layer.value] ?? Math.max(64, layer.label.length * 8 + 26)
          list.push({
            x: cursorX + w * 0.5 - anchorWidth * 0.5,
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
    }, [anchorWidth, effectiveShowLayers, layers, pillWidths, query.length])

    return (
      <div
        style={{
          position: "relative",
          display: "flex",
          flexDirection: "column",
          gap: 8,
          width: 320,
          ...style,
        }}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
      >
        <div
          style={{
            display: "flex",
            flexDirection: "row",
            alignItems: "center",
            width: "100%",
            minWidth: 0,
            gap: 6,
          }}
        >
          <GlassLayer
            defaults={GLASS_OPTICS_PRESETS.input}
            variant={material}
            material={material}
            tintAlpha={tint}
            blur={blur}
            cohesion={48}
            cohesionGroup={cohesionGroup}
            droplets={searchDroplets}
            animateBounds
            onLayout={(e) => {
              if (typeof e.width === "number") setAnchorWidth(e.width)
            }}
            style={{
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
            }}
          >
            <text style={{ color: surface.mutedTextColor, fontSize: 15, flexShrink: 0 }}>⌕</text>
            {activeLayer ? (
              <div
                aria-label={`Remove ${activeLayer.label} filter`}
                {...buttonProps({ onClick: () => selectLayer(null), tabIndex: 0 })}
                style={{
                  display: "flex",
                  flexDirection: "row",
                  alignItems: "center",
                  flexShrink: 0,
                  gap: 5,
                  paddingLeft: 10,
                  paddingRight: 8,
                  height: 26,
                  borderRadius: GLASS_RADII.pill,
                  backgroundColor: hoverBg,
                  cursor: "pointer",
                }}
              >
                <text
                  style={{
                    color: surface.textColor,
                    fontSize: 12,
                    fontWeight: "600",
                    whiteSpace: "nowrap",
                    flexShrink: 0,
                  }}
                >
                  {activeLayer.label}
                </text>
                <text
                  style={{
                    color: surface.mutedTextColor,
                    fontSize: 10,
                    fontWeight: "700",
                    whiteSpace: "nowrap",
                    flexShrink: 0,
                  }}
                >
                  ✕
                </text>
              </div>
            ) : null}
            <input
              ref={ref}
              role="combobox"
              aria-expanded={showPopup}
              aria-label={label}
              value={query}
              placeholder={placeholder}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              onChange={handleQueryInput}
              onKeyDown={(event: KeyEvent) => {
                if (event.key === "down" || event.key === "ArrowDown") {
                  event.preventDefault()
                  if (hits.length > 0) {
                    setHighlightedIndex((i) => (i + 1) % hits.length)
                  }
                } else if (event.key === "up" || event.key === "ArrowUp") {
                  event.preventDefault()
                  if (hits.length > 0) {
                    setHighlightedIndex((i) => (i - 1 + hits.length) % hits.length)
                  }
                } else if (event.key === "enter" && !event.isHeld) {
                  const chosen = hits[highlightedIndex]
                  if (chosen) {
                    event.preventDefault()
                    triggerHit(chosen)
                  }
                } else if (event.key === "escape") {
                  setQuery("")
                  onQueryChange?.("")
                }
              }}
              style={{
                flexGrow: 1,
                flexShrink: 1,
                flexBasis: 0,
                minWidth: 0,
                height: 36,
                backgroundColor: "transparent",
                color: surface.textColor,
                fontSize: 14,
              }}
            />
          </GlassLayer>

          {query.length > 0 ? (
            <motion.div
              initial={reducedMotion ? false : { opacity: 0, left: -24 }}
              animate={{ opacity: 1, left: 0 }}
              transition={{ duration: reducedMotion ? 0 : 0.28, ease: [0.22, 1.14, 0.36, 1] }}
              aria-label="Clear search"
              {...buttonProps({
                tabIndex: 0,
                onClick: () => {
                  setQuery("")
                  onQueryChange?.("")
                },
              })}
              style={{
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
              }}
            >
              <text style={{ color: surface.mutedTextColor, fontSize: 12, fontWeight: "700" }}>
                ✕
              </text>
            </motion.div>
          ) : null}
        </div>

        {effectiveShowLayers && layers.length > 0 ? (
          <div
            style={{
              display: "flex",
              flexDirection: "row",
              flexWrap: "wrap",
              gap: 6,
            }}
          >
            {layers.map((layer) => {
              const selected = activeLayerValue === layer.value
              return (
                <motion.div
                  key={layer.value}
                  initial={reducedMotion ? false : { opacity: 0, top: -32 }}
                  animate={{ opacity: 1, top: 0 }}
                  transition={{ duration: reducedMotion ? 0 : 0.3, ease: [0.22, 1.12, 0.36, 1] }}
                  onLayout={(e: EventPayload) => {
                    if (typeof e.width === "number") {
                      const w = e.width
                      setPillWidths((prev) => (prev[layer.value] === w ? prev : { ...prev, [layer.value]: w }))
                    }
                  }}
                  {...buttonProps({
                    tabIndex: 0,
                    onClick: () => selectLayer(selected ? null : layer.value),
                  })}
                  style={{
                    position: "relative",
                    display: "flex",
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 6,
                    height: 30,
                    paddingLeft: 12,
                    paddingRight: 12,
                    borderRadius: GLASS_RADII.pill,
                    backgroundColor: selected ? hoverBg : "transparent",
                    cursor: "pointer",
                  }}
                >
                  {layer.icon}
                  <text style={{ color: surface.textColor, fontSize: 12, fontWeight: "600" }}>
                    {layer.label}
                  </text>
                </motion.div>
              )
            })}
          </div>
        ) : null}

        {showPopup ? (
          <anchored
            side="bottom"
            align="start"
            gap={8}
            fit="snap"
            snapMargin={8}
            deferred
            priority={1}
            occlude
            style={{ backgroundColor: "transparent" }}
          >
            <GlassLayer
              defaults={GLASS_OPTICS_PRESETS.popup}
              role="listbox"
              aria-label={label}
              variant="clear"
              material="clear"
              bendMode="radial"
              tintAlpha={material === "clear" ? Math.min(tint, 0.52) : tint}
              cohesion={48}
              cohesionGroup={cohesionGroup}
              cohesionMode="transient"
              morphFrom={
                reducedMotion
                  ? undefined
                  : {
                      mode: "stretch",
                      width: anchorWidth,
                      height: 40,
                      offsetY: -(8 + 40),
                      radius: 20,
                      anchor: "top-start",
                    }
              }
              style={{
                display: "flex",
                flexDirection: "column",
                gap: 4,
                padding: 8,
                width: anchorWidth,
                maxHeight: 280,
                overflowY: "scroll",
                borderRadius: GLASS_RADII.popup,
              }}
            >
              {hits.length === 0 ? (
                <div style={{ padding: 12 }}>
                  {typeof empty === "string" ? (
                    <text style={{ color: surface.mutedTextColor, fontSize: 13 }}>{empty}</text>
                  ) : (
                    empty
                  )}
                </div>
              ) : (
                hits.map((hit, idx) => {
                  const active = idx === highlightedIndex
                  const pending = pendingItemValue === hit.item.value
                  return (
                    <div
                      key={`${hit.layer.value}-${hit.item.value}`}
                      role="option"
                      aria-selected={active}
                      aria-disabled={hit.item.disabled || undefined}
                      onMouseEnter={() => setHighlightedIndex(idx)}
                      onClick={() => triggerHit(hit)}
                      style={{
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
                        backgroundColor: active ? hoverBg : "transparent",
                        opacity: hit.item.disabled ? 0.45 : 1,
                        cursor: hit.item.disabled ? "default" : "pointer",
                      }}
                    >
                      <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                        <text style={{ color: surface.textColor, fontSize: 13, fontWeight: "600" }}>
                          {hit.item.label}
                        </text>
                        {hit.item.description ? (
                          <text style={{ color: surface.mutedTextColor, fontSize: 11 }}>
                            {hit.item.description}
                          </text>
                        ) : null}
                      </div>
                      <text style={{ color: surface.mutedTextColor, fontSize: 11 }}>
                        {pending ? "◌" : hit.layer.label}
                      </text>
                    </div>
                  )
                })
              )}
            </GlassLayer>
          </anchored>
        ) : null}
      </div>
    )
  }
)
