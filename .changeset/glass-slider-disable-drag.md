---
"@gpuix/react": patch
"@gpuix/solid": patch
---

Disabling a `GlassRangeSlider` mid-drag now ends the drag, as `GlassSwitch`
does. The thumb drops its pressed look, and re-enabling it before release no
longer resumes the earlier press.
