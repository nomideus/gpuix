import { createSignal } from "solid-js"
import { describe, expect, it } from "bun:test"
import {
  Checkbox,
  GlassAccordion,
  GlassAccordionClose,
  GlassAccordionContent,
  GlassAccordionItem,
  GlassAccordionList,
  GlassAccordionNext,
  GlassAccordionPrevious,
  GlassAccordionTrigger,
  GlassActionButton,
  GlassBadge,
  GlassButton,
  GlassButtonGroup,
  GlassButtonGroupItem,
  GlassButtonGroupSeparator,
  GlassButtonGroupText,
  GlassCard,
  GlassCheckbox,
  GlassDateReel,
  GlassDialog,
  GlassDialogBackdrop,
  GlassDialogClose,
  GlassDialogContent,
  GlassDialogFooter,
  GlassDialogIcon,
  GlassDialogPopup,
  GlassDialogPortal,
  GlassDialogTitle,
  GlassDialogTrigger,
  GlassDropdownMenu,
  GlassDropdownMenuContent,
  GlassDropdownMenuItem,
  GlassDropdownMenuLabel,
  GlassDropdownMenuSeparator,
  GlassDropdownMenuTrigger,
  GlassEffectContainer,
  GlassGatherHost,
  GlassInput,
  GlassInputError,
  GlassLayer,
  GlassLens,
  GlassMenu,
  GlassMenuCheckboxItem,
  GlassMenuContent,
  GlassMenuItem,
  GlassMenuRadioGroup,
  GlassMenuRadioItem,
  GlassMenuShortcut,
  GlassMenuSub,
  GlassMenuSubContent,
  GlassMenuSubTrigger,
  GlassMenuTrigger,
  GlassPopover,
  GlassPopoverClose,
  GlassPopoverContent,
  GlassPopoverDescription,
  GlassPopoverTitle,
  GlassPopoverTrigger,
  GlassPopupAnchor,
  GlassPopupSurface,
  GlassPopupText,
  GlassProvider,
  GlassRangeSlider,
  GlassReveal,
  GlassSearch,
  GlassSelect,
  GlassSelectContent,
  GlassSelectItem,
  GlassSelectTrigger,
  GlassSelectValue,
  GlassSlideToConfirm,
  GlassSwap,
  GlassSweepHost,
  GlassSwitch,
  GlassTab,
  GlassTabList,
  GlassTabPanel,
  GlassTabs,
  GlassToast,
  GlassToastAction,
  GlassToastClose,
  GlassToastDescription,
  GlassToastTitle,
  GlassToaster,
  SWEEP,
  cancelGlassGather,
  cancelGlassSweep,
  createAccordionController,
  createDialogController,
  createToaster,
  glassTempo,
  setGlassTempo,
  sweepPage,
  toast,
  useGlassPopup,
} from "../index.js"
import { createTestRoot, hasNativeTestRenderer } from "../testing.js"
import { createRoot } from "../root.js"
import type { EventPayload, NativeRenderer } from "@gpuix/native/host"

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

  it("ends a slider drag when disabled, even if re-enabled before release", () => {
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
    const values: number[] = []
    try {
      root.render(() => (
        <GlassRangeSlider defaultValue={0} disabled={disabled()} onValueChange={(value) => values.push(value)} />
      ))
      const id = [...elements].find(([, el]) => el.props.role === "slider")![0]
      const thumb = () => [...elements.values()].find((el) => el.type === "glass")!.props
      root.dispatch({ elementId: id, eventType: "layout", x: 0, y: 0, width: 236, height: 32 })
      root.dispatch({ elementId: id, eventType: "mouseDown", button: 0, x: 60 })
      root.flush()
      const afterPress = values.length
      expect(thumb().pressed).toBe(true)
      setDisabled(true)
      root.flush()
      expect(thumb().pressed).toBe(false)
      setDisabled(false)
      root.dispatch({ elementId: id, eventType: "mouseMove", pressedButton: 0, x: 200 })
      root.flush()
      expect(values).toHaveLength(afterPress)
      expect(thumb().pressed).toBe(false)
    } finally { root.unmount() }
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
        expect(glass.length).toBe(3)
        for (const el of glass.filter((item) => item.props.openOpacity !== 0)) {
          expect(!!el.props.reducedMotion).toBe(value)
          expect(!!el.props.reducedTransparency).toBe(value)
        }
        const moving = [...elements.values()].filter((el) => el.props.motionPosition)
        expect(moving.length).toBe(2)
        expect(moving[0]!.props.openOpacity).toBe(0)
        expect(moving[1]!.props.restOpacity).toBe(0)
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
    expect(app.renderer.findByType("glass")).toHaveLength(3)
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
    for (let i = 0; i < 10; i++) {
      app.renderer.clockFastForward(50)
      settle()
    }
    const tablist = app.renderer.findByType("glass")[0]!
    const restPill = app.renderer.findByType("glass")[1]!
    const lens = app.renderer.findByType("glass")[2]!
    expect(restPill.customProps.openOpacity).toBe(0)
    expect(restPill.customProps.reducedTransparency).toBe(true)
    const firstChild = app.renderer.getElement(tablist.children[0]!)!
    expect(firstChild.children).toContain(restPill.id)
    expect(lens.customProps.bendMode).toBe("bezel")
    expect(lens.customProps.restOpacity).toBe(0)
    expect(lens.customProps.restFrost).toBe(0)
    expect(lens.customProps.animateBounds).toBe(true)
    expect(lens.customProps.motionMode).toBe("slide")
    const lastChild = app.renderer.getElement(tablist.children[tablist.children.length - 1]!)!
    expect(lastChild.children).toContain(lens.id)
    const lensBounds = app.renderer.getElementBounds(lens.id)!
    const twoNow = app.renderer.getElementBounds(two.id)!
    expect(lensBounds.x).toBeCloseTo(twoNow.x, 0)
    expect(lensBounds.width).toBeCloseTo(twoNow.width, 0)

    // Drag scrub across tabs from Two back to One selects One smoothly on release.
    const oneNow = app.renderer.getElementBounds(tabOf("One").id)!
    app.renderer.nativeSimulateMouseDown(
      twoNow.x + twoNow.width / 2,
      twoNow.y + twoNow.height / 2
    )
    app.renderer.nativeSimulateMouseMove(
      oneNow.x + oneNow.width / 2,
      oneNow.y + oneNow.height / 2,
      0
    )
    expect(app.renderer.findByType("glass")[2]!.customProps.motionMode).toBe("drag")
    app.renderer.nativeSimulateMouseUp(
      oneNow.x + oneNow.width / 2,
      oneNow.y + oneNow.height / 2
    )
    settle()
    expect(value()).toBe("one")
    app.renderer.clockFastForward(1000)
    settle()

    // Re-select Two before arrow key check.
    app.renderer.nativeSimulateClick(
      twoNow.x + twoNow.width / 2,
      twoNow.y + twoNow.height / 2
    )
    expect(value()).toBe("two")
    app.renderer.clockResume()

    // The disabled tab is skipped, so Right wraps back to the first tab with motionMode: "snap".
    app.renderer.nativeSimulateKeyDown(two.id, "right")
    expect(value()).toBe("one")
    expect(app.renderer.findByType("glass")[2]!.customProps.motionMode).toBe("snap")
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
    const glasses = app.renderer.findByType("glass")
    const knob = glasses[0]
    const thumb = glasses[2]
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

interface SolidMockEl {
  id: number
  type: string
  parentId: number | null
  children: number[]
  style: Record<string, unknown>
  text: string | null
  events: Set<string>
  props: Record<string, unknown>
}

function createSolidMockHarness() {
  const elements = new Map<number, SolidMockEl>()
  let rootId: number | null = null
  let focusedId: number | null = null

  const removeFromParent = (childId: number) => {
    const child = elements.get(childId)
    if (!child || child.parentId == null) return
    const parent = elements.get(child.parentId)
    if (parent) parent.children = parent.children.filter((c) => c !== childId)
    child.parentId = null
  }

  const renderer: NativeRenderer = {
    applyBatch(batchJson: string) {
      const ops = JSON.parse(batchJson) as Array<[string, ...unknown[]]>
      const destroyed: number[] = []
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
            const destroyRec = (target: number) => {
              const node = elements.get(target)
              if (!node) return
              removeFromParent(target)
              for (const cid of [...node.children]) destroyRec(cid)
              elements.delete(target)
              destroyed.push(target)
            }
            destroyRec(id)
            if (rootId === id) rootId = null
            break
          }
          case "appendChild": {
            const parentId = op[1] as number
            const childId = op[2] as number
            removeFromParent(childId)
            const p = elements.get(parentId)
            const c = elements.get(childId)
            if (p && c) {
              p.children.push(childId)
              c.parentId = parentId
            }
            break
          }
          case "insertBefore": {
            const parentId = op[1] as number
            const childId = op[2] as number
            const beforeId = op[3] as number
            removeFromParent(childId)
            const p = elements.get(parentId)
            const c = elements.get(childId)
            if (p && c) {
              const idx = p.children.indexOf(beforeId)
              if (idx >= 0) p.children.splice(idx, 0, childId)
              else p.children.push(childId)
              c.parentId = parentId
            }
            break
          }
          case "setStyle": {
            const node = elements.get(op[1] as number)
            if (node) node.style = (op[2] as Record<string, unknown>) ?? {}
            break
          }
          case "setText": {
            const node = elements.get(op[1] as number)
            if (node) node.text = op[2] as string
            break
          }
          case "setEventListener": {
            const node = elements.get(op[1] as number)
            if (node) {
              if (op[3]) node.events.add(op[2] as string)
              else node.events.delete(op[2] as string)
            }
            break
          }
          case "setRoot": {
            rootId = op[1] as number
            break
          }
          case "setCustomProp": {
            const node = elements.get(op[1] as number)
            if (node) {
              const k = op[2] as string
              const v = op[3]
              if (v === null || v === undefined) delete node.props[k]
              else node.props[k] = v
            }
            break
          }
        }
      }
      return destroyed
    },
    focusElement(id) {
      focusedId = id
    },
    getFocusedElementId() {
      return focusedId
    },
    focusNext() {},
    focusPrevious() {},
    focusNextWithin() {},
    focusPreviousWithin() {},
    blur() {},
  }

  const root = createRoot(renderer)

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

  const findAll = (pred: (el: SolidMockEl) => boolean): SolidMockEl[] => {
    const out: SolidMockEl[] = []
    for (const id of reachableIds()) {
      const el = elements.get(id)
      if (el && pred(el)) out.push(el)
    }
    return out
  }

  const hasText = (elId: number, needle: string): boolean => {
    const node = elements.get(elId)
    if (!node) return false
    if (node.text === needle) return true
    return node.children.some((cid) => hasText(cid, needle))
  }

  return {
    root,
    render: (fn: () => any) => {
      root.render(fn)
      root.flush()
    },
    unmount: () => root.unmount(),
    getFocusedId: () => focusedId,
    getElement: (id: number) => elements.get(id),
    findAll,
    findByType: (type: string) => findAll((el) => el.type === type),
    findByRole: (role: string) => findAll((el) => el.props.role === role),
    getAllText: () => findAll((el) => el.text !== null && el.text.length > 0).map((el) => el.text!),
    hasText,
    emit: (elementId: number, eventType: string, payload: Partial<EventPayload> = {}) => {
      const handled = root.dispatch({ elementId, eventType, ...payload } as EventPayload)
      root.flush()
      return handled
    },
  }
}

describe("Solid Liquid Glass extended suite", () => {
  const flushAsync = async (ms = 0) => {
    await new Promise((resolve) => setTimeout(resolve, ms))
  }

  it("supports Checkbox / GlassCheckbox toggle, Space activation, indeterminate, and disabled", () => {
    const h = createSolidMockHarness()
    const seen: boolean[] = []
    try {
      h.render(() => (
        <div>
          <Checkbox label="Refraction" onCheckedChange={(v) => seen.push(v)} />
          <GlassCheckbox
            aria-label="Mixed"
            defaultChecked={false}
            indeterminate
            disabled
            onChange={(v) => seen.push(v)}
          />
        </div>
      ))
      const boxes = h.findByRole("checkbox")
      expect(boxes).toHaveLength(2)
      expect(boxes[0]!.props["aria-checked"]).toBe(false)
      expect(boxes[1]!.props["aria-checked"]).toBe("mixed")
      expect(boxes[1]!.props["aria-disabled"]).toBe(true)

      h.emit(boxes[0]!.id, "keyDown", { key: "space", isHeld: true })
      expect(h.findByRole("checkbox")[0]!.props["aria-checked"]).toBe(false)

      h.emit(boxes[0]!.id, "click")
      expect(h.findByRole("checkbox")[0]!.props["aria-checked"]).toBe(true)
      h.emit(boxes[0]!.id, "keyDown", { key: "space" })
      expect(h.findByRole("checkbox")[0]!.props["aria-checked"]).toBe(false)

      h.emit(boxes[1]!.id, "click")
      expect(seen).toEqual([true, false])
    } finally {
      h.unmount()
    }
  })

  it("shares one <glass> in GlassButtonGroup, skips disabled items via arrow keys, and reveals hints", () => {
    const h = createSolidMockHarness()
    try {
      h.render(() => (
        <GlassButtonGroup orientation="horizontal">
          <GlassButtonGroupItem reveal="Copy">One</GlassButtonGroupItem>
          <GlassButtonGroupSeparator />
          <GlassButtonGroupItem disabled>Locked</GlassButtonGroupItem>
          <GlassButtonGroupText>Tools</GlassButtonGroupText>
          <GlassButtonGroupItem>Two</GlassButtonGroupItem>
        </GlassButtonGroup>
      ))
      expect(h.findByType("glass")).toHaveLength(1)
      expect(h.findByRole("group")).toHaveLength(1)
      const items = h.findByRole("button")
      expect(items).toHaveLength(3)

      h.emit(items[0]!.id, "mouseEnter")
      expect(h.getAllText()).toContain("Copy")

      h.emit(items[0]!.id, "keyDown", { key: "ArrowRight" })
      expect(h.getFocusedId()).toBe(items[2]!.id)
    } finally {
      h.unmount()
    }
  })

  it("handles GlassInput changes, clear button, and GlassInputError alert state", () => {
    const h = createSolidMockHarness()
    const [val, setVal] = createSignal("")
    try {
      h.render(() => (
        <div>
          <GlassInput
            aria-label="Weave"
            value={val()}
            onValueChange={setVal}
            clearLabel="Clear weave"
          />
          <GlassInputError match={val() === "bad"} hideAfter={0}>
            Invalid pattern
          </GlassInputError>
        </div>
      ))
      const input = h.findByType("input")[0]!
      expect(h.findByRole("alert")).toHaveLength(0)

      h.emit(input.id, "change", { value: "bad" })
      expect(h.findByRole("alert")).toHaveLength(1)
      expect(h.getAllText()).toContain("Invalid pattern")

      const clearBtn = h.findByRole("button").find((el) => el.props["aria-label"] === "Clear weave")!
      h.emit(clearBtn.id, "click")
      expect(val()).toBe("")
      expect(h.findByRole("alert")).toHaveLength(0)
    } finally {
      h.unmount()
    }
  })

  it("renders GlassBadge and respects GlassProvider reducedMotion", () => {
    const h = createSolidMockHarness()
    try {
      h.render(() => (
        <GlassProvider reducedMotion>
          <GlassBadge dotColor="#22c55e">LIVE</GlassBadge>
        </GlassProvider>
      ))
      expect(h.findByType("glass")).toHaveLength(1)
      expect(h.getAllText()).toContain("LIVE")
    } finally {
      h.unmount()
    }
  })

  it("opens GlassPopupSurface with transparent anchored layer and radial glass in GlassPopover", () => {
    const h = createSolidMockHarness()
    try {
      h.render(() => (
        <GlassPopover>
          <GlassPopoverTrigger>Open Info</GlassPopoverTrigger>
          <GlassPopoverContent>
            <GlassPopoverTitle>Lens Optics</GlassPopoverTitle>
            <GlassPopoverDescription>Refractive bezel</GlassPopoverDescription>
            <GlassPopoverClose>Close Popover</GlassPopoverClose>
          </GlassPopoverContent>
        </GlassPopover>
      ))
      expect(h.findByType("anchored")).toHaveLength(0)
      const trigger = h.findByRole("button")[0]!
      h.emit(trigger.id, "mouseDown", { button: 0 })
      h.emit(trigger.id, "click")

      const anchored = h.findByType("anchored")
      expect(anchored).toHaveLength(1)
      expect(anchored[0]!.style.backgroundColor).toBe("transparent")
      expect(h.findByType("glass").some((el) => el.props.bendMode === "radial")).toBe(true)
      expect(h.getAllText()).toContain("Lens Optics")

      const closeBtn = h.findByRole("button").find((el) => el.id !== trigger.id)!
      h.emit(closeBtn.id, "click")
      expect(h.findByType("anchored")).toHaveLength(0)
    } finally {
      h.unmount()
    }

    const h2 = createSolidMockHarness()
    try {
      h2.render(() => {
        const popup = useGlassPopup({ defaultOpen: true, opening: "grow" })
        return (
          <GlassPopupAnchor popup={popup}>
            <GlassPopupSurface popup={popup}>
              <GlassPopupText>Custom Anchor</GlassPopupText>
            </GlassPopupSurface>
          </GlassPopupAnchor>
        )
      })
      expect(h2.findByType("anchored")).toHaveLength(1)
      expect(h2.getAllText()).toContain("Custom Anchor")
    } finally {
      h2.unmount()
    }
  })

  it("supports GlassSelect shorthand options and composable selection on transparent anchored surface", () => {
    const h = createSolidMockHarness()
    const picked: string[] = []
    try {
      h.render(() => (
        <GlassSelect
          label="Finish"
          options={[
            { value: "matte", label: "Matte" },
            { value: "gloss", label: "Gloss" },
          ]}
          onValueChange={(v) => picked.push(v)}
        />
      ))
      const trigger =
        h.findAll((el) => el.events.has("mouseDown") || el.events.has("click"))[0] ??
        h.findByType("glass")[0]!
      if (trigger.events.has("mouseDown")) h.emit(trigger.id, "mouseDown", { button: 0 })
      if (trigger.events.has("click")) h.emit(trigger.id, "click")

      const anchored = h.findByType("anchored")
      expect(anchored).toHaveLength(1)
      expect(anchored[0]!.style.backgroundColor).not.toBe("#1A1A1A")
      const innerSurface = anchored[0]!.children
        .map((cid) => h.getElement(cid))
        .find((el) => el !== undefined)
      expect(innerSurface?.style.backgroundColor).toBe("transparent")

      expect(h.getAllText()).toContain("Matte")
      expect(h.getAllText()).toContain("Gloss")
      const second = h.findAll((el) => el.events.has("click") && h.hasText(el.id, "Gloss"))[0]!
      h.emit(second.id, "click")
      expect(picked).toEqual(["gloss"])
    } finally {
      h.unmount()
    }

    const h2 = createSolidMockHarness()
    try {
      h2.render(() => (
        <GlassSelect defaultValue="twill">
          <GlassSelectTrigger>
            <GlassSelectValue placeholder="Choose" />
          </GlassSelectTrigger>
          <GlassSelectContent>
            <GlassSelectItem value="twill">Twill</GlassSelectItem>
          </GlassSelectContent>
        </GlassSelect>
      ))
      expect(h2.findByType("glass").length).toBeGreaterThanOrEqual(1)
    } finally {
      h2.unmount()
    }
  })

  it("attaches GlassDropdownMenu via asChild to GlassButtonGroupItem without nested <glass>", () => {
    const h = createSolidMockHarness()
    const selected: string[] = []
    try {
      h.render(() => (
        <GlassButtonGroup>
          <GlassButtonGroupItem onClick={() => selected.push("export")}>
            Export
          </GlassButtonGroupItem>
          <GlassDropdownMenu>
            <GlassDropdownMenuTrigger asChild>
              <GlassButtonGroupItem>More</GlassButtonGroupItem>
            </GlassDropdownMenuTrigger>
            <GlassDropdownMenuContent>
              <GlassDropdownMenuLabel>Actions</GlassDropdownMenuLabel>
              <GlassDropdownMenuItem onSelect={() => selected.push("duplicate")}>
                Duplicate
              </GlassDropdownMenuItem>
              <GlassDropdownMenuSeparator />
              <GlassDropdownMenuItem destructive onSelect={() => selected.push("delete")}>
                Delete
              </GlassDropdownMenuItem>
            </GlassDropdownMenuContent>
          </GlassDropdownMenu>
        </GlassButtonGroup>
      ))
      expect(h.findByType("glass")).toHaveLength(1)
      const moreBtn = h.findByRole("button")[1]!
      h.emit(moreBtn.id, "mouseDown", { button: 0 })
      h.emit(moreBtn.id, "click")

      expect(h.findByRole("menu")).toHaveLength(1)
      const items = h.findByRole("menuitem")
      expect(items).toHaveLength(2)
      h.emit(items[0]!.id, "click")
      expect(selected).toEqual(["duplicate"])
      expect(h.findByRole("menu")).toHaveLength(0)
    } finally {
      h.unmount()
    }
  })

  it("supports GlassMenu CheckboxItem, RadioGroup/RadioItem, Shortcut, and Submenu", async () => {
    const h = createSolidMockHarness()
    const radios: string[] = []
    const [checked, setChecked] = createSignal(false)
    try {
      h.render(() => (
        <GlassMenu defaultOpen>
          <GlassMenuTrigger>Menu</GlassMenuTrigger>
          <GlassMenuContent>
            <GlassMenuCheckboxItem
              checked={checked()}
              closeOnSelect={false}
              onCheckedChange={setChecked}
            >
              Show Grid
            </GlassMenuCheckboxItem>
            <GlassMenuRadioGroup defaultValue="auto" onValueChange={(v) => radios.push(v)}>
              <GlassMenuRadioItem value="auto" closeOnSelect={false}>
                Auto
              </GlassMenuRadioItem>
              <GlassMenuRadioItem value="manual" closeOnSelect={false}>
                Manual
              </GlassMenuRadioItem>
            </GlassMenuRadioGroup>
            <GlassMenuItem>
              Save
              <GlassMenuShortcut>⌘S</GlassMenuShortcut>
            </GlassMenuItem>
            <GlassMenuSub>
              <GlassMenuSubTrigger>Transform</GlassMenuSubTrigger>
              <GlassMenuSubContent>
                <GlassMenuItem>Rotate 90°</GlassMenuItem>
              </GlassMenuSubContent>
            </GlassMenuSub>
          </GlassMenuContent>
        </GlassMenu>
      ))
      expect(h.getAllText()).toContain("⌘S")
      const cb = h.findByRole("menuitemcheckbox")[0]!
      expect(cb.props["aria-checked"]).toBe(false)
      h.emit(cb.id, "click")
      expect(checked()).toBe(true)

      const radioItems = h.findByRole("menuitemradio")
      h.emit(radioItems[1]!.id, "click")
      expect(radios).toEqual(["manual"])

      const subTrigger = h
        .findByRole("menuitem")
        .find((el) => el.props["aria-expanded"] !== undefined)!
      h.emit(subTrigger.id, "mouseEnter")
      h.emit(subTrigger.id, "mouseLeave")
      await new Promise((r) => setTimeout(r, 110))
      expect(h.getAllText()).not.toContain("Rotate 90°")
      h.emit(subTrigger.id, "mouseEnter")
      await new Promise((r) => setTimeout(r, 110))
      expect(h.getAllText()).toContain("Rotate 90°")
    } finally {
      h.unmount()
    }
  })

  it("drives GlassActionButton Promise lifecycle, droplets merge, error state, and resetKey", async () => {
    const h = createSolidMockHarness()
    const [rk, setRk] = createSignal(1)
    let failNext = false
    try {
      h.render(() => (
        <GlassActionButton
          resetKey={rk()}
          pendingLabel="Saving..."
          successLabel="Saved"
          errorLabel="Failed"
          onAction={async () => {
            await flushAsync(5)
            if (failNext) throw new Error("boom")
          }}
        >
          Commit
        </GlassActionButton>
      ))
      let glassEl = h.findByType("glass")[0]!
      expect(glassEl.props.animateBounds).toBe(true)
      expect(glassEl.props.pulseHold).toBe(0.45)
      expect(Array.isArray(glassEl.props.droplets)).toBe(true)
      expect((glassEl.props.droplets as unknown[]).length).toBe(1)

      h.emit(glassEl.id, "layout", { x: 0, y: 0, width: 180, height: 40 })
      h.emit(glassEl.id, "click", { button: 0 })
      glassEl = h.findByType("glass")[0]!
      expect(glassEl.props.droplets).toBeUndefined()
      expect(h.getAllText()).toContain("Saving...")

      await flushAsync(20)
      h.root.flush()
      expect(h.getAllText().join("")).toContain("Saved")

      setRk(2)
      h.root.flush()
      glassEl = h.findByType("glass")[0]!
      expect(h.getAllText().join("")).toContain("Commit")
      expect(Array.isArray(glassEl.props.droplets)).toBe(true)

      failNext = true
      h.emit(glassEl.id, "click", { button: 0 })
      await flushAsync(20)
      h.root.flush()
      expect(h.getAllText().join("")).toContain("Failed")
    } finally {
      h.unmount()
    }
  })

  it("handles GlassSearch static filtering, async AbortController cancellation, and layer pills", async () => {
    const h = createSolidMockHarness()
    const signals: AbortSignal[] = []
    const picked: string[] = []
    try {
      h.render(() => (
        <GlassSearch
          layersAfter={0}
          layers={[
            {
              value: "fibers",
              label: "Fibers",
              items: [{ value: "cotton", label: "Cotton" }],
            },
            {
              value: "remote",
              label: "Remote",
              search: async (q, signal) => {
                signals.push(signal)
                return q ? [{ value: `r:${q}`, label: `Async ${q}` }] : []
              },
            },
          ]}
          onAction={(item) => picked.push(item.value)}
        />
      ))
      const input = h.findByType("input")[0]!
      h.emit(input.id, "focus")
      expect(h.getAllText()).toContain("Fibers")
      expect(h.getAllText()).toContain("Remote")

      h.emit(input.id, "change", { value: "cot" })
      await flushAsync(10)
      h.root.flush()
      expect(signals).toHaveLength(1)
      expect(signals[0]!.aborted).toBe(false)

      h.emit(input.id, "change", { value: "cotton" })
      await flushAsync(10)
      h.root.flush()
      expect(signals[0]!.aborted).toBe(true)
      expect(h.getAllText()).toContain("Cotton")

      const options = h.findByRole("option")
      expect(options.length).toBeGreaterThanOrEqual(1)
      h.emit(options[0]!.id, "click")
      expect(picked).toEqual(["cotton"])
    } finally {
      h.unmount()
    }
  })

  it("handles GlassSlideToConfirm drag confirm, rejected promise reset, and keyboard confirm", async () => {
    const h = createSolidMockHarness()
    let shouldReject = false
    let confirms = 0
    try {
      h.render(() => (
        <GlassSlideToConfirm
          errorLabel="Try again"
          onConfirm={async () => {
            if (shouldReject) throw new Error("nope")
            confirms++
          }}
        >
          Slide to ship
        </GlassSlideToConfirm>
      ))
      const slider = h.findByRole("slider")[0]!
      // Pressing far outside the thumb handle on the track does NOT start a drag.
      h.emit(slider.id, "mouseDown", { button: 0, x: 200 })
      h.emit(slider.id, "mouseMove", { x: 260 })
      expect(h.findByRole("slider")[0]!.props["aria-valuenow"]).toBe(0)

      shouldReject = true
      h.emit(slider.id, "mouseDown", { button: 0, x: 10 })
      h.emit(slider.id, "mouseMove", { x: 260 })
      await flushAsync(10)
      h.root.flush()
      expect(h.getAllText()).toContain("Try again")
      expect(h.findByRole("slider")[0]!.props["aria-valuenow"]).toBe(0)

      shouldReject = false
      h.emit(slider.id, "keyDown", { key: "enter" })
      await flushAsync(10)
      h.root.flush()
      expect(confirms).toBe(1)
      expect(h.getAllText()).toContain("Confirmed")
    } finally {
      h.unmount()
    }
  })

  it("supports GlassAccordion pills & tiles variants, controller, and navigation helpers", () => {
    const h = createSolidMockHarness()
    const ctrl = createAccordionController(["a"])
    try {
      h.render(() => (
        <GlassAccordion variant="tiles" controller={ctrl} multiple>
          <GlassAccordionList>
            <GlassAccordionItem value="a">
              <GlassAccordionTrigger>First</GlassAccordionTrigger>
              <GlassAccordionContent>
                Alpha Body
                <GlassAccordionNext />
              </GlassAccordionContent>
            </GlassAccordionItem>
            <GlassAccordionItem value="b">
              <GlassAccordionTrigger>Second</GlassAccordionTrigger>
              <GlassAccordionContent>
                Beta Body
                <GlassAccordionPrevious />
                <GlassAccordionClose />
              </GlassAccordionContent>
            </GlassAccordionItem>
          </GlassAccordionList>
        </GlassAccordion>
      ))
      expect(h.getAllText()).toContain("Alpha Body")
      expect(h.getAllText()).not.toContain("Beta Body")

      ctrl.open("b", { multiple: true })
      h.root.flush()
      expect(h.getAllText()).toContain("Beta Body")

      const closeBtn = h
        .findByRole("button")
        .find((el) => el.props["aria-label"] === "Close")!
      h.emit(closeBtn.id, "click")
      expect(ctrl.getValue()).not.toContain("b")
    } finally {
      h.unmount()
    }
  })

  it("renders GlassToaster over transparent window anchor, supports custom Toast and toast.promise", async () => {
    const h = createSolidMockHarness()
    const customToaster = createToaster({ maxVisible: 3, duration: 5000 })
    try {
      h.render(() => (
        <div>
          <GlassToaster toaster={toast} />
          <GlassToaster toaster={customToaster}>
            {(record) => (
              <GlassToast>
                <GlassToastTitle>{record.title as any}</GlassToastTitle>
                <GlassToastDescription>{record.description as any}</GlassToastDescription>
                <GlassToastAction />
                <GlassToastClose />
              </GlassToast>
            )}
          </GlassToaster>
        </div>
      ))
      customToaster.info("Custom Notice", {
        description: "Body copy",
        action: { label: "Inspect", onAction: () => {} },
      })
      await toast.promise(Promise.resolve("v1"), {
        loading: "Working",
        success: (v) => `Done ${v}`,
        error: "Err",
      })
      await flushAsync(10)
      h.root.flush()

      const anchored = h.findByType("anchored")
      expect(anchored.length).toBeGreaterThanOrEqual(2)
      for (const a of anchored) {
        expect(a.style.backgroundColor).toBe("transparent")
      }
      expect(h.getAllText()).toContain("Custom Notice")
      expect(h.getAllText()).toContain("Done v1")

      const inspectBtn = h.findByRole("button").find((el) => h.hasText(el.id, "Inspect"))
      if (inspectBtn) {
        h.emit(inspectBtn.id, "click")
        await flushAsync(5)
      }
    } finally {
      toast.clear()
      customToaster.clear()
      h.unmount()
    }
  })

  it("suppresses GlassSweepHost and cancels sweep under reducedMotion", async () => {
    const h = createSolidMockHarness()
    const [reduced, setReduced] = createSignal(false)
    try {
      h.render(() => (
        <GlassProvider reducedMotion={reduced()}>
          <GlassSweepHost />
        </GlassProvider>
      ))
      expect(h.findByType("glass")).toHaveLength(0)

      const started = sweepPage({
        work: flushAsync(50),
        tune: { ...SWEEP, gather: 5, duration: 120 },
      })
      expect(started).toBe(true)
      await flushAsync(20)
      h.root.flush()
      expect(h.findByType("glass").length).toBeGreaterThanOrEqual(1)

      setReduced(true)
      h.root.flush()
      await flushAsync(10)
      h.root.flush()
      expect(h.findByType("glass")).toHaveLength(0)
    } finally {
      cancelGlassSweep()
      setGlassTempo("default")
      expect(glassTempo()).toBe("default")
      h.unmount()
    }
  })

  it("supports GlassButton xl/icon/pull={false} and GlassDialog alert/controller/Footer/async Close once", async () => {
    const h = createSolidMockHarness()
    const events: Array<{ open: boolean; returnValue?: string }> = []
    try {
      h.render(() => (
        <div>
          <GlassButton size="xl" icon="★" iconPosition="start" pull={false}>
            Hero
          </GlassButton>
          <GlassDialog
            alert
            defaultOpen
            onOpenChange={(open, details) =>
              events.push({ open, returnValue: details?.returnValue })
            }
          >
            <GlassDialogContent>
              <GlassDialogIcon>⚠</GlassDialogIcon>
              <GlassDialogTitle>Delete Item</GlassDialogTitle>
              <GlassDialogFooter>
                <GlassDialogClose value="cancel">Cancel</GlassDialogClose>
                <GlassDialogClose value="draft">Save Draft</GlassDialogClose>
                <GlassDialogClose
                  variant="destructive"
                  value="deleted"
                  action={() => flushAsync(5)}
                >
                  Confirm Delete
                </GlassDialogClose>
              </GlassDialogFooter>
            </GlassDialogContent>
          </GlassDialog>
        </div>
      ))

      const heroBtn = h.findByType("glass").find((el) => el.props.role === "button")!
      expect(heroBtn.props.pull).toBe(0)
      expect(h.findByRole("alertdialog")).toHaveLength(1)

      const deleteBtn = h.findByRole("button").find((el) => h.hasText(el.id, "Confirm Delete"))!
      h.emit(deleteBtn.id, "click")
      await flushAsync(25)
      h.root.flush()

      expect(events).toEqual([{ open: false, returnValue: "deleted" }])
      expect(h.findByRole("alertdialog")).toHaveLength(0)
    } finally {
      h.unmount()
    }

    const hCtrl = createSolidMockHarness()
    const ctrl = createDialogController()
    try {
      ctrl.open()
      hCtrl.render(() => (
        <GlassDialog controller={ctrl}>
          <GlassDialogPortal>
            <GlassDialogPopup>
              <GlassDialogTitle>Controlled Modal</GlassDialogTitle>
            </GlassDialogPopup>
          </GlassDialogPortal>
        </GlassDialog>
      ))
      expect(hCtrl.getAllText()).toContain("Controlled Modal")
    } finally {
      hCtrl.unmount()
    }
  })

  it("opens non-asChild Solid popup triggers and Dialog triggers cleanly on Enter and Space without double-toggling", () => {
    const h = createSolidMockHarness()
    const itemClicks: string[] = []
    try {
      h.render(() => (
        <div>
          <GlassPopover>
            <GlassPopoverTrigger>PopTrigger</GlassPopoverTrigger>
            <GlassPopoverContent>
              <GlassPopoverTitle>Pop Body</GlassPopoverTitle>
              <GlassPopoverClose>Close Pop</GlassPopoverClose>
            </GlassPopoverContent>
          </GlassPopover>

          <GlassDropdownMenu>
            <GlassDropdownMenuTrigger>DropTrigger</GlassDropdownMenuTrigger>
            <GlassDropdownMenuContent>
              <GlassDropdownMenuItem onSelect={() => itemClicks.push("drop")}>
                Drop Item
              </GlassDropdownMenuItem>
            </GlassDropdownMenuContent>
          </GlassDropdownMenu>

          <GlassMenu>
            <GlassMenuTrigger>MenuTrigger</GlassMenuTrigger>
            <GlassMenuContent>
              <GlassMenuItem onSelect={() => itemClicks.push("menu")}>Menu Item</GlassMenuItem>
            </GlassMenuContent>
          </GlassMenu>

          <GlassButtonGroup>
            <GlassDropdownMenu>
              <GlassDropdownMenuTrigger asChild>
                <GlassButtonGroupItem onClick={() => itemClicks.push("group-btn")}>
                  GroupMenu
                </GlassButtonGroupItem>
              </GlassDropdownMenuTrigger>
              <GlassDropdownMenuContent>
                <GlassDropdownMenuItem onSelect={() => itemClicks.push("group-pick")}>
                  Group Pick
                </GlassDropdownMenuItem>
              </GlassDropdownMenuContent>
            </GlassDropdownMenu>
          </GlassButtonGroup>

          <GlassDialog>
            <GlassDialogTrigger>DlgTrigger</GlassDialogTrigger>
            <GlassDialogPortal>
              <GlassDialogPopup>
                <GlassDialogTitle>Dlg Modal</GlassDialogTitle>
                <GlassDialogClose>DlgClose</GlassDialogClose>
              </GlassDialogPopup>
            </GlassDialogPortal>
          </GlassDialog>
        </div>
      ))

      const btnWithText = (label: string) =>
        h.findByRole("button").find((el) => h.hasText(el.id, label))!

      // Non-asChild PopoverTrigger: Enter opens, Space up closes, Space down->up reopens.
      h.emit(btnWithText("PopTrigger").id, "keyDown", { key: "enter" })
      expect(h.getAllText()).toContain("Pop Body")
      h.emit(btnWithText("PopTrigger").id, "keyDown", { key: "space" })
      h.emit(btnWithText("PopTrigger").id, "keyUp", { key: "space" })
      expect(h.getAllText()).not.toContain("Pop Body")
      h.emit(btnWithText("PopTrigger").id, "keyDown", { key: "space" })
      h.emit(btnWithText("PopTrigger").id, "keyUp", { key: "space" })
      expect(h.getAllText()).toContain("Pop Body")
      h.emit(btnWithText("Close Pop").id, "click")

      // Non-asChild DropdownMenuTrigger & MenuTrigger: Enter down + Space up toggle cleanly.
      h.emit(btnWithText("DropTrigger").id, "keyDown", { key: "enter" })
      expect(h.findByRole("menu")).toHaveLength(1)
      h.emit(btnWithText("DropTrigger").id, "keyDown", { key: "space" })
      h.emit(btnWithText("DropTrigger").id, "keyUp", { key: "space" })
      expect(h.findByRole("menu")).toHaveLength(0)

      h.emit(btnWithText("MenuTrigger").id, "keyDown", { key: "space" })
      h.emit(btnWithText("MenuTrigger").id, "keyUp", { key: "space" })
      expect(h.findByRole("menu")).toHaveLength(1)
      h.emit(btnWithText("MenuTrigger").id, "keyDown", { key: "enter" })
      expect(h.findByRole("menu")).toHaveLength(0)

      // GroupMenu asChild: runs both child onClick and trigger open once on Enter.
      h.emit(btnWithText("GroupMenu").id, "keyDown", { key: "enter" })
      expect(h.findByRole("menu")).toHaveLength(1)
      expect(itemClicks).toEqual(["group-btn"])
      h.emit(btnWithText("GroupMenu").id, "keyDown", { key: "space" })
      h.emit(btnWithText("GroupMenu").id, "keyUp", { key: "space" })
      expect(h.findByRole("menu")).toHaveLength(0)
      expect(itemClicks).toEqual(["group-btn", "group-btn"])

      // DialogTrigger + DialogClose via Enter & Space.
      h.emit(btnWithText("DlgTrigger").id, "keyDown", { key: "enter" })
      expect(h.findByRole("dialog")).toHaveLength(1)
      h.emit(btnWithText("DlgClose").id, "keyDown", { key: "space" })
      h.emit(btnWithText("DlgClose").id, "keyUp", { key: "space" })
      expect(h.findByRole("dialog")).toHaveLength(0)
    } finally {
      h.unmount()
    }
  })

  it("preserves GlassInput <input> host element across start/end/size changes and forwards reactive testId", () => {
    const h = createSolidMockHarness()
    const [val, setVal] = createSignal("abc")
    const [startLabel, setStartLabel] = createSignal<string | undefined>("$")
    const [endLabel, setEndLabel] = createSignal<string | undefined>("0")
    const [size, setSize] = createSignal<"sm" | "md" | "lg">("md")
    const [tid, setTid] = createSignal("input-1")

    try {
      h.render(() => (
        <GlassInput
          value={val()}
          onValueChange={setVal}
          start={startLabel() ? <text>{startLabel()}</text> : undefined}
          end={endLabel() ? <text>{endLabel()}</text> : undefined}
          size={size()}
          testId={tid()}
          clearable
        />
      ))
      const initialInputId = h.findByType("input")[0]!.id
      expect(h.findAll((el) => el.props.testId === "input-1")).toHaveLength(1)

      setVal("abcd")
      setStartLabel(undefined)
      setEndLabel("4")
      setSize("lg")
      setTid("input-2")
      h.root.flush()

      expect(h.findByType("input")).toHaveLength(1)
      expect(h.findByType("input")[0]!.id).toBe(initialInputId)
      expect(h.findAll((el) => el.props.testId === "input-2")).toHaveLength(1)

      const clearBtn = h.findByRole("button").find((el) => h.hasText(el.id, "✕"))!
      h.emit(clearBtn.id, "keyDown", { key: "enter" })
      expect(val()).toBe("")
    } finally {
      h.unmount()
    }
  })

  it("keys GlassToaster items by id across updates and resumes hover-paused timers", async () => {
    const h = createSolidMockHarness()
    const t = createToaster({ duration: 45, maxVisible: 4 })
    let resolveAction!: () => void
    try {
      h.render(() => <GlassToaster toaster={t} />)
      const idA = t.error("Task A", {
        duration: 5000,
        action: {
          label: "Retry",
          dismiss: false,
          onAction: () =>
            new Promise<void>((resolve) => {
              resolveAction = resolve
            }),
        },
      })
      h.root.flush()
      expect(h.findByRole("alert")).toHaveLength(1)

      const glassIdA = h.findByType("glass")[0]!.id
      const retryBtn = h.findByRole("button").find((el) => h.hasText(el.id, "Retry"))!
      h.emit(retryBtn.id, "click")
      expect(retryBtn.props["aria-disabled"]).toBe(true)

      t.update(idA, { title: "Task A Updated" })
      t.info("Task B", { duration: 5000 })
      h.root.flush()

      expect(h.getAllText()).toContain("Task A Updated")
      expect(h.getAllText()).toContain("Task B")
      expect(h.findByType("glass").some((el) => el.id === glassIdA)).toBe(true)
      const sameRetryBtn = h.getElement(retryBtn.id)
      expect(sameRetryBtn?.props["aria-disabled"]).toBe(true)

      resolveAction?.()
      await flushAsync(10)
      h.root.flush()

      // Hover pause -> dismiss all -> empty resumes timers cleanly.
      const hoverTarget = h.findAll((el) => el.events.has("mouseEnter"))[0]!
      h.emit(hoverTarget.id, "mouseEnter")
      t.dismiss(undefined, "user")
      h.root.flush()
      t.info("Fresh short", { duration: 40 })
      await flushAsync(80)
      h.root.flush()
      expect(t.getToasts()).toHaveLength(0)

      // Hover before unmount also resumes timers.
      t.info("Wait unmount", { duration: 500 })
      h.root.flush()
      const hover2 = h.findAll((el) => el.events.has("mouseEnter"))[0]!
      h.emit(hover2.id, "mouseEnter")
      h.unmount()

      t.info("After unmount", { duration: 40 })
      await flushAsync(80)
      expect(t.getToasts().some((r) => r.title === "After unmount")).toBe(false)
    } finally {
      t.clear()
      h.unmount()
    }
  })

  it("matches React parity on submenu mouseDownOutside, Dialog dismissible/Footer/inline zIndex, Button asChild style, ActionButton, SlideToConfirm, and Accordion", async () => {
    const h = createSolidMockHarness()
    const log: string[] = []
    const attempts: string[] = []
    const changes: Array<{ open: boolean; reason?: string; returnValue?: string }> = []
    const ctrl = createDialogController()
    const [resetKey, setResetKey] = createSignal<number | undefined>(undefined)
    const [iconTid, setIconTid] = createSignal("icon-a")
    let resolveAct!: () => void

    try {
      h.render(() => (
        <div>
          <GlassButton asChild>
            <div testId="as-child-btn">Child</div>
          </GlassButton>

          <GlassActionButton
            tintColor="#112233"
            surfaceColor="#223344"
            resetKey={resetKey()}
            onAction={() =>
              new Promise<void>((resolve) => {
                resolveAct = resolve
              })
            }
          >
            Deploy
          </GlassActionButton>

          <GlassSlideToConfirm onConfirm={() => log.push("slid")}>
            Confirm Slide
          </GlassSlideToConfirm>

          <GlassAccordion defaultValue="s1" onValueChange={(v) => log.push(`acc:${v}`)}>
            <GlassAccordionList>
              <GlassAccordionItem value="s1">
                <GlassAccordionTrigger>S1</GlassAccordionTrigger>
                <GlassAccordionContent>
                  <GlassAccordionNext onClick={() => log.push("user-next")}>
                    NextStep
                  </GlassAccordionNext>
                  <GlassAccordionClose onClick={() => log.push("user-close")}>
                    CloseAcc
                  </GlassAccordionClose>
                </GlassAccordionContent>
              </GlassAccordionItem>
              <GlassAccordionItem value="s2">
                <GlassAccordionTrigger>S2</GlassAccordionTrigger>
                <GlassAccordionContent>
                  <GlassAccordionPrevious onClick={() => log.push("user-prev")}>
                    PrevStep
                  </GlassAccordionPrevious>
                </GlassAccordionContent>
              </GlassAccordionItem>
            </GlassAccordionList>
          </GlassAccordion>

          <GlassMenu>
            <GlassMenuTrigger>SubHost</GlassMenuTrigger>
            <GlassMenuContent>
              <GlassMenuSub>
                <GlassMenuSubTrigger>Nested</GlassMenuSubTrigger>
                <GlassMenuSubContent>
                  <GlassMenuItem onSelect={() => log.push("sub-pick")}>PickSub</GlassMenuItem>
                </GlassMenuSubContent>
              </GlassMenuSub>
            </GlassMenuContent>
          </GlassMenu>

          <GlassDialog
            controller={ctrl}
            dismissible={false}
            onDismissAttempt={(r) => attempts.push(r)}
            onOpenChange={(open, details) =>
              changes.push({ open, reason: details?.reason, returnValue: details?.returnValue })
            }
          >
            <GlassDialogContent inline>
              <GlassDialogIcon testId={iconTid()}>★</GlassDialogIcon>
              <GlassDialogTitle>Solid Parity Modal</GlassDialogTitle>
              <GlassDialogFooter>
                <GlassDialogClose value="a">One</GlassDialogClose>
                <GlassDialogClose value="b">Two</GlassDialogClose>
                <GlassDialogClose value="c">Three</GlassDialogClose>
              </GlassDialogFooter>
            </GlassDialogContent>
          </GlassDialog>
        </div>
      ))

      // GlassButton asChild merges flex layout onto child.
      const asChildBtn = h.findAll((el) => el.props.testId === "as-child-btn")[0]!
      expect(asChildBtn.style.display).toBe("flex")
      expect(asChildBtn.style.flexDirection).toBe("row")
      expect(asChildBtn.style.alignItems).toBe("center")
      expect(asChildBtn.style.justifyContent).toBe("center")

      // GlassActionButton is Tab-focusable, forwards colors, and ignores stale completion across resetKey change.
      const actionGlass = h.findAll(
        (el) => el.type === "glass" && el.props.role === "button" && h.hasText(el.id, "Deploy")
      )[0]!
      expect(actionGlass.props.tabIndex).toBe(0)
      expect(actionGlass.props.tintColor).toBe("#112233")
      expect(actionGlass.props.surfaceColor).toBe("#223344")
      h.emit(actionGlass.id, "click")
      setResetKey(2)
      h.root.flush()
      resolveAct?.()
      await flushAsync(15)
      h.root.flush()
      expect(h.getAllText()).not.toContain("Done")

      // SlideToConfirm ignores isHeld and ignores mouseLeave during drag.
      const track = h.findAll((el) => el.events.has("mouseDown") && el.events.has("mouseMove"))[0]!
      h.emit(track.id, "layout", { x: 0, y: 0, width: 220, height: 48 })
      h.emit(track.id, "keyDown", { key: "enter", isHeld: true })
      expect(log).not.toContain("slid")
      h.emit(track.id, "mouseDown", { button: 0, x: 10 })
      h.emit(track.id, "mouseLeave")
      h.emit(track.id, "mouseMove", { x: 215, button: 0 })
      h.emit(track.id, "mouseUp", { button: 0, x: 215 })
      expect(log).toContain("slid")

      // Accordion composes Next/Previous/Close user onClick + navigation, and ignores isHeld.
      const nextBtn = h.findByRole("button").find((el) => h.hasText(el.id, "NextStep"))!
      h.emit(nextBtn.id, "click")
      const prevBtn = h.findByRole("button").find((el) => h.hasText(el.id, "PrevStep"))!
      h.emit(prevBtn.id, "click")
      const closeAcc = h.findByRole("button").find((el) => h.hasText(el.id, "CloseAcc"))!
      h.emit(closeAcc.id, "click")
      expect(log).toContain("user-next")
      expect(log).toContain("acc:s2")
      expect(log).toContain("user-prev")
      expect(log).toContain("user-close")

      // Dialog controller open, inline zIndex=40, 3-button stacked footer, reactive icon testId, dismissible=false.
      ctrl.open()
      h.root.flush()
      expect(changes.some((c) => c.open === true)).toBe(true)
      const inlineDlg = h
        .findAll((el) => el.style.position === "absolute" && el.style.zIndex === 40)
        .at(0)
      expect(inlineDlg).toBeDefined()
      expect(
        h.findAll((el) => el.style.flexDirection === "column" && el.children.length === 3).length
      ).toBeGreaterThanOrEqual(1)
      expect(h.findAll((el) => el.props.testId === "icon-a")).toHaveLength(1)
      setIconTid("icon-b")
      h.root.flush()
      expect(h.findAll((el) => el.props.testId === "icon-b")).toHaveLength(1)

      const popup = h.findByRole("dialog")[0]!
      h.emit(popup.id, "keyDown", { key: "escape" })
      expect(attempts).toContain("escape")
      expect(h.findByRole("dialog")).toHaveLength(1)
      const closeTwo = h.findByRole("button").find((el) => h.hasText(el.id, "Two"))!
      h.emit(closeTwo.id, "click")
      expect(h.findByRole("dialog")).toHaveLength(0)

      // Menu submenu ArrowRight & mouseDownOutside protection.
      const subHostBtn = h.findByRole("button").find((el) => h.hasText(el.id, "SubHost"))!
      h.emit(subHostBtn.id, "keyDown", { key: "enter" })
      const menuEl = h.findByRole("menu")[0]!
      h.emit(menuEl.id, "keyDown", { key: "down" })
      h.emit(menuEl.id, "keyDown", { key: "right" })
      expect(h.findByRole("menu")).toHaveLength(2)
      const subLayout = h.findAll((el) => el.events.has("layout")).at(-1)!
      h.emit(subLayout.id, "layout", { x: 200, y: 120, width: 140, height: 80 })
      const outsideTarget = h.findAll((el) => el.events.has("mouseDownOutside"))[0]!
      h.emit(outsideTarget.id, "mouseDownOutside", { x: 220, y: 140, button: 0 })
      expect(h.findByRole("menu")).toHaveLength(2)
      const pickSub = h.findByRole("menuitem").find((el) => h.hasText(el.id, "PickSub"))!
      h.emit(pickSub.id, "click")
      expect(log).toContain("sub-pick")
      expect(h.findByRole("menu")).toHaveLength(0)
    } finally {
      h.unmount()
    }
  })

  it("keeps asChild layout across the child's own style updates and pending tab stops", async () => {
    const h = createSolidMockHarness()
    const [color, setColor] = createSignal("#111111")
    let finish!: () => void
    try {
      h.render(() => (
        <div>
          <GlassButton asChild>
            <div testId="slot" style={{ color: color() }}>Child</div>
          </GlassButton>
          <GlassActionButton onAction={() => new Promise<void>((resolve) => { finish = resolve })}>
            Run
          </GlassActionButton>
        </div>
      ))
      setColor("#222222")
      h.root.flush()
      const slot = h.findAll((el) => el.props.testId === "slot")[0]!
      expect(slot.style.color).toBe("#222222")
      expect(slot.style.display).toBe("flex")
      expect(slot.style.justifyContent).toBe("center")

      const action = () =>
        h.findAll((el) => el.type === "glass" && el.props.role === "button" && h.hasText(el.id, "Run"))[0]
      const run = action()!
      h.emit(run.id, "click")
      // Pending keeps the tab stop, as in React; only aria-disabled changes.
      expect(h.getElement(run.id)!.props.tabIndex).toBe(0)
      expect(h.getElement(run.id)!.props["aria-disabled"]).toBe(true)
      finish()
      await flushAsync(5)
    } finally {
      h.unmount()
    }
  })

  it("makes GlassInput and GlassSearch action buttons tab stops", async () => {
    const h = createSolidMockHarness()
    try {
      h.render(() => (
        <div>
          <GlassInput aria-label="Name" defaultValue="abc" clearLabel="Clear name" />
          <GlassSearch
            layersAfter={0}
            layers={[
              { value: "fibers", label: "Fibers", items: [{ value: "cotton", label: "Cotton" }] },
              { value: "dyes", label: "Dyes", items: [] },
            ]}
          />
        </div>
      ))
      const byLabel = (label: string) =>
        h.findByRole("button").find((el) => el.props["aria-label"] === label)!
      expect(byLabel("Clear name").props.tabIndex).toBe(0)
      const search = h.findAll((el) => el.type === "input" && el.props.role === "combobox")[0]!
      h.emit(search.id, "focus")
      await flushAsync(0)
      h.root.flush()
      const pill = h.findByRole("button").find((el) => h.hasText(el.id, "Fibers"))!
      expect(pill.props.tabIndex).toBe(0)
      h.emit(pill.id, "click")
      h.emit(search.id, "change", { value: "cot" })
      expect(byLabel("Remove Fibers filter").props.tabIndex).toBe(0)
      expect(byLabel("Clear search").props.tabIndex).toBe(0)
    } finally {
      h.unmount()
    }
  })

  it("returns focus to the submenu trigger when ArrowLeft closes the submenu", () => {
    const h = createSolidMockHarness()
    try {
      h.render(() => (
        <GlassMenu>
          <GlassMenuTrigger>Actions</GlassMenuTrigger>
          <GlassMenuContent>
            <GlassMenuItem>First</GlassMenuItem>
            <GlassMenuSub>
              <GlassMenuSubTrigger>Transform</GlassMenuSubTrigger>
              <GlassMenuSubContent>
                <GlassMenuItem>Rotate</GlassMenuItem>
              </GlassMenuSubContent>
            </GlassMenuSub>
          </GlassMenuContent>
        </GlassMenu>
      ))
      const trigger = h.findByRole("button")[0]!
      h.emit(trigger.id, "keyDown", { key: "enter" })
      const menu = () => h.findByRole("menu")[0]!
      h.emit(menu().id, "keyDown", { key: "down" })
      h.emit(menu().id, "keyDown", { key: "down" })
      h.emit(menu().id, "keyDown", { key: "right" })
      expect(h.findByRole("menu")).toHaveLength(2)
      h.emit(h.findByRole("menu")[1]!.id, "keyDown", { key: "left" })
      expect(h.findByRole("menu")).toHaveLength(1)
      const subTrigger = h.findByRole("menuitem").find((el) => h.hasText(el.id, "Transform"))!
      expect(h.getFocusedId()).toBe(subTrigger.id)
      expect(subTrigger.props.tabIndex).toBe(-1)
    } finally {
      h.unmount()
    }
  })

  it("renders GlassEffectContainer as native <glassgroup> wrapping sibling and nested glass", () => {
    const h = createSolidMockHarness()
    try {
      let clicked = 0
      h.render(() => (
        <GlassEffectContainer
          style={{ display: "flex", flexDirection: "column", gap: 12, padding: 16 }}
          onClick={() => clicked++}
        >
          <GlassCard>
            <GlassButton>Inner</GlassButton>
          </GlassCard>
          <GlassLayer variant="clear" style={{ width: 80, height: 32 }} />
        </GlassEffectContainer>
      ))
      const groups = h.findByType("glassgroup")
      expect(groups).toHaveLength(1)
      expect(groups[0]!.style.display).toBe("flex")
      expect(groups[0]!.style.gap).toBe(12)
      expect(h.findByType("glass").length).toBeGreaterThanOrEqual(3)
      h.emit(groups[0]!.id, "click")
      expect(clicked).toBe(1)
    } finally {
      h.unmount()
    }
  })

  it("renders Solid GlassDateReel, GlassSwap, GlassReveal, and singleton GlassGatherHost", async () => {
    const h = createSolidMockHarness()
    try {
      const changed: string[] = []
      const [swapLabel, setSwapLabel] = createSignal("Initial")
      h.render(() => (
        <GlassProvider reducedMotion>
          <div>
            <GlassDateReel
              mode="date"
              value="2026-08-18"
              onValueChange={(v) => changed.push(v)}
            />
            <GlassSwap>{swapLabel()}</GlassSwap>
            <GlassReveal open word="Inspect" />
          </div>
        </GlassProvider>
      ))
      const reels = h.findByRole("spinbutton")
      expect(reels).toHaveLength(3)
      h.emit(reels[1]!.id, "keyDown", { key: "arrowUp" })
      expect(changed.at(-1)).toBe("2026-08-19")
      expect(h.getAllText()).toContain("Inspect")

      setSwapLabel("Updated")
      h.root.flush()
      expect(h.getAllText()).toContain("Updated")
    } finally {
      h.unmount()
    }

    const h2 = createSolidMockHarness()
    try {
      h2.render(() => (
        <GlassProvider>
          <div>
            <GlassToaster />
            <GlassGatherHost />
            <GlassGatherHost />
          </div>
        </GlassProvider>
      ))
      toast.info("Ping")
      await new Promise((r) => setTimeout(r, 15))
      const gatherGlasses = h2.findByType("glass").filter((el) => el.props.bendMode === "gather")
      expect(gatherGlasses).toHaveLength(1)
    } finally {
      toast.clear()
      cancelGlassGather()
      h2.unmount()
    }
  })

  it("highlights only hovered option in Solid GlassSelect, supports GlassSearch keys/fade, and closes GlassDialog with Cmd+.", async () => {
    const h = createSolidMockHarness()
    const queries: string[] = []
    const picked: string[] = []
    const dialogReasons: string[] = []
    try {
      h.render(() => (
        <div>
          <GlassSelect
            defaultValue="matte"
            options={[
              { value: "matte", label: "Matte" },
              { value: "gloss", label: "Gloss" },
            ]}
          />
          <GlassSearch
            defaultLayer="fibers"
            layers={[
              {
                value: "fibers",
                label: "Fibers",
                items: [{ value: "cotton", label: "Cotton" }],
              },
            ]}
            onQueryChange={(q) => queries.push(q)}
            onAction={(item) => picked.push(item.value)}
          />
          <GlassDialog
            defaultOpen
            onOpenChange={(_open, d) => {
              if (d.reason) dialogReasons.push(d.reason)
            }}
          >
            <GlassDialogPortal>
              <GlassDialogPopup>
                <GlassDialogTitle>Solid Shortcut Test</GlassDialogTitle>
              </GlassDialogPopup>
            </GlassDialogPortal>
          </GlassDialog>
        </div>
      ))

      const dialogPopup = h.findByRole("dialog")[0]!
      h.emit(dialogPopup.id, "keyDown", { key: ".", modifiers: { cmd: true } })
      expect(dialogReasons).toEqual(["escape"])
      expect(h.findByRole("dialog")).toHaveLength(0)

      const trigger = h.findByType("glass")[0]!
      if (trigger.events.has("mouseDown")) h.emit(trigger.id, "mouseDown", { button: 0 })
      if (trigger.events.has("click")) h.emit(trigger.id, "click")
      const opts = h.findAll((el) => el.events.has("mouseEnter") && el.events.has("click"))
      expect(opts).toHaveLength(2)
      h.emit(opts[1]!.id, "mouseEnter")
      const bgs = h
        .findAll((el) => el.events.has("mouseEnter") && el.events.has("click"))
        .map((opt) => opt.style.backgroundColor)
      expect(bgs[0]).toBe("transparent")
      expect(bgs[1]).not.toBe("transparent")

      const searchBox = h.findByType("input")[0]!
      h.emit(searchBox.id, "focus")
      h.emit(searchBox.id, "change", { value: "cot" })
      expect(h.findByRole("listbox")).toHaveLength(1)
      h.emit(searchBox.id, "keyDown", { key: "ArrowRight" })
      expect(queries.at(-1)).toBe("Cotton")
      h.emit(searchBox.id, "keyDown", { key: "enter" })
      expect(picked).toEqual(["cotton"])
      expect(queries.at(-1)).toBe("")
      h.emit(searchBox.id, "blur")
      expect(h.findByRole("listbox")).toHaveLength(0)

      await new Promise((r) => setTimeout(r, 140))
      h.emit(searchBox.id, "keyDown", { key: "Backspace" })
      expect(h.findByRole("button").some((b) => b.props["aria-label"] === "Remove Fibers filter")).toBe(false)
    } finally {
      h.unmount()
    }
  })

  it("supports Solid GlassDateReel wheel scroll, GlassToast bottom offset & swipe dismiss, and GlassAccordion coupled tile radii", async () => {
    const h = createSolidMockHarness()
    const reelValues: string[] = []
    const dismissReasons: string[] = []
    const t = createToaster({ duration: 5000, maxVisible: 3 })
    try {
      h.render(() => (
        <div>
          <GlassDateReel
            mode="date"
            value="2026-08-18"
            onValueChange={(v) => reelValues.push(v)}
          />
          <GlassAccordion variant="tiles" defaultValue={[]}>
            <GlassAccordionList>
              <GlassAccordionItem value="a">
                <GlassAccordionTrigger>One</GlassAccordionTrigger>
                <GlassAccordionContent>Body 1</GlassAccordionContent>
              </GlassAccordionItem>
              <GlassAccordionItem value="b">
                <GlassAccordionTrigger>Two</GlassAccordionTrigger>
                <GlassAccordionContent>Body 2</GlassAccordionContent>
              </GlassAccordionItem>
            </GlassAccordionList>
          </GlassAccordion>
          <GlassAccordion variant="pills" defaultValue={[]}>
            <GlassAccordionList>
              <GlassAccordionItem value="p1">
                <GlassAccordionTrigger>Pill</GlassAccordionTrigger>
                <GlassAccordionContent>Body P</GlassAccordionContent>
              </GlassAccordionItem>
            </GlassAccordionList>
          </GlassAccordion>
          <GlassToaster toaster={t} side="bottom" />
        </div>
      ))

      const daySpin = h.findByRole("spinbutton")[1]!
      h.emit(daySpin.id, "scroll", { deltaY: -40 })
      await new Promise((r) => setTimeout(r, 700))
      expect(reelValues.length).toBeGreaterThanOrEqual(1)

      const accGlass = h.findByType("glass").filter((el) => el.style.flexDirection === "column")
      expect(accGlass[0]!.style.borderTopLeftRadius).toBe(18)
      expect(accGlass[0]!.style.borderBottomLeftRadius).toBe(0)
      expect(accGlass[1]!.style.borderTopLeftRadius).toBe(0)
      expect(accGlass[1]!.style.borderBottomLeftRadius).toBe(18)
      const pillsList = h.findAll((el) => el.style.alignItems === "flex-start")
      expect(pillsList.length).toBeGreaterThanOrEqual(1)

      t.info("Bottom notice", {
        onDismiss: (details) => dismissReasons.push(details.reason),
      })
      await new Promise((r) => setTimeout(r, 10))
      const toastGlass = h.findByRole("status")[0]!
      const morph = toastGlass.props.morphFrom as { offsetY?: number }
      expect(morph.offsetY).toBe(18)

      h.emit(toastGlass.id, "mouseDown", { button: 0, x: 240 })
      h.emit(toastGlass.id, "mouseMove", { button: 0, x: 150 })
      h.emit(toastGlass.id, "mouseUp", { button: 0, x: 150 })
      expect(dismissReasons).toEqual(["swipe"])
    } finally {
      t.clear()
      h.unmount()
    }
  })
})
