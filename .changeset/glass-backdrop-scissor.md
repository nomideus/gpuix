---
"@gpuix/native": patch
"@gpuix/react": patch
"@gpuix/solid": patch
---

A small glass element no longer rebuilds the whole backdrop cache after a larger one, such as a full-window dialog, has grown it. Each frame now updates only the region that element can sample.
