import { describe, expect, it, vi } from "vitest"
import {
  GLASS_OPTICS_PRESETS,
  GLASS_RADII,
  GLASS_SURFACES,
  GLASS_TABS_TIMING,
  GATHER,
  DATE_REEL,
  QUICK,
  SWEEP,
  cancelGlassGather,
  cancelGlassSweep,
  claimGlassKeyActivation,
  composeDateReelValue,
  computeTabDragLens,
  createAccordionController,
  createConfirm,
  createDateReelController,
  createDialogController,
  createGlassMenuNavigation,
  createToaster,
  daysInMonth,
  gatherPage,
  getGlassGatherState,
  glassDurationMs,
  glassGroupDirection,
  glassTempo,
  leanPage,
  nextGlassGroupIndex,
  onGlassTempo,
  parseDateReelValue,
  projectDateReelRows,
  rankGlassSearchItems,
  registerGlassGatherHost,
  registerGlassSweepHost,
  releaseGlassGather,
  resolveGlassLayerProps,
  resolveGlassTempo,
  rubberBandReel,
  setGlassTempo,
  subscribeGlassGather,
  sweepFrom,
  sweepPage,
  toggleGlassAccordionValue,
  GlassSlideDrag,
  GlassSwitchDrag,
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

  it("tracks slide-to-confirm drag progress, threshold, flick confirm, and rubber-band overshoot", () => {
    const drag = new GlassSlideDrag()
    drag.start(10, 0, 100)
    expect(drag.move(110, 200, 500)).toBeCloseTo(0.5)
    expect(drag.end(0.9, 510)).toEqual({ progress: 0.5, confirmed: false })

    drag.start(0, 0, 200)
    expect(drag.move(190, 200, 260)).toBeCloseTo(0.95)
    expect(drag.end(0.9, 265)).toEqual({ progress: 0.95, confirmed: true })

    // Flick past midpoint (>= 0.5 progress with speed >= 0.6 px/ms)
    drag.start(0, 0, 300)
    drag.move(120, 200, 320)
    expect(drag.end(0.9, 325)).toEqual({ progress: 0.6, confirmed: true })

    // Edge rubber-band overshoot
    drag.start(0, 0, 400)
    drag.move(-40, 200, 420)
    expect(drag.getOvershoot()).toBeLessThan(0)
    drag.cancel()
  })

  it("supports GlassSwitchDrag flick velocity commit and edge rubber-band", () => {
    const drag = new GlassSwitchDrag()
    drag.start(10, 2, 100)
    expect(drag.move(18, 2, 24, 260)).toBe(10)
    // Slow move stops before midpoint -> stays at 10
    expect(drag.end({ min: 2, max: 24 }, 270)).toBe(10)
    expect(drag.takeClick()).toBe(false)

    // Fast flick right (speed = 10 / 25 = 0.4 px/ms >= 0.11) commits to max (24)
    drag.start(10, 2, 200)
    drag.move(20, 2, 24, 225)
    expect(drag.end({ min: 2, max: 24 }, 230)).toBe(24)

    // Rubber-band past left wall
    drag.start(10, 2, 300)
    drag.move(-10, 2, 24, 320)
    expect(drag.getOvershoot()).toBeLessThan(0)
    drag.cancel()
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

  it("treats JSX-like elements as toast titles instead of options and preserves update/promise duration", async () => {
    const t = createToaster<unknown>({ duration: 5000, maxVisible: 4 })
    const jsxTitle = {
      $$typeof: Symbol.for("react.element"),
      type: "b",
      props: { children: "Saved" },
    }
    const id1 = t(jsxTitle)
    const id2 = t.success(jsxTitle)
    const plainId = t({ title: "Hi", type: "warning", duration: 2222 })

    const toasts = t.getToasts()
    const rec1 = toasts.find((r) => r.id === id1)!
    const rec2 = toasts.find((r) => r.id === id2)!
    const recPlain = toasts.find((r) => r.id === plainId)!
    expect(rec1.title).toBe(jsxTitle)
    expect(rec1.type).toBe("default")
    expect(rec2.title).toBe(jsxTitle)
    expect(rec2.type).toBe("success")
    expect(recPlain.title).toBe("Hi")
    expect(recPlain.type).toBe("warning")
    expect(recPlain.duration).toBe(2222)

    const loadingId = t.loading("Uploading")
    expect(t.getToasts().find((r) => r.id === loadingId)!.duration).toBe(Number.POSITIVE_INFINITY)
    t.update(loadingId, { type: "success", title: "Done" })
    const updated = t.getToasts().find((r) => r.id === loadingId)!
    expect(updated.title).toBe("Done")
    expect(updated.type).toBe("success")
    expect(updated.duration).toBe(5000)
    t.update(loadingId, { title: "Renamed" })
    expect(t.getToasts().find((r) => r.id === loadingId)!.title).toBe("Renamed")

    await t.promise(Promise.resolve("ok"), {
      loading: "Saving",
      success: () => ({ title: "Saved item", duration: 1234 }),
      error: "Failed",
    })
    expect(t.getToasts()[0]!.duration).toBe(1234)
    expect(t.getToasts()[0]!.title).toBe("Saved item")

    await expect(
      t.promise(Promise.reject(new Error("boom")), {
        loading: "Deleting",
        success: "Deleted",
        error: () => ({ title: "Delete error", duration: 2345 }),
      })
    ).rejects.toThrow("boom")
    expect(t.getToasts()[0]!.duration).toBe(2345)
    expect(t.getToasts()[0]!.title).toBe("Delete error")
    t.clear()
  })

  it("keeps a finite duration across toaster.update and resets only a loading Infinity", () => {
    const t = createToaster<unknown>({ duration: 5000 })
    const id = t({ title: "Uploading", duration: 10_000 })
    t.update(id, { title: "Still uploading" })
    expect(t.getToasts().find((r) => r.id === id)!.duration).toBe(10_000)
    const loadingId = t.loading("Saving")
    t.update(loadingId, { type: "success", title: "Saved" })
    expect(t.getToasts().find((r) => r.id === loadingId)!.duration).toBe(5000)
    t.clear()
  })

  it("counts timer pauses, so one toaster resuming does not release another's pause", () => {
    vi.useFakeTimers()
    try {
      const t = createToaster<unknown>({ duration: 100 })
      t("Hello")
      t.pauseTimers()
      t.pauseTimers()
      t.resumeTimers()
      vi.advanceTimersByTime(500)
      expect(t.getToasts()).toHaveLength(1)
      t.resumeTimers()
      vi.advanceTimersByTime(500)
      expect(t.getToasts()).toHaveLength(0)
      // An unmatched resume does not go negative and pause the next pause early.
      t.resumeTimers()
      t("Again")
      vi.advanceTimersByTime(500)
      expect(t.getToasts()).toHaveLength(0)
    } finally {
      vi.useRealTimers()
    }
  })

  it("keeps a menu entry registered until its last registration disposes", () => {
    const nav = createGlassMenuNavigation()
    const entry = { id: 7, isDisabled: () => false, trigger: () => {} }
    const disposeOld = nav.register(entry)
    const disposeNew = nav.register({ ...entry })
    // React StrictMode and Solid re-runs dispose the older registration last.
    disposeOld()
    disposeOld()
    expect(nav.entries().map((e) => e.id)).toEqual([7])
    disposeNew()
    expect(nav.entries()).toEqual([])
  })

  it("reports a failing sweep change() instead of throwing from the sweep", async () => {
    const errors = vi.spyOn(console, "error").mockImplementation(() => {})
    try {
      const syncError = new Error("sync change")
      const asyncError = new Error("async change")
      expect(
        sweepPage({ work: Promise.resolve(), change: () => { throw syncError } })
      ).toBe(false)
      expect(
        sweepPage({ work: Promise.resolve(), change: () => Promise.reject(asyncError) })
      ).toBe(false)
      await new Promise((r) => setTimeout(r, 10))
      expect(errors.mock.calls.map((call) => call[1])).toEqual([syncError, asyncError])
    } finally {
      errors.mockRestore()
    }
  })

  it("shares menu navigation ordering, disabled skipping, submenus, and key activation claims", () => {
    const nav = createGlassMenuNavigation()
    const fired: string[] = []
    const unregA = nav.register({
      id: 1,
      isDisabled: () => false,
      trigger: () => fired.push("a"),
      openSub: () => fired.push("open-a"),
      closeSub: () => fired.push("close-a"),
    })
    const unregB = nav.register({
      id: 2,
      isDisabled: () => true,
      trigger: () => fired.push("b"),
    })
    const unregC = nav.register({
      id: 3,
      isDisabled: () => false,
      trigger: () => fired.push("c"),
      closeSub: () => fired.push("close-c"),
    })
    // Re-registering existing id updates callbacks without moving it to the end.
    nav.register({
      id: 1,
      isDisabled: () => false,
      trigger: () => fired.push("a2"),
      openSub: () => fired.push("open-a2"),
      closeSub: () => fired.push("close-a2"),
    })

    expect(nav.entries().map((e) => e.id)).toEqual([1, 2, 3])
    expect(nav.firstEnabled()).toBe(1)
    expect(nav.lastEnabled()).toBe(3)
    expect(nav.move(1, 1)).toBe(3)
    expect(nav.move(3, 1)).toBe(1)
    expect(nav.move(1, -1)).toBe(3)
    expect(nav.activate(1)).toBe(true)
    expect(nav.activate(2)).toBe(false)
    expect(nav.openSubmenu(1)).toBe(true)
    expect(nav.openSubmenu(3)).toBe(false)
    nav.closeOtherSubmenus(3)
    expect(fired).toEqual(["a2", "open-a2", "close-a2"])

    unregA()
    unregB()
    unregC()

    const keyEv = { key: "enter" }
    expect(claimGlassKeyActivation(keyEv)).toBe(true)
    expect(claimGlassKeyActivation(keyEv)).toBe(false)
    expect(claimGlassKeyActivation(null)).toBe(true)
  })

  it("guarantees sweepPage runs change on success even without host, under reducedMotion, on overlap, or cancelGlassSweep", async () => {
    const noHostChange = vi.fn()
    // Without a mounted GlassSweepHost, sweepPage returns false yet still executes change once work resolves.
    expect(sweepPage({ work: Promise.resolve(), change: noHostChange })).toBe(false)
    await Promise.resolve()
    await Promise.resolve()
    expect(noHostChange).toHaveBeenCalledTimes(1)

    const failedNoHostChange = vi.fn()
    expect(
      sweepPage({ work: Promise.reject(new Error("fail")), change: failedNoHostChange })
    ).toBe(false)
    await new Promise((r) => setTimeout(r, 15))
    expect(failedNoHostChange).not.toHaveBeenCalled()

    const unregister = registerGlassSweepHost()
    try {
      const reducedChange = vi.fn()
      expect(
        sweepPage({ reducedMotion: true, work: Promise.resolve(), change: reducedChange })
      ).toBe(false)
      await Promise.resolve()
      await Promise.resolve()
      expect(reducedChange).toHaveBeenCalledTimes(1)

      const coords = sweepFrom({ x: 100, y: 200, width: 80, height: 40 }, "center")
      expect(coords.at).toEqual({ x: 140, y: 220 })

      const primaryChange = vi.fn()
      const overlapChange = vi.fn()
      const started = sweepPage({
        work: Promise.resolve(),
        change: primaryChange,
        tune: { ...SWEEP, gather: 5, duration: 130 },
      })
      expect(started).toBe(true)
      // Second overlapping sweep returns false yet guarantees its change runs.
      expect(sweepPage({ work: Promise.resolve(), change: overlapChange })).toBe(false)
      await new Promise((r) => setTimeout(r, 200))
      expect(primaryChange).toHaveBeenCalledTimes(1)
      expect(overlapChange).toHaveBeenCalledTimes(1)

      // Cancelling an active gather still executes change once work resolves.
      const cancelledChange = vi.fn()
      expect(
        sweepPage({
          work: Promise.resolve(),
          change: cancelledChange,
          tune: { ...SWEEP, gather: 80, duration: 130 },
        })
      ).toBe(true)
      cancelGlassSweep()
      await Promise.resolve()
      await Promise.resolve()
      expect(cancelledChange).toHaveBeenCalledTimes(1)

      // Work rejection skips change even if host fails work.
      const hostRejectChange = vi.fn()
      expect(
        sweepPage({
          work: Promise.reject(new Error("abort")),
          change: hostRejectChange,
          tune: { ...SWEEP, gather: 5, duration: 130 },
        })
      ).toBe(true)
      await new Promise((r) => setTimeout(r, 20))
      expect(hostRejectChange).not.toHaveBeenCalled()
    } finally {
      cancelGlassSweep()
      unregister()
    }
  })

  it("coordinates GlassGatherHost state for ripple, lean, and release", async () => {
    cancelGlassGather()
    const states: string[] = []
    const unsub = subscribeGlassGather((s) => states.push(s.phase))
    expect(gatherPage({ at: { x: 100, y: 80 } })).toBe(false)

    const unregister = registerGlassGatherHost()
    try {
      expect(gatherPage({ at: { x: 860, y: 40 }, durationMs: 180, holdMs: 40 })).toBe(true)
      expect(getGlassGatherState().phase).toBe("ripple")
      expect(getGlassGatherState().at).toEqual({ x: 860, y: 40 })
      expect(getGlassGatherState().band).toBe(GATHER.band)

      await new Promise((r) => setTimeout(r, 250))
      expect(getGlassGatherState().phase).toBe("idle")

      expect(leanPage({ at: { x: 500, y: 350 }, strength: 0.75 })).toBe(true)
      expect(getGlassGatherState().phase).toBe("lean")
      expect(getGlassGatherState().strength).toBe(0.75)
      releaseGlassGather()
      expect(getGlassGatherState().phase).toBe("releasing")
      await new Promise((r) => setTimeout(r, 250))
      expect(getGlassGatherState().phase).toBe("idle")
      expect(states).toContain("ripple")
      expect(states).toContain("lean")
      expect(states).toContain("releasing")
    } finally {
      unsub()
      cancelGlassGather()
      unregister()
    }
  })

  it("computes DateReel cylinder projection, leap-year clamping, drag flick, and keyboard steps", () => {
    expect(daysInMonth(2024, 2)).toBe(29)
    expect(daysInMonth(2025, 2)).toBe(28)

    const parsed = parseDateReelValue("2025-02-31T14:45", "datetime")
    expect(parsed.day).toBe(28)
    expect(composeDateReelValue(parsed, "datetime")).toBe("2025-02-28T14:45")
    expect(composeDateReelValue(parsed, "date")).toBe("2025-02-28")
    expect(composeDateReelValue(parsed, "time")).toBe("14:45")

    expect(rubberBandReel(0)).toBe(0)
    expect(rubberBandReel(10)).toBeLessThan(DATE_REEL.stretch.limit * 2)

    const committed: string[] = []
    const ctl = createDateReelController({
      mode: "datetime",
      value: "2026-08-18T14:30",
      locale: "en-US",
      hourCycle: 24,
      onCommit: (iso) => committed.push(iso),
    })
    try {
      const snaps = ctl.getSnapshots()
      expect(snaps.map((s) => s.type)).toEqual(["month", "day", "year", "hour", "minute"])
      const monthRows = snaps[0]!.rows
      const centerRow = monthRows.find((r) => r.text === "Aug")!
      expect(centerRow.opacity).toBeCloseTo(1, 2)
      expect(monthRows[0]!.offsetY).toBeLessThan(centerRow.offsetY)

      // Drag day column upward slowly & settle within ~1.4s
      ctl.startDrag("day", 100, 0)
      ctl.moveDrag("day", 100 - DATE_REEL.drag * 2, 200)
      ctl.endDrag("day", 100 - DATE_REEL.drag * 2, 100, 290)
      for (let i = 0; i < 120; i++) {
        if (!ctl.stepFrame(0.016)) break
      }
      expect(committed.length).toBeGreaterThanOrEqual(1)
      expect(committed.at(-1)).not.toBe("2026-08-18T14:30")

      // High-velocity flick glides smoothly across entries then settles cleanly
      const beforeFlick = committed.length
      ctl.startDrag("day", 100, 1000)
      ctl.moveDrag("day", 100 - DATE_REEL.drag * 1.5, 1016)
      ctl.endDrag("day", 100 - DATE_REEL.drag * 1.5, 100, 1032)
      for (let i = 0; i < 240; i++) {
        if (!ctl.stepFrame(0.016)) break
      }
      expect(committed.length).toBeGreaterThan(beforeFlick)

      // Non-cyclic year column respects boundaries
      ctl.setEdge("year", "first")
      for (let i = 0; i < 90; i++) {
        if (!ctl.stepFrame(0.016)) break
      }
      expect(ctl.getParts().year).toBe(new Date().getFullYear() - 25)
    } finally {
      ctl.dispose()
    }
  })

  it("computes computeTabDragLens with edge rubber-band and preserves orb/wave sweep styles", async () => {
    const tabs = [
      { value: "one", left: 4, top: 4, width: 80, height: 34 },
      { value: "two", left: 88, top: 4, width: 90, height: 34 },
      { value: "off", disabled: true, left: 182, top: 4, width: 70, height: 34 },
    ]
    // Drag onto second tab
    const mid = computeTabDragLens(130, tabs, "one")
    expect(mid).not.toBeNull()
    expect(mid!.targetValue).toBe("two")
    expect(mid!.width).toBe(90)

    // Drag past left edge clamps strictly to first tab when overscroll=0, or rubber-bands when overscroll > 0
    const clampedLeft = computeTabDragLens(-80, tabs, "one")
    expect(clampedLeft!.targetValue).toBe("one")
    expect(clampedLeft!.left).toBe(4)

    const pastLeft = computeTabDragLens(-80, tabs, "one", 10)
    expect(pastLeft!.targetValue).toBe("one")
    expect(pastLeft!.left).toBeLessThan(4)
    expect(pastLeft!.left).toBeGreaterThan(-20)
    expect(GLASS_TABS_TIMING.holdMs).toBe(100)

    // Drag past right enabled tab skips disabled third tab
    const pastRight = computeTabDragLens(240, tabs, "one")
    expect(pastRight!.targetValue).toBe("two")

    expect(SWEEP.style).toBe("orb")
    const seenStyles: Array<string | undefined> = []
    const unregister = registerGlassSweepHost()
    const { subscribeGlassSweep } = await import("../glass.js")
    const unsub = subscribeGlassSweep((s) => seenStyles.push(s.style))
    try {
      await sweepPage({ from: "center", work: Promise.resolve() })
      cancelGlassSweep()
      await sweepPage({ style: "wave", from: "top", work: Promise.resolve() })
      expect(seenStyles).toContain("orb")
      expect(seenStyles).toContain("wave")
    } finally {
      unsub()
      cancelGlassSweep()
      unregister()
    }
  })

  it("keeps switch knob, slider thumb, and checkbox visible at rest (no leaked restOpacity from lens preset)", () => {
    const surface = GLASS_SURFACES.light
    const knob = resolveGlassLayerProps({
      variant: "lens",
      defaults: GLASS_OPTICS_PRESETS.knob,
      explicit: {},
      surface,
    })
    expect(knob.props.restOpacity).toBeUndefined()
    expect(knob.props.restFrost).toBe(0.92)

    const thumb = resolveGlassLayerProps({
      variant: "lens",
      defaults: GLASS_OPTICS_PRESETS.thumb,
      explicit: {},
      surface,
    })
    expect(thumb.props.restOpacity).toBeUndefined()
    expect(thumb.props.restFrost).toBe(0.92)

    const checkbox = resolveGlassLayerProps({
      variant: "lens",
      defaults: GLASS_OPTICS_PRESETS.checkbox,
      explicit: {},
      surface,
    })
    expect(checkbox.props.restOpacity).toBeUndefined()
    expect(checkbox.props.travelScale).toBeUndefined()
  })
})
