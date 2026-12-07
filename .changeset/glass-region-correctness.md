---
"@gpuix/native": patch
"@gpuix/react": patch
---

Fix Linux glass sampling regions for negative magnify, retain backdrop cache
dimensions, and invalidate cohesion after neighbour removal or shape changes.
Honor cancelled button keys, tab focus, primary slider presses, hidden lenses,
and finite f32 optics. Preserve the latest independent lens opacity and defaults
merging. Solid glass components remain unavailable; these controls are React-only.
