/**
 * Framework-neutral Liquid Glass tokens and prop resolution, shared by the
 * `@gpuix/react` and `@gpuix/solid` glass components.
 */

import type { GlassProps } from "./host.js"

export type GlassAppearance = "light" | "dark"

export const GLASS_RADII = {
  pill: 9999,
  card: 24,
  dialog: 28,
  control: 16,
  tabList: 9999,
  tab: 9999,
  thumb: 9999,
  badge: 9999,
  checkbox: 7,
  input: 9999,
  popup: 22,
  popover: 26,
  menu: 20,
  toast: 22,
  accordionPill: 28,
  accordionTile: 18,
  slideTrack: 9999,
} as const

export interface GlassSurfaceTokens {
  surfaceColor: string
  tintColor: string
  clearTintColor: string
  /** `tintAlpha` of the tinted material. Lower on dark, where the dark tint would hide the backdrop. */
  tintedAlpha: number
  /** `tintAlpha` of a tinted `GlassButton`. */
  tintedButtonAlpha: number
  borderColor: string
  outlineColor: string
  textColor: string
  mutedTextColor: string
  trackColor: string
  backdropScrim: string
}

export const GLASS_SURFACES: Record<GlassAppearance, GlassSurfaceTokens> = {
  light: {
    surfaceColor: "#f7f9fc",
    tintColor: "#eef2f8",
    clearTintColor: "#ffffff",
    tintedAlpha: 0.24,
    tintedButtonAlpha: 0.34,
    borderColor: "rgba(255, 255, 255, 0.28)",
    outlineColor: "rgba(15, 23, 42, 0.06)",
    textColor: "#0f172a",
    mutedTextColor: "#475569",
    trackColor: "rgba(15, 23, 42, 0.14)",
    backdropScrim: "rgba(15, 23, 42, 0.22)",
  },
  dark: {
    surfaceColor: "#0f172a",
    tintColor: "#0f172a",
    clearTintColor: "#f8fafc",
    tintedAlpha: 0.12,
    tintedButtonAlpha: 0.2,
    borderColor: "rgba(255, 255, 255, 0.20)",
    outlineColor: "rgba(255, 255, 255, 0.08)",
    textColor: "#f8fafc",
    mutedTextColor: "#94a3b8",
    trackColor: "rgba(255, 255, 255, 0.18)",
    backdropScrim: "rgba(2, 6, 23, 0.42)",
  },
}

export type GlassPresetName =
  | "clear"
  | "tinted"
  | "button"
  | "card"
  | "lens"
  | "dialog"
  | "knob"
  | "thumb"
  | "badge"
  | "checkbox"
  | "input"
  | "group"
  | "popup"
  | "toast"
  | "accordion"
  | "slideTrack"
  | "sweep"

export const GLASS_OPTICS_PRESETS: Record<GlassPresetName, Partial<GlassProps>> = {
  clear: {
    material: "clear",
    bendMode: "edge",
    refract: 42,
    magnify: 0.05,
    dispersion: 0.22,
    frost: 0,
    blur: 0,
    tintAlpha: 0.06,
    saturation: 1.26,
    rim: 0.95,
    innerShading: 0,
    caustic: 1,
    mirror: 0,
    shadowOpacity: 0.14,
  },
  tinted: {
    material: "tinted",
    bendMode: "edge",
    frost: 0.24,
    edgeClear: 0.62,
    saturation: 1.26,
    // No tintAlpha: it comes from the surface's `tintedAlpha`, per appearance.
    rim: 0.85,
    innerShading: 0,
    mirror: 0,
    shadowOpacity: 0.1,
  },
  // No material, frost or blur: those come from the button variant's preset, so
  // a tinted button keeps the tinted frost.
  button: {
    bendMode: "edge",
    refract: 42,
    magnify: 0.04,
    dispersion: 0.2,
    tintAlpha: 0.04,
    saturation: 1.26,
    rim: 0.92,
    innerShading: 0,
    mirror: 0,
    shadowOpacity: 0.14,
    shadowSoftness: 30,
    shadowOffset: 18,
    interactive: true,
    pressScale: 0.08,
    pressGlow: 0.24,
    cursorLight: true,
    pull: 8,
  },
  card: {
    material: "clear",
    bendMode: "radial",
    refract: 32,
    radial: 0.038,
    bevel: 24,
    blur: 4,
    blurMix: 1,
    frost: 0.03,
    tintAlpha: 0.12,
    dispersion: 0.06,
    saturation: 1.32,
    rim: 0.9,
    innerShading: 0,
    mirror: 0,
    shadowOpacity: 0.14,
    shadowSoftness: 38,
    shadowOffset: 24,
  },
  lens: {
    material: "clear",
    bendMode: "bezel",
    bezelDepth: 9,
    bezelBend: 10,
    bezelZoom: 1.04,
    bezelShine: 0.36,
    dispersion: 0.06,
    blur: 0,
    tintAlpha: 0.03,
    pressScale: 0.14,
    shadowOpacity: 0.08,
    shadowSoftness: 20,
    shadowOffset: 10,
  },
  dialog: {
    material: "clear",
    bendMode: "radial",
    refract: 30,
    radial: 0.036,
    bevel: 24,
    blur: 12,
    blurMix: 1,
    frost: 0.12,
    tintAlpha: 0.16,
    dispersion: 0.09,
    saturation: 1.22,
    rim: 1.05,
    innerShading: 0,
    mirror: 0,
    shadowOpacity: 0.22,
    shadowSoftness: 44,
    shadowOffset: 28,
  },
  knob: {
    material: "clear",
    bendMode: "bezel",
    bezelDepth: 9,
    bezelBend: 14,
    bezelZoom: 1.16,
    bezelShine: 0.55,
    dispersion: 0.18,
    frost: 0.02,
    tintAlpha: 0.06,
    restFrost: 0.92,
    rim: 0.72,
    mirror: 0,
    shadowOpacity: 0.14,
    shadowSoftness: 20,
    shadowOffset: 10,
    interactive: true,
    pressScale: 0.48,
    travelScale: { x: 0.48, y: 0.48 },
    pressGlow: 0.22,
  },
  thumb: {
    material: "clear",
    bendMode: "bezel",
    bezelDepth: 10,
    bezelBend: 15,
    bezelZoom: 1.18,
    bezelShine: 0.6,
    dispersion: 0.2,
    frost: 0.02,
    tintAlpha: 0.06,
    restFrost: 0.92,
    rim: 0.72,
    mirror: 0,
    shadowOpacity: 0.15,
    shadowSoftness: 22,
    shadowOffset: 10,
    interactive: true,
    pressScale: 0.58,
    travelScale: { x: 0.58, y: 0.58 },
    pressGlow: 0.25,
  },
  badge: {
    material: "clear",
    bendMode: "edge",
    refract: 36,
    dispersion: 0.18,
    blur: 3,
    frost: 0.03,
    tintAlpha: 0.1,
    saturation: 1.2,
    rim: 0.9,
    mirror: 0,
    shadowOpacity: 0.12,
    shadowSoftness: 18,
    shadowOffset: 8,
  },
  checkbox: {
    material: "clear",
    bendMode: "bezel",
    bezelDepth: 6,
    bezelBend: 8,
    bezelZoom: 1.06,
    bezelShine: 0.36,
    frost: 0.18,
    tintAlpha: 0.22,
    shadowOpacity: 0.12,
    shadowSoftness: 14,
    shadowOffset: 6,
    interactive: true,
    pressScale: 0.1,
    pressGlow: 0.24,
  },
  input: {
    material: "clear",
    bendMode: "edge",
    refract: 34,
    dispersion: 0.15,
    blur: 4,
    frost: 0.04,
    tintAlpha: 0.14,
    saturation: 1.16,
    rim: 1.05,
    mirror: 0,
    shadowOpacity: 0.12,
    shadowSoftness: 22,
    shadowOffset: 10,
    cursorLight: true,
  },
  group: {
    material: "tinted",
    bendMode: "edge",
    refract: 32,
    dispersion: 0.1,
    blur: 8,
    frost: 0.16,
    rim: 0.88,
    shadowOpacity: 0.14,
    shadowSoftness: 28,
    shadowOffset: 16,
    interactive: true,
    pressScale: 0.055,
    pull: 5,
    cursorLight: true,
  },
  popup: {
    material: "clear",
    bendMode: "radial",
    refract: 28,
    radial: 0.032,
    bevel: 22,
    blur: 10,
    blurMix: 1,
    frost: 0.12,
    tintAlpha: 0.16,
    dispersion: 0.08,
    saturation: 1.2,
    rim: 0.95,
    innerShading: 0,
    mirror: 0,
    shadowOpacity: 0.2,
    shadowSoftness: 38,
    shadowOffset: 24,
  },
  toast: {
    material: "tinted",
    bendMode: "radial",
    refract: 26,
    radial: 0.028,
    bevel: 22,
    blur: 10,
    blurMix: 1,
    frost: 0.1,
    dispersion: 0.07,
    saturation: 1.2,
    rim: 0.92,
    mirror: 0,
    shadowOpacity: 0.18,
    shadowSoftness: 34,
    shadowOffset: 20,
  },
  accordion: {
    material: "clear",
    bendMode: "radial",
    refract: 28,
    radial: 0.03,
    bevel: 22,
    blur: 14,
    blurMix: 1,
    frost: 0.1,
    tintAlpha: 0.2,
    dispersion: 0.08,
    saturation: 1.18,
    rim: 0.92,
    mirror: 0,
    shadowOpacity: 0.15,
    shadowSoftness: 34,
    shadowOffset: 18,
  },
  slideTrack: {
    material: "clear",
    bendMode: "edge",
    refract: 26,
    dispersion: 0.07,
    blur: 8,
    frost: 0.16,
    tintAlpha: 0.16,
    rim: 0.85,
    shadowOpacity: 0.12,
    shadowSoftness: 24,
    shadowOffset: 12,
  },
  sweep: {
    material: "clear",
    bendMode: "bezel",
    refract: 36,
    bevel: 24,
    bezelDepth: 56,
    bezelZoom: 1,
    blur: 0,
    blurMix: 0,
    frost: 0,
    tintAlpha: 0.1,
    dispersion: 0.42,
    saturation: 1.16,
    rim: 1.5,
    shadowOpacity: 0,
    shadowSoftness: 0,
    shadowOffset: 0,
  },
}

export type GlassLayerVariant = "clear" | "tinted" | "card" | "pill" | "lens"

function variantDefaults(variant: GlassLayerVariant): {
  preset: Partial<GlassProps>
  radius: number
} {
  switch (variant) {
    case "tinted":
      return { preset: GLASS_OPTICS_PRESETS.tinted, radius: GLASS_RADII.control }
    case "card":
      return { preset: GLASS_OPTICS_PRESETS.card, radius: GLASS_RADII.card }
    case "pill":
      return { preset: GLASS_OPTICS_PRESETS.clear, radius: GLASS_RADII.pill }
    case "lens":
      return { preset: GLASS_OPTICS_PRESETS.lens, radius: GLASS_RADII.tab }
    case "clear":
    default:
      return { preset: GLASS_OPTICS_PRESETS.clear, radius: GLASS_RADII.control }
  }
}

export interface ResolveGlassLayerOptions {
  variant?: GlassLayerVariant
  /** Component preset, below `optics`. */
  defaults?: Partial<GlassProps>
  optics?: GlassProps["optics"]
  /** Props the caller set. `undefined` values do not hide lower layers. */
  explicit: Partial<GlassProps>
  surface: GlassSurfaceTokens
}

/**
 * The `<glass>` props a `GlassLayer` sends. Lowest to highest: variant preset,
 * component `defaults`, `optics`, explicit props, then theme colors for
 * anything still unset. `radius` is the variant's default `borderRadius`.
 */
export function resolveGlassLayerProps(options: ResolveGlassLayerOptions): {
  props: GlassProps
  radius: number
} {
  const variant = options.variant ?? "clear"
  const own = Object.fromEntries(
    Object.entries(options.explicit).filter(([, value]) => value !== undefined)
  ) as Partial<GlassProps>
  const material =
    own.material ??
    options.defaults?.material ??
    variantDefaults(variant).preset.material ??
    "clear"
  // A clear variant switched to the tinted material takes the tinted preset,
  // so its tint stays translucent instead of inheriting the clear 0.06.
  const { preset, radius } = variantDefaults(
    variant === "clear" && material === "tinted" ? "tinted" : variant
  )
  const resolved: GlassProps = { ...preset, ...options.defaults, ...options.optics, ...own }
  const { surface } = options
  const cardTinted = variant === "card" && material === "tinted"
  if (cardTinted) {
    if (own.tintAlpha === undefined && options.optics?.tintAlpha === undefined) {
      resolved.tintAlpha = surface.tintedAlpha
    }
    if (own.frost === undefined && options.optics?.frost === undefined) {
      resolved.frost = 0.2
    }
    if (own.blur === undefined && options.optics?.blur === undefined) {
      resolved.blur = 16
    }
  }
  return {
    radius,
    props: {
      ...resolved,
      material,
      bendMode: resolved.bendMode ?? "edge",
      surfaceColor: resolved.surfaceColor ?? surface.surfaceColor,
      tintColor:
        resolved.tintColor ??
        (material === "tinted" ? surface.tintColor : surface.clearTintColor),
      tintAlpha: resolved.tintAlpha ?? (material === "tinted" ? surface.tintedAlpha : 0.06),
      borderColor: resolved.borderColor ?? surface.borderColor,
      outlineColor: resolved.outlineColor ?? surface.outlineColor,
    },
  }
}

/** Clamp to `[min, max]` and snap to `step` from `min`. */
export function clampGlassSliderValue(
  raw: number,
  min: number,
  max: number,
  step: number
): number {
  const safeMax = max <= min ? min + 1 : max
  const clamped = Math.min(safeMax, Math.max(min, raw))
  if (step <= 0 || !Number.isFinite(step)) return clamped
  const stepped = min + Math.round((clamped - min) / step) * step
  return Math.min(safeMax, Math.max(min, Number(stepped.toFixed(6))))
}

/** The value a slider key moves to, or undefined for any other key. */
export function glassSliderKeyValue(
  key: string | undefined,
  value: number,
  min: number,
  max: number,
  step: number
): number | undefined {
  switch (key) {
    case "left":
    case "ArrowLeft":
    case "down":
    case "ArrowDown":
      return value - step
    case "right":
    case "ArrowRight":
    case "up":
    case "ArrowUp":
      return value + step
    case "home":
    case "Home":
      return min
    case "end":
    case "End":
      return max
    default:
      return undefined
  }
}

export type GlassTabDirection = "prev" | "next" | "first" | "last"

export function glassTabDirection(key: string | undefined): GlassTabDirection | undefined {
  switch (key) {
    case "left":
    case "ArrowLeft":
    case "up":
    case "ArrowUp":
      return "prev"
    case "right":
    case "ArrowRight":
    case "down":
    case "ArrowDown":
      return "next"
    case "home":
    case "Home":
      return "first"
    case "end":
    case "End":
      return "last"
    default:
      return undefined
  }
}

/** The enabled tab a direction key lands on, wrapping at the ends. */
export function nextGlassTab(
  tabs: ReadonlyArray<{ value: string; disabled: boolean }>,
  current: string,
  direction: GlassTabDirection
): string | undefined {
  const enabled = tabs.filter((tab) => !tab.disabled)
  if (enabled.length === 0) return undefined
  const index = enabled.findIndex((tab) => tab.value === current)
  const target =
    direction === "first"
      ? 0
      : direction === "last"
        ? enabled.length - 1
        : direction === "next"
          ? index >= 0 ? (index + 1) % enabled.length : 0
          : index >= 0 ? (index - 1 + enabled.length) % enabled.length : enabled.length - 1
  return enabled[target]?.value
}

export function isGlassActivateKey(key: string | undefined): boolean {
  return key === "enter" || key === "Enter" || key === "space" || key === " "
}

export interface TabDragItemRect {
  value: string
  disabled?: boolean
  left: number
  top: number
  width: number
  height: number
}

export interface TabDragLensResult {
  left: number
  top: number
  width: number
  height: number
  targetValue: string
}

export const GLASS_TABS_TIMING = {
  holdMs: 100,
  dragThresholdPx: 4,
  slideSettleMs: 360,
  fadeMs: 140,
} as const

/** Computes dragged tab lens geometry (clamped to first..last center, optional overscroll rubber-band) and nearest enabled tab. */
export function computeTabDragLens(
  localX: number,
  tabs: ReadonlyArray<TabDragItemRect>,
  fallbackValue?: string,
  overscroll = 0
): TabDragLensResult | null {
  const enabled = tabs.filter((t) => !t.disabled && t.width > 0 && t.height > 0)
  if (enabled.length === 0) return null
  const first = enabled[0]!
  const last = enabled[enabled.length - 1]!
  const minCx = first.left + first.width * 0.5
  const maxCx = last.left + last.width * 0.5

  let cx = localX
  if (overscroll > 0) {
    if (cx < minCx) cx = minCx - rubberBandReel(minCx - cx, overscroll, 0.55)
    else if (cx > maxCx) cx = maxCx + rubberBandReel(cx - maxCx, overscroll, 0.55)
  } else {
    cx = Math.max(minCx, Math.min(maxCx, cx))
  }

  let nearest = enabled.find((t) => t.value === fallbackValue) ?? first
  let bestDist = Infinity
  for (const tab of enabled) {
    const tabCx = tab.left + tab.width * 0.5
    const dist = Math.abs(tabCx - cx)
    if (dist < bestDist) {
      bestDist = dist
      nearest = tab
    }
  }

  return {
    left: cx - nearest.width * 0.5,
    top: nearest.top,
    width: nearest.width,
    height: nearest.height,
    targetValue: nearest.value,
  }
}

/** Shared switch gesture: a drag commits on release (with flick velocity & edge rubber-band) and consumes its trailing click. */
export class GlassSwitchDrag {
  private origin: { x: number; left: number } | undefined
  private position: number | undefined
  private overshoot = 0
  private suppressClick = false
  private trail: Array<{ x: number; t: number }> = []

  start(x: number, left: number, now = Date.now()): void {
    this.origin = { x, left }
    this.position = undefined
    this.overshoot = 0
    this.suppressClick = false
    this.trail = [{ x, t: now }]
  }

  move(x: number, min: number, max: number, now = Date.now()): number | undefined {
    if (!this.origin) return undefined
    const delta = x - this.origin.x
    if (this.position === undefined && Math.abs(delta) < 3) return undefined
    const raw = this.origin.left + delta
    this.position = Math.max(min, Math.min(max, raw))
    const over = raw < min ? raw - min : raw > max ? raw - max : 0
    this.overshoot =
      over === 0
        ? 0
        : Math.sign(over) * 4 * (1 - 1 / (1 + (0.55 * Math.abs(over)) / 16))
    this.trail.push({ x, t: now })
    const cutoff = now - 80
    while (this.trail.length > 2 && this.trail[0]!.t < cutoff) {
      this.trail.shift()
    }
    return this.position
  }

  getOvershoot(): number {
    return this.overshoot
  }

  private flickVelocity(now = Date.now()): number {
    if (this.trail.length < 2) return 0
    const last = this.trail[this.trail.length - 1]!
    if (now - last.t > 80) return 0
    const recent = this.trail.filter((p) => now - p.t <= 80)
    const first = recent[0] ?? this.trail[this.trail.length - 2]!
    const dt = last.t - first.t
    if (dt < 8) return 0
    return (last.x - first.x) / dt
  }

  end(range?: { min: number; max: number }, now = Date.now()): number | undefined {
    let position = this.position
    if (position !== undefined && range) {
      const vx = this.flickVelocity(now)
      if (Math.abs(vx) >= 0.11) {
        position = vx > 0 ? range.max : range.min
      }
    }
    this.suppressClick ||= this.position !== undefined
    this.origin = undefined
    this.position = undefined
    this.overshoot = 0
    this.trail = []
    return position
  }

  cancel(): void {
    // Disabling even before the drag threshold cancels the pending click.
    this.suppressClick ||= this.origin !== undefined
    this.origin = undefined
    this.position = undefined
    this.overshoot = 0
    this.trail = []
  }

  takeClick(): boolean {
    const allowed = !this.suppressClick
    this.suppressClick = false
    return allowed
  }
}

// ── Global Motion Tempo ──────────────────────────────────────────────

export type GlassTempo = "default" | "quick"

export const QUICK = {
  swapMs: 250,
  popupOpenMs: 250,
  popupCloseMs: 200,
  accordionOpenMs: 300,
  accordionCloseMs: 250,
  pressMs: 140,
} as const

let currentGlassTempo: GlassTempo = "default"
const glassTempoListeners = new Set<(tempo: GlassTempo) => void>()

export function setGlassTempo(tempo: GlassTempo): void {
  if (currentGlassTempo === tempo) return
  currentGlassTempo = tempo
  for (const listener of [...glassTempoListeners]) listener(tempo)
}

export function glassTempo(): GlassTempo {
  return currentGlassTempo
}

export function onGlassTempo(listener: (tempo: GlassTempo) => void): () => void {
  glassTempoListeners.add(listener)
  return () => {
    glassTempoListeners.delete(listener)
  }
}

export function resolveGlassTempo(override?: GlassTempo): GlassTempo {
  return override ?? currentGlassTempo
}

export function glassDurationMs(
  defaultMs: number,
  quickMs: number,
  tempo?: GlassTempo
): number {
  return resolveGlassTempo(tempo) === "quick" ? quickMs : defaultMs
}

// ── Button Group Navigation ──────────────────────────────────────────

export function glassGroupDirection(
  key: string | undefined,
  orientation: "horizontal" | "vertical" = "horizontal"
): GlassTabDirection | undefined {
  if (orientation === "vertical") {
    switch (key) {
      case "up":
      case "ArrowUp":
        return "prev"
      case "down":
      case "ArrowDown":
        return "next"
      case "home":
      case "Home":
        return "first"
      case "end":
      case "End":
        return "last"
      default:
        return undefined
    }
  }
  switch (key) {
    case "left":
    case "ArrowLeft":
      return "prev"
    case "right":
    case "ArrowRight":
      return "next"
    case "home":
    case "Home":
      return "first"
    case "end":
    case "End":
      return "last"
    default:
      return undefined
  }
}

export function nextGlassGroupIndex(
  items: ReadonlyArray<{ disabled?: boolean }>,
  currentIndex: number,
  direction: GlassTabDirection,
  loop = true
): number {
  if (items.length === 0) return -1
  if (direction === "first") {
    return items.findIndex((item) => !item.disabled)
  }
  if (direction === "last") {
    for (let i = items.length - 1; i >= 0; i--) {
      if (!items[i]?.disabled) return i
    }
    return -1
  }
  const step = direction === "next" ? 1 : -1
  for (let offset = 1; offset <= items.length; offset++) {
    const raw = currentIndex + step * offset
    const idx = loop ? ((raw % items.length) + items.length) % items.length : raw
    if (idx < 0 || idx >= items.length) break
    if (!items[idx]?.disabled) return idx
  }
  return -1
}

const activatedKeyEvents = new WeakSet<object>()

/**
 * Claim keyboard activation at most once per dispatched key event so stacked
 * `asChild` handlers (e.g., ButtonGroupItem + Trigger) never invoke `onClick` twice.
 */
export function claimGlassKeyActivation(event: unknown): boolean {
  if (!event || typeof event !== "object") return true
  if (activatedKeyEvents.has(event)) return false
  activatedKeyEvents.add(event)
  return true
}

// ── Shared Menu & Submenu Navigation ─────────────────────────────────

export interface GlassMenuNavEntry {
  id: number
  isDisabled: () => boolean
  trigger: () => void
  openSub?: () => void
  closeSub?: () => void
}

export interface GlassMenuNavigation {
  register: (entry: GlassMenuNavEntry) => () => void
  move: (activeId: number | null, delta: -1 | 1) => number | null
  firstEnabled: () => number | null
  lastEnabled: () => number | null
  activate: (activeId: number | null) => boolean
  openSubmenu: (activeId: number | null) => boolean
  closeOtherSubmenus: (exceptId: number | null) => void
  entries: () => readonly GlassMenuNavEntry[]
}

export function createGlassMenuNavigation(): GlassMenuNavigation {
  const items: GlassMenuNavEntry[] = []
  // Live registrations per id. A re-registration updates the entry in place and
  // keeps its position; the entry leaves only when the last registration disposes,
  // so an older cleanup cannot remove the newer one.
  const registrations = new Map<number, number>()

  return {
    register(entry) {
      const existing = items.find((i) => i.id === entry.id)
      if (existing) {
        existing.isDisabled = entry.isDisabled
        existing.trigger = entry.trigger
        existing.openSub = entry.openSub
        existing.closeSub = entry.closeSub
      } else {
        items.push(entry)
      }
      registrations.set(entry.id, (registrations.get(entry.id) ?? 0) + 1)
      let disposed = false
      return () => {
        if (disposed) return
        disposed = true
        const left = (registrations.get(entry.id) ?? 1) - 1
        if (left > 0) {
          registrations.set(entry.id, left)
          return
        }
        registrations.delete(entry.id)
        const idx = items.findIndex((i) => i.id === entry.id)
        if (idx >= 0) items.splice(idx, 1)
      }
    },
    move(activeId, delta) {
      const enabled = items.filter((i) => !i.isDisabled())
      if (enabled.length === 0) return null
      const idx = enabled.findIndex((i) => i.id === activeId)
      const nextIdx =
        idx < 0
          ? delta > 0
            ? 0
            : enabled.length - 1
          : (idx + delta + enabled.length) % enabled.length
      return enabled[nextIdx]?.id ?? null
    },
    firstEnabled() {
      return items.find((i) => !i.isDisabled())?.id ?? null
    },
    lastEnabled() {
      for (let i = items.length - 1; i >= 0; i--) {
        if (!items[i]!.isDisabled()) return items[i]!.id
      }
      return null
    },
    activate(activeId) {
      const target = items.find((i) => i.id === activeId && !i.isDisabled())
      if (!target) return false
      target.trigger()
      return true
    },
    openSubmenu(activeId) {
      const target = items.find((i) => i.id === activeId && !i.isDisabled())
      if (!target?.openSub) return false
      target.openSub()
      return true
    },
    closeOtherSubmenus(exceptId) {
      for (const item of items) {
        if (item.id !== exceptId) {
          item.closeSub?.()
        }
      }
    },
    entries: () => items,
  }
}

// ── Accordion Logic & Controller ─────────────────────────────────────

export interface ToggleGlassAccordionOptions {
  multiple?: boolean
  collapsible?: boolean
}

export function toggleGlassAccordionValue(
  current: readonly string[],
  itemValue: string,
  options: ToggleGlassAccordionOptions = {}
): string[] {
  const { multiple = false, collapsible = true } = options
  const isOpen = current.includes(itemValue)
  if (isOpen) {
    if (!collapsible && current.length <= 1) return [...current]
    return current.filter((v) => v !== itemValue)
  }
  return multiple ? [...current, itemValue] : [itemValue]
}

export interface AccordionController {
  getValue: () => string[]
  setValue: (next: readonly string[]) => void
  open: (value: string, options?: { multiple?: boolean }) => void
  close: (value: string, options?: { collapsible?: boolean }) => void
  toggle: (value: string, options?: ToggleGlassAccordionOptions) => void
  closeAll: (options?: { collapsible?: boolean }) => void
  subscribe: (listener: (value: string[]) => void) => () => void
}

export function createAccordionController(
  initial: readonly string[] = []
): AccordionController {
  let value = [...initial]
  const listeners = new Set<(next: string[]) => void>()

  const commit = (next: string[]) => {
    value = next
    for (const listener of [...listeners]) listener([...value])
  }

  return {
    getValue: () => [...value],
    setValue: (next) => commit([...next]),
    open: (item, opts) => {
      if (value.includes(item)) return
      commit(opts?.multiple ? [...value, item] : [item])
    },
    close: (item, opts) => {
      if (!value.includes(item)) return
      if (opts?.collapsible === false && value.length <= 1) return
      commit(value.filter((v) => v !== item))
    },
    toggle: (item, opts) => {
      const next = toggleGlassAccordionValue(value, item, opts)
      if (next.length !== value.length || next.some((v, i) => v !== value[i])) {
        commit(next)
      }
    },
    closeAll: (opts) => {
      if (opts?.collapsible === false && value.length > 0) {
        commit([value[0]!])
        return
      }
      if (value.length > 0) commit([])
    },
    subscribe: (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
  }
}

// ── Slide To Confirm Drag State Machine ──────────────────────────────

export class GlassSlideDrag {
  private originX: number | undefined
  private startProgress = 0
  private progress = 0
  private overshoot = 0
  private trail: Array<{ x: number; t: number }> = []

  start(x: number, currentProgress = 0, now = Date.now()): void {
    this.originX = x
    this.startProgress = Math.max(0, Math.min(1, currentProgress))
    this.progress = this.startProgress
    this.overshoot = 0
    this.trail = [{ x, t: now }]
  }

  move(x: number, travelWidth: number, now = Date.now()): number | undefined {
    if (this.originX === undefined || travelWidth <= 1) return undefined
    const deltaPx = x - this.originX
    const raw = this.startProgress + deltaPx / travelWidth
    this.progress = Math.max(0, Math.min(1, raw))
    const overPx = raw < 0 ? raw * travelWidth : raw > 1 ? (raw - 1) * travelWidth : 0
    this.overshoot =
      overPx === 0
        ? 0
        : Math.sign(overPx) * 6 * (1 - 1 / (1 + (0.55 * Math.abs(overPx)) / 24))
    this.trail.push({ x, t: now })
    const cutoff = now - 80
    while (this.trail.length > 2 && this.trail[0]!.t < cutoff) {
      this.trail.shift()
    }
    return this.progress
  }

  getOvershoot(): number {
    return this.overshoot
  }

  end(threshold = 0.9, now = Date.now()): { progress: number; confirmed: boolean } {
    const progress = this.progress
    let flickSpeed = 0
    if (this.trail.length >= 2) {
      const last = this.trail[this.trail.length - 1]!
      if (now - last.t <= 80) {
        const recent = this.trail.filter((p) => now - p.t <= 80)
        const first = recent[0] ?? this.trail[this.trail.length - 2]!
        const dt = last.t - first.t
        if (dt >= 8) {
          flickSpeed = (last.x - first.x) / dt
        }
      }
    }
    this.originX = undefined
    this.overshoot = 0
    this.trail = []
    const clampedThreshold = Math.max(0.05, Math.min(1, threshold))
    const flickConfirmed = progress >= 0.5 && flickSpeed >= 0.6
    return {
      progress,
      confirmed: progress >= clampedThreshold || flickConfirmed,
    }
  }

  cancel(): void {
    this.originX = undefined
    this.progress = 0
    this.overshoot = 0
    this.trail = []
  }

  isActive(): boolean {
    return this.originX !== undefined
  }
}

// ── Multi-layer Search Ranking ───────────────────────────────────────

export interface GlassSearchItem {
  value: string
  label: string
  description?: string
  icon?: unknown
  keywords?: readonly string[]
  disabled?: boolean
}

export interface GlassSearchLayer<Icon = unknown> {
  value: string
  label: string
  icon?: Icon
  items?: readonly GlassSearchItem[]
  search?: (query: string, signal: AbortSignal) => Promise<GlassSearchItem[]>
}

export function rankGlassSearchItems<Item extends GlassSearchItem>(
  items: readonly Item[],
  query: string,
  limit = 50
): Item[] {
  const q = query.trim().toLowerCase()
  const maxItems = Math.max(1, limit)
  if (!q) return items.slice(0, maxItems)

  const scored: Array<{ item: Item; score: number; index: number }> = []
  for (let index = 0; index < items.length; index++) {
    const item = items[index]!
    const label = item.label.toLowerCase()
    const desc = (item.description ?? "").toLowerCase()
    const keywords = (item.keywords ?? []).map((k) => k.toLowerCase())

    let score = -1
    if (label === q) {
      score = 100
    } else if (label.startsWith(q)) {
      score = 80
    } else {
      const words = label.split(/\s+/)
      if (words.some((w) => w.startsWith(q))) {
        score = 65
      } else if (label.includes(q)) {
        score = 50
      } else if (keywords.some((k) => k === q || k.startsWith(q))) {
        score = 40
      } else if (keywords.some((k) => k.includes(q))) {
        score = 30
      } else if (desc.includes(q)) {
        score = 15
      }
    }

    if (score > 0) {
      scored.push({ item, score, index })
    }
  }

  scored.sort((a, b) => b.score - a.score || a.index - b.index)
  return scored.slice(0, maxItems).map((entry) => entry.item)
}

// ── Dialog Controller & Confirm Helper ───────────────────────────────

export interface DialogOpenChangeDetails {
  reason: "trigger" | "escape" | "outside-press" | "close-button" | "controller"
  returnValue?: string
}

export interface DialogController {
  isOpen: () => boolean
  getReturnValue: () => string | undefined
  open: () => void
  close: (returnValue?: string) => void
  setOpen: (open: boolean, returnValue?: string) => void
  subscribe: (listener: (open: boolean, details: DialogOpenChangeDetails) => void) => () => void
}

export function createDialogController(defaultOpen = false): DialogController {
  let openState = defaultOpen
  let lastReturnValue: string | undefined
  const listeners = new Set<(open: boolean, details: DialogOpenChangeDetails) => void>()

  const notify = (next: boolean, reason: DialogOpenChangeDetails["reason"], returnValue?: string) => {
    openState = next
    if (!next && returnValue !== undefined) lastReturnValue = returnValue
    const details: DialogOpenChangeDetails = { reason, returnValue }
    for (const listener of [...listeners]) listener(openState, details)
  }

  return {
    isOpen: () => openState,
    getReturnValue: () => lastReturnValue,
    open: () => notify(true, "controller"),
    close: (returnValue) => notify(false, "controller", returnValue),
    setOpen: (next, returnValue) => notify(next, "controller", returnValue),
    subscribe: (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
  }
}

export function createAlertDialogController(defaultOpen = false): DialogController {
  return createDialogController(defaultOpen)
}

export interface ConfirmController {
  controller: DialogController
  confirm: () => Promise<boolean>
}

export function createConfirm(): ConfirmController {
  const controller = createDialogController(false)
  let pendingResolve: ((confirmed: boolean) => void) | null = null

  controller.subscribe((open, details) => {
    if (!open && pendingResolve) {
      const resolve = pendingResolve
      pendingResolve = null
      resolve(details.returnValue === "confirm")
    }
  })

  return {
    controller,
    confirm: () => {
      if (pendingResolve) {
        pendingResolve(false)
        pendingResolve = null
      }
      return new Promise<boolean>((resolve) => {
        pendingResolve = resolve
        controller.open()
      })
    },
  }
}

// ── Toast / Toaster Store ────────────────────────────────────────────

export type ToastType = "default" | "success" | "info" | "warning" | "error" | "loading"
export type ToastPriority = "polite" | "assertive"
export type ToastDismissReason =
  | "timeout"
  | "user"
  | "action"
  | "swipe"
  | "programmatic"
  | "clear"

export interface ToastDismissDetails {
  reason: ToastDismissReason
  cancel: () => void
}

export interface ToastAction<ActionNode = unknown> {
  label: ActionNode
  onAction?: (event: unknown, details: { dismiss: () => void }) => unknown
  href?: string
  dismiss?: boolean
}

export interface ToastCancel<CancelNode = unknown> {
  label: CancelNode
  onCancel?: () => void
}

export interface ToastOptions<Node = unknown> {
  id?: string
  title?: Node
  description?: Node
  type?: ToastType
  duration?: number
  priority?: ToastPriority
  action?: ToastAction<Node>
  cancel?: ToastCancel<Node>
  dismissible?: boolean
  onDismiss?: (details: ToastDismissDetails) => void
  data?: unknown
}

export interface ToastPromiseMessages<T, Node = unknown> {
  loading: Node | ToastOptions<Node>
  success: Node | ToastOptions<Node> | ((data: T) => Node | ToastOptions<Node>)
  error: Node | ToastOptions<Node> | ((error: unknown) => Node | ToastOptions<Node>)
}

export interface ToastRecord<Node = unknown> {
  id: string
  type: ToastType
  title?: Node
  description?: Node
  duration: number
  priority: ToastPriority
  action?: ToastAction<Node>
  cancel?: ToastCancel<Node>
  dismissible: boolean
  onDismiss?: (details: ToastDismissDetails) => void
  data?: unknown
  createdAt: number
}

export interface Toaster<Node = unknown> {
  (message: Node | ToastOptions<Node>, options?: ToastOptions<Node>): string
  success: (message: Node | ToastOptions<Node>, options?: ToastOptions<Node>) => string
  info: (message: Node | ToastOptions<Node>, options?: ToastOptions<Node>) => string
  warning: (message: Node | ToastOptions<Node>, options?: ToastOptions<Node>) => string
  error: (message: Node | ToastOptions<Node>, options?: ToastOptions<Node>) => string
  loading: (message: Node | ToastOptions<Node>, options?: ToastOptions<Node>) => string
  promise: <T>(
    promise: Promise<T> | (() => Promise<T>),
    messages: ToastPromiseMessages<T, Node>,
    options?: ToastOptions<Node>
  ) => Promise<T>
  update: (id: string, options: ToastOptions<Node>) => void
  dismiss: (id?: string, reason?: ToastDismissReason) => void
  clear: () => void
  setMaxVisible: (max: number) => void
  /** Pauses are counted, so one hovered toaster is not resumed by another. */
  pauseTimers: () => void
  resumeTimers: () => void
  getToasts: () => ToastRecord<Node>[]
  subscribe: (listener: (toasts: ToastRecord<Node>[]) => void) => () => void
}

const VALID_TOAST_TYPES = new Set<ToastType>([
  "default",
  "success",
  "info",
  "warning",
  "error",
  "loading",
])

const TOAST_OPTION_KEYS = [
  "id",
  "title",
  "description",
  "type",
  "duration",
  "priority",
  "action",
  "cancel",
  "dismissible",
  "onDismiss",
  "data",
] as const

function isPlainToastOptions<Node>(value: unknown): value is ToastOptions<Node> {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    return false
  }
  const proto = Object.getPrototypeOf(value)
  if (proto !== Object.prototype && proto !== null) {
    return false
  }
  if ("$$typeof" in value) {
    return false
  }
  const rec = value as Record<string, unknown>
  if (
    "type" in rec &&
    rec.type !== undefined &&
    (typeof rec.type !== "string" || !VALID_TOAST_TYPES.has(rec.type as ToastType))
  ) {
    return false
  }
  if ("id" in rec && rec.id !== undefined && typeof rec.id !== "string") {
    return false
  }
  return TOAST_OPTION_KEYS.some((key) => key in rec)
}

function normalizeToastOptions<Node>(
  messageOrOptions: Node | ToastOptions<Node>,
  extra?: ToastOptions<Node>
): ToastOptions<Node> {
  if (isPlainToastOptions<Node>(messageOrOptions)) {
    return { ...messageOrOptions, ...extra }
  }
  return { ...extra, title: messageOrOptions as Node }
}

export function createToaster<Node = unknown>(
  defaults: { duration?: number; maxVisible?: number } = {}
): Toaster<Node> {
  const defaultDuration = defaults.duration ?? 5000
  let maxVisible = Math.max(1, defaults.maxVisible ?? 3)
  let seq = 0
  let pauses = 0
  let records: ToastRecord<Node>[] = []
  const timers = new Map<string, ReturnType<typeof setTimeout>>()
  const remaining = new Map<string, number>()
  const startedAt = new Map<string, number>()
  const listeners = new Set<(toasts: ToastRecord<Node>[]) => void>()

  const notify = () => {
    // Nothing left to hover: a pause whose toaster unmounted must not stall the next toast.
    if (records.length === 0) pauses = 0
    syncTimers()
    const snapshot = records.map((r) => ({ ...r }))
    for (const listener of [...listeners]) listener(snapshot)
  }

  const clearTimer = (id: string) => {
    const timer = timers.get(id)
    if (timer !== undefined) {
      clearTimeout(timer)
      timers.delete(id)
    }
    startedAt.delete(id)
  }

  const removeOne = (id: string, reason: ToastDismissReason): boolean => {
    const idx = records.findIndex((r) => r.id === id)
    if (idx < 0) return false
    const rec = records[idx]!
    let cancelled = false
    rec.onDismiss?.({
      reason,
      cancel: () => {
        cancelled = true
      },
    })
    if (cancelled) return false
    clearTimer(id)
    remaining.delete(id)
    records = records.filter((r) => r.id !== id)
    return true
  }

  const syncTimers = () => {
    const visible = records.slice(0, maxVisible)
    const visibleIds = new Set(visible.map((r) => r.id))

    for (const id of [...timers.keys()]) {
      if (!visibleIds.has(id) || pauses > 0) {
        const start = startedAt.get(id)
        const left = remaining.get(id)
        if (start !== undefined && left !== undefined) {
          remaining.set(id, Math.max(0, left - (Date.now() - start)))
        }
        clearTimer(id)
      }
    }

    if (pauses > 0) return

    for (const rec of visible) {
      if (rec.type === "loading" || !Number.isFinite(rec.duration) || rec.duration <= 0) {
        clearTimer(rec.id)
        continue
      }
      if (timers.has(rec.id)) continue
      const ms = remaining.get(rec.id) ?? rec.duration
      remaining.set(rec.id, ms)
      startedAt.set(rec.id, Date.now())
      const timer = setTimeout(() => {
        timers.delete(rec.id)
        startedAt.delete(rec.id)
        remaining.delete(rec.id)
        if (removeOne(rec.id, "timeout")) {
          notify()
        }
      }, ms)
      timers.set(rec.id, timer)
    }
  }

  const show = (
    message: Node | ToastOptions<Node>,
    options?: ToastOptions<Node>,
    forcedType?: ToastType
  ): string => {
    const opts = normalizeToastOptions(message, options)
    const id = opts.id ?? `toast-${++seq}`
    const type = forcedType ?? opts.type ?? "default"
    const duration =
      opts.duration ?? (type === "loading" ? Number.POSITIVE_INFINITY : defaultDuration)
    const existingIdx = records.findIndex((r) => r.id === id)
    const nextRecord: ToastRecord<Node> = {
      id,
      type,
      title: opts.title,
      description: opts.description,
      duration,
      priority: opts.priority ?? (type === "error" || type === "warning" ? "assertive" : "polite"),
      action: opts.action,
      cancel: opts.cancel,
      dismissible: opts.dismissible ?? true,
      onDismiss: opts.onDismiss,
      data: opts.data,
      createdAt: existingIdx >= 0 ? records[existingIdx]!.createdAt : Date.now(),
    }
    clearTimer(id)
    remaining.delete(id)
    if (existingIdx >= 0) {
      records = records.map((r, i) => (i === existingIdx ? nextRecord : r))
    } else {
      records = [nextRecord, ...records]
    }
    notify()
    return id
  }

  const toaster = ((message: Node | ToastOptions<Node>, options?: ToastOptions<Node>) =>
    show(message, options)) as Toaster<Node>

  toaster.success = (msg, opts) => show(msg, opts, "success")
  toaster.info = (msg, opts) => show(msg, opts, "info")
  toaster.warning = (msg, opts) => show(msg, opts, "warning")
  toaster.error = (msg, opts) => show(msg, opts, "error")
  toaster.loading = (msg, opts) => show(msg, opts, "loading")

  toaster.update = (id, opts) => {
    const existing = records.find((r) => r.id === id)
    if (!existing) return
    const { createdAt: _createdAt, ...existingOpts } = existing
    const nextPriority =
      opts.priority ??
      (opts.type !== undefined && opts.type !== existing.type ? undefined : existing.priority)
    // Only a loading toast's Infinity resets to the type's default; a chosen
    // finite duration stays.
    const duration = Number.isFinite(existingOpts.duration) ? existingOpts.duration : undefined
    show({ ...existingOpts, duration, priority: nextPriority, ...opts, id })
  }

  toaster.dismiss = (id, reason = "programmatic") => {
    if (id !== undefined) {
      if (removeOne(id, reason)) notify()
      return
    }
    const ids = records.map((r) => r.id)
    let changed = false
    for (const tid of ids) {
      if (removeOne(tid, reason)) changed = true
    }
    if (changed) notify()
  }

  toaster.clear = () => {
    toaster.dismiss(undefined, "clear")
  }

  toaster.promise = <T>(
    promiseOrFn: Promise<T> | (() => Promise<T>),
    messages: ToastPromiseMessages<T, Node>,
    options?: ToastOptions<Node>
  ): Promise<T> => {
    const { duration: _optDuration, ...loadingBase } = options ?? {}
    const loadingOpts = normalizeToastOptions(messages.loading)
    const id = show(
      { ...loadingBase, ...loadingOpts, type: "loading" },
      undefined,
      "loading"
    )
    const p = typeof promiseOrFn === "function" ? promiseOrFn() : promiseOrFn
    return p.then(
      (data) => {
        const resolved =
          typeof messages.success === "function"
            ? (messages.success as (d: T) => Node | ToastOptions<Node>)(data)
            : messages.success
        const resolvedOpts = normalizeToastOptions(resolved)
        show(
          {
            ...options,
            duration: resolvedOpts.duration ?? options?.duration ?? defaultDuration,
            ...resolvedOpts,
            id,
          },
          undefined,
          "success"
        )
        return data
      },
      (err) => {
        const resolved =
          typeof messages.error === "function"
            ? (messages.error as (e: unknown) => Node | ToastOptions<Node>)(err)
            : messages.error
        const resolvedOpts = normalizeToastOptions(resolved)
        show(
          {
            ...options,
            duration: resolvedOpts.duration ?? options?.duration ?? defaultDuration,
            ...resolvedOpts,
            id,
          },
          undefined,
          "error"
        )
        throw err
      }
    )
  }

  toaster.setMaxVisible = (max) => {
    const clamped = Math.max(1, max)
    if (clamped === maxVisible) return
    maxVisible = clamped
    syncTimers()
  }

  toaster.pauseTimers = () => {
    pauses += 1
    syncTimers()
  }

  toaster.resumeTimers = () => {
    if (pauses === 0) return
    pauses -= 1
    syncTimers()
  }

  toaster.getToasts = () => records.map((r) => ({ ...r }))
  toaster.subscribe = (listener) => {
    listeners.add(listener)
    return () => listeners.delete(listener)
  }

  return toaster
}

export const toast: Toaster = createToaster()

// ── Page Sweep Transition ────────────────────────────────────────────

export type GlassSweepFrom = "top" | "bottom" | "left" | "right" | "center"
export type GlassSweepStyle = "orb" | "wave"

export const SWEEP = {
  style: "orb" as GlassSweepStyle,
  from: "top" as GlassSweepFrom,
  colors: null as string[] | null,
  gather: 360,
  duration: 620,
  bandWidth: 180,
  blur: 14,
  refract: 44,
  warm: 200,
}

const DEFAULT_SWEEP_COLORS = ["#0b3fb8", "#0a6cff", "#5aa9ff", "#d6e9ff"]

export interface GlassSweepControlBounds {
  x: number
  y: number
  width: number
  height: number
}

export interface GlassSweepOptions {
  work?: Promise<unknown>
  change?: () => unknown
  style?: GlassSweepStyle
  from?: GlassSweepFrom
  colors?: string[] | null
  at?: { x: number; y: number }
  keep?: unknown
  under?: unknown
  span?: number
  above?: number
  tune?: Partial<typeof SWEEP>
  reducedMotion?: boolean
}

export interface GlassSweepState {
  phase: "idle" | "gather" | "sweep"
  style: GlassSweepStyle
  progress: number
  pullProgress: number
  from: GlassSweepFrom
  colors: string[]
  at?: { x: number; y: number }
  bandWidth: number
  blur: number
  refract: number
  duration: number
}

let sweepHosts = 0
let sweepRunId = 0
let sweepTimer: ReturnType<typeof setTimeout> | undefined
let sweepChangeTimer: ReturnType<typeof setTimeout> | undefined
let pendingSweepCommit: (() => void) | null = null
let currentSweep: GlassSweepState = {
  phase: "idle",
  style: SWEEP.style,
  progress: 0,
  pullProgress: 0,
  from: SWEEP.from,
  colors: [...DEFAULT_SWEEP_COLORS],
  bandWidth: SWEEP.bandWidth,
  blur: SWEEP.blur,
  refract: SWEEP.refract,
  duration: SWEEP.duration,
}
const sweepListeners = new Set<(state: GlassSweepState) => void>()

function emitSweep(): void {
  const snapshot: GlassSweepState = {
    ...currentSweep,
    colors: [...currentSweep.colors],
    at: currentSweep.at ? { ...currentSweep.at } : undefined,
  }
  for (const listener of [...sweepListeners]) listener(snapshot)
}

function resetSweepIdle(): void {
  sweepRunId++
  if (sweepTimer !== undefined) {
    clearTimeout(sweepTimer)
    sweepTimer = undefined
  }
  if (sweepChangeTimer !== undefined) {
    clearTimeout(sweepChangeTimer)
    sweepChangeTimer = undefined
  }
  pendingSweepCommit = null
  if (
    currentSweep.phase !== "idle" ||
    currentSweep.progress !== 0 ||
    currentSweep.pullProgress !== 0
  ) {
    currentSweep = {
      ...currentSweep,
      phase: "idle",
      progress: 0,
      pullProgress: 0,
    }
    emitSweep()
  }
}

export function registerGlassSweepHost(): () => void {
  sweepHosts++
  return () => {
    sweepHosts = Math.max(0, sweepHosts - 1)
    if (sweepHosts === 0 && currentSweep.phase !== "idle") {
      cancelGlassSweep()
    }
  }
}

export function hasGlassSweepHost(): boolean {
  return sweepHosts > 0
}

export function getGlassSweepState(): GlassSweepState {
  return {
    ...currentSweep,
    colors: [...currentSweep.colors],
    at: currentSweep.at ? { ...currentSweep.at } : undefined,
  }
}

export function subscribeGlassSweep(
  listener: (state: GlassSweepState) => void
): () => void {
  sweepListeners.add(listener)
  return () => sweepListeners.delete(listener)
}

export function cancelGlassSweep(): void {
  const commit = pendingSweepCommit
  pendingSweepCommit = null
  resetSweepIdle()
  commit?.()
}

function extractBounds(control: unknown): GlassSweepControlBounds | undefined {
  if (!control || typeof control !== "object") return undefined
  const obj = control as Record<string, unknown>
  if (
    typeof obj.x === "number" &&
    typeof obj.y === "number" &&
    typeof obj.width === "number" &&
    typeof obj.height === "number"
  ) {
    return { x: obj.x, y: obj.y, width: obj.width, height: obj.height }
  }
  return undefined
}

export function sweepFrom(
  control: unknown,
  from: GlassSweepFrom = SWEEP.from
): {
  at?: { x: number; y: number }
  keep: unknown
  under: unknown
  span?: number
  above?: number
  from: GlassSweepFrom
} {
  const bounds = extractBounds(control)
  let at: { x: number; y: number } | undefined
  if (bounds) {
    const cx = bounds.x + bounds.width * 0.5
    const cy = bounds.y + bounds.height * 0.5
    switch (from) {
      case "center":
        at = { x: cx, y: cy }
        break
      case "top":
        at = { x: cx, y: 0 }
        break
      case "bottom":
        at = { x: cx, y: bounds.y + bounds.height }
        break
      case "left":
        at = { x: 0, y: cy }
        break
      case "right":
        at = { x: bounds.x + bounds.width, y: cy }
        break
    }
  }
  return {
    at,
    keep: control,
    under: control,
    from,
  }
}

export function setGlassSweepPull(progress: number, from?: GlassSweepFrom): void {
  const clamped = Math.max(0, Math.min(1, progress))
  currentSweep = {
    ...currentSweep,
    from: from ?? currentSweep.from,
    pullProgress: clamped,
  }
  emitSweep()
}

function reportSweepChangeError(error: unknown): void {
  console.error("GlassSweep: change() failed", error)
}

export function sweepPage(options: GlassSweepOptions): boolean {
  let changeCalled = false
  let workDone = !options.work
  let workFailed = false
  let commitPending: () => void = () => {}

  const invokeChange = (): unknown => {
    if (changeCalled) return undefined
    changeCalled = true
    if (pendingSweepCommit === commitPending) {
      pendingSweepCommit = null
    }
    // One reporting path for sync throws and async rejections. Rethrowing from the
    // sweep's timer would crash a process without an uncaughtException handler.
    let result: unknown
    try {
      result = options.change?.()
    } catch (error) {
      reportSweepChangeError(error)
      return undefined
    }
    if (result && typeof (result as Promise<unknown>).then === "function") {
      ;(result as Promise<unknown>).then(undefined, reportSweepChangeError)
    }
    return result
  }

  const workObserver = options.work
    ? options.work.then(
        () => {
          workDone = true
        },
        () => {
          workFailed = true
        }
      )
    : null

  commitPending = () => {
    if (workFailed || changeCalled) return
    if (workDone) {
      invokeChange()
      return
    }
    if (workObserver) {
      void workObserver.then(() => {
        if (!workFailed) invokeChange()
      })
    }
  }

  if (options.reducedMotion || !hasGlassSweepHost() || currentSweep.phase !== "idle") {
    commitPending()
    return false
  }

  const config = { ...SWEEP, ...options.tune }
  const style = options.style ?? config.style
  const from = options.from ?? config.from
  const colors =
    options.colors && options.colors.length >= 2
      ? [...options.colors]
      : config.colors && config.colors.length >= 2
        ? [...config.colors]
        : [...DEFAULT_SWEEP_COLORS]

  const totalMs = Math.max(120, config.duration)
  const runId = ++sweepRunId
  pendingSweepCommit = commitPending
  currentSweep = {
    phase: "gather",
    style,
    progress: 0,
    pullProgress: currentSweep.pullProgress,
    from,
    colors,
    at: options.at,
    bandWidth: config.bandWidth,
    blur: config.blur,
    refract: config.refract,
    duration: totalMs,
  }
  emitSweep()

  const work = options.work ?? Promise.resolve()
  const minGather = new Promise<void>((resolve) => {
    setTimeout(resolve, Math.max(0, config.gather))
  })

  Promise.all([work, minGather]).then(
    () => {
      if (runId !== sweepRunId || !hasGlassSweepHost()) return
      let changed = false
      let changeWait: Promise<unknown> | null = null

      currentSweep = {
        ...currentSweep,
        phase: "sweep",
        progress: 0,
        pullProgress: 0,
        duration: totalMs,
      }
      emitSweep()

      const triggerChange = () => {
        if (runId !== sweepRunId || !hasGlassSweepHost() || changed) return
        changed = true
        const result = invokeChange()
        if (result && typeof (result as Promise<unknown>).then === "function") {
          changeWait = Promise.race([
            Promise.resolve(result).catch(() => undefined),
            new Promise<void>((resolve) => setTimeout(resolve, 200)),
          ])
        }
      }

      const finish = () => {
        if (runId !== sweepRunId) return
        sweepTimer = undefined
        if (!changed) triggerChange()
        const complete = () => {
          if (runId !== sweepRunId) return
          if (pendingSweepCommit === commitPending) {
            pendingSweepCommit = null
          }
          currentSweep = {
            ...currentSweep,
            phase: "idle",
            progress: 0,
            pullProgress: 0,
          }
          emitSweep()
        }
        if (changeWait) {
          void changeWait.then(complete, complete)
        } else {
          complete()
        }
      }

      sweepChangeTimer = setTimeout(triggerChange, Math.max(16, Math.round(totalMs * 0.32)))
      sweepTimer = setTimeout(finish, totalMs)
    },
    () => {
      workFailed = true
      if (runId !== sweepRunId) return
      if (pendingSweepCommit === commitPending) {
        pendingSweepCommit = null
      }
      resetSweepIdle()
    }
  )

  return true
}

// ── Page Gather & Arrival Ripple ─────────────────────────────────────

export const GATHER = {
  holdMs: 110,
  durationMs: 920,
  speed: 1450,
  decay: 2.4,
  band: 48,
  crest: 14,
  trough: 5,
  split: 2,
} as const

export interface GlassGatherOptions {
  at?: { x: number; y: number }
  holdMs?: number
  durationMs?: number
  speed?: number
  decay?: number
  band?: number
  crest?: number
  trough?: number
  split?: number
  strength?: number
  tempo?: GlassTempo
  reducedMotion?: boolean
}

export interface GlassLeanOptions {
  at?: { x: number; y: number }
  strength?: number
  reducedMotion?: boolean
}

export interface GlassGatherState {
  phase: "idle" | "ripple" | "lean" | "releasing"
  at?: { x: number; y: number }
  holdMs: number
  durationMs: number
  speed: number
  decay: number
  band: number
  crest: number
  trough: number
  split: number
  strength: number
  seq: number
}

let gatherHosts = 0
let gatherSeq = 0
let gatherTimer: ReturnType<typeof setTimeout> | undefined
let currentGather: GlassGatherState = {
  phase: "idle",
  holdMs: GATHER.holdMs,
  durationMs: GATHER.durationMs,
  speed: GATHER.speed,
  decay: GATHER.decay,
  band: GATHER.band,
  crest: GATHER.crest,
  trough: GATHER.trough,
  split: GATHER.split,
  strength: 0,
  seq: 0,
}
const gatherListeners = new Set<(state: GlassGatherState) => void>()

function emitGather(): void {
  const snapshot: GlassGatherState = {
    ...currentGather,
    at: currentGather.at ? { ...currentGather.at } : undefined,
  }
  for (const listener of [...gatherListeners]) listener(snapshot)
}

export function registerGlassGatherHost(): () => void {
  gatherHosts++
  return () => {
    gatherHosts = Math.max(0, gatherHosts - 1)
    if (gatherHosts === 0 && currentGather.phase !== "idle") {
      cancelGlassGather()
    }
  }
}

export function hasGlassGatherHost(): boolean {
  return gatherHosts > 0
}

export function getGlassGatherState(): GlassGatherState {
  return {
    ...currentGather,
    at: currentGather.at ? { ...currentGather.at } : undefined,
  }
}

export function subscribeGlassGather(
  listener: (state: GlassGatherState) => void
): () => void {
  gatherListeners.add(listener)
  return () => gatherListeners.delete(listener)
}

export function cancelGlassGather(): void {
  if (gatherTimer !== undefined) {
    clearTimeout(gatherTimer)
    gatherTimer = undefined
  }
  if (currentGather.phase !== "idle" || currentGather.strength !== 0) {
    currentGather = {
      ...currentGather,
      phase: "idle",
      strength: 0,
    }
    emitGather()
  }
}

export function gatherPage(options: GlassGatherOptions = {}): boolean {
  if (options.reducedMotion || !hasGlassGatherHost()) return false
  if (gatherTimer !== undefined) {
    clearTimeout(gatherTimer)
    gatherTimer = undefined
  }
  const durationMs = Math.max(180, options.durationMs ?? GATHER.durationMs)
  const holdMs = Math.max(0, Math.min(durationMs * 0.5, options.holdMs ?? GATHER.holdMs))
  const tempo = resolveGlassTempo(options.tempo)
  const timerMs = tempo === "quick" ? Math.round(durationMs / 1.4) + 48 : durationMs + 48
  const seq = ++gatherSeq
  currentGather = {
    phase: "ripple",
    at: options.at ? { ...options.at } : undefined,
    holdMs,
    durationMs,
    speed: Math.max(200, options.speed ?? GATHER.speed),
    decay: Math.max(0.2, options.decay ?? GATHER.decay),
    band: Math.max(8, options.band ?? GATHER.band),
    crest: options.crest ?? GATHER.crest,
    trough: options.trough ?? GATHER.trough,
    split: Math.max(0, options.split ?? GATHER.split),
    strength: Math.max(0.1, Math.min(1.5, options.strength ?? 1)),
    seq,
  }
  emitGather()
  gatherTimer = setTimeout(() => {
    gatherTimer = undefined
    if (currentGather.seq === seq && currentGather.phase === "ripple") {
      currentGather = { ...currentGather, phase: "idle", strength: 0 }
      emitGather()
    }
  }, timerMs)
  return true
}

export function leanPage(options: GlassLeanOptions = {}): boolean {
  if (options.reducedMotion || !hasGlassGatherHost()) return false
  if (gatherTimer !== undefined) {
    clearTimeout(gatherTimer)
    gatherTimer = undefined
  }
  const strength = Math.max(0, Math.min(1.5, options.strength ?? 0.85))
  if (strength <= 0.002) {
    releaseGlassGather()
    return false
  }
  const seq = currentGather.phase === "lean" ? currentGather.seq : ++gatherSeq
  currentGather = {
    ...currentGather,
    phase: "lean",
    at: options.at ? { ...options.at } : currentGather.at,
    strength,
    seq,
  }
  emitGather()
  return true
}

export function releaseGlassGather(): void {
  if (currentGather.phase !== "lean") return
  if (gatherTimer !== undefined) {
    clearTimeout(gatherTimer)
    gatherTimer = undefined
  }
  const seq = currentGather.seq
  currentGather = {
    ...currentGather,
    phase: "releasing",
    strength: 0,
  }
  emitGather()
  gatherTimer = setTimeout(() => {
    gatherTimer = undefined
    if (currentGather.seq === seq && currentGather.phase === "releasing") {
      currentGather = { ...currentGather, phase: "idle", strength: 0 }
      emitGather()
    }
  }, 220)
}

// ── 3D Cylindrical Date/Time Reel Model & Physics ─────────────────────

export const DATE_REEL = {
  row: 36,
  angle: 0.35,
  radius: 2.55,
  depth: 2.4,
  fade: 1.5,
  drag: 38,
  wheel: 50,
  friction: 3,
  spring: { omega: 17.5, zeta: 1.04 },
  set: { omega: 10, zeta: 1.04 },
  wheelSpring: { omega: 48, zeta: 1 },
  stretch: { limit: 1.25, resistance: 0.55 },
  stagger: 0.045,
  intro: 6,
  sideRows: 4,
  nodes: 9,
} as const

export type GlassDateReelMode = "datetime" | "date" | "time"
export type DateReelColumnType =
  | "year"
  | "month"
  | "day"
  | "hour"
  | "minute"
  | "second"
  | "dayPeriod"

export interface DateReelParts {
  year: number
  month: number
  day: number
  hour24: number
  minute: number
  second: number
}

export interface DateReelColumnSpec {
  type: DateReelColumnType
  min: number
  count: number
  step: number
  cyclic: boolean
  value: number
  label: (v: number) => string
}

export interface DateReelProjectedRow {
  slot: number
  entryIndex: number
  text: string
  offsetY: number
  scaleX: number
  scaleY: number
  opacity: number
  lensOpacity: number
  visible: boolean
}

export interface DateReelSpringSpec {
  omega: number
  zeta: number
}

export interface DateReelColumnSnapshot {
  type: DateReelColumnType
  spec: DateReelColumnSpec
  pos: number
  target: number
  dragging: boolean
  rows: DateReelProjectedRow[]
}

export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate()
}

function pad2Reel(n: number): string {
  return String(Math.max(0, Math.floor(n))).padStart(2, "0")
}

function modInt(n: number, m: number): number {
  return ((n % m) + m) % m
}

export function rubberBandReel(
  overshoot: number,
  limit: number = DATE_REEL.stretch.limit,
  resistance: number = DATE_REEL.stretch.resistance
): number {
  if (overshoot <= 0 || limit <= 0) return 0
  return (overshoot * limit) / (overshoot * resistance + limit)
}

function stepReelSpring(
  state: { x: number; v: number },
  target: number,
  spec: DateReelSpringSpec,
  dt: number
): boolean {
  const stepDt = Math.min(0.05, Math.max(0, dt))
  if (stepDt <= 0) return Math.abs(state.x - target) > 0.001 || Math.abs(state.v) > 0.005
  // Sub-step so high-omega springs stay numerically stable across frame jitter.
  const substeps = Math.max(1, Math.ceil(stepDt / 0.004))
  const subDt = stepDt / substeps
  const omega = spec.omega
  const zeta = spec.zeta
  for (let i = 0; i < substeps; i++) {
    const disp = state.x - target
    const accel = -omega * omega * disp - 2 * zeta * omega * state.v
    state.v += accel * subDt
    state.x += state.v * subDt
  }
  if (Math.abs(state.x - target) < 0.0015 && Math.abs(state.v) < 0.01) {
    state.x = target
    state.v = 0
    return false
  }
  return true
}

export function parseDateReelValue(
  value: string | undefined,
  mode: GlassDateReelMode = "datetime",
  minuteStep = 1
): DateReelParts {
  const now = new Date()
  const step = Math.max(1, Math.floor(minuteStep))
  const fallback: DateReelParts = {
    year: now.getFullYear(),
    month: now.getMonth() + 1,
    day: now.getDate(),
    hour24: now.getHours(),
    minute: (Math.round(now.getMinutes() / step) * step) % 60,
    second: 0,
  }
  if (!value || !value.trim()) return fallback
  const trimmed = value.trim()
  if (mode === "time") {
    const m = /^(\d{1,2}):(\d{2})(?::(\d{2}))?/.exec(trimmed)
    if (!m) return fallback
    return {
      ...fallback,
      hour24: Math.max(0, Math.min(23, Number(m[1]))),
      minute: Math.max(0, Math.min(59, Number(m[2]))),
      second: m[3] ? Math.max(0, Math.min(59, Number(m[3]))) : 0,
    }
  }
  const m =
    /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ](\d{1,2}):(\d{2})(?::(\d{2}))?)?/.exec(trimmed)
  if (!m) return fallback
  const year = Math.max(1900, Math.min(2100, Number(m[1])))
  const month = Math.max(1, Math.min(12, Number(m[2])))
  const maxDay = daysInMonth(year, month)
  const day = Math.max(1, Math.min(maxDay, Number(m[3])))
  const hour24 = m[4] !== undefined ? Math.max(0, Math.min(23, Number(m[4]))) : fallback.hour24
  const minute = m[5] !== undefined ? Math.max(0, Math.min(59, Number(m[5]))) : fallback.minute
  const second = m[6] !== undefined ? Math.max(0, Math.min(59, Number(m[6]))) : 0
  return { year, month, day, hour24, minute, second }
}

export function composeDateReelValue(
  parts: DateReelParts,
  mode: GlassDateReelMode = "datetime"
): string {
  const maxDay = daysInMonth(parts.year, parts.month)
  const clampedDay = Math.max(1, Math.min(maxDay, parts.day))
  const time = `${pad2Reel(modInt(parts.hour24, 24))}:${pad2Reel(modInt(parts.minute, 60))}`
  if (mode === "time") return time
  const date = `${String(parts.year).padStart(4, "0")}-${pad2Reel(parts.month)}-${pad2Reel(clampedDay)}`
  return mode === "date" ? date : `${date}T${time}`
}

export function resolveHourCycle(locale: string | undefined, hourCycle?: 12 | 24): 12 | 24 {
  if (hourCycle === 12 || hourCycle === 24) return hourCycle
  try {
    const resolved = new Intl.DateTimeFormat(locale, { hour: "numeric" }).resolvedOptions()
    if (resolved.hourCycle === "h11" || resolved.hourCycle === "h12" || resolved.hour12) {
      return 12
    }
  } catch {
    // Default to 24h on environments without full ICU data.
  }
  return 24
}

export function buildDateReelSpecs(
  parts: DateReelParts,
  mode: GlassDateReelMode = "datetime",
  locale?: string,
  minuteStep = 1,
  years?: [number, number],
  hourCycle?: 12 | 24
): DateReelColumnSpec[] {
  const thisYear = new Date().getFullYear()
  const minYear = years?.[0] ?? thisYear - 25
  const maxYear = years?.[1] ?? thisYear + 15
  const step = Math.max(1, Math.floor(minuteStep))
  const hc = resolveHourCycle(locale, hourCycle)

  let monthNames: string[]
  try {
    const fmt = new Intl.DateTimeFormat(locale, { month: "short", timeZone: "UTC" })
    monthNames = Array.from({ length: 12 }, (_, m) => fmt.format(Date.UTC(2001, m, 1)))
  } catch {
    monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
  }

  let periodNames: [string, string]
  try {
    const fmt = new Intl.DateTimeFormat(locale, { hour: "numeric", hour12: true, timeZone: "UTC" })
    const name = (h: number) =>
      fmt.formatToParts(Date.UTC(2001, 0, 1, h)).find((p) => p.type === "dayPeriod")?.value ??
      (h < 12 ? "AM" : "PM")
    periodNames = [name(9), name(21)]
  } catch {
    periodNames = ["AM", "PM"]
  }

  const maxDay = daysInMonth(parts.year, parts.month)
  const specs: DateReelColumnSpec[] = []

  if (mode !== "time") {
    specs.push({
      type: "month",
      min: 1,
      count: 12,
      step: 1,
      cyclic: true,
      value: Math.max(1, Math.min(12, parts.month)),
      label: (v) => monthNames[modInt(v - 1, 12)] ?? "",
    })
    specs.push({
      type: "day",
      min: 1,
      count: maxDay,
      step: 1,
      cyclic: true,
      value: Math.max(1, Math.min(maxDay, parts.day)),
      label: (v) => String(v),
    })
    specs.push({
      type: "year",
      min: minYear,
      count: Math.max(1, maxYear - minYear + 1),
      step: 1,
      cyclic: false,
      value: Math.max(minYear, Math.min(maxYear, parts.year)),
      label: String,
    })
  }

  if (mode !== "date") {
    if (hc === 12) {
      const h12 = parts.hour24 % 12 === 0 ? 12 : parts.hour24 % 12
      specs.push({
        type: "hour",
        min: 1,
        count: 12,
        step: 1,
        cyclic: true,
        value: h12,
        label: String,
      })
    } else {
      specs.push({
        type: "hour",
        min: 0,
        count: 24,
        step: 1,
        cyclic: true,
        value: modInt(parts.hour24, 24),
        label: pad2Reel,
      })
    }
    const minCount = Math.max(1, Math.floor(59 / step) + 1)
    const snappedMinute =
      Math.round(Math.max(0, Math.min(59, parts.minute)) / step) * step
    specs.push({
      type: "minute",
      min: 0,
      count: minCount,
      step,
      cyclic: true,
      value: Math.min((minCount - 1) * step, snappedMinute),
      label: pad2Reel,
    })
    if (hc === 12) {
      specs.push({
        type: "dayPeriod",
        min: 0,
        count: 2,
        step: 1,
        cyclic: false,
        value: parts.hour24 >= 12 ? 1 : 0,
        label: (v) => periodNames[v] ?? "",
      })
    }
  }

  return specs
}

export function dateReelValueAt(spec: DateReelColumnSpec, entryIdx: number): number {
  const i = spec.cyclic
    ? modInt(entryIdx, spec.count)
    : Math.max(0, Math.min(spec.count - 1, entryIdx))
  return spec.min + i * spec.step
}

export function dateReelIndexOf(spec: DateReelColumnSpec, value: number): number {
  return Math.round((value - spec.min) / spec.step)
}

export function projectDateReelRows(
  pos: number,
  spec: DateReelColumnSpec
): DateReelProjectedRow[] {
  const { row, angle, radius, depth, fade, sideRows, nodes } = DATE_REEL
  const R = radius * row
  const D = depth * R
  const base = Math.round(pos)
  const out: DateReelProjectedRow[] = []
  for (let k = -sideRows; k <= sideRows; k++) {
    const i = base + k
    const slot = modInt(i, nodes)
    const off = i - pos
    const theta = off * angle
    const inside = spec.cyclic || (i >= 0 && i < spec.count)
    const text = inside ? spec.label(dateReelValueAt(spec, i)) : ""
    const visible = inside && Math.abs(theta) < Math.PI / 2 - 1e-3
    const cos = visible ? Math.max(0, Math.cos(theta)) : 0
    const p = visible ? D / (D + R * (1 - cos)) : 0
    out.push({
      slot,
      entryIndex: i,
      text,
      offsetY: visible ? R * Math.sin(theta) : 0,
      scaleX: visible ? p : 0,
      scaleY: visible ? p * cos : 0,
      opacity: visible ? Math.pow(cos, fade) : 0,
      lensOpacity: visible ? 1 : 0,
      visible,
    })
  }
  return out.sort((a, b) => a.offsetY - b.offsetY)
}

interface InternalReelState {
  spec: DateReelColumnSpec
  pos: number
  target: number
  value: number
  motion: "rest" | "drag" | "glide" | "spring" | "wheel"
  spring: { x: number; v: number }
  pace: DateReelSpringSpec
  rate: number
  wait: number
  commit: boolean
  wheelTarget: number
  wheelIdle: number
  drag: {
    y0: number
    pos0: number
    samples: Array<{ t: number; y: number }>
    moved: number
  } | null
}

export interface DateReelControllerOptions {
  mode?: GlassDateReelMode
  value?: string
  locale?: string
  minuteStep?: number
  years?: [number, number]
  hourCycle?: 12 | 24
  reducedMotion?: boolean
  onCommit?: (nextIso: string, parts: DateReelParts) => void
  onFrame?: (snapshots: DateReelColumnSnapshot[]) => void
}

export interface DateReelController {
  getSnapshots: () => DateReelColumnSnapshot[]
  getParts: () => DateReelParts
  sync: (opts: {
    mode?: GlassDateReelMode
    value?: string
    locale?: string
    minuteStep?: number
    years?: [number, number]
    hourCycle?: 12 | 24
    reducedMotion?: boolean
    fromKey?: boolean
  }) => void
  startDrag: (type: DateReelColumnType, clientY: number, now?: number) => void
  moveDrag: (type: DateReelColumnType, clientY: number, now?: number) => void
  endDrag: (
    type: DateReelColumnType,
    clientY: number,
    columnCenterY?: number,
    now?: number
  ) => void
  wheel: (type: DateReelColumnType, deltaY: number) => void
  stepBy: (type: DateReelColumnType, delta: number) => void
  setEdge: (type: DateReelColumnType, edge: "first" | "last") => void
  stepFrame: (dt: number) => boolean
  dispose: () => void
}

export function createDateReelController(
  initial: DateReelControllerOptions = {}
): DateReelController {
  let mode: GlassDateReelMode = initial.mode ?? "datetime"
  let locale = initial.locale
  let minuteStep = initial.minuteStep ?? 1
  let years = initial.years
  let hourCycle = resolveHourCycle(locale, initial.hourCycle)
  let reducedMotion = Boolean(initial.reducedMotion)
  let parts = parseDateReelValue(initial.value, mode, minuteStep)
  const reels = new Map<DateReelColumnType, InternalReelState>()
  let rafHandle: ReturnType<typeof setTimeout> | undefined
  let lastTick = 0

  const rebuildSpecs = (animateChanges: boolean, pace: DateReelSpringSpec) => {
    const specs = buildDateReelSpecs(parts, mode, locale, minuteStep, years, hourCycle)
    const keep = new Set<DateReelColumnType>()
    let order = 0
    for (const spec of specs) {
      keep.add(spec.type)
      const want = spec.cyclic
        ? dateReelIndexOf(spec, spec.value)
        : Math.max(0, Math.min(spec.count - 1, dateReelIndexOf(spec, spec.value)))
      const existing = reels.get(spec.type)
      if (!existing) {
        reels.set(spec.type, {
          spec,
          pos: want,
          target: want,
          value: spec.value,
          motion: "rest",
          spring: { x: want, v: 0 },
          pace,
          rate: DATE_REEL.friction,
          wait: 0,
          commit: false,
          wheelTarget: want,
          wheelIdle: 0,
          drag: null,
        })
        continue
      }
      existing.spec = spec
      const current = spec.cyclic ? modInt(existing.target, spec.count) : existing.target
      existing.value = spec.value
      if (want === current || existing.motion === "drag") continue
      let to = want
      if (spec.cyclic) {
        const n = spec.count
        let d = modInt(want - current, n)
        if (d > n / 2) d -= n
        to = existing.target + d
      }
      if (!animateChanges || reducedMotion) {
        existing.pos = to
        existing.target = to
        existing.spring = { x: to, v: 0 }
        existing.motion = "rest"
        existing.wait = 0
      } else {
        existing.target = to
        existing.pace = pace
        existing.commit = false
        existing.wait = order * DATE_REEL.stagger
        existing.motion = "spring"
        existing.spring.x = existing.pos
        order++
      }
    }
    for (const key of reels.keys()) {
      if (!keep.has(key)) reels.delete(key)
    }
  }

  const getSnapshots = (): DateReelColumnSnapshot[] => {
    const out: DateReelColumnSnapshot[] = []
    for (const reel of reels.values()) {
      out.push({
        type: reel.spec.type,
        spec: reel.spec,
        pos: reel.pos,
        target: reel.target,
        dragging: reel.motion === "drag",
        rows: projectDateReelRows(reel.pos, reel.spec),
      })
    }
    return out
  }

  const landIndex = (reel: InternalReelState, at: number) => {
    const i = Math.round(at)
    return reel.spec.cyclic ? i : Math.max(0, Math.min(reel.spec.count - 1, i))
  }

  const applyColumnCommit = (type: DateReelColumnType, value: number) => {
    const nextParts: DateReelParts = { ...parts }
    switch (type) {
      case "year":
        nextParts.year = value
        break
      case "month":
        nextParts.month = value
        break
      case "day":
        nextParts.day = value
        break
      case "minute":
        nextParts.minute = value
        break
      case "second":
        nextParts.second = value
        break
      case "hour":
        if (hourCycle === 12) {
          const isPm = nextParts.hour24 >= 12
          const h12 = value === 12 ? 0 : value
          nextParts.hour24 = h12 + (isPm ? 12 : 0)
        } else {
          nextParts.hour24 = value
        }
        break
      case "dayPeriod":
        if (value === 1 && nextParts.hour24 < 12) nextParts.hour24 += 12
        if (value === 0 && nextParts.hour24 >= 12) nextParts.hour24 -= 12
        break
    }
    const maxDay = daysInMonth(nextParts.year, nextParts.month)
    nextParts.day = Math.max(1, Math.min(maxDay, nextParts.day))
    parts = nextParts
    rebuildSpecs(true, DATE_REEL.set)
    initial.onCommit?.(composeDateReelValue(parts, mode), { ...parts })
  }

  const restReel = (reel: InternalReelState): boolean => {
    reel.motion = "rest"
    reel.spring.v = 0
    if (reel.spec.cyclic) {
      const wrapped = modInt(reel.target, reel.spec.count)
      reel.pos += wrapped - reel.target
      reel.target = wrapped
    }
    reel.spring.x = reel.pos
    if (reel.commit) {
      reel.commit = false
      const nextVal = dateReelValueAt(reel.spec, reel.target)
      if (nextVal !== reel.value) {
        reel.value = nextVal
        applyColumnCommit(reel.spec.type, nextVal)
      }
    }
    return false
  }

  const stepReel = (reel: InternalReelState, dt: number): boolean => {
    if (reel.motion === "rest" || reel.motion === "drag") return false
    if (reel.wait > 0) {
      reel.wait -= dt
      return true
    }
    if (reducedMotion) {
      reel.pos = reel.target
      return restReel(reel)
    }
    if (reel.motion === "glide") {
      const left = (reel.target - reel.pos) * Math.exp(-reel.rate * dt)
      reel.pos = reel.target - left
      reel.spring.v = reel.rate * left
      if (Math.abs(left) < 0.002) {
        reel.pos = reel.target
        return restReel(reel)
      }
      return true
    }
    if (reel.motion === "wheel") {
      reel.wheelIdle += dt
      if (reel.wheelIdle > 0.15) reel.wheelTarget = landIndex(reel, reel.wheelTarget)
      const moving = stepReelSpring(reel.spring, reel.wheelTarget, DATE_REEL.wheelSpring, dt)
      reel.pos = reel.spring.x
      if (!moving && reel.wheelIdle > 0.15) {
        reel.target = reel.wheelTarget
        return restReel(reel)
      }
      return true
    }
    const moving = stepReelSpring(reel.spring, reel.target, reel.pace, dt)
    reel.pos = reel.spring.x
    return moving ? true : restReel(reel)
  }

  const stepFrame = (dt: number): boolean => {
    const safeDt = Math.min(0.05, Math.max(0, dt))
    let moving = false
    for (const reel of reels.values()) {
      if (stepReel(reel, safeDt)) moving = true
    }
    return moving
  }

  const wake = () => {
    if (rafHandle !== undefined) return
    lastTick = Date.now()
    const tick = () => {
      rafHandle = undefined
      const now = Date.now()
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTick) / 1000))
      lastTick = now
      const moving = stepFrame(dt)
      initial.onFrame?.(getSnapshots())
      if (moving) {
        rafHandle = setTimeout(tick, 16)
      }
    }
    rafHandle = setTimeout(tick, 16)
  }

  const settle = (
    reel: InternalReelState,
    target: number,
    opts: { commit?: boolean; wait?: number; pace?: DateReelSpringSpec } = {}
  ) => {
    reel.target = target
    reel.pace = opts.pace ?? DATE_REEL.spring
    reel.commit = opts.commit ?? false
    reel.wait = reducedMotion ? 0 : (opts.wait ?? 0)
    reel.motion = "spring"
    reel.spring.x = reel.pos
    if (reducedMotion) {
      reel.pos = target
      restReel(reel)
      initial.onFrame?.(getSnapshots())
      return
    }
    wake()
  }

  rebuildSpecs(false, DATE_REEL.set)

  return {
    getSnapshots,
    getParts: () => ({ ...parts }),
    sync(opts) {
      const modeChanged = opts.mode !== undefined && opts.mode !== mode
      if (opts.mode !== undefined) mode = opts.mode
      if (opts.locale !== undefined) locale = opts.locale
      if (opts.minuteStep !== undefined) minuteStep = opts.minuteStep
      if (opts.years !== undefined) years = opts.years
      if (opts.hourCycle !== undefined || opts.locale !== undefined) {
        hourCycle = resolveHourCycle(locale, opts.hourCycle ?? initial.hourCycle)
      }
      if (opts.reducedMotion !== undefined) reducedMotion = opts.reducedMotion
      if (opts.value !== undefined) {
        parts = parseDateReelValue(opts.value, mode, minuteStep)
      }
      rebuildSpecs(!modeChanged, opts.fromKey ? DATE_REEL.spring : DATE_REEL.set)
      const anyMoving = Array.from(reels.values()).some((r) => r.motion !== "rest")
      if (anyMoving) wake()
      initial.onFrame?.(getSnapshots())
    },
    startDrag(type, clientY, now = Date.now()) {
      const reel = reels.get(type)
      if (!reel) return
      reel.motion = "drag"
      reel.wait = 0
      reel.drag = {
        y0: clientY,
        pos0: reel.pos,
        samples: [{ t: now, y: clientY }],
        moved: 0,
      }
      initial.onFrame?.(getSnapshots())
    },
    moveDrag(type, clientY, now = Date.now()) {
      const reel = reels.get(type)
      const drag = reel?.drag
      if (!reel || !drag) return
      drag.moved = Math.max(drag.moved, Math.abs(clientY - drag.y0))
      drag.samples.push({ t: now, y: clientY })
      if (drag.samples.length > 8) drag.samples.shift()
      const raw = drag.pos0 - (clientY - drag.y0) / DATE_REEL.drag
      const { limit, resistance } = DATE_REEL.stretch
      const last = reel.spec.count - 1
      reel.pos = reel.spec.cyclic
        ? raw
        : raw < 0
          ? -rubberBandReel(-raw, limit, resistance)
          : raw > last
            ? last + rubberBandReel(raw - last, limit, resistance)
            : raw
      initial.onFrame?.(getSnapshots())
    },
    endDrag(type, clientY, columnCenterY, now = Date.now()) {
      const reel = reels.get(type)
      const drag = reel?.drag
      if (!reel || !drag) return
      reel.drag = null
      if (drag.moved < 4 && columnCenterY !== undefined) {
        const R = DATE_REEL.radius * DATE_REEL.row
        const y = Math.max(-1, Math.min(1, (clientY - columnCenterY) / R))
        const rows = Math.asin(y) / DATE_REEL.angle
        settle(reel, landIndex(reel, reel.pos + rows), { commit: true })
        return
      }
      const recent = drag.samples.filter((s) => now - s.t < 60)
      const first = recent[0]
      const end = recent[recent.length - 1]
      const span = first && end ? (end.t - first.t) / 1000 : 0
      const v = span > 0.004 ? -((end!.y - first!.y) / DATE_REEL.drag) / span : 0
      reel.spring.v = v
      const past = !reel.spec.cyclic && (reel.pos < 0 || reel.pos > reel.spec.count - 1)
      if (!past && Math.abs(v) > 0.5) {
        const target = landIndex(reel, reel.pos + v / DATE_REEL.friction)
        const rate = v / (target - reel.pos)
        if (rate > 1 && rate < 8) {
          reel.target = target
          reel.rate = rate
          reel.motion = "glide"
          reel.commit = true
          reel.wait = 0
          wake()
          return
        }
        settle(reel, target, { commit: true })
        reel.spring.v = v
        return
      }
      settle(reel, landIndex(reel, reel.pos), { commit: true })
    },
    wheel(type, deltaY) {
      const reel = reels.get(type)
      if (!reel) return
      if (reel.motion !== "wheel") {
        reel.wheelTarget = reel.motion === "rest" ? reel.target : reel.pos
        reel.spring.x = reel.pos
      }
      reel.motion = "wheel"
      reel.commit = true
      reel.wait = 0
      reel.wheelIdle = 0
      reel.wheelTarget += deltaY / DATE_REEL.wheel
      if (!reel.spec.cyclic) {
        reel.wheelTarget = Math.max(0, Math.min(reel.spec.count - 1, reel.wheelTarget))
      }
      wake()
    },
    stepBy(type, delta) {
      const reel = reels.get(type)
      if (!reel) return
      const next = landIndex(reel, reel.target + delta)
      settle(reel, next, { commit: true, pace: DATE_REEL.spring })
    },
    setEdge(type, edge) {
      const reel = reels.get(type)
      if (!reel || reel.spec.cyclic) return
      const next = edge === "first" ? 0 : reel.spec.count - 1
      settle(reel, next, { commit: true, pace: DATE_REEL.spring })
    },
    stepFrame,
    dispose() {
      if (rafHandle !== undefined) {
        clearTimeout(rafHandle)
        rafHandle = undefined
      }
      reels.clear()
    },
  }
}
