import { useEffect, useState } from "react"
import type { ReactElement } from "react"
import {
  SWEEP,
  cancelGlassSweep,
  getGlassSweepState,
  registerGlassSweepHost,
  setGlassSweepPull,
  subscribeGlassSweep,
  sweepFrom,
  sweepPage,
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
  setGlassSweepPull,
  sweepFrom,
  sweepPage,
}
export type {
  GlassSweepControlBounds,
  GlassSweepFrom,
  GlassSweepOptions,
  GlassSweepState,
  GlassSweepStyle,
} from "@gpuix/native/glass"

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
  const primary = state.colors[1] ?? "#0a6cff"
  const highlight = state.colors[2] ?? "#5aa9ff"

  if (state.phase === "sweep") {
    if (state.style === "wave") {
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
              bendMode="wave"
              refract={state.refract}
              dispersion={0.44}
              blur={0}
              blurMix={0}
              frost={0}
              tintColor={primary}
              tintAlpha={0.1}
              borderColor={highlight}
              shadowFlush
              sweep={{
                style: "wave",
                from: state.from,
                durationMs: state.duration,
                atX: state.at?.x,
                atY: state.at?.y,
                bandWidth: Math.min(state.bandWidth, 220),
                colors: state.colors,
              }}
              style={{
                position: "absolute",
                left: 0,
                top: 0,
                width: "100%",
                height: "100%",
                pointerEvents: "none",
              }}
            />
          </div>
        </anchored>
      )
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
            bendMode="bezel"
            bezelDepth={56}
            bezelZoom={1}
            refract={36}
            dispersion={0.42}
            blur={0}
            blurMix={0}
            frost={0}
            rim={1.5}
            tintColor={primary}
            tintAlpha={0.1}
            borderColor={highlight}
            shadowFlush
            sweep={{
              style: "orb",
              from: state.from,
              durationMs: state.duration,
              atX: state.at?.x,
              atY: state.at?.y,
              bandWidth: Math.min(state.bandWidth, 160),
            }}
            style={{
              position: "absolute",
              left: 0,
              top: 0,
              width: "100%",
              height: "100%",
              pointerEvents: "none",
            }}
          />
        </div>
      </anchored>
    )
  }

  if (state.style === "wave") {
    const leanStrength = state.phase === "gather" ? 0.85 : Math.max(0.05, state.pullProgress)
    let originX = state.at?.x ?? vw * 0.5
    let originY = state.at?.y ?? vh * 0.5
    if (!state.at) {
      if (state.from === "top") {
        originX = vw * 0.5
        originY = 0
      } else if (state.from === "bottom") {
        originX = vw * 0.5
        originY = vh
      } else if (state.from === "left") {
        originX = 0
        originY = vh * 0.5
      } else if (state.from === "right") {
        originX = vw
        originY = vh * 0.5
      }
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
            variant="clear"
            material="clear"
            bendMode="gather"
            tintColor={primary}
            tintAlpha={0}
            shadowFlush
            gather={{
              kind: "lean",
              atX: originX,
              atY: originY,
              strength: leanStrength,
            }}
            style={{
              position: "absolute",
              left: 0,
              top: 0,
              width: "100%",
              height: "100%",
              pointerEvents: "none",
            }}
          />
        </div>
      </anchored>
    )
  }

  // Sleek orb gather phase (matches original demo)
  const pull = state.pullProgress
  const alpha = state.phase === "gather" ? 0.26 : Math.max(0.1, pull * 0.24)
  let left = 0
  let top = 0
  let width = vw
  let height = 72
  let borderRadius = 36

  if (state.from === "center") {
    const size = 84 + pull * 36
    const cx = state.at?.x ?? vw * 0.5
    const cy = state.at?.y ?? vh * 0.5
    left = cx - size * 0.5
    top = cy - size * 0.5
    width = size
    height = size
    borderRadius = GLASS_RADII.pill
  } else if (state.from === "bottom") {
    top = vh - 64
  } else if (state.from === "left") {
    left = -16
    width = 72
    height = vh
  } else if (state.from === "right") {
    left = vw - 56
    width = 72
    height = vh
  } else {
    top = -16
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
          refract={Math.min(state.refract, 28)}
          blur={Math.min(state.blur, 6)}
          tintColor={primary}
          tintAlpha={alpha}
          borderColor={highlight}
          shadowFlush
          morphFrom={{
            mode: "morph",
            scaleX: 0.45,
            scaleY: 0.45,
            anchor: "center",
          }}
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
