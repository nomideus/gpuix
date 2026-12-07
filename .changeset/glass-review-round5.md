---
"@gpuix/native": patch
"@gpuix/react": patch
"@gpuix/solid": patch
---

Fix Liquid Glass keyboard, focus, and timer issues found in review:

- **`asChild` key activation (React)**: Enter and Space on a slotted child such as
  `<DialogClose asChild><GlassButton onClick>` now run the child's own `onClick`
  as well as the slot's action
- **Tab stops**: the `GlassInput` clear button and the `GlassSearch` filter chip,
  clear button, and layer pills are tab stops in both adapters. A pending Solid
  `GlassActionButton` keeps its tab stop, as in React
- **Submenus**: `ArrowLeft` in a `GlassMenuSubContent` returns focus to its
  `GlassMenuSubTrigger`, which is focusable but no longer a tab stop
- **Toasts**: `toaster.update` keeps a toast's finite `duration` and resets only a
  loading toast's `Infinity`. Timer pauses are counted, so one `GlassToaster`
  resuming or unmounting no longer releases another toaster's hover pause
- **Sweeps**: a `change()` that throws or rejects is reported with `console.error`
  instead of escaping the sweep timer
- **Solid**: a `GlassButton asChild` child keeps the button's flex layout when its
  own `style` changes later, and Solid `Checkbox` chains the caller's `onClick`,
  `onMouseDown`, `onMouseUp`, `onMouseLeave`, and `onKeyDown`. The unused
  `Checkbox` `name` prop is removed from both adapters
