import { describe, expect, it, vi } from "vitest"
import {
  QUICK,
  SWEEP,
  cancelGlassSweep,
  claimGlassKeyActivation,
  createAccordionController,
  createConfirm,
  createDialogController,
  createGlassMenuNavigation,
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
})
