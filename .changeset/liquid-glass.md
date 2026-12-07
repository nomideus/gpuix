---
"@gpuix/native": minor
"@gpuix/react": minor
"@gpuix/solid": minor
---

Add the `<glass>` Liquid Glass element and the `@gpuix/react/glass` components
(`GlassLayer`, `GlassButton`, `GlassCard`, `GlassTabs`, `GlassSwitch`,
`GlassRangeSlider`, `GlassDialog`), with the same components in
`@gpuix/solid/glass`. Tokens and prop resolution live in `@gpuix/native/glass`.
Ported from
[bilalgursen/liquid-glass](https://github.com/bilalgursen/liquid-glass).

The lens renders on macOS (Metal) and Linux (wgpu) from one WGSL shader; the
Metal build translates it with naga. Windows draws nothing for `<glass>`.

- `material="tinted"` is frosted glass with a tint, not an opaque surface: it
  refracts and blurs the backdrop (12px when `blur` is unset), and `edgeClear`
  thins the tint toward the rim. Dark themes use a lighter tint
  (`GLASS_SURFACES.dark.tintedAlpha`) so the backdrop still shows through
- `optics` overrides a component's preset, and explicit props override `optics`
- `GlassLayer` takes `defaults` for presets that `optics` should override
- the lens fades with `opacity` on itself and on every ancestor
- pressing a `GlassSwitch` knob or dragging a `GlassRangeSlider` thumb works
- `GlassButton` clicks on Enter press and Space release, and a held key does not repeat
- `<glass style={{ pointerEvents: "none" }}>` inserts no hitbox, even when `interactive`
- spring motion follows the automation clock, so `clock.pause` freezes it
