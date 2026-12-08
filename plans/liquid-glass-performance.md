---
title: Liquid Glass performance
description: >
  Make <glass> cost roughly constant per frame, independent of how many glass
  elements are on screen and how large they are, while keeping the live
  backdrop. Four layers: frames, snapshots, blur, fragments. Then motion.
---

# Liquid Glass performance

`<glass>` is slow with many elements on screen. The shader and the springs are
ported from [bilalgursen/liquid-glass](https://github.com/bilalgursen/liquid-glass),
which is fast in the browser. Its speed comes from its scheduler, not its
shader, and the scheduler did not port:

| | bilalgursen/liquid-glass (WebGL2) | GPUIX (GPUI) |
|---|---|---|
| Backdrop | A Canvas2D picture of the DOM, retaken only when the page changes; mips built once per picture | Every frame, every glass batch ends the main pass, copies the region, and rebuilds the mips |
| When glass draws | Only while a spring moves, the surface is dirty, or the light changes; identical uniforms skip the draw | GPUI is immediate mode: any frame redraws every glass with the full shader |
| Result | Kept in the surface's own 2D canvas and composited by the browser | No cache |
| Large frost | `FROST_PASS`: frost drawn at up to 1/3 resolution first | Not ported: 32 taps per pixel at full resolution |

GPUIX keeps the **live backdrop**. That is more correct than a DOM picture, and
it means every frame must be cheap. The goal is a per-frame cost that does not
grow with the number or area of glass elements.

Two more references were read for this plan:

- [sdegenaar/liquid_glass_widgets](https://github.com/sdegenaar/liquid_glass_widgets) @ `206074c` (Flutter)
- [Kyant0/AndroidLiquidGlass](https://github.com/Kyant0/AndroidLiquidGlass) @ `e09a0cb` (Compose)

Neither has a cheaper shader in principle. Both blur first and refract into the
blurred image with one tap, do refraction only in the bevel band, and never
take finite-difference normals per pixel. liquid_glass_widgets shares one or two
backdrop copies per frame across non-overlapping glass and reports
16.5 ms → 2.7 ms raster on an iPhone 16 Pro.

## Where the time goes today

Read from the code, not yet measured:

- **Pass breaks.** `Scene` merges glass only when the draw order is equal
  (`zed/crates/gpui/src/scene.rs`, `PrimitiveKind::LiquidGlass`), so each
  element is its own batch. Each batch ends the main pass, runs one extend pass
  and `mip_count - 1` downsample passes, and restarts the main pass
  (`prepare_glass_backdrop` in `zed/crates/gpui_wgpu/src/wgpu_renderer.rs`;
  same shape on Metal). On tile GPUs each break stores and reloads the whole
  render target, about 32 MB at 2560×1600, so 20 glass elements move about
  640 MB per frame. This is the likely main cost.
- **Blur.** `sample_frosted` and `sample_frosted_radial` take 32 golden-angle
  taps per pixel on a 2×2 box-filtered mip chain. The radial version also
  recomputes the shape SDF and the bend for every tap.
- **Flat interiors.** Interior pixels still compute finite-difference normals
  (3 `bevel_height` + 3 `glass_shape`), the drop shadow (2 `glass_shape`, hidden
  by `mask = 1`), and the mirror loop. With `into = 1` the mirror's
  `look` is 0, and it still calls `sample_around` 9 times at the same point.
- **Frames.** `GlassBadge` re-renders on a `setInterval` by default. Each
  interactive glass calls `window.refresh()` on every mouse move while hovered.
  During slider drags in `examples/liquid-glass.tsx`, top-level React state
  updates also rebuild the whole demo tree per pointer move, compounding GPU
  cost with JS/CPU reconciliation.

## Layer 1: do not draw frames that change nothing

No pixel change. GPUIX only.

- `GlassBadge`: drive the flow with native motion, or default `speed` to 0.
- Cursor light: refresh only when the pointer moves past a threshold.
- Isolate high-frequency state in `examples/liquid-glass.tsx` (avoid top-level
  full-tree re-renders on slider drags) so JS/CPU work does not mask GPU gains.
- Confirm a still page requests no frames (count frames in a test).

## Layer 2: one backdrop snapshot per group

No pixel change. zed, wgpu and Metal.

- **Group by dependency (implemented in wgpu & Metal).** Glass reads
  `t_backdrop`, not the render target, so a glass batch whose backdrop is still
  valid draws inside the main pass. Both renderers call
  `Scene::plan_liquid_glass_batches` to coalesce independent batches and
  truncate backdrop mip generation to each group's `mip_count`.
- **Backdrop atlas.** Still optional if non-overlapping groups proliferate;
  each batch currently copies into the backdrop's top-left corner, sharing the
  reused scratch texture when resized.
- **Only the mip levels used (implemented in wgpu & Metal).** The CPU computes
  each group's deepest sampled LOD (`frost_lod`, mirror reach, `unit`) and
  rebuilds only `1..mip_count`.
- **Container API (`GlassEffectContainer` / `<glassgroup>`, implemented).**
  `Scene::push_liquid_glass_group` / `Window::with_liquid_glass_group` +
  native `<glassgroup>` + `GlassEffectContainer` (React & Solid) assign a
  shared `backdrop_group` ID so sibling glass inside one container shares one
  backdrop snapshot and does not see its siblings, even when their sample
  reach overlaps. A batch still splits when a lens body covers anything drawn
  after the snapshot (another lens body, or text and quads), so a control
  nested on a card shows the card. Shadow margins never split the group.
  Deferred/portaled overlays (`<anchored deferred>`, dialogs, popovers, menus,
  toasts) still capture fresh snapshots on top.

## Layer 3: blur first, refract second (implemented)

- Each group's snapshot runs a 2-pass separable 10-tap Gaussian downsample (5
  bilinear horizontal taps to a half-width scratch texture, 5 bilinear vertical
  taps into `mip[level]`) in both wgpu and Metal, with world-space alignment on
  `(rect[0], rect[1])` so fractional ROI panning remains invariant.
- `liquid_glass.wgsl` removes the 32-tap `sample_frosted` and
  `sample_frosted_radial` loops (eliminating per-tap `glass_shape` and
  `radial_bend` ALU) and reads the pre-blurred mip pyramid at `frost_lod(sigma,
  unit)` in 1 tap (3 taps when chromatic dispersion is active).
- `sample_bent` takes a single tap when `|split|` or bend displacement is
  sub-threshold, and flat interiors skip redundant `glass_shape` gradient and
  `inner_shading` evaluations.

## Layer 4: pay only at the rim

Little or no pixel change. zed.

- **Interior early return.** When `-dist` is past the bevel, refraction, mirror
  and rim bands, sample once and return.
- **Analytic normals.** Use the rounded-rect gradient
  (`gradSdRoundedRect` in AndroidLiquidGlass, radius inflated to
  `min(1.5r, minHalf)`) instead of 6 SDF evaluations. With droplets, use the
  two nearest shapes with analytic gradients (liquid_glass_widgets `sceneSDF`).
- **Shadow** only where `mask < 1`.
- **Mirror** only where `into < 1`.
- **Displacement cap** `|disp| ≤ 0.5·min(w, h)`, which also shrinks
  `backdrop_sample_bounds`.

## After performance: look and motion

### Material and component defaults

- Re-tune or soften the multi-band `inner_shading` darkening in
  `liquid_glass.wgsl` that creates a muddy dark frame around large cards, and
  apply `tint_alpha` consistently in the `BEND_RADIAL` path.
- Lower overly opaque component defaults (`GlassBadge` `tint = 0.82`,
  `GlassInput`) so controls read as translucent glass rather than white pills.
- Dispersion masked by `x·y/(hx·hy)`, so fringes appear at corners only
  (AndroidLiquidGlass).
- A closed-form rim light lobe in place of the 18-tap mirror
  (liquid_glass_widgets).

### Dynamic deformation (two tiers)

- **Tier 1 (elastic squash-and-stretch + live cohesion).**
  - Counter-transform the backdrop UVs when glass scales or rotates, so the
    shape squashes while the underlying content stays still
    (AndroidLiquidGlass `InverseLayerScope`).
  - Springs: separate X and Y press springs (damping 0.6 / 0.7, stiffness 250);
    spring-smoothed velocity → `sx /= 1 − clamp(0.75v, ±0.2)`,
    `sy *= 1 − clamp(0.25v, ±0.2)`; `tanh` rubber band; leading and trailing
    edge springs for indicators.
  - Normal-weighted smooth-min of the two nearest shapes, so parallel edges do
    not bulge.
  - Wire `Interactive Preview Lens` in `examples/liquid-glass.tsx` as a
    genuinely draggable lens with `cohesionGroup` enabled to exercise
    `melt_sdf` metaball bridging live.
- **Tier 2 (true non-rigid SDF deformation).**
  - Feed spring output and local cursor pull directly into SDF parameters
    (per-edge offsets, smooth union with droplets) instead of an affine
    transform. Cache the geometry (normal, rim progress, coverage) in a texture
    and rebuild it only while it animates.

## Not doing

- A static DOM-style snapshot. It loses the live backdrop.
- One offscreen per glass element (AndroidLiquidGlass). Slower on tile GPUs
  than a shared snapshot.
- liquid_glass_widgets' frost row interleaving. It works around Flutter's one
  texture per backdrop filter; wgpu binds two textures.

## Verification

1. **Baseline first.** On `examples/liquid-glass.tsx` (about 20 glass
   elements), record both idle and slider-drag measurements:
   - GPU timings via wgpu timestamp queries and a Metal frame capture (pass
     breaks, mips, glass fragments) and snapshot count per frame (including
     nested controls).
   - CPU/JS draw time (e.g. `debugFrameOverlay: 'full'`).
   Record the baseline here.
2. Re-measure after each layer.
3. Layers 1, 2 and 4: the native offscreen PNG baseline
   (`glass_motion_and_opaque_fallback_render_offscreen`) must match, or differ
   only where an approximation changed (layer 4 normals).
4. Layer 3: compare screenshots per variant, then run the Linux Vulkan
   offscreen tests.
5. Each layer lands as its own commit with a changeset.
