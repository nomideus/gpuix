import { createSignal } from "solid-js"
import { describe, expect, it } from "bun:test"
import {
  GlassButton,
  GlassCard,
  GlassDialog,
  GlassDialogBackdrop,
  GlassDialogClose,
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
} from "../index.js"
import { createTestRoot, hasNativeTestRenderer } from "../testing.js"
import { createRoot } from "../root.js"
import type { NativeRenderer } from "@gpuix/native/host"

describe("Solid glass host contracts", () => {
  it("does not spring the slider thumb from a guessed width before layout", () => {
    const elements = new Map<number, { type: string; props: Record<string, any> }>()
    const root = createRoot({
      applyBatch(json: string) {
        for (const [op, id, key, value] of JSON.parse(json)) {
          if (op === "createElement") elements.set(id, { type: key, props: {} })
          if (op === "setCustomProp") elements.get(id)!.props[key] = value
          if (op === "destroyElement") elements.delete(id)
        }
        return []
      },
    } as NativeRenderer)
    try {
      root.render(() => <GlassRangeSlider defaultValue={50} style={{ flexGrow: 1 }} />)
      root.flush()
      const thumb = () => [...elements.values()].find((el) => el.type === "glass")!.props
      expect(thumb().motionPosition ?? undefined).toBeUndefined()
      const slider = [...elements].find(([, el]) => el.props.role === "slider")![0]
      root.dispatch({ elementId: slider, eventType: "layout", x: 0, y: 0, width: 600, height: 32 })
      root.flush()
      const position = thumb().motionPosition
      expect(position.y).toBe(4)
      expect(position.x).toBeGreaterThan(200)
    } finally {
      root.unmount()
    }
  })

  it("cancels a switch gesture when disabled, even if re-enabled before release", () => {
    for (const distance of [0, 14]) {
      const elements = new Map<number, { type: string; props: Record<string, any> }>()
      const root = createRoot({
        applyBatch(json: string) {
          for (const [op, id, key, value] of JSON.parse(json)) {
            if (op === "createElement") elements.set(id, { type: key, props: {} })
            if (op === "setCustomProp") elements.get(id)!.props[key] = value
            if (op === "destroyElement") elements.delete(id)
          }
          return []
        },
      } as NativeRenderer)
      const [disabled, setDisabled] = createSignal(false)
      const changes: boolean[] = []
      try {
        root.render(() => <GlassSwitch disabled={disabled()} onCheckedChange={(value) => changes.push(value)} />)
        const id = [...elements].find(([, el]) => el.props.role === "switch")![0]
        const lens = () => [...elements.values()].find((el) => el.type === "glass")!.props
        root.dispatch({ elementId: id, eventType: "mouseDown", button: 0, x: 100 })
        root.dispatch({ elementId: id, eventType: "mouseMove", pressedButton: 0, x: 100 + distance })
        root.flush()
        expect(lens().pressed).toBe(true)
        setDisabled(true)
        root.flush()
        expect(lens().pressed).toBe(false)
        setDisabled(false)
        root.dispatch({ elementId: id, eventType: "mouseMove", pressedButton: 0, x: 120 })
        root.flush()
        expect(lens().motionPosition).toEqual({ x: 2, y: 2 })
        root.dispatch({ elementId: id, eventType: "mouseUp", button: 0, x: 120 })
        root.dispatch({ elementId: id, eventType: "click", button: 0 })
        expect(changes).toEqual([])
        root.dispatch({ elementId: id, eventType: "mouseDown", button: 0, x: 100 })
        root.dispatch({ elementId: id, eventType: "mouseUp", button: 0, x: 100 })
        root.dispatch({ elementId: id, eventType: "click", button: 0 })
        expect(changes).toEqual([true])
      } finally { root.unmount() }
    }
  })

  it("reactively applies accessibility preferences through nested providers", () => {
    const elements = new Map<number, { type: string; props: Record<string, any> }>()
    const root = createRoot({
      applyBatch(json: string) {
        for (const [op, id, key, value] of JSON.parse(json)) {
          if (op === "createElement") elements.set(id, { type: key, props: {} })
          if (op === "setCustomProp") elements.get(id)!.props[key] = value
          if (op === "destroyElement") elements.delete(id)
        }
        return []
      },
    } as NativeRenderer)
    const [reduce, setReduce] = createSignal(false)
    try {
      root.render(() => (
        <GlassProvider reducedMotion={reduce()} reducedTransparency={reduce()}>
          <GlassProvider appearance="dark" reducedMotion={false}>
            <GlassButton reducedMotion={false}>Save</GlassButton>
            <GlassSwitch />
          </GlassProvider>
        </GlassProvider>
      ))
      for (const value of [false, true, false]) {
        setReduce(value)
        root.flush()
        const glass = [...elements.values()].filter((el) => el.type === "glass")
        expect(glass.length).toBe(2)
        for (const el of glass) {
          expect(!!el.props.reducedMotion).toBe(value)
          expect(!!el.props.reducedTransparency).toBe(value)
        }
        const moving = [...elements.values()].filter((el) => el.props.motionPosition)
        expect(moving.length).toBe(1)
        expect(moving[0]!.props.motionPosition).toEqual({ x: 2, y: 2 })
      }
    } finally {
      root.unmount()
    }
  })

  it("honors cancellation, moves tab focus, and ignores secondary slider buttons", () => {
    const roles = new Map<number, string>()
    let focused: number | null = null
    const renderer: NativeRenderer = {
      applyBatch(json) {
        for (const [op, id, key, value] of JSON.parse(json)) {
          if (op === "setCustomProp" && key === "role") roles.set(id, value)
        }
        return []
      },
      focusElement(id) { focused = id },
      getFocusedElementId() { return focused },
      focusNext() {}, focusPrevious() {}, focusNextWithin() {}, focusPreviousWithin() {}, blur() {},
    }
    const root = createRoot(renderer)
    let clicks = 0
    const selections: string[] = []
    const values: number[] = []
    const switches: boolean[] = []
    try {
      root.render(() => (
        <div>
          <GlassButton onClick={() => clicks++}
            onKeyDown={(e) => e.preventDefault()} onKeyUp={(e) => e.preventDefault()}>Cancel</GlassButton>
          <GlassTabs defaultValue="one" onValueChange={(value) => selections.push(value)}>
            <GlassTab value="one">One</GlassTab>
            <GlassTab value="off" disabled>Off</GlassTab>
            <GlassTab value="two">Two</GlassTab>
          </GlassTabs>
          <GlassRangeSlider defaultValue={20} onValueChange={(value) => values.push(value)} />
          <GlassSwitch onCheckedChange={(value) => switches.push(value)} />
        </div>
      ))
      const ids = (role: string) => [...roles].filter(([, value]) => value === role).map(([id]) => id)
      const button = ids("button")[0]!
      root.dispatch({ elementId: button, eventType: "keyDown", key: "enter" })
      root.dispatch({ elementId: button, eventType: "keyUp", key: "space" })
      expect(clicks).toBe(0)
      const tabs = ids("tab")
      root.dispatch({ elementId: tabs[0]!, eventType: "keyDown", key: "right" })
      expect(renderer.getFocusedElementId!()).toBe(tabs[2]!)
      root.dispatch({ elementId: renderer.getFocusedElementId!()!, eventType: "keyDown", key: "right" })
      expect(renderer.getFocusedElementId!()).toBe(tabs[0]!)
      expect(selections).toEqual(["two", "one"])
      const slider = ids("slider")[0]!
      root.dispatch({ elementId: slider, eventType: "layout", x: 100, y: 0, width: 236, height: 32 })
      root.dispatch({ elementId: slider, eventType: "mouseDown", button: 2, x: 318 })
      root.dispatch({ elementId: slider, eventType: "mouseMove", pressedButton: 2, x: 218 })
      expect(values).toEqual([])
      root.dispatch({ elementId: slider, eventType: "mouseDown", button: 0, x: 218 })
      root.dispatch({ elementId: slider, eventType: "mouseUp", button: 2 })
      root.dispatch({ elementId: slider, eventType: "mouseMove", pressedButton: 0, x: 318 })
      expect(values).toEqual([50, 100])
      const switchId = ids("switch")[0]!
      root.dispatch({ elementId: switchId, eventType: "mouseDown", button: 2, x: 100 })
      root.dispatch({ elementId: switchId, eventType: "mouseMove", pressedButton: 2, x: 150 })
      root.dispatch({ elementId: switchId, eventType: "mouseUp", button: 2 })
      expect(switches).toEqual([])
      root.dispatch({ elementId: switchId, eventType: "mouseDown", button: 0, x: 100 })
      root.dispatch({ elementId: switchId, eventType: "mouseMove", pressedButton: 0, x: 114 })
      expect(switches).toEqual([])
      root.dispatch({ elementId: switchId, eventType: "mouseUp", button: 0, x: 160 })
      root.dispatch({ elementId: switchId, eventType: "click", button: 0 })
      expect(switches).toEqual([true])
      root.dispatch({ elementId: switchId, eventType: "mouseDown", button: 0, x: 130 })
      root.dispatch({ elementId: switchId, eventType: "mouseUp", button: 0, x: 131 })
      root.dispatch({ elementId: switchId, eventType: "click", button: 0 })
      expect(switches).toEqual([true, false])
    } finally {
      root.unmount()
    }
  })
})

describe.skipIf(!hasNativeTestRenderer)("Solid Liquid Glass", () => {
  it("lets optics override component presets, and explicit props override optics", () => {
    const app = createTestRoot({ width: 480, height: 320 })
    app.render(() => (
      <div>
        <GlassLayer optics={{ refract: 50, shadowOpacity: 0.4 }} shadowOpacity={0.3} />
        <GlassButton optics={{ refract: 51, tintAlpha: 0.3 }}>Go</GlassButton>
        <GlassCard optics={{ blur: 4, frost: 0.5 }}><text>Card</text></GlassCard>
        <GlassButton variant="tinted">Tinted</GlassButton>
        <GlassButton variant="prominent" accentColor="#ff2d55">Go</GlassButton>
      </div>
    ))
    const [layer, button, card, tinted, prominent] = app.renderer.findByType("glass")
    // The button preset must not flatten the tinted frost, and leaves blur to
    // native's tinted default.
    expect(tinted!.customProps?.frost).toBe(0.24)
    expect(tinted!.customProps?.blur).toBeUndefined()
    // An opaque prominent surface keeps the accent behind its white text.
    expect(prominent!.customProps?.surfaceColor).toBe("#ff2d55")
    expect(button!.customProps?.surfaceColor).toBe("#f7f9fc")
    // The clear preset sets refract 37 and shadowOpacity 0.14.
    expect(layer!.customProps?.refract).toBe(50)
    expect(layer!.customProps?.shadowOpacity).toBe(0.3)
    // The button preset sets refract 37 and the clear variant tintAlpha 0.08.
    expect(button!.customProps?.refract).toBe(51)
    expect(button!.customProps?.tintAlpha).toBe(0.3)
    expect(button!.customProps?.interactive).toBe(true)
    // The card preset sets blur 18 and frost 0.12.
    expect(card!.customProps?.blur).toBe(4)
    expect(card!.customProps?.frost).toBe(0.5)
    app.unmount()
  })

  it("updates glass props and theme tokens reactively", () => {
    const [appearance, setAppearance] = createSignal<"light" | "dark">("light")
    const [refract, setRefract] = createSignal(20)
    const app = createTestRoot({ width: 320, height: 200 })
    app.render(() => (
      <GlassProvider appearance={appearance()}>
        <div>
          <GlassLayer refract={refract()} style={{ width: 100, height: 40 }} />
          <GlassLayer material="tinted" style={{ width: 100, height: 40 }} />
          <GlassButton variant="tinted">Tinted</GlassButton>
        </div>
      </GlassProvider>
    ))
    const [layer, tinted, button] = app.renderer.findByType("glass")
    expect(layer!.customProps?.surfaceColor).toBe("#f7f9fc")
    expect(tinted!.customProps?.tintAlpha).toBe(0.24)
    expect(button!.customProps?.tintAlpha).toBe(0.34)
    app.flushSync(() => {
      setAppearance("dark")
      setRefract(44)
    })
    const updated = app.renderer.getElement(layer!.id)!
    expect(updated.customProps?.surfaceColor).toBe("#0f172a")
    expect(updated.customProps?.refract).toBe(44)
    // Dark glass takes a lower tint, or the dark tint hides the backdrop.
    expect(app.renderer.getElement(tinted!.id)!.customProps?.tintAlpha).toBe(0.12)
    expect(app.renderer.getElement(button!.id)!.customProps?.tintAlpha).toBe(0.2)
    app.unmount()
  })

  it("activates a GlassButton on click, Enter down and Space up, not while disabled", () => {
    const [disabled, setDisabled] = createSignal(false)
    let clicks = 0
    const app = createTestRoot({ width: 320, height: 200 })
    app.render(() => (
      <GlassButton testId="go" disabled={disabled()} onClick={() => clicks++}>Go</GlassButton>
    ))
    const button = app.renderer.findByTestId("go")!
    expect(button.type).toBe("glass")
    const bounds = app.renderer.getElementBounds(button.id)!
    app.renderer.nativeSimulateClick(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2)
    app.renderer.nativeSimulateKeyDown(button.id, "enter")
    app.renderer.nativeSimulateKeyDown(button.id, "enter", true)
    app.renderer.nativeSimulateKeyDown(button.id, "space")
    expect(clicks).toBe(2)
    app.renderer.nativeSimulateKeyUp(button.id, "space")
    expect(clicks).toBe(3)

    app.flushSync(() => setDisabled(true))
    app.renderer.nativeSimulateClick(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2)
    app.renderer.nativeSimulateKeyDown(button.id, "enter")
    expect(clicks).toBe(3)
    expect(app.renderer.getElement(button.id)!.customProps?.interactive).toBe(false)
    app.unmount()
  })

  it("switches tabs by click and arrow keys and moves the lens", () => {
    const [value, setValue] = createSignal("one")
    const app = createTestRoot({ width: 480, height: 240 })
    app.render(() => (
      <GlassTabs value={value()} onValueChange={setValue}>
        <GlassTabList>
          <GlassLens />
          <GlassTab value="one">One</GlassTab>
          <GlassTab value="two">Two</GlassTab>
          <GlassTab value="off" disabled>Off</GlassTab>
        </GlassTabList>
        <GlassTabPanel value="one"><text>Panel one</text></GlassTabPanel>
        <GlassTabPanel value="two"><text>Panel two</text></GlassTabPanel>
      </GlassTabs>
    ))
    // Layout events land after the first paint; the lens appears once they do.
    const settle = () => {
      app.renderer.dispatchNativeEvents()
      app.renderer.flush()
      app.renderer.dispatchNativeEvents()
      app.renderer.flush()
    }
    settle()
    expect(app.renderer.findByType("glass")).toHaveLength(2)
    expect(app.renderer.getAllText()).toContain("Panel one")

    const tabOf = (label: string) => {
      let element = app.renderer.findByText(label)!
      while (element.customProps?.role !== "tab") element = app.renderer.getElement(element.parentId!)!
      return element
    }
    const two = tabOf("Two")
    const tabBounds = app.renderer.getElementBounds(two.id)!
    app.renderer.clockPause()
    app.renderer.nativeSimulateClick(
      tabBounds.x + tabBounds.width / 2,
      tabBounds.y + tabBounds.height / 2
    )
    expect(value()).toBe("two")
    expect(app.renderer.getAllText()).toContain("Panel two")

    // The lens animates onto the selected tab.
    settle()
    app.renderer.clockFastForward(1000)
    settle()
    const lens = app.renderer.findByType("glass")[1]!
    const lensBounds = app.renderer.getElementBounds(lens.id)!
    const twoNow = app.renderer.getElementBounds(two.id)!
    expect(lensBounds.x).toBeCloseTo(twoNow.x, 0)
    expect(lensBounds.width).toBeCloseTo(twoNow.width, 0)
    app.renderer.clockResume()

    // The disabled tab is skipped, so Right wraps back to the first tab.
    app.renderer.nativeSimulateKeyDown(two.id, "right")
    expect(value()).toBe("one")
    app.unmount()
  })

  it("toggles a switch and drags a slider from the glass knob itself", () => {
    const switches: boolean[] = []
    const values: number[] = []
    const app = createTestRoot({ width: 480, height: 200 })
    app.render(() => (
      <div style={{ display: "flex", flexDirection: "column", gap: 24, padding: 24 }}>
        <GlassSwitch onCheckedChange={(checked) => switches.push(checked)} />
        <GlassRangeSlider
          defaultValue={0}
          style={{ width: 236 }}
          onValueChange={(value) => values.push(value)}
        />
      </div>
    ))
    const [knob, thumb] = app.renderer.findByType("glass")
    const knobBounds = app.renderer.getElementBounds(knob!.id)!
    const thumbBounds = app.renderer.getElementBounds(thumb!.id)!

    // The press lands on the knob, which covers half the switch.
    app.renderer.nativeSimulateClick(
      knobBounds.x + knobBounds.width / 2,
      knobBounds.y + knobBounds.height / 2
    )
    expect(switches).toEqual([true])
    // A held key repeats keyDown; it must not keep toggling.
    const switchId = app.renderer.getElement(app.renderer.getElement(knob!.id)!.parentId!)!.parentId!
    expect(app.renderer.getElement(switchId)!.customProps?.role).toBe("switch")
    app.renderer.nativeSimulateKeyDown(switchId, "space", true)
    expect(switches).toEqual([true])

    // Grab the thumb and drag it past the far end of the track.
    const y = thumbBounds.y + thumbBounds.height / 2
    app.renderer.nativeSimulateMouseDown(thumbBounds.x + thumbBounds.width / 2, y)
    app.renderer.nativeSimulateMouseMove(thumbBounds.x + 400, y, 0)
    app.renderer.nativeSimulateMouseUp(thumbBounds.x + 400, y)
    expect(values.at(-1)).toBe(100)
    app.unmount()
  })

  it("opens a GlassDialog from its glass trigger and closes it from the glass close button", () => {
    const [open, setOpen] = createSignal(false)
    const app = createTestRoot({ width: 640, height: 480 })
    app.render(() => (
      <GlassDialog open={open()} onOpenChange={setOpen}>
        <GlassDialogTrigger testId="open">Open Modal</GlassDialogTrigger>
        <GlassDialogPortal>
          <GlassDialogBackdrop />
          <GlassDialogPopup>
            <GlassDialogTitle>Optical Settings</GlassDialogTitle>
            <GlassDialogClose testId="close">Close Modal</GlassDialogClose>
          </GlassDialogPopup>
        </GlassDialogPortal>
      </GlassDialog>
    ))
    const trigger = app.renderer.findByTestId("open")!
    expect(trigger.type).toBe("glass")
    app.renderer.nativeSimulateKeyDown(trigger.id, "enter")
    expect(open()).toBe(true)
    app.renderer.flush()
    expect(app.renderer.getAllText()).toContain("Optical Settings")
    expect(
      app.renderer.findByType("glass").filter((el) => el.customProps?.bendMode === "radial")
    ).toHaveLength(1)

    const close = app.renderer.findByTestId("close")!
    const bounds = app.renderer.getElementBounds(close.id)!
    app.renderer.nativeSimulateClick(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2)
    expect(open()).toBe(false)
    app.unmount()
  })
})
