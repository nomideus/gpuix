/**
 * Liquid Glass frame cost on the real example page.
 *
 * Each sample is the mean GPU frame of `examples/liquid-glass.tsx`, rendered
 * and read back by `renderFrames` without PNG encoding.
 * The control renders the same tree under
 * `GlassProvider reducedTransparency`, which paints every glass as an opaque
 * quad and skips the backdrop copy, mips and glass shader. Glass cost is the
 * difference.
 *
 * Also counts commits while the page is idle: a still page should not commit.
 *
 * Excluded from `bun run test` by the `*.perf.test.tsx` glob. Logs only.
 */

import React from 'react'
import { describe, expect, it } from 'vitest'
import { GlassProvider } from '@gpuix/react'
import { createTestRoot, hasNativeTestRenderer, type TestRoot } from '@gpuix/react/testing'
import { App } from './liquid-glass'

const describeNative = hasNativeTestRenderer ? describe : describe.skip

const WIDTH = 1040
const HEIGHT = 740
const WARMUP = 3
const SAMPLES = 15
const FRAMES_PER_SAMPLE = 10
const IDLE_MS = 1000

function percentile(sorted: number[], p: number): number {
  const index = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1)
  return sorted[Math.max(0, index)]!
}

function report(label: string, samples: number[]) {
  const sorted = [...samples].sort((a, b) => a - b)
  const p50 = percentile(sorted, 50)
  console.log(
    `[liquid-glass.perf] ${label} n=${samples.length} p50=${p50.toFixed(2)}ms ` +
      `p95=${percentile(sorted, 95).toFixed(2)}ms max=${sorted[sorted.length - 1]!.toFixed(2)}ms`
  )
  return p50
}

function mount(reducedTransparency: boolean): TestRoot {
  const root = createTestRoot({ width: WIDTH, height: HEIGHT })
  root.render(
    <GlassProvider reducedTransparency={reducedTransparency}>
      <App />
    </GlassProvider>
  )
  root.renderer.flush()
  return root
}

function frames(root: TestRoot): number[] {
  const samples: number[] = []
  for (let index = 0; index < WARMUP + SAMPLES; index += 1) {
    const ms = root.renderer.renderFrames(FRAMES_PER_SAMPLE)
    if (index >= WARMUP) samples.push(ms)
  }
  return samples
}

describeNative('liquid glass performance', () => {
  it('measures glass frame cost against the opaque control', () => {
    // The native test window is shared, so mount one tree at a time.
    const measure = (reducedTransparency: boolean, name: string) => {
      const root = mount(reducedTransparency)
      try {
        return report(`${name} frame`, frames(root))
      } finally {
        root.unmount()
      }
    }
    const withGlass = measure(false, 'glass')
    const control = measure(true, 'opaque')
    console.log(`[liquid-glass.perf] glass cost p50=${(withGlass - control).toFixed(2)}ms`)
    expect(withGlass).toBeGreaterThan(control)
  }, 60_000)

  it('counts commits while the page is idle', async () => {
    const root = mount(false)
    try {
      // Let mount-time effects and springs settle first.
      await new Promise((resolve) => setTimeout(resolve, 500))
      let commits = 0
      const apply = root.renderer.applyBatch
      Object.defineProperty(root.renderer, 'applyBatch', {
        value: (json: string) => {
          commits += 1
          return apply(json)
        },
      })
      await new Promise((resolve) => setTimeout(resolve, IDLE_MS))
      console.log(`[liquid-glass.perf] idle commits in ${IDLE_MS}ms: ${commits}`)
      expect(commits).toBe(0)
    } finally {
      root.unmount()
    }
  })
})
