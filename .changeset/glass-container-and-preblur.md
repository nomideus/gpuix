---
"@gpuix/native": patch
"@gpuix/react": patch
"@gpuix/solid": patch
---

Add `<glassgroup>` / `GlassEffectContainer` so grouped Liquid Glass controls
share one backdrop snapshot across sibling and nested lenses while deferred
overlays continue capturing fresh snapshots on top, and bump the pinned `zed`
submodule to include Metal Layer 2 snapshot grouping, separable Gaussian
backdrop pre-blurring, and single-lookup frosted shader paths.
