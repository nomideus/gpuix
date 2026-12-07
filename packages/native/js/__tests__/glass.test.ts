import { describe, expect, it, vi } from "vitest"
import {
  QUICK,
  SWEEP,
  cancelGlassSweep,
  createAccordionController,
  createConfirm,
  createDialogController,
  createToaster,
  glassDurationMs,
  glassGroupDirection,
  glassTempo,
  nextGlassGroupIndex,
  onGlassTempo,
  rankGlassSearchItems,
  registerGlassSweepHost,
  resolveGlassTempo,
  setGlassTempo,
  sweepFrom,
  sweepPage,
  toggleGlassAccordionValue,
  GlassSlideDrag,
} from "../glass.js"

describe("@gpuix/native/glass shared primitives", () => {
  it("manages global motion tempo and durations", () => {
    setGlassTempo("default")
    expect(glassTempo()).toBe("default")
    expect(glassDurationMs(400, QUICK.swapMs)).toBe(400)

    const seen: string[] = []
    const unsub = onGlassTempo((t) => seen.push(t))
    setGlassTempo("quick")
    expect(glassTempo()).toBe("quick")
    expect(resolveGlassTempo()).toBe("quick")
    expect(resolveGlassTempo("default")).toBe("default")
    expect(glassDurationMs(400, QUICK.swapMs)).toBe(QUICK.swapMs)
    expect(seen).toEqual(["quick"])
    unsub()
    setGlassTempo("default")
  })

  it("navigates button group items with disabled skipping and loop", () => {
    expect(glassGroupDirection("ArrowRight", "horizontal")).toBe("next")
    expect(glassGroupDirection("ArrowDown", "horizontal")).toBeUndefined()
    expect(glassGroupDirection("ArrowDown", "vertical")).toBe("next")

    const items = [{ disabled: false }, { disabled: true }, { disabled: false }]
    expect(nextGlassGroupIndex(items, 0, "next")).toBe(2)
    expect(nextGlassGroupIndex(items, 2, "next", true)).toBe(0)
    expect(nextGlassGroupIndex(items, 2, "next", false)).toBe(-1)
    expect(nextGlassGroupIndex(items, 0, "prev", true)).toBe(2)
    expect(nextGlassGroupIndex(items, 1, "last")).toBe(2)
  })

  it("toggles accordion items cleanly for single, multiple, and non-collapsible modes", () => {
    expect(toggleGlassAccordionValue(["a"], "b", { multiple: false })).toEqual(["b"])
    expect(toggleGlassAccordionValue(["a"], "a", { collapsible: true })).toEqual([])
    expect(toggleGlassAccordionValue(["a"], "a", { collapsible: false })).toEqual(["a"])
    expect(toggleGlassAccordionValue(["a"], "b", { multiple: true })).toEqual(["a", "b"])

    const ctrl = createAccordionController(["a"])
    ctrl.open("b", { multiple: true })
    expect(ctrl.getValue()).toEqual(["a", "b"])
    ctrl.close("a")
    expect(ctrl.getValue()).toEqual(["b"])
    ctrl.closeAll()
    expect(ctrl.getValue()).toEqual([])
  })

  it("tracks slide-to-confirm drag progress and threshold", () => {
    const drag = new GlassSlideDrag()
    drag.start(10, 0)
    expect(drag.move(110, 200)).toBeCloseTo(0.5)
    expect(drag.end(0.9)).toEqual({ progress: 0.5, confirmed: false })

    drag.start(0, 0)
    expect(drag.move(190, 200)).toBeCloseTo(0.95)
    expect(drag.end(0.9)).toEqual({ progress: 0.95, confirmed: true })
  })

  it("ranks search items by relevance and enforces limit", () => {
    const items = [
      { value: "1", label: "Silk Satin", description: "Glossy weave" },
      { value: "2", label: "Cotton", description: "Natural fiber" },
      { value: "3", label: "Combed Cotton Twill", keywords: ["denim"] },
    ]
    const ranked = rankGlassSearchItems(items, "cotton", 2)
    expect(ranked.map((r) => r.value)).toEqual(["2", "3"])
    expect(rankGlassSearchItems(items, "denim").map((r) => r.value)).toEqual(["3"])
    expect(rankGlassSearchItems(items, "", 2)).toHaveLength(2)
  })

  it("supports DialogController and createConfirm resolution", async () => {
    const ctrl = createDialogController()
    expect(ctrl.isOpen()).toBe(false)
    ctrl.open()
    expect(ctrl.isOpen()).toBe(true)
    ctrl.close("saved")
    expect(ctrl.isOpen()).toBe(false)
    expect(ctrl.getReturnValue()).toBe("saved")

    const { controller, confirm } = createConfirm()
    const pending = confirm()
    expect(controller.isOpen()).toBe(true)
    controller.close("confirm")
    await expect(pending).resolves.toBe(true)
  })

  it("handles toast lifecycle, promise states, and onDismiss cancellation", async () => {
    const t = createToaster({ duration: 5000, maxVisible: 2 })
    let blockDismiss = true
    const id = t.info("Uploading", {
      onDismiss: (details) => {
        if (blockDismiss) details.cancel()
      },
    })
    t.dismiss(id, "user")
    expect(t.getToasts()).toHaveLength(1)
    blockDismiss = false
    t.dismiss(id, "user")
    expect(t.getToasts()).toHaveLength(0)

    const resolved = await t.promise(Promise.resolve("ok"), {
      loading: "Running",
      success: (val) => `Finished: ${val}`,
      error: "Failed",
    })
    expect(resolved).toBe("ok")
    expect(t.getToasts()[0]?.type).toBe("success")
    expect(t.getToasts()[0]?.title).toBe("Finished: ok")
    t.clear()
  })

  it("respects reducedMotion and sweep host registration in sweepPage", async () => {
    const change = vi.fn()
    // Without a mounted GlassSweepHost, sweepPage returns false without calling change.
    expect(sweepPage({ work: Promise.resolve(), change })).toBe(false)
    expect(change).not.toHaveBeenCalled()

    const unregister = registerGlassSweepHost()
    try {
      expect(sweepPage({ reducedMotion: true, work: Promise.resolve(), change })).toBe(false)
      expect(change).not.toHaveBeenCalled()

      const coords = sweepFrom({ x: 100, y: 200, width: 80, height: 40 }, "center")
      expect(coords.at).toEqual({ x: 140, y: 220 })

      const started = sweepPage({
        work: Promise.resolve(),
        change,
        tune: { ...SWEEP, gather: 5, duration: 130 },
      })
      expect(started).toBe(true)
      // Second overlapping sweep returns false.
      expect(sweepPage({ work: Promise.resolve(), change })).toBe(false)
      await new Promise((r) => setTimeout(r, 200))
      expect(change).toHaveBeenCalledTimes(1)
    } finally {
      cancelGlassSweep()
      unregister()
    }
  })
})
