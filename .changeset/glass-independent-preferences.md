---
"@gpuix/native": patch
"@gpuix/react": patch
"@gpuix/solid": patch
---

Keep reduced transparency independent of reduced motion. Opaque glass surfaces
now follow the lens's spring position and deformation unless reduced motion
is also requested. Document that the system reduced-motion preference ends
all native motion animations, including AnimatePresence exits, not just glass.
