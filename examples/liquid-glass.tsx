import { useState } from "react"
import {
  GlassButton,
  GlassCard,
  GlassCardContent,
  GlassCardDescription,
  GlassCardFooter,
  GlassCardHeader,
  GlassCardTitle,
  GlassDialog,
  GlassDialogBackdrop,
  GlassDialogClose,
  GlassDialogDescription,
  GlassDialogPopup,
  GlassDialogPortal,
  GlassDialogTitle,
  GlassDialogTrigger,
  GlassLayer,
  GlassLens,
  GlassProvider,
  GlassRangeSlider,
  GlassSwitch,
  GlassTab,
  GlassTabList,
  GlassTabPanel,
  GlassTabs,
  render,
} from "@gpuix/react"
import type { GlassAppearance, GlassMaterial } from "@gpuix/react"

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

function App() {
  const [appearance, setAppearance] = useState<GlassAppearance>("light")
  const [material, setMaterial] = useState<GlassMaterial>("clear")
  const [activeTab, setActiveTab] = useState("optics")
  const [blur, setBlur] = useState(18)
  const [refract, setRefract] = useState(37)
  const [dispersion, setDispersion] = useState(14)
  const [count, setCount] = useState(0)

  const dark = appearance === "dark"
  const stripes = dark ? DARK_STRIPES : LIGHT_STRIPES

  return (
    <GlassProvider appearance={appearance}>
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

        <div
          style={{
            position: "absolute",
            top: 300,
            left: 0,
            right: 0,
            height: 22,
            backgroundColor: "#fbbf24",
            opacity: 0.9,
          }}
        />

        {/* Foreground interactive Liquid Glass showcase */}
        <div
          style={{
            position: "relative",
            width: "100%",
            height: "100%",
            display: "flex",
            flexDirection: "column",
            gap: 20,
            padding: 28,
          }}
        >
          <div
            style={{
              display: "flex",
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <GlassLayer
              material={material}
              blur={8}
              frost={0.08}
              style={{
                display: "flex",
                flexDirection: "row",
                alignItems: "center",
                gap: 12,
                paddingTop: 10,
                paddingBottom: 10,
                paddingLeft: 18,
                paddingRight: 18,
                borderRadius: 9999,
              }}
            >
              <text
                style={{
                  fontSize: 16,
                  fontWeight: "700",
                  color: dark ? "#f8fafc" : "#0f172a",
                }}
              >
                GPUIX Liquid Glass
              </text>
            </GlassLayer>

            <GlassLayer
              material="tinted"
              blur={12}
              frost={0.18}
              style={{
                display: "flex",
                flexDirection: "row",
                alignItems: "center",
                gap: 14,
                paddingTop: 8,
                paddingBottom: 8,
                paddingLeft: 14,
                paddingRight: 14,
                borderRadius: 9999,
              }}
            >
              <text style={{ fontSize: 13, color: dark ? "#f8fafc" : "#0f172a" }}>
                Dark Mode
              </text>
              <GlassSwitch
                checked={dark}
                onCheckedChange={(on) => setAppearance(on ? "dark" : "light")}
                aria-label="Dark Mode"
              />
              <text style={{ fontSize: 13, color: dark ? "#f8fafc" : "#0f172a" }}>
                Tinted
              </text>
              <GlassSwitch
                checked={material === "tinted"}
                onCheckedChange={(on) => setMaterial(on ? "tinted" : "clear")}
                aria-label="Tinted Material"
              />
            </GlassLayer>
          </div>

          {/* Cohesive pill button toolbar */}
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
              cohesion={18}
              cohesionGroup="toolbar"
              onClick={() => setCount((c) => c + 1)}
            >
              {`Pulses: ${count}`}
            </GlassButton>
            <GlassButton
              variant="prominent"
              cohesion={18}
              cohesionGroup="toolbar"
              onClick={() => {
                setBlur(18)
                setRefract(37)
                setDispersion(14)
              }}
            >
              Reset Optics
            </GlassButton>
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
                  <div
                    style={{
                      display: "flex",
                      flexDirection: "row",
                      justifyContent: "flex-end",
                      gap: 10,
                    }}
                  >
                    <GlassDialogClose>Done</GlassDialogClose>
                  </div>
                </GlassDialogPopup>
              </GlassDialogPortal>
            </GlassDialog>
          </div>

          {/* Tabs with sliding GlassLens */}
          <GlassTabs value={activeTab} onValueChange={setActiveTab}>
            <GlassTabList style={{ alignSelf: "flex-start" }}>
              <GlassLens />
              <GlassTab value="optics">Optics Tuner</GlassTab>
              <GlassTab value="materials">Materials</GlassTab>
            </GlassTabList>

            <GlassTabPanel value="optics">
              <div
                style={{
                  display: "flex",
                  flexDirection: "row",
                  gap: 20,
                  alignItems: "stretch",
                }}
              >
                <GlassCard material={material} style={{ width: 400 }}>
                  <GlassCardHeader>
                    <GlassCardTitle>Live Optical Parameters</GlassCardTitle>
                    <GlassCardDescription>
                      Adjust GPU blur, edge refraction pull, and chromatic dispersion on the preview
                      capsule.
                    </GlassCardDescription>
                  </GlassCardHeader>
                  <GlassCardContent>
                    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                      <text style={{ fontSize: 13 }}>
                        {`Frost Blur: ${blur}px`}
                      </text>
                      <GlassRangeSlider
                        value={blur}
                        min={0}
                        max={36}
                        onValueChange={setBlur}
                        aria-label="Frost Blur"
                        style={{ width: 340 }}
                      />
                    </div>
                    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                      <text style={{ fontSize: 13 }}>
                        {`Edge Refraction: ${refract}`}
                      </text>
                      <GlassRangeSlider
                        value={refract}
                        min={0}
                        max={70}
                        onValueChange={setRefract}
                        aria-label="Edge Refraction"
                        style={{ width: 340 }}
                      />
                    </div>
                    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                      <text style={{ fontSize: 13 }}>
                        {`Dispersion: ${(dispersion / 100).toFixed(2)}`}
                      </text>
                      <GlassRangeSlider
                        value={dispersion}
                        min={0}
                        max={40}
                        onValueChange={setDispersion}
                        aria-label="Dispersion"
                        style={{ width: 340 }}
                      />
                    </div>
                  </GlassCardContent>
                  <GlassCardFooter>
                    <GlassButton size="sm" onClick={() => setCount(0)}>
                      Clear Counter
                    </GlassButton>
                  </GlassCardFooter>
                </GlassCard>

                <GlassLayer
                  material={material}
                  bendMode="edge"
                  bevel={24}
                  blur={blur}
                  frost={blur > 0 ? Math.min(0.22, blur / 140) : 0}
                  refract={refract}
                  dispersion={dispersion / 100}
                  interactive
                  style={{
                    flexGrow: 1,
                    minHeight: 240,
                    borderRadius: 32,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <text
                    style={{
                      fontSize: 18,
                      fontWeight: "700",
                      color: dark ? "#f8fafc" : "#0f172a",
                    }}
                  >
                    Interactive Preview Lens
                  </text>
                </GlassLayer>
              </div>
            </GlassTabPanel>

            <GlassTabPanel value="materials">
              <div style={{ display: "flex", flexDirection: "row", gap: 16 }}>
                <GlassCard material="clear" elevation="medium" style={{ flexGrow: 1, flexBasis: 0, minWidth: 0 }}>
                  <GlassCardTitle>Clear Material</GlassCardTitle>
                  <GlassCardDescription>
                    Refracts and magnifies live backdrop stripes with surrounding mirror bounce.
                  </GlassCardDescription>
                </GlassCard>
                <GlassCard material="tinted" elevation="low" style={{ flexGrow: 1, flexBasis: 0, minWidth: 0 }}>
                  <GlassCardTitle>Tinted Material</GlassCardTitle>
                  <GlassCardDescription>
                    Foreground surface mix tuned for legible controls over busy backgrounds.
                  </GlassCardDescription>
                </GlassCard>
              </div>
            </GlassTabPanel>
          </GlassTabs>
        </div>
      </div>
    </GlassProvider>
  )
}

render(<App />, {
  title: "Liquid Glass — GPUIX",
  width: 960,
  height: 680,
  focus: process.env.GPUIX_BACKGROUND !== "1",
})
