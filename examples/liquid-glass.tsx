import { memo, useCallback, useEffect, useRef, useState, type ReactNode } from "react"
import {
  Checkbox,
  GlassAccordion,
  GlassAccordionClose,
  GlassAccordionContent,
  GlassAccordionItem,
  GlassAccordionList,
  GlassAccordionNext,
  GlassAccordionPrevious,
  GlassAccordionTrigger,
  GlassActionButton,
  GlassBadge,
  GlassButton,
  GlassButtonGroup,
  GlassButtonGroupItem,
  GlassButtonGroupSeparator,
  GlassButtonGroupText,
  GlassCard,
  GlassCardContent,
  GlassCardDescription,
  GlassCardFooter,
  GlassCardHeader,
  GlassCardTitle,
  GlassDateReel,
  GlassDialog,
  GlassDialogBackdrop,
  GlassDialogClose,
  GlassDialogDescription,
  GlassDialogFooter,
  GlassDialogPopup,
  GlassDialogPortal,
  GlassDialogTitle,
  GlassDialogTrigger,
  GlassDropdownMenu,
  GlassDropdownMenuContent,
  GlassDropdownMenuItem,
  GlassDropdownMenuLabel,
  GlassDropdownMenuSeparator,
  GlassDropdownMenuTrigger,
  GlassEffectContainer,
  GlassGatherHost,
  GlassInput,
  GlassInputError,
  GlassLayer,
  GlassLens,
  GlassMenu,
  GlassMenuCheckboxItem,
  GlassMenuContent,
  GlassMenuItem,
  GlassMenuLabel,
  GlassMenuRadioGroup,
  GlassMenuRadioItem,
  GlassMenuSeparator,
  GlassMenuSub,
  GlassMenuSubContent,
  GlassMenuSubTrigger,
  GlassMenuTrigger,
  GlassPopover,
  GlassPopoverClose,
  GlassPopoverContent,
  GlassPopoverDescription,
  GlassPopoverTitle,
  GlassPopoverTrigger,
  GlassPopupAnchor,
  GlassPopupSurface,
  GlassPopupText,
  GlassProvider,
  GlassRangeSlider,
  GlassReveal,
  GlassSearch,
  GlassSelect,
  GlassSlideToConfirm,
  GlassSwap,
  GlassSweepHost,
  GlassSwitch,
  GlassTab,
  GlassTabList,
  GlassTabPanel,
  GlassTabs,
  GlassToaster,
  gatherPage,
  render,
  sweepFrom,
  sweepPage,
  toast,
  useGlassPopup,
} from "@gpuix/react"
import type {
  GlassAppearance,
  GlassDateReelMode,
  GlassMaterial,
  GlassSearchLayer,
  GlassTempo,
} from "@gpuix/react"

const LIGHT_STRIPES = [
  "#38bdf8",
  "#818cf8",
  "#fb7185",
  "#fbbf24",
  "#34d399",
  "#22d3ee",
  "#f8fafc",
  "#c084fc",
]

const DARK_STRIPES = [
  "#0f172a",
  "#1d4ed8",
  "#be123c",
  "#b45309",
  "#047857",
  "#0369a1",
  "#1e293b",
  "#6d28d9",
]

const SEARCH_LAYERS: GlassSearchLayer<ReactNode>[] = [
  {
    value: "fabrics",
    label: "Fabrics",
    items: [
      { value: "merino", label: "Merino Jersey", description: "180 g/m² · Warp knit" },
      { value: "linen", label: "Washed Belgian Linen", description: "215 g/m² · Plain weave" },
      { value: "twill", label: "Combed Cotton Twill", description: "240 g/m² · 3/1 twill" },
    ],
  },
  {
    value: "actions",
    label: "Actions",
    search: async (query, signal) => {
      await new Promise((r) => setTimeout(r, 80))
      if (signal.aborted) return []
      return [
        { value: "export", label: `Export "${query}" report`, description: "CSV + PDF evidence" },
        { value: "calibrate", label: `Calibrate lens for ${query}`, description: "Run quick optics check" },
      ]
    },
  },
]

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

const GRID_ROWS = [96, 160, 224, 288, 384, 448, 512, 576, 640]

const BackdropStripes = memo(function BackdropStripes({ dark }: { dark: boolean }) {
  const stripes = dark ? DARK_STRIPES : LIGHT_STRIPES
  const gridColor = dark ? "rgba(255, 255, 255, 0.14)" : "rgba(15, 23, 42, 0.12)"
  const decoInk = dark ? "rgba(255, 255, 255, 0.22)" : "rgba(15, 23, 42, 0.18)"
  return (
    <>
      <div
        style={{
          position: "absolute",
          top: 0,
          right: 0,
          bottom: 0,
          left: 0,
          display: "flex",
          flexDirection: "row",
        }}
      >
        {stripes.map((color) => (
          <div
            key={color}
            style={{
              flexGrow: 1,
              height: "100%",
              backgroundColor: color,
            }}
          />
        ))}
      </div>

      {GRID_ROWS.map((top) => (
        <div
          key={top}
          style={{
            position: "absolute",
            top,
            left: 0,
            right: 0,
            height: 2,
            backgroundColor: gridColor,
          }}
        />
      ))}

      <div
        style={{
          position: "absolute",
          top: 320,
          left: 0,
          right: 0,
          height: 22,
          backgroundColor: "#fbbf24",
          opacity: 0.9,
        }}
      />

      <div
        style={{
          position: "absolute",
          top: 235,
          left: 460,
          right: 24,
          display: "flex",
          flexDirection: "column",
          gap: 6,
          pointerEvents: "none",
        }}
      >
        <text style={{ fontSize: 42, fontWeight: "700", color: decoInk }}>
          LIQUID GLASS
        </text>
        <text style={{ fontSize: 16, fontWeight: "700", color: decoInk }}>
          OPTICS · REFRACTION · 120HZ
        </text>
      </div>
    </>
  )
})

const PreviewLensCard = memo(function PreviewLensCard({
  material,
  blur,
  refract,
  dispersion,
  ink,
  resetSeq,
}: {
  material: GlassMaterial
  blur: number
  refract: number
  dispersion: number
  ink: string
  resetSeq: number
}) {
  const [lensOffset, setLensOffset] = useState({ x: 0, y: 0 })
  const lensDragRef = useRef<{
    startX: number
    startY: number
    origX: number
    origY: number
  } | null>(null)

  useEffect(() => {
    if (resetSeq > 0) {
      setLensOffset({ x: 0, y: 0 })
    }
  }, [resetSeq])

  return (
    <GlassLayer
      material={material}
      bendMode="edge"
      bevel={28}
      magnify={0.05}
      blur={blur}
      frost={
        material === "tinted"
          ? Math.min(0.22, blur / 80 + 0.08)
          : blur > 0
            ? Math.min(0.06, blur / 300)
            : 0
      }
      refract={refract}
      dispersion={dispersion / 100}
      interactive
      cursorLight
      pull={0}
      pressScale={0.03}
      pressGlow={0.22}
      onMouseDown={(event) => {
        if (event.button !== 0 || typeof event.x !== "number" || typeof event.y !== "number") return
        lensDragRef.current = {
          startX: event.x,
          startY: event.y,
          origX: lensOffset.x,
          origY: lensOffset.y,
        }
      }}
      onMouseMove={(event) => {
        const drag = lensDragRef.current
        if (!drag || typeof event.x !== "number" || typeof event.y !== "number") return
        const nx = Math.max(-160, Math.min(120, drag.origX + (event.x - drag.startX)))
        const ny = Math.max(-100, Math.min(100, drag.origY + (event.y - drag.startY)))
        setLensOffset({ x: nx, y: ny })
      }}
      onMouseUp={() => {
        lensDragRef.current = null
      }}
      style={{
        position: "relative",
        left: lensOffset.x,
        top: lensOffset.y,
        flexGrow: 1,
        minHeight: 340,
        borderRadius: 32,
        cursor: "grab",
        userSelect: "none",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: 12,
      }}
    >
      <text style={{ fontSize: 18, fontWeight: "700", color: ink }}>
        Interactive Preview Lens
      </text>
      <text style={{ fontSize: 12, color: ink, opacity: 0.75 }}>
        Drag me across the stripes
      </text>
      <GlassBadge speed={0}>REFRACTIVE</GlassBadge>
    </GlassLayer>
  )
})

const OpticsTabPanel = memo(function OpticsTabPanel({
  material,
  ink,
  resetSeq,
  onClearCounter,
}: {
  material: GlassMaterial
  ink: string
  resetSeq: number
  onClearCounter: () => void
}) {
  const [blur, setBlur] = useState(3)
  const [refract, setRefract] = useState(46)
  const [dispersion, setDispersion] = useState(24)
  const [rememberDevice, setRememberDevice] = useState(true)
  const [sampleName, setSampleName] = useState("")
  const [lensResetSeq, setLensResetSeq] = useState(0)

  useEffect(() => {
    if (resetSeq > 0) {
      setBlur(3)
      setRefract(46)
      setDispersion(24)
      setLensResetSeq((n) => n + 1)
    }
  }, [resetSeq])

  const inputInvalid = sampleName.trim().length > 0 && sampleName.trim().length < 3

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "row",
        gap: 18,
        alignItems: "stretch",
      }}
    >
      <GlassCard material={material} style={{ width: 410 }}>
        <GlassCardHeader>
          <GlassCardTitle>Live Optical Parameters</GlassCardTitle>
          <GlassCardDescription>
            Adjust GPU blur, edge refraction, dispersion, and base glass inputs.
          </GlassCardDescription>
        </GlassCardHeader>
        <GlassCardContent>
          <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            <text style={{ fontSize: 13, color: ink }}>{`Frost Blur: ${blur}px`}</text>
            <GlassRangeSlider
              value={blur}
              min={0}
              max={36}
              onValueChange={setBlur}
              aria-label="Frost Blur"
              style={{ width: 350 }}
            />
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            <text style={{ fontSize: 13, color: ink }}>{`Edge Refraction: ${refract}`}</text>
            <GlassRangeSlider
              value={refract}
              min={0}
              max={70}
              onValueChange={setRefract}
              aria-label="Edge Refraction"
              style={{ width: 350 }}
            />
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            <text style={{ fontSize: 13, color: ink }}>
              {`Dispersion: ${(dispersion / 100).toFixed(2)}`}
            </text>
            <GlassRangeSlider
              value={dispersion}
              min={0}
              max={40}
              onValueChange={setDispersion}
              aria-label="Dispersion"
              style={{ width: 350 }}
            />
          </div>
          <Checkbox
            checked={rememberDevice}
            onCheckedChange={setRememberDevice}
            label="Remember optical profile"
            description="Keeps user preference across sessions"
          />
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <GlassInput
              value={sampleName}
              onValueChange={setSampleName}
              placeholder="Sample ID (min 3 chars)..."
              invalid={inputInvalid}
              style={{ width: 350 }}
            />
            <GlassInputError match={inputInvalid} hideAfter={0}>
              Must be at least 3 characters
            </GlassInputError>
          </div>
        </GlassCardContent>
        <GlassCardFooter>
          <GlassButton size="sm" onClick={onClearCounter}>
            Clear Counter
          </GlassButton>
        </GlassCardFooter>
      </GlassCard>

      <PreviewLensCard
        material={material}
        blur={blur}
        refract={refract}
        dispersion={dispersion}
        ink={ink}
        resetSeq={lensResetSeq}
      />
    </div>
  )
})

export function App() {
  const [appearance, setAppearance] = useState<GlassAppearance>("light")
  const [material, setMaterial] = useState<GlassMaterial>("clear")
  const [tempo, setTempo] = useState<GlassTempo>("default")
  const [activeTab, setActiveTab] = useState("optics")
  const [opticsResetSeq, setOpticsResetSeq] = useState(0)
  const [count, setCount] = useState(0)
  const [fabric, setFabric] = useState("cotton")
  const [autoSave, setAutoSave] = useState(true)
  const [lensQuality, setLensQuality] = useState("high")
  const [actionRun, setActionRun] = useState(0)
  const [accordionVariant, setAccordionVariant] = useState<"pills" | "tiles">("pills")
  const [reelMode, setReelMode] = useState<GlassDateReelMode>("datetime")
  const [reelHourCycle, setReelHourCycle] = useState<12 | 24>(24)
  const [reelValue, setReelValue] = useState("2026-08-18T14:30")
  const [swapStage, setSwapStage] = useState(0)
  const [revealOpen, setRevealOpen] = useState(false)
  const [standaloneOpen, setStandaloneOpen] = useState(false)
  const [gatherBtnBounds, setGatherBtnBounds] = useState<
    { x: number; y: number; width: number; height: number } | undefined
  >(undefined)
  const [sweepBtnBounds, setSweepBtnBounds] = useState<
    { x: number; y: number; width: number; height: number } | undefined
  >(undefined)
  const [waveBtnBounds, setWaveBtnBounds] = useState<
    { x: number; y: number; width: number; height: number } | undefined
  >(undefined)
  const standalonePopup = useGlassPopup({
    open: standaloneOpen,
    onOpenChange: setStandaloneOpen,
    opening: "stretch",
  })

  const SWAP_LABELS = ["Idle", "Syncing...", "Verified"] as const
  const currentSwapLabel = SWAP_LABELS[swapStage % SWAP_LABELS.length]!

  const handleClearCounter = useCallback(() => setCount(0), [])

  const dark = appearance === "dark"
  const ink = dark ? "#f8fafc" : "#0f172a"

  return (
    <GlassProvider appearance={appearance} tempo={tempo}>
      <div
        style={{
          position: "relative",
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
          backgroundColor: dark ? "#0b1120" : "#eef2ff",
        }}
      >
        {/* Colorful background stripes & warm horizon accent for optical refraction */}
        <BackdropStripes dark={dark} />

        {/* Foreground interactive Liquid Glass showcase */}
        <GlassEffectContainer
          style={{
            position: "relative",
            width: "100%",
            height: "100%",
            display: "flex",
            flexDirection: "column",
            gap: 16,
            padding: 24,
          }}
        >
          {/* Header bar */}
          <div
            style={{
              display: "flex",
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <div style={{ display: "flex", flexDirection: "row", alignItems: "center", gap: 10 }}>
              <GlassLayer
                material={material}
                blur={8}
                frost={0.08}
                style={{
                  display: "flex",
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 10,
                  paddingTop: 10,
                  paddingBottom: 10,
                  paddingLeft: 18,
                  paddingRight: 18,
                  borderRadius: 9999,
                }}
              >
                <text style={{ fontSize: 16, fontWeight: "700", color: ink }}>
                  GPUIX Liquid Glass
                </text>
              </GlassLayer>
              <GlassBadge>LIVE</GlassBadge>
            </div>

            <GlassLayer
              material="tinted"
              blur={12}
              frost={0.18}
              style={{
                display: "flex",
                flexDirection: "row",
                alignItems: "center",
                gap: 12,
                paddingTop: 8,
                paddingBottom: 8,
                paddingLeft: 14,
                paddingRight: 14,
                borderRadius: 9999,
              }}
            >
              <text style={{ fontSize: 13, color: ink }}>Dark</text>
              <GlassSwitch
                checked={dark}
                onCheckedChange={(on) => setAppearance(on ? "dark" : "light")}
                aria-label="Dark Mode"
              />
              <text style={{ fontSize: 13, color: ink }}>Tinted</text>
              <GlassSwitch
                checked={material === "tinted"}
                onCheckedChange={(on) => setMaterial(on ? "tinted" : "clear")}
                aria-label="Tinted Material"
              />
              <text style={{ fontSize: 13, color: ink }}>Quick</text>
              <GlassSwitch
                checked={tempo === "quick"}
                onCheckedChange={(on) => setTempo(on ? "quick" : "default")}
                aria-label="Quick Tempo"
              />
            </GlassLayer>
          </div>

          {/* Cohesive pill toolbar + shared GlassButtonGroup */}
          <div
            style={{
              display: "flex",
              flexDirection: "row",
              alignItems: "center",
              gap: 10,
            }}
          >
            <GlassButton
              variant={material === "tinted" ? "tinted" : "clear"}
              style={{ flexShrink: 0 }}
              onClick={() => setCount((c) => c + 1)}
            >
              {`Pulses: ${count}`}
            </GlassButton>
            <GlassButton
              variant="prominent"
              onClick={() => setOpticsResetSeq((n) => n + 1)}
            >
              Reset Optics
            </GlassButton>
            <GlassButtonGroup size="md" material="tinted" aria-label="Toolbar group">
              <GlassButtonGroupItem onClick={() => setCount((c) => c + 5)}>
                +5
              </GlassButtonGroupItem>
              <GlassButtonGroupSeparator />
              <GlassButtonGroupItem
                reveal="Reset"
                onClick={() => setCount(0)}
              >
                ↺
              </GlassButtonGroupItem>
              <GlassButtonGroupSeparator />
              <GlassButtonGroupText>Actions</GlassButtonGroupText>
            </GlassButtonGroup>
            <GlassDialog>
              <GlassDialogTrigger>Open Glass Dialog</GlassDialogTrigger>
              <GlassDialogPortal>
                <GlassDialogBackdrop />
                <GlassDialogPopup>
                  <GlassDialogTitle>Stacked Liquid Refraction</GlassDialogTitle>
                  <GlassDialogDescription>
                    This modal renders as a second optical batch, refracting and blurring both the
                    page backdrop and the frosted cards behind it.
                  </GlassDialogDescription>
                  <GlassDialogFooter>
                    <GlassDialogClose value="cancel">Cancel</GlassDialogClose>
                    <GlassDialogClose variant="solid" value="confirm">Done</GlassDialogClose>
                  </GlassDialogFooter>
                </GlassDialogPopup>
              </GlassDialogPortal>
            </GlassDialog>
          </div>

          {/* Tabs with sliding GlassLens */}
          <GlassTabs value={activeTab} onValueChange={setActiveTab}>
            <GlassTabList style={{ alignSelf: "flex-start" }}>
              <GlassLens />
              <GlassTab value="optics">Optics & Controls</GlassTab>
              <GlassTab value="popups">Popups & Menus</GlassTab>
              <GlassTab value="interactive">Interactive</GlassTab>
              <GlassTab value="motion">Date & Motion</GlassTab>
            </GlassTabList>

            <GlassTabPanel value="optics">
              <OpticsTabPanel
                material={material}
                ink={ink}
                resetSeq={opticsResetSeq}
                onClearCounter={handleClearCounter}
              />
            </GlassTabPanel>

            <GlassTabPanel value="popups">
              <div style={{ display: "flex", flexDirection: "row", gap: 18 }}>
                <GlassCard material={material} style={{ width: 492 }}>
                  <GlassCardHeader>
                    <GlassCardTitle>Popups & Attached Menus</GlassCardTitle>
                    <GlassCardDescription>
                      Liquid cohesion necks (Select, DropdownMenu), centered morphs (Popover), and
                      submenus (Menu).
                    </GlassCardDescription>
                  </GlassCardHeader>
                  <GlassCardContent>
                    <GlassSelect
                      label="Fabric Type"
                      value={fabric}
                      onValueChange={setFabric}
                      options={[
                        { value: "cotton", label: "Combed Cotton" },
                        { value: "linen", label: "Belgian Linen" },
                        { value: "silk", label: "Mulberry Silk" },
                        { value: "wool", label: "Merino Wool", disabled: true },
                      ]}
                    />

                    <div style={{ display: "flex", flexDirection: "row", flexWrap: "wrap", gap: 10, paddingTop: 6 }}>
                      <GlassPopover over="edge">
                        <GlassPopoverTrigger>Info Popover</GlassPopoverTrigger>
                        <GlassPopoverContent>
                          <GlassPopoverTitle>Optical Sampling</GlassPopoverTitle>
                          <GlassPopoverDescription>
                            Refracts the backdrop behind both the trigger and expanded card.
                          </GlassPopoverDescription>
                          <div style={{ display: "flex", justifyContent: "flex-end" }}>
                            <GlassPopoverClose variant="solid">Got it</GlassPopoverClose>
                          </div>
                        </GlassPopoverContent>
                      </GlassPopover>

                      <GlassButtonGroup>
                        <GlassButtonGroupItem onClick={() => toast.info("Quick save complete")}>
                          Save
                        </GlassButtonGroupItem>
                        <GlassButtonGroupSeparator />
                        <GlassDropdownMenu>
                          <GlassDropdownMenuTrigger asChild>
                            <GlassButtonGroupItem>More ▾</GlassButtonGroupItem>
                          </GlassDropdownMenuTrigger>
                          <GlassDropdownMenuContent>
                            <GlassDropdownMenuLabel>Actions</GlassDropdownMenuLabel>
                            <GlassDropdownMenuItem onSelect={() => toast.success("Exported CSV")}>
                              Export CSV
                            </GlassDropdownMenuItem>
                            <GlassDropdownMenuItem onSelect={() => toast("Copied link")}>
                              Copy Share Link
                            </GlassDropdownMenuItem>
                            <GlassDropdownMenuSeparator />
                            <GlassDropdownMenuItem
                              destructive
                              onSelect={() => toast.error("Sample deleted")}
                            >
                              Delete Sample
                            </GlassDropdownMenuItem>
                          </GlassDropdownMenuContent>
                        </GlassDropdownMenu>
                      </GlassButtonGroup>

                      <GlassMenu>
                        <GlassMenuTrigger>Settings Menu</GlassMenuTrigger>
                        <GlassMenuContent>
                          <GlassMenuLabel>Capture Options</GlassMenuLabel>
                          <GlassMenuCheckboxItem
                            value="autosave"
                            checked={autoSave}
                            onCheckedChange={setAutoSave}
                          >
                            Auto-save results
                          </GlassMenuCheckboxItem>
                          <GlassMenuSeparator />
                          <GlassMenuRadioGroup value={lensQuality} onValueChange={setLensQuality}>
                            <GlassMenuRadioItem value="standard">Standard Blur</GlassMenuRadioItem>
                            <GlassMenuRadioItem value="high">Full Dispersion</GlassMenuRadioItem>
                          </GlassMenuRadioGroup>
                          <GlassMenuSeparator />
                          <GlassMenuSub>
                            <GlassMenuSubTrigger>Export Format</GlassMenuSubTrigger>
                            <GlassMenuSubContent>
                              <GlassMenuItem onSelect={() => toast.success("PNG queued")}>
                                PNG Snapshot
                              </GlassMenuItem>
                              <GlassMenuItem onSelect={() => toast.success("JSON queued")}>
                                Raw JSON
                              </GlassMenuItem>
                            </GlassMenuSubContent>
                          </GlassMenuSub>
                          <GlassMenuSeparator />
                          <GlassMenuItem shortcut="Mod+R" onSelect={() => setOpticsResetSeq((n) => n + 1)}>
                            Reset Optics
                          </GlassMenuItem>
                        </GlassMenuContent>
                      </GlassMenu>
                    </div>
                  </GlassCardContent>
                </GlassCard>

                <GlassCard material="tinted" style={{ flexGrow: 1, flexShrink: 1, minWidth: 0 }}>
                  <GlassCardHeader>
                    <GlassCardTitle>Active State Summary</GlassCardTitle>
                    <GlassCardDescription>
                      Live selection and menu choices across components.
                    </GlassCardDescription>
                  </GlassCardHeader>
                  <GlassCardContent>
                    <text style={{ color: ink, fontSize: 13 }}>{`Selected Fabric: ${fabric}`}</text>
                    <text style={{ color: ink, fontSize: 13 }}>{`Auto-Save: ${autoSave ? "On" : "Off"}`}</text>
                    <text style={{ color: ink, fontSize: 13 }}>{`Lens Quality: ${lensQuality}`}</text>
                    <text style={{ color: ink, fontSize: 13 }}>{`Tempo: ${tempo}`}</text>
                    <div style={{ display: "flex", flexDirection: "row", alignItems: "center", gap: 8, paddingTop: 8 }}>
                      <GlassPopupAnchor popup={standalonePopup}>
                        <GlassButton
                          ref={standalonePopup.anchorRef}
                          size="sm"
                          onClick={() => setStandaloneOpen((v) => !v)}
                        >
                          {standaloneOpen ? "Close Surface" : "GlassPopupSurface"}
                        </GlassButton>
                        <GlassPopupSurface
                          side="bottom"
                          align="start"
                          material={material}
                          surfaceStyle={{ width: 320, padding: 12, gap: 4 }}
                        >
                          <GlassPopupText style={{ fontWeight: "700", fontSize: 13 }}>
                            Standalone Popup Surface
                          </GlassPopupText>
                          <GlassPopupText
                            style={{ fontSize: 12, color: dark ? "#cbd5e1" : "#475569" }}
                          >
                            Anchored primitive for Popover & Menu.
                          </GlassPopupText>
                        </GlassPopupSurface>
                      </GlassPopupAnchor>
                    </div>
                  </GlassCardContent>
                </GlassCard>
              </div>
            </GlassTabPanel>

            <GlassTabPanel value="interactive">
              <div style={{ display: "flex", flexDirection: "row", gap: 18 }}>
                <GlassCard material={material} style={{ width: 450 }}>
                  <GlassCardHeader>
                    <GlassCardTitle>Droplets, Search & Confirm</GlassCardTitle>
                    <GlassCardDescription>
                      Async droplet merge, multi-source search, and slide confirmation.
                    </GlassCardDescription>
                  </GlassCardHeader>
                  <GlassCardContent>
                    <div style={{ display: "flex", flexDirection: "row", alignItems: "center", gap: 10 }}>
                      <GlassActionButton
                        resetKey={actionRun}
                        size="md"
                        material="tinted"
                        pendingLabel="Deploying..."
                        successLabel="Deployed"
                        onAction={() => wait(900)}
                      >
                        Deploy Build
                      </GlassActionButton>
                      <GlassButton size="sm" onClick={() => setActionRun((n) => n + 1)}>
                        Reset Droplet
                      </GlassButton>
                    </div>

                    <GlassSearch
                      layers={SEARCH_LAYERS}
                      placeholder="Search fabrics or actions..."
                      layersAfter={300}
                      onAction={(item, layer) => {
                        toast.success(`Selected ${item.label}`, {
                          description: `From ${layer.label}`,
                        })
                      }}
                    />

                    <GlassSlideToConfirm
                      size="md"
                      resetAfter={1600}
                      onConfirm={async () => {
                        await wait(600)
                        toast.success("Batch published", {
                          action: {
                            label: "Undo",
                            onAction: () => toast.info("Publish reverted"),
                          },
                        })
                      }}
                    >
                      Slide to publish batch
                    </GlassSlideToConfirm>

                    <div style={{ display: "flex", flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                      <GlassButton
                        size="sm"
                        onClick={() => toast.success("Saved optics preset")}
                      >
                        Show Toast
                      </GlassButton>
                      <GlassButton
                        size="sm"
                        variant="prominent"
                        onLayout={(event) => {
                          if (
                            typeof event.x === "number" &&
                            typeof event.y === "number" &&
                            typeof event.width === "number" &&
                            typeof event.height === "number"
                          ) {
                            setSweepBtnBounds({
                              x: event.x,
                              y: event.y,
                              width: event.width,
                              height: event.height,
                            })
                          }
                        }}
                        onClick={() => {
                          const work = wait(350)
                          const change = () =>
                            setAppearance((prev) => (prev === "light" ? "dark" : "light"))
                          sweepPage({
                            ...(sweepBtnBounds
                              ? sweepFrom(sweepBtnBounds, "center")
                              : { from: "center" }),
                            style: "orb",
                            work,
                            change,
                          })
                        }}
                      >
                        Sweep Theme
                      </GlassButton>
                      <GlassButton
                        size="sm"
                        onLayout={(event) => {
                          if (
                            typeof event.x === "number" &&
                            typeof event.y === "number" &&
                            typeof event.width === "number" &&
                            typeof event.height === "number"
                          ) {
                            setWaveBtnBounds({
                              x: event.x,
                              y: event.y,
                              width: event.width,
                              height: event.height,
                            })
                          }
                        }}
                        onClick={() => {
                          const work = wait(350)
                          const change = () =>
                            setAppearance((prev) => (prev === "light" ? "dark" : "light"))
                          sweepPage({
                            ...(waveBtnBounds
                              ? sweepFrom(waveBtnBounds, "center")
                              : { from: "center" }),
                            style: "wave",
                            colors: ["#06b6d4", "#3b82f6", "#8b5cf6", "#f8fafc"],
                            work,
                            change,
                          })
                        }}
                      >
                        Wave Theme
                      </GlassButton>
                    </div>
                  </GlassCardContent>
                </GlassCard>

                <GlassCard material={material} style={{ flexGrow: 1, flexShrink: 1, minWidth: 0 }}>
                  <GlassCardHeader>
                    <div
                      style={{
                        display: "flex",
                        flexDirection: "row",
                        alignItems: "center",
                        justifyContent: "space-between",
                      }}
                    >
                      <GlassCardTitle>Glass Accordion</GlassCardTitle>
                      <GlassButton
                        size="sm"
                        onClick={() =>
                          setAccordionVariant((v) => (v === "pills" ? "tiles" : "pills"))
                        }
                      >
                        {`Variant: ${accordionVariant}`}
                      </GlassButton>
                    </div>
                  </GlassCardHeader>
                  <GlassCardContent>
                    <GlassAccordion
                      variant={accordionVariant}
                      defaultValue={["a1"]}
                      style={{ width: "100%" }}
                    >
                      <GlassAccordionList>
                        <GlassAccordionItem value="a1">
                          <GlassAccordionTrigger>Refraction Shader</GlassAccordionTrigger>
                          <GlassAccordionContent>
                            <text style={{ fontSize: 13, color: ink }}>
                              Shared WGSL & Metal SDF metaballs smoothly bridge neighboring lenses.
                            </text>
                            <div style={{ display: "flex", flexDirection: "row", gap: 6 }}>
                              <GlassAccordionPrevious />
                              <GlassAccordionNext />
                              <GlassAccordionClose />
                            </div>
                          </GlassAccordionContent>
                        </GlassAccordionItem>
                        <GlassAccordionItem value="a2">
                          <GlassAccordionTrigger>Accessibility Fallbacks</GlassAccordionTrigger>
                          <GlassAccordionContent>
                            <text style={{ fontSize: 13, color: ink }}>
                              Honors Reduce Motion and Reduce Transparency across macOS & Linux.
                            </text>
                          </GlassAccordionContent>
                        </GlassAccordionItem>
                      </GlassAccordionList>
                    </GlassAccordion>
                  </GlassCardContent>
                </GlassCard>
              </div>
            </GlassTabPanel>

            <GlassTabPanel value="motion">
              <div style={{ display: "flex", flexDirection: "row", gap: 18, alignItems: "stretch" }}>
                <GlassCard material={material} style={{ width: 510 }}>
                  <GlassCardHeader>
                    <GlassCardTitle>GlassDateReel (3D Cylinder Wheel)</GlassCardTitle>
                    <GlassCardDescription>
                      Drag columns, click above/below center, flick with inertia, or use arrow keys.
                    </GlassCardDescription>
                  </GlassCardHeader>
                  <GlassCardContent>
                    <div style={{ display: "flex", flexDirection: "row", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
                      <GlassButtonGroup size="sm" material="tinted" aria-label="Reel Mode">
                        <GlassButtonGroupItem
                          active={reelMode === "datetime"}
                          onClick={() => {
                            setReelMode("datetime")
                            setReelValue("2026-08-18T14:30")
                          }}
                        >
                          DateTime
                        </GlassButtonGroupItem>
                        <GlassButtonGroupItem
                          active={reelMode === "date"}
                          onClick={() => {
                            setReelMode("date")
                            setReelValue("2026-08-18")
                          }}
                        >
                          Date
                        </GlassButtonGroupItem>
                        <GlassButtonGroupItem
                          active={reelMode === "time"}
                          onClick={() => {
                            setReelMode("time")
                            setReelValue("14:30")
                          }}
                        >
                          Time
                        </GlassButtonGroupItem>
                      </GlassButtonGroup>

                      <GlassButton
                        size="sm"
                        onClick={() => setReelHourCycle((h) => (h === 24 ? 12 : 24))}
                      >
                        {`${reelHourCycle}h`}
                      </GlassButton>
                      <GlassButton
                        size="sm"
                        onClick={() =>
                          setReelValue(
                            reelMode === "time"
                              ? "09:15"
                              : reelMode === "date"
                                ? "2026-11-24"
                                : "2026-11-24T09:15"
                          )
                        }
                      >
                        Spring Jump
                      </GlassButton>
                    </div>

                    <div
                      style={{
                        display: "flex",
                        flexDirection: "row",
                        alignSelf: "flex-start",
                        paddingTop: 6,
                        paddingBottom: 6,
                      }}
                    >
                      <GlassDateReel
                        mode={reelMode}
                        hourCycle={reelHourCycle}
                        value={reelValue}
                        onValueChange={setReelValue}
                        material={material}
                      />
                    </div>
                    <text style={{ fontSize: 12, color: ink, opacity: 0.78 }}>
                      {`ISO Value: ${reelValue}`}
                    </text>
                  </GlassCardContent>
                </GlassCard>

                <GlassCard material={material} style={{ flexGrow: 1, flexShrink: 1, minWidth: 0 }}>
                  <GlassCardHeader>
                    <GlassCardTitle>Swap, Reveal & Gather Ripples</GlassCardTitle>
                    <GlassCardDescription>
                      Per-character GlassSwap, smooth width GlassReveal, and GPU gather/wave distortions.
                    </GlassCardDescription>
                  </GlassCardHeader>
                  <GlassCardContent>
                    <div style={{ display: "flex", flexDirection: "row", alignItems: "center", gap: 10 }}>
                      <GlassButton
                        size="md"
                        variant="prominent"
                        tint={0.78}
                        onClick={() => setSwapStage((s) => s + 1)}
                      >
                        <GlassSwap
                          swapKey={currentSwapLabel}
                          textStyle={{ color: "#ffffff", fontSize: 14, fontWeight: "600" }}
                        >
                          {currentSwapLabel}
                        </GlassSwap>
                      </GlassButton>

                      <GlassButton
                        size="sm"
                        onClick={() => setRevealOpen((v) => !v)}
                      >
                        {revealOpen ? "Collapse Reveal" : "Pin Reveals"}
                      </GlassButton>
                    </div>

                    <GlassButtonGroup
                      size="md"
                      material="tinted"
                      aria-label="Reveal Toolbar"
                      style={{ alignSelf: "flex-start" }}
                    >
                      <GlassButtonGroupItem
                        icon="★"
                        active={revealOpen}
                        onClick={() => toast.info("Starred optical sample")}
                      >
                        <GlassReveal open={revealOpen} word="Starred" keep={false} fontSize={13} color={ink} />
                      </GlassButtonGroupItem>
                      <GlassButtonGroupSeparator />
                      <GlassButtonGroupItem
                        icon="✎"
                        reveal="Edit"
                        onClick={() => toast("Opened inspector")}
                      />
                      <GlassButtonGroupSeparator />
                      <GlassButtonGroupItem
                        icon="↗"
                        reveal="Share"
                        onClick={() => toast.success("Copied bundle link")}
                      />
                    </GlassButtonGroup>

                    <div style={{ display: "flex", flexDirection: "row", flexWrap: "wrap", gap: 8, paddingTop: 6 }}>
                      <GlassButton
                        size="sm"
                        onLayout={(event) => {
                          if (
                            typeof event.x === "number" &&
                            typeof event.y === "number" &&
                            typeof event.width === "number" &&
                            typeof event.height === "number"
                          ) {
                            setGatherBtnBounds({
                              x: event.x,
                              y: event.y,
                              width: event.width,
                              height: event.height,
                            })
                          }
                        }}
                        onClick={() => {
                          const at = gatherBtnBounds
                            ? {
                                x: gatherBtnBounds.x + gatherBtnBounds.width * 0.5,
                                y: gatherBtnBounds.y + gatherBtnBounds.height * 0.5,
                              }
                            : undefined
                          gatherPage({ at })
                        }}
                      >
                        Gather Ripple
                      </GlassButton>

                      <GlassButton
                        size="sm"
                        onClick={() =>
                          sweepPage({
                            style: "orb",
                            from: "center",
                            work: wait(250),
                            colors: ["#06b6d4", "#3b82f6", "#8b5cf6", "#f8fafc"],
                          })
                        }
                      >
                        Orb Sweep
                      </GlassButton>

                      <GlassButton
                        size="sm"
                        onClick={() =>
                          sweepPage({
                            style: "wave",
                            from: "top",
                            work: wait(250),
                            colors: ["#06b6d4", "#3b82f6", "#8b5cf6", "#f8fafc"],
                          })
                        }
                      >
                        Top Wave
                      </GlassButton>

                      <GlassButton
                        size="sm"
                        onClick={() =>
                          sweepPage({
                            style: "wave",
                            from: "left",
                            work: wait(250),
                            colors: ["#10b981", "#38bdf8", "#818cf8", "#ffffff"],
                          })
                        }
                      >
                        Left Wave
                      </GlassButton>
                    </div>
                  </GlassCardContent>
                </GlassCard>
              </div>
            </GlassTabPanel>
          </GlassTabs>
        </GlassEffectContainer>

        <GlassToaster />
        <GlassSweepHost />
        <GlassGatherHost />
      </div>
    </GlassProvider>
  )
}

const isEntryPoint =
  typeof Bun !== "undefined"
    ? Bun.isStandaloneExecutable || Bun.main === import.meta.path
    : typeof process !== "undefined" && process.argv[1]?.endsWith("liquid-glass.tsx")

if (isEntryPoint) {
  render(<App />, {
    title: "Liquid Glass — GPUIX",
    width: 1040,
    height: 740,
    focus: process.env.GPUIX_BACKGROUND !== "1",
  })
}
