---
"@gpuix/native": patch
"@gpuix/react": patch
"@gpuix/solid": patch
---

Liquid Glass draws fewer frames. Hovering a `<glass>` no longer refreshes the
window unless `cursorLight` is on or a `pull` press is in progress, and
`GlassBadge` now defaults to `speed: 0`, so an idle badge stops animating. The
test renderer adds `renderFrames(count)`, which renders and reads back `count`
GPU frames and returns the mean milliseconds per frame.
