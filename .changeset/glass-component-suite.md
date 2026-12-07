---
"@gpuix/native": patch
"@gpuix/react": patch
"@gpuix/solid": patch
---

Fix Liquid Glass component suite reliability, keyboard/pointer interactions,
React/Solid parity, and reduced-transparency droplet rendering:

- **API cleanup before release** (none of these shipped; `liquid-glass.md`
  already makes this a minor release): remove no-op `pullPage` and `warmSweep`
  exports from `@gpuix/native/glass`, `@gpuix/react`, and `@gpuix/solid`; make
  `Checkbox`/`GlassCheckbox` start unchecked when `defaultChecked` is unset
- **Toasts (`@gpuix/native/glass`, React, Solid)**: exclude JSX elements when
  normalizing `toast(...)` options, allow `toaster.update` to replace `title` and
  reset loading `Infinity` duration, preserve branch `duration` in `toast.promise`,
  resume hover-paused timers when the last toast closes or unmounts, key Solid
  `GlassToaster` items by ID, and use `role="alert"` on error/assertive toasts
- **Sweeps**: guarantee `sweepPage` executes `change()` once `work` resolves even
  on reduced motion, missing `GlassSweepHost`, overlap, or `cancelGlassSweep()`;
  export `setGlassSweepPull` across adapters and capture layout bounds in examples
- **Dialogs, menus, popups & Solid parity**: allow `GlassDialogClose` when
  `dismissible={false}`, report `controller` `onOpenChange` + dismissal reasons
  consistently, preserve parent menu open state when clicking child submenus,
  share menu keyboard navigation (`ArrowRight`/`ArrowLeft`/`Home`/`End`,
  submenu open/close, Space keyup guard, `priority`), avoid double `buttonProps`
  on non-`asChild` Solid popup triggers, preserve `<input>` nodes across
  `GlassInput` slot/size changes, and restore Solid reactive props + rest forwarding
- **Controls & native fallback**: draw opaque `droplets` quads under
  `reducedTransparency`, guard concurrent/stale `GlassActionButton` runs, ignore
  `isHeld` repeats and `onMouseLeave` drag cancellation on `GlassSlideToConfirm`,
  keep `GlassButtonGroup` roving tab stops, make Search/Input action buttons
  keyboard-accessible with `combobox`/`listbox` ARIA and `occlude`, and format
  `glass.rs` with `rustfmt`
