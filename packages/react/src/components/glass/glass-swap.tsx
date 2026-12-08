import { useEffect, useRef, useState } from "react"
import type { ReactElement, ReactNode } from "react"
import type { EventPayload } from "@gpuix/native"
import type { StyleDesc } from "../../types/host.js"
import { motion } from "../index.js"
import { useGlassTempo, useGlassTheme } from "./tokens.js"
import type { GlassTempo } from "./tokens.js"

export const GLASS_REVEAL: {
  duration: number
  quickDuration: number
  ease: [number, number, number, number]
} = {
  duration: 0.32,
  quickDuration: 0.2,
  ease: [0.4, 0, 0.6, 1],
}

export interface GlassSwapProps {
  children?: ReactNode
  /** Optional explicit trigger key; primitive text/number children also trigger automatically on change. */
  swapKey?: string | number
  /** Disable swapping transition cleanly while preserving identical output. */
  enabled?: boolean
  /** Split plain strings into per-character staggered wave animation (default `true`). */
  perChar?: boolean
  tempo?: GlassTempo
  textStyle?: StyleDesc
  style?: StyleDesc
}

export function GlassSwap({
  children,
  swapKey,
  enabled = true,
  perChar = true,
  tempo: tempoProp,
  textStyle,
  style,
}: GlassSwapProps): ReactElement | null {
  const { surface, reducedMotion } = useGlassTheme()
  const resolvedTempo = useGlassTempo(tempoProp)
  const isPrimitive = typeof children === "string" || typeof children === "number"
  const primitiveText = isPrimitive ? String(children) : undefined
  const activeSignature =
    swapKey !== undefined ? `k:${String(swapKey)}` : isPrimitive ? `t:${primitiveText}` : undefined

  const prevSigRef = useRef<string | undefined>(activeSignature)
  const turnRef = useRef(0)

  // Derive swap turn synchronously during render to avoid 1-frame un-animated flashes and timer snaps.
  if (!enabled || reducedMotion || activeSignature === undefined) {
    prevSigRef.current = activeSignature
    turnRef.current = 0
  } else if (prevSigRef.current !== activeSignature) {
    prevSigRef.current = activeSignature
    turnRef.current += 1
  }
  const animatingTurn = turnRef.current

  const charDuration = resolvedTempo === "quick" ? 0.18 : 0.28
  const charStagger = resolvedTempo === "quick" ? 0.007 : 0.011

  const resolvedTextStyle: StyleDesc = {
    color: surface.textColor,
    ...textStyle,
  }

  if (children === undefined || children === null || typeof children === "boolean") {
    return null
  }

  if (isPrimitive) {
    if (!enabled || reducedMotion || animatingTurn === 0) {
      return <text style={resolvedTextStyle}>{primitiveText!}</text>
    }
    if (!perChar) {
      return (
        <motion.div
          key={animatingTurn}
          initial={{ opacity: 0, top: 4 }}
          animate={{ opacity: 1, top: 0 }}
          transition={{ duration: charDuration, ease: [0.22, 1, 0.36, 1] }}
          style={{ position: "relative", ...style }}
        >
          <text style={resolvedTextStyle}>{primitiveText!}</text>
        </motion.div>
      )
    }
    const chars = Array.from(primitiveText!)
    return (
      <div
        aria-label={primitiveText}
        style={{
          display: "flex",
          flexDirection: "row",
          alignItems: "center",
          ...style,
        }}
      >
        {chars.map((ch, idx) => (
          <motion.div
            key={`${animatingTurn}-${idx}`}
            initial={{ opacity: 0, top: 4 }}
            animate={{ opacity: 1, top: 0 }}
            transition={{
              duration: charDuration,
              delay: Math.min(idx, 18) * charStagger,
              ease: [0.22, 1, 0.36, 1],
            }}
            style={{ position: "relative" }}
          >
            <text style={resolvedTextStyle}>{ch}</text>
          </motion.div>
        ))}
      </div>
    )
  }

  if (!enabled || reducedMotion || animatingTurn === 0) {
    return <>{children}</>
  }

  return (
    <motion.div
      key={animatingTurn}
      initial={{ opacity: 0, top: 4 }}
      animate={{ opacity: 1, top: 0 }}
      transition={{ duration: charDuration, ease: [0.22, 1, 0.36, 1] }}
      style={{ ...style, position: "relative" }}
    >
      {children}
    </motion.div>
  )
}

export interface GlassRevealProps {
  open: boolean
  word: string
  /** Keep the trigger icon/children stationary while the word opens beside them. */
  keep?: boolean
  children?: ReactNode
  gap?: number
  fontSize?: number
  color?: string
  tempo?: GlassTempo
  style?: StyleDesc
}

export function GlassReveal({
  open,
  word,
  keep = true,
  children,
  gap = 6,
  fontSize = 13,
  color,
  tempo: tempoProp,
  style,
}: GlassRevealProps): ReactElement {
  const { surface, reducedMotion } = useGlassTheme()
  const resolvedTempo = useGlassTempo(tempoProp)
  const padLeft = keep ? gap : 0
  const estimate = Math.max(24, Math.ceil(word.length * fontSize * 0.62 + 6 + padLeft))
  const [measuredWidth, setMeasuredWidth] = useState<number>(estimate)
  const lastWordRef = useRef(word)

  useEffect(() => {
    if (lastWordRef.current !== word) {
      lastWordRef.current = word
      setMeasuredWidth(estimate)
    }
  }, [estimate, word])

  const duration = reducedMotion
    ? 0
    : resolvedTempo === "quick"
      ? GLASS_REVEAL.quickDuration
      : GLASS_REVEAL.duration

  const handleWordLayout = (event: EventPayload) => {
    if (typeof event.width === "number" && event.width > 1) {
      setMeasuredWidth((prev) =>
        Math.abs(prev - event.width!) > 1 ? Math.ceil(event.width!) : prev
      )
    }
  }

  const wordSlot = (
    <motion.div
      initial={false}
      animate={{
        width: open ? measuredWidth : 0,
        opacity: open ? 1 : 0,
      }}
      transition={{ duration, ease: GLASS_REVEAL.ease }}
      style={{
        display: "flex",
        flexDirection: "row",
        alignItems: "center",
        overflow: "hidden",
        flexShrink: 0,
        ...(keep ? style : undefined),
      }}
    >
      <div
        onLayout={handleWordLayout}
        style={{
          display: "flex",
          flexDirection: "row",
          alignItems: "center",
          paddingLeft: padLeft,
          flexShrink: 0,
        }}
      >
        <text
          style={{
            color: color ?? surface.textColor,
            fontSize,
            fontWeight: "600",
          }}
        >
          {word}
        </text>
      </div>
    </motion.div>
  )

  if (keep || children === undefined) {
    return wordSlot
  }

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "row",
        alignItems: "center",
        flexShrink: 0,
        ...style,
      }}
    >
      <motion.div
        initial={false}
        animate={{
          width: open ? 0 : fontSize + 4,
          opacity: open ? 0 : 1,
        }}
        transition={{ duration, ease: GLASS_REVEAL.ease }}
        style={{
          display: "flex",
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          overflow: "hidden",
          flexShrink: 0,
        }}
      >
        {children}
      </motion.div>
      {wordSlot}
    </div>
  )
}
