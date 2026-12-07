---
"@gpuix/native": minor
"@gpuix/react": minor
"@gpuix/solid": minor
---

Honor Linux XDG reduced-motion changes in native animation and glass springs.
Add matching `reducedMotion` and `reducedTransparency` provider/layer props to
React and Solid, with opaque surfaces as the transparency fallback. Linux has
no standardized portal transparency preference; applications set it explicitly.

Use native position springs and bounded velocity-dependent optics for tab
lenses, switches and sliders. Add primary-button switch dragging with one
release commit and no trailing-click toggle. Stop subpixel settled springs
from requesting frames indefinitely. Cover clipped shadows and fractional DPI
with Linux offscreen pixel comparisons; window-level and other-platform E2E
remain separate gates.
