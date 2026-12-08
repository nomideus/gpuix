import React, { useState } from "react"
import { describe, expect, it, vi } from "vitest"
import type { EventPayload } from "@gpuix/native"
import { Button, Dialog, DialogClose, DialogTrigger, createRoot, flushSync, handleGpuixEvent } from "../index.js"
import type { NativeRenderer } from "../types/host.js"
import { createTestRoot, hasNativeTestRenderer } from "../testing.js"
import {
  Checkbox,
  GLASS_SURFACES,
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
  GlassCardContent,
  GlassCardDescription,
  GlassCardFooter,
  GlassCardHeader,
  GlassCardTitle,
  GlassCheckbox,
  GlassDateReel,
  GlassDialog,
  GlassDialogBackdrop,
  GlassDialogClose,
  GlassDialogContent,
  GlassDialogDescription,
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
  GlassSearch,
  GlassSelect,
  GlassSelectContent,
  GlassSelectItem,
  GlassSelectTrigger,
  GlassSelectValue,
  GlassSlideToConfirm,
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
  RangeSlider,
  SWEEP,
  Switch,
  cancelGlassSweep,
  createAccordionController,
  createDialogController,
  createToaster,
  glassTempo,
  setGlassTempo,
  sweepPage,
  toast,
  useGlassPopup,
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
        for (const glass of h.findByType("glass").filter((el) => el.props.openOpacity !== 0)) {
          expect(!!glass.props.reducedMotion).toBe(reduce)
          expect(!!glass.props.reducedTransparency).toBe(reduce)
          expect(glass.props.surfaceColor).toBe(GLASS_SURFACES.dark.surfaceColor)
        }
        const moving = h.findAll((el) => !!el.props.motionPosition)
        expect(moving).toHaveLength(2)
        expect(moving[0]!.props.openOpacity).toBe(0)
        expect(moving[1]!.props.restOpacity).toBe(0)
        expect(moving[1]!.props.cursorLight).toBe(true)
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

  it("ends a slider drag when disabled, even if re-enabled before release", () => {
    const h = createMockGlassHarness()
    const values: number[] = []
    const render = (disabled: boolean) => h.render(
      <GlassRangeSlider defaultValue={0} disabled={disabled} onValueChange={(value) => values.push(value)} />
    )
    try {
      render(false)
      const id = h.findByRole("slider")[0]!.id
      h.emit(id, "layout", { x: 0, y: 0, width: 236, height: 32 })
      h.emit(id, "mouseDown", { button: 0, x: 60 })
      const afterPress = values.length
      expect(h.findByType("glass")[0]!.props.pressed).toBe(true)
      render(true)
      expect(h.findByType("glass")[0]!.props.pressed).toBe(false)
      render(false)
      h.emit(id, "mouseMove", { pressedButton: 0, x: 200 })
      expect(values).toHaveLength(afterPress)
      expect(h.findByType("glass")[0]!.props.pressed).toBe(false)
    } finally { h.unmount() }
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

  it("runs an asChild child's own onClick when the slot activates it by key", () => {
    const h = createMockGlassHarness()
    const save = vi.fn()
    const open = vi.fn()
    const changes: boolean[] = []
    try {
      h.render(
        <div>
          <Dialog open onOpenChange={(value) => changes.push(value)}>
            <DialogTrigger asChild>
              <Button testId="open" onClick={open}>Open</Button>
            </DialogTrigger>
            <DialogClose asChild>
              <GlassButton testId="save" onClick={save}>Save</GlassButton>
            </DialogClose>
          </Dialog>
        </div>
      )
      const id = (testId: string) => h.findAll((el) => el.props.testId === testId)[0]!.id
      h.emit(id("save"), "keyDown", { key: "enter" })
      expect(save).toHaveBeenCalledTimes(1)
      expect(changes).toEqual([false])
      h.emit(id("save"), "keyDown", { key: "space" })
      h.emit(id("save"), "keyUp", { key: "space" })
      expect(save).toHaveBeenCalledTimes(2)
      expect(changes).toEqual([false, false])
      h.emit(id("open"), "keyDown", { key: "enter" })
      expect(open).toHaveBeenCalledTimes(1)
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

      // Pass 1 resting pill (openOpacity === 0, reducedTransparency === true) renders BEFORE tabs.
      const restPills = h
        .findByType("glass")
        .filter((el) => el.props.openOpacity === 0)
      expect(restPills).toHaveLength(1)
      expect(restPills[0]!.props.reducedTransparency).toBe(true)

      const bezelLenses = h
        .findByType("glass")
        .filter((el) => el.props.bendMode === "bezel")
      expect(bezelLenses).toHaveLength(1)
      expect(bezelLenses[0]!.props.restOpacity).toBe(0)
      expect(bezelLenses[0]!.props.restFrost).toBe(0)
      expect(bezelLenses[0]!.props.animateBounds).toBe(true)
      expect(bezelLenses[0]!.props.motionMode).toBe("slide")

      // Click second tab.
      h.emit(tabs[1]!.id, "click")
      expect(h.getAllText()).toContain("Panel 2")
      expect(h.getAllText()).not.toContain("Panel 1")
      expect(h.findByRole("tab")[1]!.props["aria-selected"]).toBe(true)

      // Keyboard ArrowRight wraps around disabled third tab back to first with motionMode: "snap".
      h.emit(tabs[1]!.id, "keyDown", { key: "ArrowRight" })
      expect(h.getAllText()).toContain("Panel 1")
      expect(h.findByType("glass").find((el) => el.props.bendMode === "bezel")!.props.motionMode).toBe("snap")
      expect(h.renderer.getFocusedElementId?.()).toBe(tabs[0]!.id)
      h.emit(h.renderer.getFocusedElementId!()!, "keyDown", { key: "ArrowRight" })
      expect(h.getAllText()).toContain("Panel 2")
      expect(h.renderer.getFocusedElementId?.()).toBe(tabs[1]!.id)

      // Drag scrub from tab 2 back to tab 1 uses motionMode: "drag".
      h.emit(tabList.id, "mouseDown", { button: 0, x: 156, y: 27 })
      h.emit(tabList.id, "mouseMove", { button: 0, x: 68, y: 27 })
      expect(h.findByType("glass").find((el) => el.props.bendMode === "bezel")!.props.motionMode).toBe("drag")
      h.emit(tabList.id, "mouseUp", { button: 0, x: 68, y: 27 })
      expect(h.getAllText()).toContain("Panel 1")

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

      // Grabs directly on the thumb without jumping value; track click still jumps.
      h.render(
        <RangeSlider
          key="grab-check"
          defaultValue={50}
          min={0}
          max={100}
          step={1}
          style={{ width: 236 }}
          onValueChange={(v) => values.push(v)}
        />
      )
      const grabSlider = h.findByRole("slider")[0]!
      h.emit(grabSlider.id, "layout", { x: 0, y: 0, width: 236, height: 32 })
      const beforeGrabCount = values.length
      h.emit(grabSlider.id, "mouseDown", { x: 108, y: 16, button: 0 })
      expect(values).toHaveLength(beforeGrabCount)
      h.emit(grabSlider.id, "mouseMove", { x: 158, y: 16, pressedButton: 0 })
      expect(values.at(-1)).toBe(75)
      h.emit(grabSlider.id, "mouseUp", { x: 158, y: 16, button: 0 })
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

describe("Liquid Glass extended component suite", () => {
  const flushAsync = async (ms = 0) => {
    await new Promise((resolve) => setTimeout(resolve, ms))
  }

  it("supports Checkbox / GlassCheckbox toggle, keyboard activation, indeterminate, and disabled", () => {
    const h = createMockGlassHarness()
    const seen: boolean[] = []
    try {
      h.render(
        <div>
          <Checkbox label="Enable refraction" onCheckedChange={(v) => seen.push(v)} />
          <GlassCheckbox
            aria-label="Mixed setting"
            defaultChecked={false}
            indeterminate
            disabled
            onChange={(v) => seen.push(v)}
          />
        </div>
      )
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

      // Disabled checkbox ignores clicks.
      h.emit(boxes[1]!.id, "click")
      expect(seen).toEqual([true, false])
    } finally {
      h.unmount()
    }
  })

  it("shares a single <glass> body in GlassButtonGroup and skips disabled items via arrow keys", () => {
    const h = createMockGlassHarness()
    let focusedId: number | null = null
    const origFocus = h.renderer.focusElement!
    h.renderer.focusElement = (id: number) => {
      focusedId = id
      origFocus(id)
    }
    try {
      h.render(
        <GlassButtonGroup orientation="horizontal">
          <GlassButtonGroupItem reveal="Copy">One</GlassButtonGroupItem>
          <GlassButtonGroupSeparator />
          <GlassButtonGroupItem disabled>Locked</GlassButtonGroupItem>
          <GlassButtonGroupText>Tools</GlassButtonGroupText>
          <GlassButtonGroupItem>Two</GlassButtonGroupItem>
        </GlassButtonGroup>
      )
      expect(h.findByType("glass")).toHaveLength(1)
      expect(h.findByRole("group")).toHaveLength(1)
      const items = h.findByRole("button")
      expect(items).toHaveLength(3)

      // Hover reveals hint text on item 0.
      h.emit(items[0]!.id, "mouseEnter")
      expect(h.getAllText()).toContain("Copy")

      // ArrowRight skips disabled middle button to land on "Two".
      h.emit(items[0]!.id, "keyDown", { key: "ArrowRight" })
      expect(focusedId).toBe(items[2]!.id)
    } finally {
      h.unmount()
    }
  })

  it("handles GlassInput value changes, clear button, and GlassInputError alert visibility", () => {
    const h = createMockGlassHarness()
    function DemoInput() {
      const [val, setVal] = useState("")
      return (
        <div>
          <GlassInput
            aria-label="Weave name"
            value={val}
            onValueChange={setVal}
            clearLabel="Clear weave"
          />
          <GlassInputError match={val === "bad"} hideAfter={0}>
            Invalid pattern
          </GlassInputError>
        </div>
      )
    }
    try {
      h.render(<DemoInput />)
      const input = h.findByType("input")[0]!
      expect(h.findByRole("alert")).toHaveLength(0)

      h.emit(input.id, "change", { value: "bad" })
      expect(h.findByRole("alert")).toHaveLength(1)
      expect(h.getAllText()).toContain("Invalid pattern")

      const clearBtn = h.findByRole("button").find((el) => el.props["aria-label"] === "Clear weave")
      expect(clearBtn).toBeDefined()
      expect(clearBtn!.props.tabIndex).toBe(0)
      h.emit(clearBtn!.id, "click")
      expect(h.findByType("input")[0]!.props.value).toBe("")
      expect(h.findByRole("alert")).toHaveLength(0)
    } finally {
      h.unmount()
    }
  })

  it("renders GlassBadge label and respects GlassProvider reducedMotion", () => {
    const h = createMockGlassHarness()
    try {
      h.render(
        <GlassProvider reducedMotion>
          <GlassBadge dotColor="#22c55e">LIVE</GlassBadge>
        </GlassProvider>
      )
      expect(h.findByType("glass")).toHaveLength(1)
      expect(h.getAllText()).toContain("LIVE")
    } finally {
      h.unmount()
    }
  })

  it("opens GlassPopupSurface cleanly with transparent anchored layer and radial glass in GlassPopover", () => {
    const h = createMockGlassHarness()
    try {
      h.render(
        <GlassPopover>
          <GlassPopoverTrigger>Open Info</GlassPopoverTrigger>
          <GlassPopoverContent>
            <GlassPopoverTitle>Lens Optics</GlassPopoverTitle>
            <GlassPopoverDescription>Bezel refraction active</GlassPopoverDescription>
            <GlassPopoverClose>Close Popover</GlassPopoverClose>
          </GlassPopoverContent>
        </GlassPopover>
      )
      expect(h.findByType("anchored")).toHaveLength(0)
      const trigger = h.findByRole("button")[0]!
      h.emit(trigger.id, "mouseDown", { button: 0 })
      h.emit(trigger.id, "click")

      const anchored = h.findByType("anchored")
      expect(anchored).toHaveLength(1)
      expect(anchored[0]!.style.backgroundColor).toBe("transparent")
      expect(
        h.findByType("glass").some((el) => el.props.bendMode === "radial")
      ).toBe(true)
      expect(h.getAllText()).toContain("Lens Optics")

      const closeBtn = h
        .findByRole("button")
        .find((el) => el.id !== trigger.id)!
      h.emit(closeBtn.id, "click")
      expect(h.findByType("anchored")).toHaveLength(0)

      // Re-open with low-level useGlassPopup + GlassPopupAnchor + GlassPopupText too.
    } finally {
      h.unmount()
    }

    function LowLevelPopup() {
      const popup = useGlassPopup({ defaultOpen: true, opening: "grow" })
      return (
        <GlassPopupAnchor popup={popup}>
          <GlassPopupSurface popup={popup}>
            <GlassPopupText>Custom Anchor</GlassPopupText>
          </GlassPopupSurface>
        </GlassPopupAnchor>
      )
    }
    const h2 = createMockGlassHarness()
    try {
      h2.render(<LowLevelPopup />)
      expect(h2.findByType("anchored")).toHaveLength(1)
      expect(h2.getAllText()).toContain("Custom Anchor")
    } finally {
      h2.unmount()
    }
  })

  it("supports GlassSelect shorthand options and composable selection on transparent anchored surface", () => {
    const h = createMockGlassHarness()
    const picked: string[] = []
    try {
      h.render(
        <GlassSelect
          label="Finish"
          options={[
            { value: "matte", label: "Matte" },
            { value: "gloss", label: "Gloss" },
          ]}
          onValueChange={(v) => picked.push(v)}
        />
      )
      const trigger = h.findByType("glass")[0]!
      // SelectTrigger handles click or mouseDown on its outer interactive element.
      const pressTarget =
        h.findAll((el) => el.events.has("mouseDown") || el.events.has("click"))[0] ?? trigger
      if (pressTarget.events.has("mouseDown")) {
        h.emit(pressTarget.id, "mouseDown", { button: 0 })
      }
      if (pressTarget.events.has("click")) {
        h.emit(pressTarget.id, "click")
      }

      const anchored = h.findByType("anchored")
      expect(anchored).toHaveLength(1)
      expect(anchored[0]!.style.backgroundColor).not.toBe("#1A1A1A")
      const innerSurface = anchored[0]!.children
        .map((cid) => h.getElement(cid))
        .find((el) => el !== undefined)
      expect(innerSurface?.style.backgroundColor).toBe("transparent")

      expect(h.getAllText()).toContain("Matte")
      expect(h.getAllText()).toContain("Gloss")
      const hasText = (elId: number, needle: string): boolean => {
        const node = h.getElement(elId)
        if (!node) return false
        if (node.text === needle) return true
        return node.children.some((cid) => hasText(cid, needle))
      }
      const second = h.findAll(
        (el) => el.events.has("click") && hasText(el.id, "Gloss")
      )[0]!
      h.emit(second.id, "click")
      expect(picked).toEqual(["gloss"])
    } finally {
      h.unmount()
    }

    // Composable usage compiles and renders trigger + items cleanly.
    const h2 = createMockGlassHarness()
    try {
      h2.render(
        <GlassSelect defaultValue="twill">
          <GlassSelectTrigger>
            <GlassSelectValue placeholder="Choose" />
          </GlassSelectTrigger>
          <GlassSelectContent>
            <GlassSelectItem value="twill">Twill</GlassSelectItem>
          </GlassSelectContent>
        </GlassSelect>
      )
      expect(h2.findByType("glass").length).toBeGreaterThanOrEqual(1)
    } finally {
      h2.unmount()
    }
  })

  it("attaches GlassDropdownMenu via asChild to GlassButtonGroupItem without nested <glass>", () => {
    const h = createMockGlassHarness()
    const selected: string[] = []
    try {
      h.render(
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
      )
      // Trigger inside group does not introduce a nested <glass>.
      expect(h.findByType("glass")).toHaveLength(1)
      const moreBtn = h.findByRole("button")[1]!
      h.emit(moreBtn.id, "mouseDown", { button: 0 })
      h.emit(moreBtn.id, "click")

      expect(h.findByRole("menu")).toHaveLength(1)
      const menuItems = h.findByRole("menuitem")
      expect(menuItems).toHaveLength(2)
      h.emit(menuItems[0]!.id, "click")
      expect(selected).toEqual(["duplicate"])
      expect(h.findByRole("menu")).toHaveLength(0)
    } finally {
      h.unmount()
    }
  })

  it("supports GlassMenu CheckboxItem, RadioGroup/RadioItem, Shortcut, and Submenu", async () => {
    const h = createMockGlassHarness()
    const radios: string[] = []
    let checked = false
    try {
      h.render(
        <GlassMenu defaultOpen>
          <GlassMenuTrigger>Menu</GlassMenuTrigger>
          <GlassMenuContent>
            <GlassMenuCheckboxItem
              checked={checked}
              closeOnSelect={false}
              onCheckedChange={(v) => {
                checked = v
              }}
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
      )
      expect(h.getAllText()).toContain("⌘S")
      const cb = h.findByRole("menuitemcheckbox")[0]!
      expect(cb.props["aria-checked"]).toBe(false)
      h.emit(cb.id, "click")
      expect(checked).toBe(true)

      const radioItems = h.findByRole("menuitemradio")
      h.emit(radioItems[1]!.id, "click")
      expect(radios).toEqual(["manual"])

      const subTrigger = h
        .findByRole("menuitem")
        .find((el) => el.props["aria-expanded"] !== undefined)!
      h.emit(subTrigger.id, "mouseEnter")
      await flushAsync(110)
      expect(h.getAllText()).toContain("Rotate 90°")
    } finally {
      h.unmount()
    }
  })

  it("drives GlassActionButton Promise lifecycle, droplets merging, error state, and resetKey", async () => {
    const h = createMockGlassHarness()
    let failNext = false
    function ActionDemo({ resetKey }: { resetKey: number }) {
      return (
        <GlassActionButton
          resetKey={resetKey}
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
      )
    }
    try {
      h.render(<ActionDemo resetKey={1} />)
      let glassEl = h.findByType("glass")[0]!
      expect(glassEl.props.animateBounds).toBe(true)
      expect(glassEl.props.pulseHold).toBe(0.45)
      expect(Array.isArray(glassEl.props.droplets)).toBe(true)
      expect((glassEl.props.droplets as unknown[]).length).toBe(1)

      h.emit(glassEl.id, "layout", { x: 0, y: 0, width: 180, height: 40 })
      h.emit(glassEl.id, "click")
      glassEl = h.findByType("glass")[0]!
      // Pending merges droplet into pill (droplets prop omitted).
      expect(glassEl.props.droplets).toBeUndefined()
      expect(h.getAllText()).toContain("Saving...")

      await flushAsync(40)
      expect(h.getAllText()).toContain("Saved")

      const savedBefore = h.getAllText().join("")
      h.emit(h.findByType("glass")[0]!.id, "click")
      await flushAsync(15)
      expect(h.getAllText().join("")).toBe(savedBefore)

      // Changing resetKey resets back to idle with droplet visible again.
      h.render(<ActionDemo resetKey={2} />)
      glassEl = h.findByType("glass")[0]!
      expect(h.getAllText()).toContain("Commit")
      expect(Array.isArray(glassEl.props.droplets)).toBe(true)

      // Error state shows errorLabel.
      failNext = true
      h.emit(glassEl.id, "click")
      await flushAsync(40)
      expect(h.getAllText()).toContain("Failed")
    } finally {
      h.unmount()
    }
  })

  it("handles GlassSearch static filtering, async AbortController cancellation, and layer pills", async () => {
    const h = createMockGlassHarness()
    const signals: AbortSignal[] = []
    const picked: string[] = []
    try {
      h.render(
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
          onAction={(item) => {
            picked.push(item.value)
          }}
        />
      )
      const input = h.findByType("input")[0]!
      h.emit(input.id, "focus")
      await flushAsync(0)
      // layersAfter={0} shows budding layer pills when focused with empty query.
      expect(h.getAllText()).toContain("Fibers")
      expect(h.getAllText()).toContain("Remote")

      h.emit(input.id, "change", { value: "cot" })
      await flushAsync(10)
      expect(signals).toHaveLength(1)
      expect(signals[0]!.aborted).toBe(false)

      // Second query aborts the previous request's AbortController.
      h.emit(input.id, "change", { value: "cotton" })
      await flushAsync(10)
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

  it("makes every GlassSearch action button a tab stop", async () => {
    const h = createMockGlassHarness()
    try {
      h.render(
        <GlassSearch
          layersAfter={0}
          layers={[
            { value: "fibers", label: "Fibers", items: [{ value: "cotton", label: "Cotton" }] },
            { value: "dyes", label: "Dyes", items: [] },
          ]}
        />
      )
      const input = h.findByType("input")[0]!
      h.emit(input.id, "focus")
      await flushAsync(0)
      const hasText = (id: number, needle: string): boolean => {
        const node = h.getElement(id)
        return !!node && (node.text === needle || node.children.some((c) => hasText(c, needle)))
      }
      const pill = h.findByRole("button").find((el) => hasText(el.id, "Fibers"))!
      expect(pill.props.tabIndex).toBe(0)
      h.emit(pill.id, "click")
      h.emit(h.findByType("input")[0]!.id, "change", { value: "cot" })
      await flushAsync(0)
      const byLabel = (label: string) =>
        h.findByRole("button").find((el) => el.props["aria-label"] === label)!
      expect(byLabel("Remove Fibers filter").props.tabIndex).toBe(0)
      expect(byLabel("Clear search").props.tabIndex).toBe(0)
    } finally {
      h.unmount()
    }
  })

  it("handles GlassSlideToConfirm drag confirm, rejected promise reset, and keyboard confirm", async () => {
    const h = createMockGlassHarness()
    let shouldReject = false
    let confirms = 0
    try {
      h.render(
        <GlassSlideToConfirm
          errorLabel="Try again"
          onConfirm={async () => {
            if (shouldReject) throw new Error("nope")
            confirms++
          }}
        >
          Slide to ship
        </GlassSlideToConfirm>
      )
      const slider = h.findByRole("slider")[0]!
      // Pressing far outside the thumb handle on the track does NOT start a drag.
      h.emit(slider.id, "mouseDown", { button: 0, x: 200 })
      h.emit(slider.id, "mouseMove", { x: 260 })
      expect(h.findByRole("slider")[0]!.props["aria-valuenow"]).toBe(0)

      // Rejected drag bounces progress back to 0 and surfaces errorLabel.
      shouldReject = true
      h.emit(slider.id, "mouseDown", { button: 0, x: 10 })
      h.emit(slider.id, "mouseMove", { x: 260 })
      await flushAsync(10)
      expect(h.getAllText()).toContain("Try again")
      expect(h.findByRole("slider")[0]!.props["aria-valuenow"]).toBe(0)

      // Keyboard Enter confirms cleanly.
      shouldReject = false
      h.emit(slider.id, "keyDown", { key: "enter" })
      await flushAsync(10)
      expect(confirms).toBe(1)
      expect(h.getAllText()).toContain("Confirmed")
    } finally {
      h.unmount()
    }
  })

  it("supports GlassAccordion pills & tiles variants, controller, and navigation helpers", () => {
    const h = createMockGlassHarness()
    const ctrl = createAccordionController(["a"])
    try {
      h.render(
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
      )
      expect(h.getAllText()).toContain("Alpha Body")
      expect(h.getAllText()).not.toContain("Beta Body")

      ctrl.open("b", { multiple: true })
      h.render(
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
      )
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

  it("renders GlassToaster over transparent window anchor, supports custom Toast children and toast.promise", async () => {
    const h = createMockGlassHarness()
    const customToaster = createToaster({ maxVisible: 3, duration: 5000 })
    try {
      h.render(
        <div>
          <GlassToaster toaster={toast} />
          <GlassToaster toaster={customToaster}>
            {(record) => (
              <GlassToast>
                <GlassToastTitle>{record.title}</GlassToastTitle>
                <GlassToastDescription>{record.description}</GlassToastDescription>
                <GlassToastAction />
                <GlassToastClose />
              </GlassToast>
            )}
          </GlassToaster>
        </div>
      )
      await flushAsync(0)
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

      const anchored = h.findByType("anchored")
      expect(anchored.length).toBeGreaterThanOrEqual(2)
      for (const a of anchored) {
        expect(a.style.backgroundColor).toBe("transparent")
      }
      expect(h.getAllText()).toContain("Custom Notice")
      expect(h.getAllText()).toContain("Done v1")

      const inspectBtn = h
        .findByRole("button")
        .find((el) => el.children.some((cid) => h.getElement(cid)?.text === "Inspect"))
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
    const h = createMockGlassHarness()
    try {
      h.render(<GlassSweepHost />)
      expect(h.findByType("glass")).toHaveLength(0)

      const started = sweepPage({
        work: flushAsync(50),
        tune: { ...SWEEP, gather: 5, duration: 120 },
      })
      expect(started).toBe(true)
      await flushAsync(20)
      expect(h.findByType("glass").length).toBeGreaterThanOrEqual(1)

      h.render(
        <GlassProvider reducedMotion>
          <GlassSweepHost />
        </GlassProvider>
      )
      await flushAsync(10)
      expect(h.findByType("glass")).toHaveLength(0)
    } finally {
      cancelGlassSweep()
      setGlassTempo("default")
      expect(glassTempo()).toBe("default")
      h.unmount()
    }
  })

  it("supports GlassButton xl/icon/pull={false} and GlassDialog alert/controller/Footer/async Close once", async () => {
    const h = createMockGlassHarness()
    const events: Array<{ open: boolean; returnValue?: string }> = []
    const hasText = (elId: number, needle: string): boolean => {
      const node = h.getElement(elId)
      if (!node) return false
      if (node.text === needle) return true
      return node.children.some((cid) => hasText(cid, needle))
    }
    try {
      h.render(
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
              <GlassDialogDescription>Permanent action</GlassDialogDescription>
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
      )

      const heroBtn = h.findByType("glass").find((el) => el.props.role === "button")!
      expect(heroBtn.props.pull).toBe(0)
      expect(h.findByRole("alertdialog")).toHaveLength(1)

      const deleteBtn = h
        .findByRole("button")
        .find((el) => hasText(el.id, "Confirm Delete"))!
      h.emit(deleteBtn.id, "click")
      await flushAsync(50)

      expect(events).toEqual([{ open: false, returnValue: "deleted" }])
      expect(h.findByRole("alertdialog")).toHaveLength(0)
    } finally {
      h.unmount()
    }

    // Controller sync closes programmatically too.
    const hCtrl = createMockGlassHarness()
    const ctrl = createDialogController()
    try {
      ctrl.open()
      hCtrl.render(
        <GlassDialog controller={ctrl}>
          <GlassDialogPortal>
            <GlassDialogPopup>
              <GlassDialogTitle>Controlled Modal</GlassDialogTitle>
            </GlassDialogPopup>
          </GlassDialogPortal>
        </GlassDialog>
      )
      expect(hCtrl.getAllText()).toContain("Controlled Modal")
    } finally {
      hCtrl.unmount()
    }
  })

  it("resumes GlassToaster timers when emptied or unmounted while hovered and sets alert role", async () => {
    const h = createMockGlassHarness()
    const t = createToaster({ duration: 45, maxVisible: 3 })
    try {
      h.render(<GlassToaster toaster={t} />)
      t.error("Disk full", { duration: 45 })
      t.info("Heads up", { duration: 45 })
      await flushAsync(0)
      expect(h.findByRole("alert")).toHaveLength(1)
      expect(h.findByRole("status")).toHaveLength(1)

      const hoverTarget = h.findAll((el) => el.events.has("mouseEnter"))[0]!
      h.emit(hoverTarget.id, "mouseEnter")
      t.dismiss(undefined, "user")
      await flushAsync(0)
      expect(t.getToasts()).toHaveLength(0)

      // Timer should have resumed on empty stack, so a new toast still auto-dismisses.
      t.info("After empty", { duration: 40 })
      await flushAsync(80)
      expect(t.getToasts()).toHaveLength(0)

      // Hovering and unmounting before toast clears also resumes timers on the store.
      t.info("Before unmount", { duration: 500 })
      await flushAsync(0)
      const hoverAgain = h.findAll((el) => el.events.has("mouseEnter"))[0]!
      h.emit(hoverAgain.id, "mouseEnter")
      h.unmount()

      t.info("Post unmount", { duration: 40 })
      await flushAsync(80)
      expect(t.getToasts().some((r) => r.title === "Post unmount")).toBe(false)
    } finally {
      t.clear()
      h.unmount()
    }
  })

  it("keeps GlassMenu parent open on submenu child click, supports ArrowRight/Left, hover sibling close, and Space keyup guard", async () => {
    const h = createMockGlassHarness()
    const selected: string[] = []
    const hasText = (elId: number, needle: string): boolean => {
      const node = h.getElement(elId)
      if (!node) return false
      if (node.text === needle) return true
      return node.children.some((cid) => hasText(cid, needle))
    }
    try {
      h.render(
        <GlassMenu>
          <GlassMenuTrigger>Actions</GlassMenuTrigger>
          <GlassMenuContent>
            <GlassMenuItem onSelect={() => selected.push("first")}>First</GlassMenuItem>
            <GlassMenuSub>
              <GlassMenuSubTrigger>Transform</GlassMenuSubTrigger>
              <GlassMenuSubContent>
                <GlassMenuItem onSelect={() => selected.push("rotate")}>Rotate</GlassMenuItem>
              </GlassMenuSubContent>
            </GlassMenuSub>
            <GlassMenuItem onSelect={() => selected.push("last")}>Last</GlassMenuItem>
          </GlassMenuContent>
        </GlassMenu>
      )

      const trigger = h.findByRole("button")[0]!
      h.emit(trigger.id, "keyDown", { key: "enter" })
      const menu = () => h.findByRole("menu")[0]!
      expect(h.findByRole("menu")).toHaveLength(1)

      // ArrowRight on highlighted SubTrigger opens submenu; ArrowLeft closes it.
      h.emit(menu().id, "keyDown", { key: "down" }) // First
      h.emit(menu().id, "keyDown", { key: "down" }) // Transform
      h.emit(menu().id, "keyDown", { key: "right" })
      expect(h.findByRole("menu")).toHaveLength(2)

      // ArrowDown from Transform must still reach Last (SubTrigger didn't re-append itself).
      const subMenu = h.findByRole("menu")[1]!
      h.emit(subMenu.id, "keyDown", { key: "left" })
      expect(h.findByRole("menu")).toHaveLength(1)
      // Closing the submenu returns focus to its trigger, which is no tab stop.
      const subTrigger = h.findByRole("menuitem").find((el) => hasText(el.id, "Transform"))!
      expect(h.renderer.getFocusedElementId?.()).toBe(subTrigger.id)
      expect(subTrigger.props.tabIndex).toBe(-1)
      h.emit(menu().id, "keyDown", { key: "down" })
      h.emit(menu().id, "keyDown", { key: "enter" })
      expect(selected).toContain("last")

      // Reopen via click, open submenu via hover intent, test mouseDownOutside inside submenu bounds preserves click.
      h.emit(trigger.id, "click")
      const subTriggerEl = h.findByRole("menuitem").find((el) => hasText(el.id, "Transform"))!
      h.emit(subTriggerEl.id, "mouseEnter")
      h.emit(subTriggerEl.id, "mouseLeave")
      await flushAsync(110)
      expect(h.findByRole("menu")).toHaveLength(1)
      h.emit(subTriggerEl.id, "mouseEnter")
      await flushAsync(110)
      expect(h.findByRole("menu")).toHaveLength(2)

      const subMenuLayout = h.findAll((el) => el.events.has("layout")).at(-1)!
      h.emit(subMenuLayout.id, "layout", { x: 200, y: 120, width: 150, height: 80 })
      const parentOutsideTarget = h.findAll((el) => el.events.has("mouseDownOutside"))[0]!
      h.emit(parentOutsideTarget.id, "mouseDownOutside", { x: 220, y: 140, button: 0 })
      expect(h.findByRole("menu")).toHaveLength(2)

      const rotateItem = h.findByRole("menuitem").find((el) => hasText(el.id, "Rotate"))!
      h.emit(rotateItem.id, "click")
      expect(selected).toContain("rotate")
      expect(h.findByRole("menu")).toHaveLength(0)

      // Hovering another parent item closes an open submenu; Space selection does not reopen on trailing trigger keyUp.
      h.emit(trigger.id, "click")
      const subTrig2 = h.findByRole("menuitem").find((el) => hasText(el.id, "Transform"))!
      const firstItem = h.findByRole("menuitem").find((el) => hasText(el.id, "First"))!
      h.emit(subTrig2.id, "click")
      expect(h.findByRole("menu")).toHaveLength(2)
      h.emit(firstItem.id, "mouseEnter")
      expect(h.findByRole("menu")).toHaveLength(1)

      // Held Enter ignored; Space selection on First suppresses trailing trigger Space keyUp.
      h.emit(menu().id, "keyDown", { key: "home" }) // First
      h.emit(menu().id, "keyDown", { key: "enter", isHeld: true })
      expect(h.findByRole("menu")).toHaveLength(1)
      h.emit(menu().id, "keyDown", { key: "space" })
      expect(h.findByRole("menu")).toHaveLength(0)
      h.emit(trigger.id, "keyUp", { key: "space" })
      expect(h.findByRole("menu")).toHaveLength(0)
    } finally {
      h.unmount()
    }
  })

  it("enforces GlassDialog dismissible={false}, Escape/backdrop reasons, Close button, and controller onOpenChange", () => {
    const h = createMockGlassHarness()
    const attempts: string[] = []
    const changes: Array<{ open: boolean; reason?: string; returnValue?: string }> = []
    const ctrl = createDialogController()
    const hasText = (elId: number, needle: string): boolean => {
      const node = h.getElement(elId)
      if (!node) return false
      if (node.text === needle) return true
      return node.children.some((cid) => hasText(cid, needle))
    }
    try {
      h.render(
        <GlassDialog
          controller={ctrl}
          dismissible={false}
          onDismissAttempt={(r) => attempts.push(r)}
          onOpenChange={(open, details) =>
            changes.push({ open, reason: details?.reason, returnValue: details?.returnValue })
          }
        >
          <GlassDialogTrigger>Open Dialog</GlassDialogTrigger>
          <GlassDialogPortal>
            <GlassDialogBackdrop testId="backdrop" />
            <GlassDialogPopup>
              <GlassDialogTitle>Locked Modal</GlassDialogTitle>
              <GlassDialogClose value="manual">Done</GlassDialogClose>
            </GlassDialogPopup>
          </GlassDialogPortal>
        </GlassDialog>
      )

      const trigger = h.findByRole("button")[0]!
      h.emit(trigger.id, "keyDown", { key: "enter" })
      expect(h.findByRole("dialog")).toHaveLength(1)
      expect(changes.at(-1)).toEqual({ open: true, reason: "trigger", returnValue: undefined })

      const popup = h.findByRole("dialog")[0]!
      const backdrop = h.findAll((el) => el.props.testId === "backdrop")[0]!
      h.emit(popup.id, "keyDown", { key: "escape" })
      h.emit(backdrop.id, "mouseDown", { button: 0 })
      expect(attempts).toEqual(["escape", "outside-press"])
      expect(h.findByRole("dialog")).toHaveLength(1)

      const closeBtn = h.findByRole("button").find((el) => hasText(el.id, "Done"))!
      h.emit(closeBtn.id, "click")
      expect(h.findByRole("dialog")).toHaveLength(0)
      expect(changes.at(-1)).toEqual({
        open: false,
        reason: "close-button",
        returnValue: "manual",
      })
    } finally {
      h.unmount()
    }

    const h2 = createMockGlassHarness()
    const reasons: Array<string | undefined> = []
    try {
      h2.render(
        <GlassDialog
          defaultOpen
          onOpenChange={(_open, details) => reasons.push(details?.reason)}
        >
          <GlassDialogPortal>
            <GlassDialogBackdrop testId="backdrop2" />
            <GlassDialogPopup>
              <GlassDialogTitle>Open Modal</GlassDialogTitle>
            </GlassDialogPopup>
          </GlassDialogPortal>
        </GlassDialog>
      )
      const bd = h2.findAll((el) => el.props.testId === "backdrop2")[0]!
      h2.emit(bd.id, "mouseDown", { button: 0 })
      expect(reasons).toEqual(["outside-press"])
    } finally {
      h2.unmount()
    }
  })

  it("keeps GlassButtonGroup roving tabIndex and activates asChild DropdownMenu once on keys", () => {
    const h = createMockGlassHarness()
    const seen: string[] = []
    try {
      h.render(
        <GlassButtonGroup orientation="horizontal">
          <GlassButtonGroupItem onClick={() => seen.push("one")}>One</GlassButtonGroupItem>
          <GlassButtonGroupItem onClick={() => seen.push("two")}>Two</GlassButtonGroupItem>
          <GlassDropdownMenu>
            <GlassDropdownMenuTrigger asChild>
              <GlassButtonGroupItem>More</GlassButtonGroupItem>
            </GlassDropdownMenuTrigger>
            <GlassDropdownMenuContent>
              <GlassDropdownMenuItem onSelect={() => seen.push("pick")}>Pick</GlassDropdownMenuItem>
            </GlassDropdownMenuContent>
          </GlassDropdownMenu>
        </GlassButtonGroup>
      )
      const btns = () => h.findByRole("button")
      expect(btns()[0]!.props.tabIndex).toBe(0)
      h.emit(btns()[0]!.id, "keyDown", { key: "right" })
      // Arrow navigation updates roving active index so focused item retains tabIndex={0}.
      expect(btns()[1]!.props.tabIndex).toBe(0)

      // Enter & Space activate asChild DropdownMenu trigger once without double-toggle.
      h.emit(btns()[2]!.id, "keyDown", { key: "enter" })
      expect(h.findByRole("menu")).toHaveLength(1)
      h.emit(btns()[2]!.id, "keyDown", { key: "space" })
      h.emit(btns()[2]!.id, "keyUp", { key: "space" })
      expect(h.findByRole("menu")).toHaveLength(0)
      expect(seen).toEqual([])
    } finally {
      h.unmount()
    }
  })

  it("guards GlassActionButton concurrency and resetKey, keeps SlideToConfirm drag across mouseLeave, stabilizes InputError, ignores isHeld, and exposes Search ARIA", async () => {
    const h = createMockGlassHarness()
    let resolveFirst!: () => void
    let actionCalls = 0
    let layoutCalls = 0
    let slideConfirmed = 0
    let accChanges = 0
    const errorShown: boolean[] = []

    function Probe({ resetKey, rerenderTick }: { resetKey: number; rerenderTick: number }) {
      return (
        <div>
          <GlassActionButton
            resetKey={resetKey}
            onLayout={() => {
              layoutCalls++
            }}
            onAction={() => {
              actionCalls++
              return new Promise<void>((resolve) => {
                resolveFirst = resolve
              })
            }}
          >
            Run
          </GlassActionButton>
          <GlassSlideToConfirm onConfirm={() => { slideConfirmed++ }}>
            Slide ({rerenderTick})
          </GlassSlideToConfirm>
          <GlassAccordion onValueChange={() => { accChanges++ }}>
            <GlassAccordionList>
              <GlassAccordionItem value="a">
                <GlassAccordionTrigger>Section</GlassAccordionTrigger>
                <GlassAccordionContent>Body</GlassAccordionContent>
              </GlassAccordionItem>
            </GlassAccordionList>
          </GlassAccordion>
          {/* match stays true and onShownChange is a new function every render,
              so only the component itself can keep the error hidden. */}
          <GlassInputError
            match
            hideAfter={35}
            onShownChange={(shown) => {
              errorShown.push(shown)
            }}
          >
            Too short
          </GlassInputError>
          <GlassSearch
            layers={[{ value: "all", label: "All", items: [{ value: "x", label: "Alpha" }] }]}
          />
        </div>
      )
    }

    try {
      h.render(<Probe resetKey={1} rerenderTick={0} />)
      const actionBtn = h.findAll((el) => el.type === "glass" && el.props.role === "button")[0]!
      // One layout pass reports once, even though the wrapper row lays out too.
      const layout = { x: 0, y: 0, width: 120, height: 40 }
      h.emit(actionBtn.id, "layout", layout)
      h.emit(actionBtn.parentId!, "layout", layout)
      expect(layoutCalls).toBe(1)

      // Two clicks in one React batch: the second must not see a stale "idle".
      flushSync(() => {
        handleGpuixEvent({ elementId: actionBtn.id, eventType: "click" }, h.renderer)
        handleGpuixEvent({ elementId: actionBtn.id, eventType: "click" }, h.renderer)
      })
      expect(actionCalls).toBe(1)

      // Changing resetKey cancels stale in-flight completion.
      h.render(<Probe resetKey={2} rerenderTick={1} />)
      resolveFirst()
      await flushAsync(20)
      expect(h.getAllText()).not.toContain("Done")

      // Held key does not trigger SlideToConfirm or Accordion.
      const sliderTrack = h.findAll((el) => el.events.has("mouseDown") && el.events.has("mouseMove"))[0]!
      h.emit(sliderTrack.id, "keyDown", { key: "enter", isHeld: true })
      const accTrigger = h.findByRole("button").find((el) => el.props["aria-expanded"] === false)!
      h.emit(accTrigger.id, "keyDown", { key: "enter", isHeld: true })
      expect(slideConfirmed).toBe(0)
      expect(accChanges).toBe(0)

      // SlideToConfirm ignores mouseLeave while dragging.
      h.emit(sliderTrack.id, "layout", { x: 0, y: 0, width: 220, height: 48 })
      h.emit(sliderTrack.id, "mouseDown", { button: 0, x: 10 })
      h.emit(sliderTrack.id, "mouseLeave")
      h.emit(sliderTrack.id, "mouseMove", { x: 215, button: 0 })
      h.emit(sliderTrack.id, "mouseUp", { button: 0, x: 215 })
      expect(slideConfirmed).toBe(1)

      // GlassSearch exposes combobox/listbox ARIA and occluded results popup.
      const combobox = h.findByRole("combobox")[0]!
      expect(combobox).toBeDefined()
      h.emit(combobox.id, "focus")
      h.emit(combobox.id, "change", { value: "al" })
      expect(h.findByRole("listbox")).toHaveLength(1)
      expect(h.findByType("anchored")[0]!.props.occlude).toBe(true)

      // Wait for GlassInputError auto-hide and verify parent rerender does not re-show it.
      await flushAsync(60)
      h.render(<Probe resetKey={2} rerenderTick={2} />)
      expect(h.findAll((el) => el.children.some((c) => h.getElement(c)?.text === "Too short"))).toHaveLength(0)
      expect(errorShown).toEqual([true, false])
    } finally {
      h.unmount()
    }
  })

  it("renders GlassEffectContainer as native <glassgroup> wrapping sibling and nested glass", () => {
    const h = createMockGlassHarness()
    try {
      let clicked = 0
      h.render(
        <GlassEffectContainer
          style={{ display: "flex", flexDirection: "column", gap: 12, padding: 16 }}
          onClick={() => clicked++}
        >
          <GlassCard>
            <GlassCardTitle>Grouped Card</GlassCardTitle>
            <GlassButton>Inner</GlassButton>
          </GlassCard>
          <GlassLayer variant="clear" style={{ width: 80, height: 32 }} />
        </GlassEffectContainer>
      )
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
      const glasses = renderer.findByType("glass")
      const knob = glasses[0]
      const thumb = glasses[2]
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

  it("highlights only hovered option in GlassSelect, supports GlassSearch keys/fade, and closes GlassDialog with Cmd+.", async () => {
    const h = createMockGlassHarness()
    const queries: string[] = []
    const picked: string[] = []
    const dialogReasons: string[] = []
    try {
      h.render(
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
                <GlassDialogTitle>Shortcut Test</GlassDialogTitle>
              </GlassDialogPopup>
            </GlassDialogPortal>
          </GlassDialog>
        </div>
      )

      // Cmd+. cancels dismissible dialog as "escape".
      const dialogPopup = h.findByRole("dialog")[0]!
      h.emit(dialogPopup.id, "keyDown", { key: ".", modifiers: { cmd: true } })
      expect(dialogReasons).toEqual(["escape"])
      expect(h.findByRole("dialog")).toHaveLength(0)

      // GlassSelect single-highlight: hovering Gloss leaves Matte unselected highlight.
      const trigger = h.findByType("glass")[0]!
      if (trigger.events.has("mouseDown")) h.emit(trigger.id, "mouseDown", { button: 0 })
      if (trigger.events.has("click")) h.emit(trigger.id, "click")
      const opts = h.findAll((el) => el.events.has("mouseEnter") && el.events.has("click"))
      expect(opts).toHaveLength(2)
      h.emit(opts[1]!.id, "mouseEnter")
      const pillOpacities = h
        .findAll((el) => el.events.has("mouseEnter") && el.events.has("click"))
        .map((opt) => {
          const bgNode = opt.children.map((id) => h.getElement(id)).find((el) => el !== undefined)
          return (bgNode?.props.motion as { animate?: { opacity?: number } } | undefined)?.animate?.opacity
        })
      expect(pillOpacities).toEqual([0, 1])

      // GlassSearch ArrowRight completion, action clearing query + dropping listbox synchronously, and Backspace chip pop.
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

  it("supports GlassDateReel wheel scroll, GlassToast bottom offset & swipe dismiss, and GlassAccordion coupled tile radii", async () => {
    const h = createMockGlassHarness()
    const reelValues: string[] = []
    const dismissReasons: string[] = []
    const t = createToaster({ duration: 5000, maxVisible: 3 })
    try {
      h.render(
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
      )

      // DateReel wheel scroll updates the column value.
      const daySpin = h.findByRole("spinbutton")[1]!
      h.emit(daySpin.id, "scroll", { deltaY: -40 })
      await new Promise((r) => setTimeout(r, 700))
      expect(reelValues.length).toBeGreaterThanOrEqual(1)

      // Accordion tiles coupled corner radii & pills flex-start.
      const accGlass = h.findByType("glass").filter((el) => el.style.flexDirection === "column")
      expect(accGlass[0]!.style.borderTopLeftRadius).toBe(18)
      expect(accGlass[0]!.style.borderBottomLeftRadius).toBe(0)
      expect(accGlass[1]!.style.borderTopLeftRadius).toBe(0)
      expect(accGlass[1]!.style.borderBottomLeftRadius).toBe(18)
      const pillsList = h.findAll((el) => el.style.alignItems === "flex-start")
      expect(pillsList.length).toBeGreaterThanOrEqual(1)

      // Toast bottom morphFrom.offsetY > 0 and swipe dismiss calls dismiss(..., "swipe").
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
