---
"@gpuix/native": patch
"@gpuix/react": patch
"@gpuix/solid": patch
---

- With reduced transparency, the opaque glass fallback now draws its outline over the border, as the live glass does, so a light-mode lens stays visible on a same-colored surface
- `GlassRangeSlider` no longer springs its thumb from a guessed 200px width before the track has been measured
- macOS frees the glass backdrop cache when the window is resized, and the backdrop copy no longer reads past the frame for an empty region at the window edge
