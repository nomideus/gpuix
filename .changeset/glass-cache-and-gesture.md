---
"@gpuix/native": patch
"@gpuix/react": patch
"@gpuix/solid": patch
---

Prevent blurred glass at window edges from sampling stale or transparent pixels
when a smaller batch reuses the backdrop cache on Metal and wgpu. Extend the
batch's edge pixels before generating mipmaps and clamp samples for their LOD.

Preserve Linux's initial reduced-motion preference even when it arrives before
the application registers its callback. Keep listening after malformed portal
preference events.

Parse glass props once per mutation batch, and remove duplicate cohesion frame
invalidation. Cancel React and Solid switch gestures when disabled, including
their trailing click if re-enabled before release.
