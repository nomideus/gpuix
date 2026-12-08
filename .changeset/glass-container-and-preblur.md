---
"@gpuix/native": patch
"@gpuix/react": patch
"@gpuix/solid": patch
---

Add `<glassgroup>` / `GlassEffectContainer` so sibling Liquid Glass controls
share one backdrop snapshot and do not see each other. A control nested on a
card inside the group still takes a new snapshot, so it shows the card under
it, and deferred overlays continue capturing fresh snapshots on top. Bump the
pinned `zed` submodule to include Metal Layer 2 snapshot grouping, separable
Gaussian backdrop pre-blurring, and single-lookup frosted shader paths.
Pre-blurred frost differs slightly from the old 32-tap blur near the rim, where
the blur now also averages backdrop just outside the lens.
