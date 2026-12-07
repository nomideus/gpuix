import React, { useState } from "react"
import { describe, expect, it, vi } from "vitest"
import type { EventPayload } from "@gpuix/native"
import { createRoot, flushSync, handleGpuixEvent } from "../index.js"
import type { NativeRenderer } from "../types/host.js"
import { createTestRoot, hasNativeTestRenderer } from "../testing.js"
import {
  GLASS_SURFACES,
  GlassButton,
  GlassCard,
  GlassCardContent,
  GlassCardDescription,
  GlassCardFooter,
  GlassCardHeader,
  GlassCardTitle,
  GlassDialog,
  GlassDialogBackdrop,
  GlassDialogClose,
  GlassDialogDescription,
  GlassDialogPopup,
  GlassDialogPortal,
  GlassDialogTitle,
  GlassDialogTrigger,
  GlassLayer,
  GlassLens,
  GlassProvider,
  GlassRangeSlider,
  GlassSwitch,
  GlassTab,
  GlassTabList,
  GlassTabPanel,
  GlassTabs,
  RangeSlider,
  Switch,
} from "../components/glass/index.js"

interface MockElement {
  id: number
  type: string
  parentId: number | null
  children: number[]
  style: Record<string, unknown>
  text: string | null
  events: Set<string>
  props: Record<string, unknown>
}

interface MockHarness {
  renderer: NativeRenderer
  render: (node: React.ReactNode) => void
  unmount: () => void
  getRootId: () => number | null
  getElement: (id: number) => MockElement | undefined
  findAll: (pred: (el: MockElement) => boolean) => MockElement[]
  findByType: (type: string) => MockElement[]
  findByRole: (role: string) => MockElement[]
  getAllText: () => string[]
  emit: (id: number, eventType: string, payload?: Partial<EventPayload>) => boolean
}

function createMockGlassHarness(): MockHarness {
  const elements = new Map<number, MockElement>()
  let rootId: number | null = null
  let focusedId: number | null = null

  const removeFromParent = (childId: number) => {
    const child = elements.get(childId)
    if (!child || child.parentId == null) return
    const parent = elements.get(child.parentId)
    if (parent) {
      parent.children = parent.children.filter((c) => c !== childId)
    }
    child.parentId = null
  }

  const renderer: NativeRenderer = {
    applyBatch(batchJson: string) {
      const ops = JSON.parse(batchJson) as Array<[string, ...unknown[]]>
      const destroyedIds: number[] = []
      for (const op of ops) {
        const [code] = op
        switch (code) {
          case "createElement": {
            const id = op[1] as number
            const type = op[2] as string
            elements.set(id, {
              id,
              type,
              parentId: null,
              children: [],
              style: {},
              text: null,
              events: new Set(),
              props: {},
            })
            break
          }
          case "destroyElement": {
            const id = op[1] as number
            const destroyRecursive = (target: number) => {
              const node = elements.get(target)
              if (!node) return
              removeFromParent(target)
              for (const cid of [...node.children]) {
                destroyRecursive(cid)
              }
              elements.delete(target)
              destroyedIds.push(target)
            }
            destroyRecursive(id)
            if (rootId === id) rootId = null
            break
          }
          case "appendChild": {
            const parentId = op[1] as number
            const childId = op[2] as number
            removeFromParent(childId)
            const parent = elements.get(parentId)
            const child = elements.get(childId)
            if (parent && child) {
              parent.children.push(childId)
              child.parentId = parentId
            }
            break
          }
          case "insertBefore": {
            const parentId = op[1] as number
            const childId = op[2] as number
            const beforeId = op[3] as number
            removeFromParent(childId)
            const parent = elements.get(parentId)
            const child = elements.get(childId)
            if (parent && child) {
              const idx = parent.children.indexOf(beforeId)
              if (idx >= 0) parent.children.splice(idx, 0, childId)
              else parent.children.push(childId)
              child.parentId = parentId
            }
            break
          }
          case "setStyle": {
            const id = op[1] as number
            const style = op[2] as Record<string, unknown>
            const node = elements.get(id)
            if (node) node.style = style
            break
          }
          case "setText": {
            const id = op[1] as number
            const content = op[2] as string
            const node = elements.get(id)
            if (node) node.text = content
            break
          }
          case "setEventListener": {
            const id = op[1] as number
            const eventType = op[2] as string
            const hasHandler = Boolean(op[3])
            const node = elements.get(id)
            if (node) {
              if (hasHandler) node.events.add(eventType)
              else node.events.delete(eventType)
            }
            break
          }
          case "setRoot": {
            rootId = op[1] as number
            break
          }
          case "setCustomProp": {
            const id = op[1] as number
            const key = op[2] as string
            const value = op[3]
            const node = elements.get(id)
            if (node) {
              if (value === null || value === undefined) {
                delete node.props[key]
              } else {
                node.props[key] = value
              }
            }
            break
          }
          case "setKeyboardFocusDim":
            break
        }
      }
      return destroyedIds
    },
    focusElement(id: number) { focusedId = id },
    getFocusedElementId() { return focusedId },
    focusNext() {},
    focusPrevious() {},
    focusNextWithin() {},
    focusPreviousWithin() {},
    blur() {},
  }

  const root = createRoot(renderer)

  const render = (node: React.ReactNode) => {
    flushSync(() => root.render(node))
  }

  const unmount = () => {
    flushSync(() => root.unmount())
  }

  const reachableIds = (): number[] => {
    if (rootId == null) return []
    const out: number[] = []
    const walk = (id: number) => {
      const el = elements.get(id)
      if (!el) return
      out.push(id)
      for (const cid of el.children) walk(cid)
    }
    walk(rootId)
    return out
  }

  const findAll = (pred: (el: MockElement) => boolean): MockElement[] => {
    const out: MockElement[] = []
    for (const id of reachableIds()) {
      const el = elements.get(id)
      if (el && pred(el)) out.push(el)
    }
    return out
  }

  const getAllText = (): string[] =>
    findAll((el) => el.text !== null && el.text.length > 0).map((el) => el.text!)

  const emit = (
    id: number,
    eventType: string,
    partial: Partial<EventPayload> = {}
  ): boolean => {
    let handled = false
    flushSync(() => {
      handled = handleGpuixEvent(
        {
          elementId: id,
          eventType,
          ...partial,
        },
        renderer
      )
    })
    return handled
  }

  return {
    renderer,
    render,
    unmount,
    getRootId: () => rootId,
    getElement: (id) => elements.get(id),
    findAll,
    findByType: (type) => findAll((el) => el.type === type),
    findByRole: (role) => findAll((el) => el.props.role === role),
    getAllText,
    emit,
  }
}

describe("Liquid Glass (@gpuix/react)", () => {
  it("updates accessibility preferences and preserves them through nested providers", () => {
    const h = createMockGlassHarness()
    try {
      for (const reduce of [false, true, false]) {
        h.render(
          <GlassProvider reducedMotion={reduce} reducedTransparency={reduce}>
            <GlassProvider appearance="dark" reducedMotion={false}>
              <GlassButton reducedMotion={false}>Save</GlassButton>
              <GlassSwitch />
            </GlassProvider>
          </GlassProvider>
        )
        for (const glass of h.findByType("glass")) {
          expect(!!glass.props.reducedMotion).toBe(reduce)
          expect(!!glass.props.reducedTransparency).toBe(reduce)
          expect(glass.props.surfaceColor).toBe(GLASS_SURFACES.dark.surfaceColor)
        }
        const moving = h.findAll((el) => !!el.props.motionPosition)
        expect(moving).toHaveLength(1)
        expect(moving[0]!.props.motionPosition).toEqual({ x: 2, y: 2 })
      }
    } finally {
      h.unmount()
    }
  })

  it("drags the switch, commits once on release, and keeps normal clicks", () => {
    const h = createMockGlassHarness()
    const changes: boolean[] = []
    try {
      h.render(<GlassSwitch onCheckedChange={(value) => changes.push(value)} />)
      const id = h.findByRole("switch")[0]!.id
      h.emit(id, "mouseDown", { button: 2, x: 100 })
      h.emit(id, "mouseMove", { pressedButton: 2, x: 150 })
      expect(h.findByType("glass")[0]!.props.motionPosition).toEqual({ x: 2, y: 2 })
      h.emit(id, "mouseDown", { button: 0, x: 100 })
      h.emit(id, "mouseMove", { pressedButton: 0, x: 114 })
      expect(h.findByType("glass")[0]!.props.motionPosition).toEqual({ x: 16, y: 2 })
      expect(changes).toEqual([])
      h.emit(id, "mouseUp", { button: 2 })
      h.emit(id, "mouseUp", { button: 0, x: 160 })
      h.emit(id, "click", { button: 0 })
      expect(changes).toEqual([true])
      expect(h.findByType("glass")[0]!.props.motionPosition).toEqual({ x: 22, y: 2 })
      h.emit(id, "mouseDown", { button: 0, x: 130 })
      h.emit(id, "mouseUp", { button: 0, x: 131 })
      h.emit(id, "click", { button: 0 })
      expect(changes).toEqual([true, false])
    } finally { h.unmount() }
  })

  it("cancels a switch gesture when disabled, even if re-enabled before release", () => {
    for (const distance of [0, 14]) {
      const h = createMockGlassHarness()
      const changes: boolean[] = []
      const render = (disabled: boolean) => h.render(
        <GlassSwitch disabled={disabled} onCheckedChange={(value) => changes.push(value)} />
      )
      try {
        render(false)
        const id = h.findByRole("switch")[0]!.id
        h.emit(id, "mouseDown", { button: 0, x: 100 })
        h.emit(id, "mouseMove", { pressedButton: 0, x: 100 + distance })
        expect(h.findByType("glass")[0]!.props.pressed).toBe(true)
        render(true)
        expect(h.findByType("glass")[0]!.props.pressed).toBe(false)
        render(false)
        h.emit(id, "mouseMove", { pressedButton: 0, x: 120 })
        expect(h.findByType("glass")[0]!.props.motionPosition).toEqual({ x: 2, y: 2 })
        h.emit(id, "mouseUp", { button: 0, x: 120 })
        h.emit(id, "click", { button: 0 })
        expect(changes).toEqual([])
        h.emit(id, "mouseDown", { button: 0, x: 100 })
        h.emit(id, "mouseUp", { button: 0, x: 100 })
        h.emit(id, "click", { button: 0 })
        expect(changes).toEqual([true])
      } finally { h.unmount() }
    }
  })

  it("honors cancelled Enter and Space events", () => {
    const h = createMockGlassHarness()
    const click = vi.fn()
    try {
      h.render(<GlassButton onClick={click}
        onKeyDown={(event) => event.preventDefault()}
        onKeyUp={(event) => event.preventDefault()}>Cancel</GlassButton>)
      const button = h.findByRole("button")[0]!
      h.emit(button.id, "keyDown", { key: "enter" })
      h.emit(button.id, "keyUp", { key: "space" })
      expect(click).not.toHaveBeenCalled()
    } finally {
      h.unmount()
    }
  })

  it("does not spring the slider thumb from a guessed width before layout", () => {
    const h = createMockGlassHarness()
    try {
      h.render(<GlassRangeSlider defaultValue={50} style={{ flexGrow: 1 }} />)
      expect(h.findByType("glass")[0]!.props.motionPosition ?? undefined).toBeUndefined()
      h.emit(h.findByRole("slider")[0]!.id, "layout", { x: 0, width: 600 })
      const position = h.findByType("glass")[0]!.props.motionPosition
      expect(position.y).toBe(4)
      expect(position.x).toBeGreaterThan(200)
    } finally {
      h.unmount()
    }
  })

  it("ignores non-primary slider presses and releases", () => {
    const h = createMockGlassHarness()
    const change = vi.fn()
    try {
      h.render(<GlassRangeSlider defaultValue={20} onValueChange={change} />)
      const slider = h.findByRole("slider")[0]!
      h.emit(slider.id, "layout", { x: 100, width: 236 })
      h.emit(slider.id, "mouseDown", { button: 2, x: 318 })
      h.emit(slider.id, "mouseMove", { pressedButton: 2, x: 218 })
      expect(change).not.toHaveBeenCalled()
      h.emit(slider.id, "mouseDown", { button: 0, x: 218 })
      h.emit(slider.id, "mouseUp", { button: 2 })
      h.emit(slider.id, "mouseMove", { pressedButton: 0, x: 318 })
      expect(change.mock.calls.map(([value]) => value)).toEqual([50, 100])
    } finally {
      h.unmount()
    }
  })

  it("lets optics override component presets, and explicit props override optics", () => {
    const h = createMockGlassHarness()
    try {
      h.render(
        <div>
          <GlassLayer optics={{ refract: 50, shadowOpacity: 0.4 }} shadowOpacity={0.3} />
          <GlassButton optics={{ refract: 51, tintAlpha: 0.3 }}>Go</GlassButton>
          <GlassCard optics={{ blur: 4, frost: 0.5 }}>Card</GlassCard>
          <GlassButton variant="tinted">Tinted</GlassButton>
          <GlassButton variant="prominent" accentColor="#ff2d55">Go</GlassButton>
        </div>
      )
      const [layer, button, card, tinted, prominent] = h.findByType("glass")
      // The button preset must not flatten the tinted frost, and leaves blur to
      // native's tinted default.
      expect(tinted!.props.frost).toBe(0.24)
      expect(tinted!.props.blur).toBeUndefined()
      // An opaque prominent surface keeps the accent behind its white text.
      expect(prominent!.props.surfaceColor).toBe("#ff2d55")
      expect(button!.props.surfaceColor).toBe(GLASS_SURFACES.light.surfaceColor)
      // The clear preset sets refract 37 and shadowOpacity 0.14.
      expect(layer!.props.refract).toBe(50)
      expect(layer!.props.shadowOpacity).toBe(0.3)
      // The button preset sets refract 37 and the clear variant tintAlpha 0.08.
      expect(button!.props.refract).toBe(51)
      expect(button!.props.tintAlpha).toBe(0.3)
      expect(button!.props.interactive).toBe(true)
      // The card preset sets blur 18 and frost 0.12.
      expect(card!.props.blur).toBe(4)
      expect(card!.props.frost).toBe(0.5)
    } finally {
      h.unmount()
    }
  })

  it("forwards intrinsic <glass> props, nested optics, styles, and events", () => {
    const h = createMockGlassHarness()
    const clicks: number[] = []
    try {
      h.render(
        <glass
          material="clear"
          bendMode="bezel"
          cohesion={16}
          cohesionGroup="pill-group"
          optics={{ refract: 44, bezelDepth: 14, dispersion: 0.18 }}
          style={{ width: 140, height: 44, borderRadius: 22 }}
          onClick={() => clicks.push(1)}
          onLayout={() => {}}
        >
          <text>Refract</text>
        </glass>
      )

      const glassNodes = h.findByType("glass")
      expect(glassNodes).toHaveLength(1)
      const g = glassNodes[0]!
      expect(g.props.material).toBe("clear")
      expect(g.props.bendMode).toBe("bezel")
      expect(g.props.cohesion).toBe(16)
      expect(g.props.cohesionGroup).toBe("pill-group")
      expect(g.props.optics).toEqual({
        refract: 44,
        bezelDepth: 14,
        dispersion: 0.18,
      })
      expect(g.style.borderRadius).toBe(22)
      expect(g.events.has("click")).toBe(true)
      expect(g.events.has("layout")).toBe(true)

      h.emit(g.id, "click", { button: 0 })
      expect(clicks).toEqual([1])
      expect(h.getAllText()).toEqual(["Refract"])
    } finally {
      h.unmount()
    }
  })

  it("propagates GlassProvider light and dark surface tokens into GlassLayer", () => {
    const h = createMockGlassHarness()
    try {
      h.render(
        <GlassProvider appearance="dark">
          <GlassLayer variant="tinted" blur={12}>
            <text>Dark Surface</text>
          </GlassLayer>
        </GlassProvider>
      )
      const darkGlass = h.findByType("glass")[0]!
      expect(darkGlass.props.material).toBe("tinted")
      expect(darkGlass.props.surfaceColor).toBe(GLASS_SURFACES.dark.surfaceColor)
      expect(darkGlass.props.tintColor).toBe(GLASS_SURFACES.dark.tintColor)
      expect(darkGlass.props.tintAlpha).toBe(0.12)
      expect(darkGlass.props.borderColor).toBe(GLASS_SURFACES.dark.borderColor)

      h.render(
        <GlassProvider appearance="light">
          <GlassLayer variant="tinted" blur={12}>
            <text>Light Surface</text>
          </GlassLayer>
        </GlassProvider>
      )
      const lightGlass = h.findByType("glass")[0]!
      expect(lightGlass.props.surfaceColor).toBe(GLASS_SURFACES.light.surfaceColor)
      expect(lightGlass.props.tintColor).toBe(GLASS_SURFACES.light.tintColor)
      expect(lightGlass.props.tintAlpha).toBe(0.24)

      // Default clear variant and material="tinted" override preserve translucent tintAlpha.
      h.render(
        <GlassProvider appearance="light">
          <div>
            <GlassLayer blur={10} frost={0.1}>
              <text>Clear Glass</text>
            </GlassLayer>
            <GlassLayer material="tinted" blur={12}>
              <text>Tinted Override</text>
            </GlassLayer>
          </div>
        </GlassProvider>
      )
      const layers = h.findByType("glass")
      expect(layers[0]!.props.material).toBe("clear")
      expect(layers[0]!.props.tintAlpha).toBe(0.06)
      expect(layers[1]!.props.material).toBe("tinted")
      expect(layers[1]!.props.tintAlpha).toBe(0.24)
    } finally {
      h.unmount()
    }
  })

  it("handles GlassButton variants, clicks, disabled state, and keyboard activation", () => {
    const h = createMockGlassHarness()
    const onClick = vi.fn()
    try {
      h.render(
        <div style={{ display: "flex", flexDirection: "row", gap: 8 }}>
          <GlassButton variant="prominent" accentColor="#ff3b30" onClick={onClick}>
            Save
          </GlassButton>
          <GlassButton disabled onClick={onClick}>
            Locked
          </GlassButton>
        </div>
      )

      const buttons = h.findByRole("button")
      expect(buttons).toHaveLength(2)
      expect(buttons[0]!.type).toBe("glass")
      expect(buttons[0]!.props.tintColor).toBe("#ff3b30")
      expect(buttons[0]!.props.interactive).toBe(true)
      expect(buttons[1]!.props["aria-disabled"]).toBe(true)
      expect(buttons[1]!.props.tabIndex).toBe(-1)

      h.emit(buttons[0]!.id, "click")
      h.emit(buttons[0]!.id, "keyDown", { key: "enter" })
      // Like a DOM button: a held Enter does not repeat, and Space clicks on release.
      h.emit(buttons[0]!.id, "keyDown", { key: "enter", isHeld: true })
      h.emit(buttons[0]!.id, "keyDown", { key: "space" })
      expect(onClick).toHaveBeenCalledTimes(2)
      h.emit(buttons[0]!.id, "keyUp", { key: "space" })
      expect(onClick).toHaveBeenCalledTimes(3)

      h.emit(buttons[1]!.id, "click")
      h.emit(buttons[1]!.id, "keyDown", { key: "enter" })
      expect(onClick).toHaveBeenCalledTimes(3)
    } finally {
      h.unmount()
    }
  })

  it("renders GlassCard with radial refraction preset and card hierarchy", () => {
    const h = createMockGlassHarness()
    try {
      h.render(
        <GlassCard elevation="high" blur={22}>
          <GlassCardHeader>
            <GlassCardTitle>Telemetry</GlassCardTitle>
            <GlassCardDescription>Live fabric density metrics</GlassCardDescription>
          </GlassCardHeader>
          <GlassCardContent>
            <text>Body content</text>
          </GlassCardContent>
          <GlassCardFooter>
            <GlassButton size="sm">Inspect</GlassButton>
          </GlassCardFooter>
        </GlassCard>
      )

      const glassNodes = h.findByType("glass")
      expect(glassNodes.length).toBe(2)
      const card = glassNodes[0]!
      expect(card.props.bendMode).toBe("radial")
      expect(card.props.bevel).toBe(24)
      expect(card.props.tintAlpha).toBe(0.12)
      expect(card.props.blur).toBe(22)
      expect(card.props.shadowOpacity).toBe(0.24)
      expect(h.getAllText()).toEqual([
        "Telemetry",
        "Live fabric density metrics",
        "Body content",
        "Inspect",
      ])
    } finally {
      h.unmount()
    }
  })

  it("switches GlassTabs via click/keyboard and positions GlassLens from layout bounds", () => {
    const h = createMockGlassHarness()
    try {
      h.render(
        <GlassTabs defaultValue="first">
          <GlassTabList>
            <GlassLens />
            <GlassTab value="first">Overview</GlassTab>
            <GlassTab value="second">Shaders</GlassTab>
            <GlassTab value="third" disabled>
              Disabled
            </GlassTab>
          </GlassTabList>
          <GlassTabPanel value="first">
            <text>Panel 1</text>
          </GlassTabPanel>
          <GlassTabPanel value="second">
            <text>Panel 2</text>
          </GlassTabPanel>
          <GlassTabPanel value="third">
            <text>Panel 3</text>
          </GlassTabPanel>
        </GlassTabs>
      )

      expect(h.getAllText()).toContain("Panel 1")
      expect(h.getAllText()).not.toContain("Panel 2")

      const tabList = h.findByRole("tablist")[0]!
      const tabs = h.findByRole("tab")
      expect(tabs).toHaveLength(3)
      expect(tabs[0]!.props["aria-selected"]).toBe(true)
      expect(tabs[1]!.props["aria-selected"]).toBe(false)

      // Before layout measurement, GlassLens waits cleanly; after layout reports, it renders a bezel lens.
      h.emit(tabList.id, "layout", { x: 20, y: 10, width: 240, height: 42 })
      h.emit(tabs[0]!.id, "layout", { x: 24, y: 14, width: 88, height: 34 })
      h.emit(tabs[1]!.id, "layout", { x: 116, y: 14, width: 80, height: 34 })

      const bezelLenses = h
        .findByType("glass")
        .filter((el) => el.props.bendMode === "bezel")
      expect(bezelLenses).toHaveLength(1)

      // Click second tab.
      h.emit(tabs[1]!.id, "click")
      expect(h.getAllText()).toContain("Panel 2")
      expect(h.getAllText()).not.toContain("Panel 1")
      expect(h.findByRole("tab")[1]!.props["aria-selected"]).toBe(true)

      // Keyboard ArrowRight wraps around disabled third tab back to first.
      h.emit(tabs[1]!.id, "keyDown", { key: "ArrowRight" })
      expect(h.getAllText()).toContain("Panel 1")
      expect(h.renderer.getFocusedElementId?.()).toBe(tabs[0]!.id)
      h.emit(h.renderer.getFocusedElementId!()!, "keyDown", { key: "ArrowRight" })
      expect(h.getAllText()).toContain("Panel 2")
      expect(h.renderer.getFocusedElementId?.()).toBe(tabs[1]!.id)
    } finally {
      h.unmount()
    }
  })

  it("toggles GlassSwitch / Switch by pointer click and keyboard", () => {
    const h = createMockGlassHarness()
    const changes: boolean[] = []
    try {
      h.render(
        <div>
          <GlassSwitch defaultChecked={false} onCheckedChange={(v) => changes.push(v)} />
          <Switch checked={true} disabled onCheckedChange={(v) => changes.push(v)} />
        </div>
      )

      const switches = h.findByRole("switch")
      expect(switches).toHaveLength(2)
      expect(switches[0]!.props["aria-checked"]).toBe(false)
      expect(switches[1]!.props["aria-checked"]).toBe(true)
      expect(switches[1]!.props["aria-disabled"]).toBe(true)

      h.emit(switches[0]!.id, "click")
      expect(h.findByRole("switch")[0]!.props["aria-checked"]).toBe(true)

      h.emit(switches[0]!.id, "keyDown", { key: "space" })
      expect(h.findByRole("switch")[0]!.props["aria-checked"]).toBe(false)
      // A held key repeats keyDown; it must not keep toggling.
      h.emit(switches[0]!.id, "keyDown", { key: "space", isHeld: true })
      expect(changes).toEqual([true, false])

      // Disabled switch ignores click and keyboard.
      h.emit(switches[1]!.id, "click")
      h.emit(switches[1]!.id, "keyDown", { key: "Enter" })
      expect(changes).toEqual([true, false])
    } finally {
      h.unmount()
    }
  })

  it("updates GlassRangeSlider / RangeSlider via pointer scrub and keyboard", () => {
    const h = createMockGlassHarness()
    const values: number[] = []
    try {
      h.render(
        <RangeSlider
          defaultValue={20}
          min={0}
          max={100}
          step={5}
          style={{ width: 236 }}
          onValueChange={(v) => values.push(v)}
        />
      )

      const slider = h.findByRole("slider")[0]!
      expect(slider.props["aria-valuemin"]).toBe(0)
      expect(slider.props["aria-valuemax"]).toBe(100)
      expect(slider.props["aria-valuenow"]).toBe(20)

      // Simulate keyboard step + Home/End clamping.
      h.emit(slider.id, "keyDown", { key: "ArrowRight" })
      expect(h.findByRole("slider")[0]!.props["aria-valuenow"]).toBe(25)

      h.emit(slider.id, "keyDown", { key: "End" })
      expect(h.findByRole("slider")[0]!.props["aria-valuenow"]).toBe(100)

      h.emit(slider.id, "keyDown", { key: "Home" })
      expect(h.findByRole("slider")[0]!.props["aria-valuenow"]).toBe(0)

      // Simulate track layout + pointer scrub to midpoint (100 + 118 = 218 -> 50%).
      h.emit(slider.id, "layout", { x: 100, y: 50, width: 236, height: 32 })
      h.emit(slider.id, "mouseDown", { x: 218, y: 66, button: 0 })
      expect(h.findByRole("slider")[0]!.props["aria-valuenow"]).toBe(50)

      h.emit(slider.id, "mouseMove", { x: 318, y: 66, pressedButton: 0 })
      expect(h.findByRole("slider")[0]!.props["aria-valuenow"]).toBe(100)
      h.emit(slider.id, "mouseUp", { x: 318, y: 66, button: 0 })

      expect(values).toEqual([25, 100, 0, 50, 100])
    } finally {
      h.unmount()
    }
  })

  it("opens and closes GlassDialog with frosted radial popup surface", () => {
    const h = createMockGlassHarness()
    try {
      function Demo() {
        const [open, setOpen] = useState(false)
        return (
          <div>
            <GlassDialog open={open} onOpenChange={setOpen}>
              <GlassDialogTrigger>Open Modal</GlassDialogTrigger>
              <GlassDialogPortal>
                <GlassDialogBackdrop />
                <GlassDialogPopup>
                  <GlassDialogTitle>Optical Settings</GlassDialogTitle>
                  <GlassDialogDescription>Refracts layers behind dialog</GlassDialogDescription>
                  <GlassDialogClose>Close Modal</GlassDialogClose>
                </GlassDialogPopup>
              </GlassDialogPortal>
            </GlassDialog>
          </div>
        )
      }

      h.render(<Demo />)
      expect(h.getAllText()).toEqual(["Open Modal"])
      expect(h.findByRole("dialog")).toHaveLength(0)

      const trigger = h.findByRole("button")[0]!
      h.emit(trigger.id, "click")

      expect(h.findByRole("dialog")).toHaveLength(1)
      expect(h.getAllText()).toContain("Optical Settings")
      const radialPopupGlass = h
        .findByType("glass")
        .filter((el) => el.props.bendMode === "radial")
      expect(radialPopupGlass).toHaveLength(1)

      const closeButton = h
        .findByRole("button")
        .find((el) => el.id !== trigger.id)!
      h.emit(closeButton.id, "click")

      expect(h.findByRole("dialog")).toHaveLength(0)
      expect(h.getAllText()).toEqual(["Open Modal"])
    } finally {
      h.unmount()
    }
  })
})

const describeNative = hasNativeTestRenderer ? describe : describe.skip

describeNative("Liquid Glass native GPUI integration", () => {
  it("toggles a switch and drags a slider from the glass knob itself", () => {
    const { render, renderer, unmount } = createTestRoot({ width: 480, height: 200 })
    try {
      const switches: boolean[] = []
      const values: number[] = []
      render(
        <div style={{ display: "flex", flexDirection: "column", gap: 24, padding: 24 }}>
          <GlassSwitch onCheckedChange={(checked) => switches.push(checked)} />
          <GlassRangeSlider
            defaultValue={0}
            style={{ width: 236 }}
            onValueChange={(value) => values.push(value)}
          />
        </div>
      )
      const [knob, thumb] = renderer.findByType("glass")
      const knobBounds = renderer.getElementBounds(knob!.id)!
      const thumbBounds = renderer.getElementBounds(thumb!.id)!

      // The press lands on the knob, which covers half the switch.
      renderer.nativeSimulateClick(
        knobBounds.x + knobBounds.width / 2,
        knobBounds.y + knobBounds.height / 2
      )
      expect(switches).toEqual([true])

      // Grab the thumb and drag it to the far end of the track.
      const y = thumbBounds.y + thumbBounds.height / 2
      renderer.nativeSimulateMouseDown(thumbBounds.x + thumbBounds.width / 2, y)
      renderer.nativeSimulateMouseMove(thumbBounds.x + 400, y, 0)
      renderer.nativeSimulateMouseUp(thumbBounds.x + 400, y)
      expect(values.at(-1)).toBe(100)
    } finally {
      unmount()
    }
  })

  it("lays out and paints <glass> buttons and cards in TestGpuixRenderer", () => {
    const { render, renderer, unmount } = createTestRoot({ width: 480, height: 320 })
    try {
      let clicks = 0
      render(
        <div
          style={{
            width: 480,
            height: 320,
            display: "flex",
            flexDirection: "column",
            gap: 16,
            padding: 20,
            backgroundColor: "#1d4ed8",
          }}
        >
          <GlassCard style={{ width: 320 }}>
            <GlassCardTitle>Native Card</GlassCardTitle>
            <GlassButton onClick={() => clicks++}>Tap Glass</GlassButton>
          </GlassCard>
        </div>
      )

      const glassNodes = renderer.findByType("glass")
      expect(glassNodes.length).toBe(2)
      const btnBounds = renderer.getElementBounds(glassNodes[1]!.id)
      expect(btnBounds).not.toBeNull()
      renderer.nativeSimulateClick(
        btnBounds!.x + btnBounds!.width * 0.5,
        btnBounds!.y + btnBounds!.height * 0.5
      )
      expect(clicks).toBe(1)
    } finally {
      unmount()
    }
  })
})
