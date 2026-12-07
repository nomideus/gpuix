---
"@gpuix/native": patch
"@gpuix/react": patch
"@gpuix/solid": patch
---

Glass controls fixes:

- `GlassButton` keeps the material's own `frost` and `blur`, so `material="tinted"` no longer turns into a clear button
- A prominent `GlassButton` tints its surface with `accentColor` unless `surfaceColor` or `optics` set one
- `GlassSwitch` ignores key repeat, so holding Space or Enter toggles once
- `GlassTabs` does not paint the lens before the tab list has been measured
- Metal keeps the backdrop texture large enough for both dimensions when only one grows, and the glass batch rect is clamped to the viewport
