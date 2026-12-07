---
"@gpuix/native": patch
"@gpuix/react": patch
"@gpuix/solid": patch
---

Preserve the glass border when reducing transparency, keeping a selected dark
tab lens visible against a same-colored tab list. Border width stays in logical
pixels and border alpha follows element and ancestor opacity. Explicitly
disabled borders remain hidden.
