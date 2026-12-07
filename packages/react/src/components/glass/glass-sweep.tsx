import { useEffect, useState } from "react"
import type { ReactElement } from "react"
import {
  SWEEP,
  cancelGlassSweep,
  getGlassSweepState,
  pullPage,
  registerGlassSweepHost,
  subscribeGlassSweep,
  sweepFrom,
  sweepPage,
  warmSweep,
} from "@gpuix/native/glass"
import type {
  GlassSweepControlBounds,
  GlassSweepFrom,
  GlassSweepOptions,
  GlassSweepState,
} from "@gpuix/native/glass"
import { useWindowSize } from "../../hooks/use-window-size.js"
import { GLASS_OPTICS_PRESETS, GLASS_RADII, useGlassTheme } from "./tokens.js"
import { GlassLayer } from "./glass-layer.js"

export {
  SWEEP,
  cancelGlassSweep,
  pullPage,
  sweepFrom,
  sweepPage,
  warmSweep,
}
export type {
  GlassSweepControlBounds,
  GlassSweepFrom,
  GlassSweepOptions,
  GlassSweepState,
}

export function GlassSweepHost(): ReactElement | null {
  const { reducedMotion } = useGlassTheme()
  const windowSize = useWindowSize()
  const [state, setState] = useState<GlassSweepState>(() => getGlassSweepState())

  useEffect(() => {
    const unregister = registerGlassSweepHost()
    const unsubscribe = subscribeGlassSweep(setState)
    return () => {
      unsubscribe()
      unregister()
    }
  }, [])

  useEffect(() => {
    if (reducedMotion && state.phase !== "idle") {
      cancelGlassSweep()
    }
  }, [reducedMotion, state.phase])

  if (reducedMotion) return null
  if (state.phase === "idle" && state.pullProgress <= 0) return null

  const vw = Math.max(320, windowSize.width || 1000)
  const vh = Math.max(240, windowSize.height || 720)
  const bandW = state.bandWidth
  const p = state.phase === "sweep" ? state.progress : state.pullProgress * 0.14
  const primary = state.colors[1] ?? "#0a6cff"
  const highlight = state.colors[2] ?? "#5aa9ff"
  const alpha = state.phase === "gather" ? 0.22 : Math.max(0.08, Math.sin(Math.min(1, p) * Math.PI) * 0.42)

  let left = 0
  let top = 0
  let width = vw
  let height = bandW
  let borderRadius = 32

  if (state.from === "center") {
    const maxDim = Math.hypot(vw, vh)
    const size = Math.max(72, p * maxDim)
    const cx = state.at?.x ?? vw * 0.5
    const cy = state.at?.y ?? vh * 0.5
    left = cx - size * 0.5
    top = cy - size * 0.5
    width = size
    height = size
    borderRadius = GLASS_RADII.pill
  } else if (state.from === "bottom") {
    top = vh - bandW * 0.4 - p * (vh + bandW)
    width = vw
    height = bandW
  } else if (state.from === "left") {
    left = -bandW * 0.6 + p * (vw + bandW)
    top = 0
    width = bandW
    height = vh
  } else if (state.from === "right") {
    left = vw - bandW * 0.4 - p * (vw + bandW)
    top = 0
    width = bandW
    height = vh
  } else {
    top = -bandW * 0.6 + p * (vh + bandW)
    width = vw
    height = bandW
  }

  return (
    <anchored
      fill="window"
      deferred
      priority={6}
      occlude={false}
      style={{
        pointerEvents: "none",
        backgroundColor: "transparent",
      }}
    >
      <div
        style={{
          position: "relative",
          width: "100%",
          height: "100%",
          pointerEvents: "none",
        }}
      >
        <GlassLayer
          defaults={GLASS_OPTICS_PRESETS.sweep}
          variant="clear"
          material="clear"
          bendMode="radial"
          refract={state.refract}
          blur={state.blur}
          tintColor={primary}
          tintAlpha={alpha}
          borderColor={highlight}
          shadowFlush
          style={{
            position: "absolute",
            left,
            top,
            width,
            height,
            borderRadius,
            pointerEvents: "none",
          }}
        />
      </div>
    </anchored>
  )
}
