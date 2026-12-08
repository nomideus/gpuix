import { useEffect, useState } from "react"
import type { ReactElement } from "react"
import {
  GATHER,
  cancelGlassGather,
  gatherPage,
  getGlassGatherState,
  leanPage,
  registerGlassGatherHost,
  releaseGlassGather,
  subscribeGlassGather,
} from "@gpuix/native/glass"
import type {
  GlassGatherOptions,
  GlassGatherState,
  GlassLeanOptions,
} from "@gpuix/native/glass"
import { GlassLayer } from "./glass-layer.js"
import { useGlassTheme } from "./tokens.js"

export {
  GATHER,
  cancelGlassGather,
  gatherPage,
  leanPage,
  releaseGlassGather,
}
export type {
  GlassGatherOptions,
  GlassGatherState,
  GlassLeanOptions,
}

let gatherRenderSeq = 0
const mountedGatherHostIds: number[] = []

export function GlassGatherHost(): ReactElement | null {
  const { reducedMotion } = useGlassTheme()
  const [hostId] = useState(() => ++gatherRenderSeq)
  const [isPrimary, setIsPrimary] = useState(false)
  const [state, setState] = useState<GlassGatherState>(() => getGlassGatherState())

  useEffect(() => {
    mountedGatherHostIds.push(hostId)
    setIsPrimary(mountedGatherHostIds[0] === hostId)
    const unregister = registerGlassGatherHost()
    const unsubscribe = subscribeGlassGather((next) => {
      setState(next)
      setIsPrimary(mountedGatherHostIds[0] === hostId)
    })
    return () => {
      const idx = mountedGatherHostIds.indexOf(hostId)
      if (idx !== -1) mountedGatherHostIds.splice(idx, 1)
      unsubscribe()
      unregister()
    }
  }, [hostId])

  useEffect(() => {
    if (reducedMotion && state.phase !== "idle") {
      cancelGlassGather()
    }
  }, [reducedMotion, state.phase])

  if (reducedMotion || state.phase === "idle" || !isPrimary) return null

  const gatherKind =
    state.phase === "lean" || state.phase === "releasing" ? "lean" : "ripple"

  return (
    <anchored
      fill="window"
      deferred
      priority={4}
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
          tintColor="#5aa9ff"
          tintAlpha={0}
          shadowFlush
          gather={{
            kind: gatherKind,
            atX: state.at?.x,
            atY: state.at?.y,
            holdMs: state.holdMs,
            durationMs: state.durationMs,
            speed: state.speed,
            decay: state.decay,
            band: state.band,
            crest: state.crest,
            trough: state.trough,
            split: state.split,
            strength: state.strength,
            seq: state.seq,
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
