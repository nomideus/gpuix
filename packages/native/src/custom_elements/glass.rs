use std::cell::RefCell;
use std::collections::HashMap;
use std::rc::Rc;

use gpui::prelude::*;
use gpui::{
    Bounds, Corners, DispatchPhase, ElementId, GlobalElementId, InspectorElementId, LayoutId,
    MouseButton, MouseMoveEvent, MouseUpEvent, Pixels, Point, ScaledPixels, Window,
};

use super::{CustomElement, CustomElementFactory, CustomRenderContext};
use crate::renderer::{
    apply_focus_visible, apply_interactive_styles, emit_event_full, emit_file_drop, emit_key_event,
    mouse_button_to_u32, point_to_xy, EventCallback, GpuixView,
};

const DESIGN_HEIGHT: f32 = 120.0;
const STUDIO_LIGHT_DIR: [f32; 2] = [0.707_106_77, -0.707_106_77];

// ── Physics primitives (ported from bilalgursen/liquid-glass) ────────

/// Critically/under-damped spring parameters.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Spring {
    pub stiffness: f32,
    pub damping: f32,
}

/// Scalar spring integrator state.
#[derive(Debug, Clone, Copy, Default, PartialEq)]
pub struct SpringState {
    pub value: f32,
    pub velocity: f32,
}

impl SpringState {
    pub const fn new(value: f32) -> Self {
        Self {
            value,
            velocity: 0.0,
        }
    }
}

pub const HOVER_X: Spring = Spring {
    stiffness: 600.0,
    damping: 28.0,
};
pub const HOVER_Y: Spring = Spring {
    stiffness: 320.0,
    damping: 20.0,
};
pub const PRESS: Spring = Spring {
    stiffness: 680.0,
    damping: 36.0,
};
pub const PULL_RETURN: Spring = Spring {
    stiffness: 460.0,
    damping: 24.0,
};

const LENS_TRAVEL: Spring = Spring {
    stiffness: 440.0,
    damping: 25.0,
};

// Separate X/Y jelly springs give organic liquid squash-and-stretch on press/release.
const JELLY_X: Spring = Spring {
    stiffness: 340.0,
    damping: 21.0,
};
const JELLY_Y: Spring = Spring {
    stiffness: 420.0,
    damping: 26.0,
};
const LIGHT_RAMP: Spring = Spring {
    stiffness: 560.0,
    damping: 38.0,
};
const LIGHT_DECAY: Spring = Spring {
    stiffness: 1150.0,
    damping: 62.0,
};

/// Advance a scalar spring toward `target` over `dt` seconds.
/// Returns `true` while the spring is still in motion.
pub fn step_spring(state: &mut SpringState, target: f32, spring: Spring, dt: f32) -> bool {
    let dt = dt.clamp(0.0, 0.05);
    if dt <= 0.0 {
        return (state.value - target).abs() > 1e-4 || state.velocity.abs() > 1e-4;
    }

    let steps = ((dt / (1.0 / 120.0)).ceil() as u32).max(1);
    let sub_dt = dt / steps as f32;
    for _ in 0..steps {
        let accel = (target - state.value) * spring.stiffness - state.velocity * spring.damping;
        state.velocity += accel * sub_dt;
        state.value += state.velocity * sub_dt;
    }

    if (state.value - target).abs() <= 1e-4 && state.velocity.abs() <= 1e-4 {
        state.value = target;
        state.velocity = 0.0;
        false
    } else {
        true
    }
}

/// Asymptotic rubber-band drag curve with `limit` upper bound.
pub fn rubber_band(offset: f32, limit: f32) -> f32 {
    if limit <= 0.0 || !offset.is_finite() {
        return 0.0;
    }
    let abs = offset.abs();
    ((abs * limit) / (abs + limit)) * offset.signum()
}

/// Tactile drag rubber-band with C0 deadband subtraction and smooth tanh asymptote.
fn rubber_band_drag(offset: f32, deadband: f32, limit: f32) -> f32 {
    if limit <= 0.0 || !offset.is_finite() {
        return 0.0;
    }
    let abs = offset.abs();
    if abs <= deadband {
        return 0.0;
    }
    let eff = abs - deadband;
    limit * (eff / (limit * 2.2)).tanh() * offset.signum()
}

/// Neighbor cohesion bridge softness in CSS px based on edge-to-edge gap.
pub fn cohesion_softness(gap_px: f32, reach_px: f32, max_softness: f32) -> f32 {
    if reach_px <= 0.0 || max_softness <= 0.0 || gap_px >= reach_px {
        return 0.0;
    }
    let t = (1.0 - (gap_px.max(0.0) / reach_px)).clamp(0.0, 1.0);
    t * t * max_softness
}

/// Subtle horizontal/vertical swell scales when a glass lens is pressed.
pub fn pressed_lens(press: f32, swell: f32) -> (f32, f32) {
    let p = press.clamp(0.0, 1.5);
    (1.0 + p * swell, 1.0 + p * swell * 0.85)
}

// ── Per-frame neighbor cohesion registry ─────────────────────────────

#[derive(Clone, Debug, PartialEq)]
pub struct GlassPaintedEntry {
    pub id: u64,
    pub group: String,
    pub body_bounds_css: Bounds<Pixels>,
    pub corner_radius_css: f32,
    pub field_radius_css: f32,
    pub bevel: f32,
}

#[derive(Default)]
pub struct GlassRegistryState {
    pub prev_frame: Vec<GlassPaintedEntry>,
    pub curr_frame: Vec<GlassPaintedEntry>,
}

impl GlassRegistryState {
    fn finish_frame(&mut self) -> bool {
        let changed = self.prev_frame != self.curr_frame;
        std::mem::swap(&mut self.prev_frame, &mut self.curr_frame);
        self.curr_frame.clear();
        changed
    }
}

pub type SharedGlassRegistry = Rc<RefCell<GlassRegistryState>>;

/// End-of-frame marker: removed or reshaped neighbours require a correction frame,
/// even when the surviving lenses did not move or animate.
pub fn glass_frame_finish(registry: SharedGlassRegistry) -> gpui::AnyElement {
    GlassFrameFinishElement { registry }.into_any_element()
}

struct GlassFrameFinishElement {
    registry: SharedGlassRegistry,
}

impl IntoElement for GlassFrameFinishElement {
    type Element = Self;

    fn into_element(self) -> Self::Element {
        self
    }
}

impl gpui::Element for GlassFrameFinishElement {
    type RequestLayoutState = ();
    type PrepaintState = ();

    fn id(&self) -> Option<ElementId> {
        None
    }

    fn source_location(&self) -> Option<&'static std::panic::Location<'static>> {
        None
    }

    fn request_layout(
        &mut self,
        _id: Option<&GlobalElementId>,
        _inspector_id: Option<&InspectorElementId>,
        window: &mut Window,
        cx: &mut gpui::App,
    ) -> (LayoutId, Self::RequestLayoutState) {
        let style = gpui::Style {
            position: gpui::Position::Absolute,
            size: gpui::size(gpui::px(0.0).into(), gpui::px(0.0).into()),
            ..Default::default()
        };
        (window.request_layout(style, [], cx), ())
    }

    fn prepaint(
        &mut self,
        _id: Option<&GlobalElementId>,
        _inspector_id: Option<&InspectorElementId>,
        _bounds: Bounds<Pixels>,
        _request_layout: &mut Self::RequestLayoutState,
        _window: &mut Window,
        _cx: &mut gpui::App,
    ) -> Self::PrepaintState {
    }

    fn paint(
        &mut self,
        _id: Option<&GlobalElementId>,
        _inspector_id: Option<&InspectorElementId>,
        _bounds: Bounds<Pixels>,
        _request_layout: &mut Self::RequestLayoutState,
        _prepaint: &mut Self::PrepaintState,
        window: &mut Window,
        _cx: &mut gpui::App,
    ) {
        if self.registry.borrow_mut().finish_frame() {
            window.request_animation_frame();
        }
    }
}

fn edge_gap_px(a: Bounds<Pixels>, b: Bounds<Pixels>) -> f32 {
    let ax0 = f32::from(a.origin.x);
    let ay0 = f32::from(a.origin.y);
    let ax1 = ax0 + f32::from(a.size.width);
    let ay1 = ay0 + f32::from(a.size.height);

    let bx0 = f32::from(b.origin.x);
    let by0 = f32::from(b.origin.y);
    let bx1 = bx0 + f32::from(b.size.width);
    let by1 = by0 + f32::from(b.size.height);

    let dx = (bx0 - ax1).max(ax0 - bx1).max(0.0);
    let dy = (by0 - ay1).max(ay0 - by1).max(0.0);
    (dx * dx + dy * dy).sqrt()
}

fn select_cohesion_neighbors(
    id: u64,
    group: &str,
    self_bounds_css: Bounds<Pixels>,
    cohesion: f32,
    unit_css: f32,
    registry: &SharedGlassRegistry,
) -> (u32, [[f32; 4]; 4], [[f32; 4]; 4], f32) {
    let mut near_box = [[0.0; 4]; 4];
    let mut near_shape = [[0.0; 4]; 4];
    if cohesion <= 0.0 || group.is_empty() {
        return (0, near_box, near_shape, 0.0);
    }

    let reach_px = (cohesion * 2.5).max(32.0);
    let state = registry.borrow();

    // Prefer current-frame entries when available so first-frame order still
    // sees earlier siblings, and fall back to previous frame otherwise.
    let mut candidates: Vec<(&GlassPaintedEntry, f32)> = Vec::new();
    let mut seen_ids = Vec::new();
    for entry in state.curr_frame.iter().chain(state.prev_frame.iter()) {
        if entry.id == id || entry.group != group || seen_ids.contains(&entry.id) {
            continue;
        }
        seen_ids.push(entry.id);
        let gap = edge_gap_px(self_bounds_css, entry.body_bounds_css);
        if gap < reach_px {
            candidates.push((entry, gap));
        }
    }

    candidates.sort_by(|a, b| a.1.total_cmp(&b.1));
    candidates.truncate(4);

    let self_cx = f32::from(self_bounds_css.origin.x) + f32::from(self_bounds_css.size.width) * 0.5;
    let self_cy =
        f32::from(self_bounds_css.origin.y) + f32::from(self_bounds_css.size.height) * 0.5;
    let mut max_bridge_px = 0.0f32;

    for (index, (other, gap)) in candidates.iter().enumerate() {
        let softness_px = cohesion_softness(*gap, reach_px, cohesion);
        max_bridge_px = max_bridge_px.max(softness_px);
        let other_cx = f32::from(other.body_bounds_css.origin.x)
            + f32::from(other.body_bounds_css.size.width) * 0.5;
        let other_cy = f32::from(other.body_bounds_css.origin.y)
            + f32::from(other.body_bounds_css.size.height) * 0.5;
        let other_hx = (f32::from(other.body_bounds_css.size.width) * 0.5).max(0.5);
        let other_hy = (f32::from(other.body_bounds_css.size.height) * 0.5).max(0.5);

        near_box[index] = [
            (other_cx - self_cx) / unit_css,
            (other_cy - self_cy) / unit_css,
            other_hx / unit_css,
            other_hy / unit_css,
        ];
        near_shape[index] = [
            other.corner_radius_css / unit_css,
            other.field_radius_css / unit_css,
            softness_px / unit_css,
            other.bevel,
        ];
    }

    (candidates.len() as u32, near_box, near_shape, max_bridge_px)
}

// ── Props & Optical Configuration ────────────────────────────────────

const SUPPORTED_PROPS: &[&str] = &[
    "material",
    "bendMode",
    "optics",
    "frost",
    "blur",
    "blurMix",
    "refract",
    "magnify",
    "dispersion",
    "band",
    "bevel",
    "blurCenter",
    "blurEdge",
    "bendCurve",
    "edgeBand",
    "edgeClear",
    "radial",
    "bezelDepth",
    "bezelBend",
    "bezelZoom",
    "bezelShine",
    "strength",
    "saturation",
    "rim",
    "rimWidth",
    "fresnel",
    "innerShading",
    "topReflection",
    "caustic",
    "mirror",
    "tintColor",
    "tintAlpha",
    "surfaceColor",
    "borderColor",
    "borderWidth",
    "outlineColor",
    "outlineWidth",
    "shadowOpacity",
    "shadowSoftness",
    "shadowOffset",
    "shadowFlush",
    "reducedMotion",
    "reducedTransparency",
    "motionPosition",
    "interactive",
    "pressScale",
    "pressGlow",
    "cursorLight",
    "pull",
    "cohesion",
    "cohesionGroup",
    "droplets",
    "pressed",
    "hovered",
    "disabled",
    "tabIndex",
    "role",
    "aria-label",
    "aria-labelledby",
    "aria-describedby",
    "aria-checked",
    "aria-selected",
    "aria-pressed",
    "aria-expanded",
    "aria-disabled",
    "aria-hidden",
    "aria-modal",
    "aria-valuemin",
    "aria-valuemax",
    "aria-valuenow",
    "aria-valuetext",
];

const SUPPORTED_EVENTS: &[&str] = &[
    "click",
    "auxClick",
    "mouseDown",
    "mouseUp",
    "mouseMove",
    "mouseEnter",
    "mouseLeave",
    "mouseDownOutside",
    "keyDown",
    "keyUp",
    "focus",
    "blur",
    "layout",
    "fileDrop",
];

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum GlassMaterial {
    Clear,
    Tinted,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum GlassBendMode {
    Edge,
    Radial,
    Bezel,
}

impl GlassBendMode {
    fn as_u32(self) -> u32 {
        match self {
            Self::Edge => gpui::LiquidGlass::BEND_EDGE,
            Self::Radial => gpui::LiquidGlass::BEND_RADIAL,
            Self::Bezel => gpui::LiquidGlass::BEND_BEZEL,
        }
    }
}

#[derive(Clone, Debug, PartialEq)]
pub struct GlassDropletConfig {
    pub x: f32,
    pub y: f32,
    pub hx: f32,
    pub hy: f32,
    pub corner_radius: f32,
    pub softness: f32,
    pub bevel: Option<f32>,
}

#[derive(Clone, Debug)]
pub struct GlassConfig {
    pub material: GlassMaterial,
    pub bend_mode: GlassBendMode,
    pub frost: Option<f32>,
    pub blur: Option<f32>,
    pub blur_mix: f32,
    pub refract: Option<f32>,
    pub magnify: f32,
    pub dispersion: f32,
    pub band: Option<f32>,
    pub bevel: f32,
    pub blur_center: f32,
    pub blur_edge: f32,
    pub bend_curve: f32,
    pub edge_band: f32,
    pub edge_clear: f32,
    pub radial: f32,
    pub bezel_depth: f32,
    pub bezel_bend: f32,
    pub bezel_zoom: f32,
    pub bezel_shine: f32,
    pub strength: f32,
    pub saturation: f32,
    pub rim: f32,
    pub rim_width: f32,
    pub fresnel: f32,
    pub inner_shading: f32,
    pub top_reflection: f32,
    pub caustic: f32,
    pub mirror: f32,
    pub tint_color: Option<[f32; 4]>,
    pub tint_alpha: Option<f32>,
    pub surface_color: [f32; 4],
    pub border_color: Option<[f32; 4]>,
    pub border_width: Option<f32>,
    pub outline_color: Option<[f32; 4]>,
    pub outline_width: Option<f32>,
    pub shadow_opacity: Option<f32>,
    pub shadow_softness: f32,
    pub shadow_offset: f32,
    pub shadow_flush: bool,
    pub interactive: bool,
    pub press_scale: f32,
    pub press_glow: f32,
    pub cursor_light: bool,
    pub pull: f32,
    pub cohesion: f32,
    pub cohesion_group: Option<String>,
    pub droplets: Vec<GlassDropletConfig>,
    pub pressed: Option<bool>,
    pub hovered: Option<bool>,
    pub disabled: bool,
    pub reduced_motion: bool,
    pub reduced_transparency: bool,
    pub motion_position: Option<[f32; 2]>,
}

impl Default for GlassConfig {
    fn default() -> Self {
        Self {
            material: GlassMaterial::Clear,
            bend_mode: GlassBendMode::Edge,
            frost: None,
            blur: None,
            blur_mix: 1.0,
            refract: None,
            magnify: 0.0,
            dispersion: 0.12,
            band: None,
            bevel: 62.0,
            blur_center: 0.0,
            blur_edge: 0.0,
            bend_curve: 1.6,
            edge_band: 0.35,
            edge_clear: 0.65,
            radial: 0.03,
            bezel_depth: 12.0,
            bezel_bend: 10.0,
            bezel_zoom: 1.05,
            bezel_shine: 0.0,
            strength: 1.0,
            saturation: 1.18,
            rim: 1.0,
            rim_width: 1.0,
            fresnel: 1.0,
            inner_shading: 0.0,
            top_reflection: 1.0,
            caustic: 1.0,
            mirror: 0.0,
            tint_color: None,
            tint_alpha: None,
            surface_color: [0.96, 0.97, 0.99, 1.0],
            border_color: None,
            border_width: None,
            outline_color: None,
            outline_width: None,
            shadow_opacity: None,
            shadow_softness: 34.0,
            shadow_offset: 22.0,
            shadow_flush: false,
            interactive: false,
            press_scale: 0.055,
            press_glow: 0.28,
            cursor_light: true,
            pull: 6.0,
            cohesion: 0.0,
            cohesion_group: None,
            droplets: Vec::new(),
            pressed: None,
            hovered: None,
            disabled: false,
            reduced_motion: false,
            reduced_transparency: false,
            motion_position: None,
        }
    }
}

impl GlassConfig {
    fn from_raw_props(raw: &HashMap<String, serde_json::Value>) -> Self {
        let defaults = Self::default();
        let mut config = defaults.clone();
        if let Some(serde_json::Value::Object(optics)) = raw.get("optics") {
            for (k, v) in optics {
                config.apply_key(k, v, &defaults);
            }
        }
        for (k, v) in raw {
            if k != "optics" {
                config.apply_key(k, v, &defaults);
            }
        }
        config
    }

    fn apply_key(&mut self, key: &str, value: &serde_json::Value, defaults: &Self) {
        match key {
            "material" => {
                self.material = match value.as_str() {
                    Some("tinted") => GlassMaterial::Tinted,
                    _ => GlassMaterial::Clear,
                };
            }
            "bendMode" => {
                self.bend_mode = match value.as_str() {
                    Some("radial") => GlassBendMode::Radial,
                    Some("bezel") => GlassBendMode::Bezel,
                    _ => GlassBendMode::Edge,
                };
            }
            "frost" => self.frost = opt_f32(value),
            "blur" => self.blur = opt_f32(value),
            "blurMix" => self.blur_mix = val_f32(value, defaults.blur_mix),
            "refract" => self.refract = opt_f32(value),
            "magnify" => self.magnify = val_f32(value, defaults.magnify),
            "dispersion" => self.dispersion = val_f32(value, defaults.dispersion),
            "band" => self.band = opt_f32(value),
            "bevel" => self.bevel = val_f32(value, defaults.bevel),
            "blurCenter" => self.blur_center = val_f32(value, defaults.blur_center),
            "blurEdge" => self.blur_edge = val_f32(value, defaults.blur_edge),
            "bendCurve" => self.bend_curve = val_f32(value, defaults.bend_curve),
            "edgeBand" => self.edge_band = val_f32(value, defaults.edge_band),
            "edgeClear" => self.edge_clear = val_f32(value, defaults.edge_clear),
            "radial" => self.radial = val_f32(value, defaults.radial),
            "bezelDepth" => self.bezel_depth = val_f32(value, defaults.bezel_depth),
            "bezelBend" => self.bezel_bend = val_f32(value, defaults.bezel_bend),
            "bezelZoom" => self.bezel_zoom = val_f32(value, defaults.bezel_zoom),
            "bezelShine" => self.bezel_shine = val_f32(value, defaults.bezel_shine),
            "strength" => self.strength = val_f32(value, defaults.strength),
            "saturation" => self.saturation = val_f32(value, defaults.saturation),
            "rim" => self.rim = val_f32(value, defaults.rim),
            "rimWidth" => self.rim_width = val_f32(value, defaults.rim_width),
            "fresnel" => self.fresnel = val_f32(value, defaults.fresnel),
            "innerShading" => self.inner_shading = val_f32(value, defaults.inner_shading),
            "topReflection" => self.top_reflection = val_f32(value, defaults.top_reflection),
            "caustic" => self.caustic = val_f32(value, defaults.caustic),
            "mirror" => self.mirror = val_f32(value, defaults.mirror),
            "tintColor" => self.tint_color = opt_rgba(value),
            "tintAlpha" => self.tint_alpha = opt_f32(value),
            "surfaceColor" => {
                if let Some(rgba) = opt_rgba(value) {
                    self.surface_color = rgba;
                }
            }
            "borderColor" => self.border_color = opt_rgba(value),
            "borderWidth" => self.border_width = opt_f32(value),
            "outlineColor" => self.outline_color = opt_rgba(value),
            "outlineWidth" => self.outline_width = opt_f32(value),
            "shadowOpacity" => self.shadow_opacity = opt_f32(value),
            "shadowSoftness" => self.shadow_softness = val_f32(value, defaults.shadow_softness),
            "shadowOffset" => self.shadow_offset = val_f32(value, defaults.shadow_offset),
            "shadowFlush" => self.shadow_flush = value.as_bool().unwrap_or(defaults.shadow_flush),
            "interactive" => self.interactive = value.as_bool().unwrap_or(defaults.interactive),
            "pressScale" => self.press_scale = val_f32(value, defaults.press_scale),
            "pressGlow" => self.press_glow = val_f32(value, defaults.press_glow),
            "cursorLight" => self.cursor_light = value.as_bool().unwrap_or(defaults.cursor_light),
            "pull" => self.pull = val_f32(value, defaults.pull),
            "cohesion" => self.cohesion = val_f32(value, defaults.cohesion),
            "cohesionGroup" => {
                self.cohesion_group = value
                    .as_str()
                    .filter(|s| !s.is_empty())
                    .map(ToString::to_string)
            }
            "droplets" => {
                self.droplets = value
                    .as_array()
                    .map(|items| {
                        items
                            .iter()
                            .filter_map(|item| {
                                let x = item.get("x").and_then(opt_f32)?;
                                let y = item.get("y").and_then(opt_f32)?;
                                let radius = item.get("radius").and_then(opt_f32);
                                let hx = item
                                    .get("width")
                                    .and_then(opt_f32)
                                    .map(|w| w * 0.5)
                                    .or(radius)
                                    .unwrap_or(16.0)
                                    .max(0.5);
                                let hy = item
                                    .get("height")
                                    .and_then(opt_f32)
                                    .map(|h| h * 0.5)
                                    .or(radius)
                                    .unwrap_or(hx)
                                    .max(0.5);
                                let corner_radius = item
                                    .get("cornerRadius")
                                    .and_then(opt_f32)
                                    .or(radius)
                                    .unwrap_or_else(|| hx.min(hy))
                                    .clamp(0.0, hx.min(hy));
                                let softness = item
                                    .get("softness")
                                    .and_then(opt_f32)
                                    .unwrap_or(14.0)
                                    .max(0.0);
                                let bevel = item.get("bevel").and_then(opt_f32);
                                Some(GlassDropletConfig {
                                    x,
                                    y,
                                    hx,
                                    hy,
                                    corner_radius,
                                    softness,
                                    bevel,
                                })
                            })
                            .take(4)
                            .collect()
                    })
                    .unwrap_or_default();
            }
            "pressed" => self.pressed = value.as_bool(),
            "hovered" => self.hovered = value.as_bool(),
            "disabled" => self.disabled = value.as_bool().unwrap_or(defaults.disabled),
            "reducedMotion" => self.reduced_motion = value.as_bool().unwrap_or(false),
            "reducedTransparency" => self.reduced_transparency = value.as_bool().unwrap_or(false),
            "motionPosition" => {
                self.motion_position = value
                    .get("x")
                    .and_then(opt_f32)
                    .zip(value.get("y").and_then(opt_f32))
                    .map(|(x, y)| [x, y]);
            }
            _ => {}
        }
    }

    fn effective_cohesion_group(&self) -> Option<&str> {
        if self.cohesion <= 0.0 {
            return None;
        }
        Some(self.cohesion_group.as_deref().unwrap_or("default"))
    }
}

fn opt_f32(value: &serde_json::Value) -> Option<f32> {
    value.as_f64().map(|v| v as f32).filter(|v| v.is_finite())
}

fn val_f32(value: &serde_json::Value, fallback: f32) -> f32 {
    opt_f32(value).unwrap_or(fallback)
}

fn opt_rgba(value: &serde_json::Value) -> Option<[f32; 4]> {
    value
        .as_str()
        .and_then(crate::color::parse_color_rgba)
        .map(|c| [c.r, c.g, c.b, c.a])
}

// ── Per-element interaction & spring state ───────────────────────────

#[derive(Default)]
struct GlassAnimState {
    hovered: bool,
    pressed_pointer: bool,
    drag_origin: Option<Point<Pixels>>,
    cursor_pos: Option<Point<Pixels>>,
    last_bounds_css: Option<Bounds<Pixels>>,
    press_spring: SpringState,
    press_y_spring: SpringState,
    light_spring: SpringState,
    hover_x_spring: SpringState,
    hover_y_spring: SpringState,
    pull_x_spring: SpringState,
    pull_y_spring: SpringState,
    position_springs: Option<[SpringState; 2]>,
    last_tick: Option<web_time::Instant>,
}

impl GlassAnimState {
    fn step(&mut self, config: &GlassConfig, now: web_time::Instant) -> bool {
        let dt = match self.last_tick.replace(now) {
            Some(prev) => now.saturating_duration_since(prev).as_secs_f32(),
            None => 0.0,
        };
        let mut moving = false;
        if let Some(target) = config.motion_position {
            if config.reduced_motion || config.disabled {
                self.position_springs = Some(target.map(SpringState::new));
            } else {
                let position = self
                    .position_springs
                    .get_or_insert_with(|| target.map(SpringState::new));
                for (spring, target) in position.iter_mut().zip(target) {
                    let active = step_spring(spring, target, LENS_TRAVEL, dt);
                    // Position is in pixels, not normalized press units. f32 rounding
                    // can otherwise leave a settled lens scheduling frames forever.
                    if (spring.value - target).abs() <= 0.01 && spring.velocity.abs() <= 0.01 {
                        *spring = SpringState::new(target);
                    } else {
                        moving |= active;
                    }
                }
            }
        } else {
            self.position_springs = None;
        }

        let active_hover = if config.disabled {
            false
        } else {
            config.hovered.unwrap_or(self.hovered)
        };
        let active_press = if config.disabled {
            false
        } else {
            config.pressed.unwrap_or(self.pressed_pointer)
        };

        let target_press = if active_press { 1.0 } else { 0.0 };
        let target_light = if active_press {
            1.0
        } else if active_hover && config.interactive {
            0.35
        } else {
            0.0
        };
        if config.reduced_motion {
            self.press_spring = SpringState::new(target_press);
            self.press_y_spring = SpringState::new(target_press);
            self.light_spring = SpringState::new(target_light);
            self.hover_x_spring = SpringState::default();
            self.hover_y_spring = SpringState::default();
            self.pull_x_spring = SpringState::default();
            self.pull_y_spring = SpringState::default();
            return false;
        }
        let (target_hx, target_hy) = if active_hover && !active_press {
            (0.018, 0.014)
        } else {
            (0.0, 0.0)
        };

        let (target_px, target_py) = if config.interactive
            && !config.disabled
            && self.pressed_pointer
            && config.pull > 0.0
        {
            if let (Some(origin), Some(cursor)) = (self.drag_origin, self.cursor_pos) {
                (
                    rubber_band_drag(f32::from(cursor.x) - f32::from(origin.x), 3.0, config.pull),
                    rubber_band_drag(f32::from(cursor.y) - f32::from(origin.y), 3.0, config.pull),
                )
            } else {
                (0.0, 0.0)
            }
        } else {
            (0.0, 0.0)
        };

        let light_spring_cfg = if target_light > self.light_spring.value {
            LIGHT_RAMP
        } else {
            LIGHT_DECAY
        };
        moving |= step_spring(&mut self.press_spring, target_press, JELLY_X, dt);
        moving |= step_spring(&mut self.press_y_spring, target_press, JELLY_Y, dt);
        moving |= step_spring(&mut self.light_spring, target_light, light_spring_cfg, dt);
        moving |= step_spring(&mut self.hover_x_spring, target_hx, HOVER_X, dt);
        moving |= step_spring(&mut self.hover_y_spring, target_hy, HOVER_Y, dt);
        moving |= step_spring(&mut self.pull_x_spring, target_px, PULL_RETURN, dt);
        moving |= step_spring(&mut self.pull_y_spring, target_py, PULL_RETURN, dt);
        moving
    }
}

fn resolved_corner_radii_css(
    style: Option<&crate::style::StyleDesc>,
    body_w_css: f32,
    body_h_css: f32,
) -> Corners<f32> {
    let max_r = (body_w_css.min(body_h_css) * 0.5 - 0.5).max(0.0);
    let base = style
        .and_then(|s| s.border_radius)
        .map(|r| r as f32)
        .unwrap_or(16.0);
    let clamp_r = |opt: Option<f64>| opt.map(|v| v as f32).unwrap_or(base).clamp(0.0, max_r);
    Corners {
        top_left: clamp_r(style.and_then(|s| s.border_top_left_radius)),
        top_right: clamp_r(style.and_then(|s| s.border_top_right_radius)),
        bottom_right: clamp_r(style.and_then(|s| s.border_bottom_right_radius)),
        bottom_left: clamp_r(style.and_then(|s| s.border_bottom_left_radius)),
    }
}

#[allow(clippy::too_many_arguments)]
fn build_liquid_glass_primitive(
    id: u64,
    bounds_css: Bounds<Pixels>,
    viewport_size_css: gpui::Size<Pixels>,
    scale: f32,
    opacity: f32,
    style: Option<&crate::style::StyleDesc>,
    config: &GlassConfig,
    anim: &GlassAnimState,
    registry: &SharedGlassRegistry,
) -> gpui::LiquidGlass {
    let base_w = f32::from(bounds_css.size.width).max(1.0);
    let base_h = f32::from(bounds_css.size.height).max(1.0);
    // Component-local targets exclude scrolling/window movement from the velocity signal.
    let (offset, velocity) = match (config.motion_position, anim.position_springs) {
        (Some(target), Some(position)) if !config.reduced_motion && !config.disabled => (
            [position[0].value - target[0], position[1].value - target[1]],
            [position[0].velocity, position[1].velocity],
        ),
        _ => ([0.0; 2], [0.0; 2]),
    };
    let stretch = velocity.map(|speed| (speed.abs() * 0.00016).min(0.12));
    let travel = (velocity[0].hypot(velocity[1]) / 600.0).min(1.0);
    let aspect = (base_w / base_h).clamp(1.0, 6.0);
    let x_swell_scale = config.press_scale / aspect.powf(0.35);
    let y_swell_scale = config.press_scale * 0.92;
    let swell_x = 1.0 + anim.press_spring.value.clamp(-0.25, 1.5) * x_swell_scale;
    let swell_y = 1.0 + anim.press_y_spring.value.clamp(-0.25, 1.5) * y_swell_scale;
    let (pull_norm_x, pull_norm_y) = if config.pull > 0.0 {
        (
            (anim.pull_x_spring.value.abs() / config.pull).min(1.0),
            (anim.pull_y_spring.value.abs() / config.pull).min(1.0),
        )
    } else {
        (0.0, 0.0)
    };
    let pull_stretch_x =
        (pull_norm_x * 0.05 + anim.pull_x_spring.velocity.abs() * 0.00016).min(0.10);
    let pull_stretch_y =
        (pull_norm_y * 0.05 + anim.pull_y_spring.velocity.abs() * 0.00016).min(0.10);
    let total_stretch_x = (stretch[0] + pull_stretch_x).min(0.12);
    let total_stretch_y = (stretch[1] + pull_stretch_y).min(0.12);
    let scale_x = (swell_x + anim.hover_x_spring.value + total_stretch_x - total_stretch_y * 0.50)
        .clamp(0.84, 1.28);
    let scale_y = (swell_y + anim.hover_y_spring.value + total_stretch_y - total_stretch_x * 0.50)
        .clamp(0.84, 1.28);

    let body_w_css = (base_w * scale_x).max(1.0);
    let body_h_css = (base_h * scale_y).max(1.0);
    let body_x_css = f32::from(bounds_css.origin.x) - (body_w_css - base_w) * 0.5
        + anim.pull_x_spring.value
        + offset[0];
    let body_y_css = f32::from(bounds_css.origin.y) - (body_h_css - base_h) * 0.5
        + anim.pull_y_spring.value
        + offset[1];
    let body_bounds_css = Bounds {
        origin: gpui::point(gpui::px(body_x_css), gpui::px(body_y_css)),
        size: gpui::size(gpui::px(body_w_css), gpui::px(body_h_css)),
    };

    let unit_css = (body_h_css / DESIGN_HEIGHT).max(1e-4);
    let unit = unit_css * scale;
    let device_px = 1.0 / unit;
    let css_px = 1.0 / unit_css;
    let max_bevel_css = 30.0_f32.min(body_w_css.min(body_h_css) * 0.45).max(2.0);
    let bevel = config
        .bevel
        .max(2.0)
        .min(max_bevel_css / unit_css)
        .max(2.0);

    let corners_css = resolved_corner_radii_css(style, body_w_css, body_h_css);
    let band_du = match config.bend_mode {
        GlassBendMode::Bezel if config.bezel_depth > 0.0 => config.bezel_depth / unit_css,
        _ => config.band.unwrap_or(0.0).max(0.0) / unit_css,
    };
    let max_field_r = (body_w_css.min(body_h_css) * 0.5 - 0.5).max(0.0);
    let min_field_css = band_du * unit_css;
    let field_corners_css = Corners {
        top_left: corners_css.top_left.max(min_field_css).min(max_field_r),
        top_right: corners_css.top_right.max(min_field_css).min(max_field_r),
        bottom_right: corners_css.bottom_right.max(min_field_css).min(max_field_r),
        bottom_left: corners_css.bottom_left.max(min_field_css).min(max_field_r),
    };

    let body_center_css_x = body_x_css + body_w_css * 0.5;
    let body_center_css_y = body_y_css + body_h_css * 0.5;

    let avg_corner_css = (corners_css.top_left
        + corners_css.top_right
        + corners_css.bottom_right
        + corners_css.bottom_left)
        * 0.25;
    let avg_field_css = (field_corners_css.top_left
        + field_corners_css.top_right
        + field_corners_css.bottom_right
        + field_corners_css.bottom_left)
        * 0.25;

    let border_width_css = config
        .border_width
        .or_else(|| style.and_then(|s| s.border_width).map(|w| w as f32))
        .unwrap_or(1.0)
        .max(0.0);
    let border_color = config
        .border_color
        .or_else(|| {
            style
                .and_then(|s| s.border_color.as_deref())
                .and_then(crate::color::parse_color_rgba)
                .map(|c| [c.r, c.g, c.b, c.a])
        })
        .unwrap_or([1.0, 1.0, 1.0, 0.35]);
    let outline_color = config
        .outline_color
        .or_else(|| {
            style
                .and_then(|s| s.outline_color.as_deref())
                .and_then(crate::color::parse_color_rgba)
                .map(|c| [c.r, c.g, c.b, c.a])
        })
        .unwrap_or([1.0, 1.0, 1.0, 0.16]);

    if config.reduced_transparency {
        // The opaque fallback paints only the body, its corners, surface, and edge, so
        // skip the optics. Cohesion is already off for reduced transparency.
        let body_bounds = body_bounds_css.scale(scale);
        return gpui::LiquidGlass {
            bounds: body_bounds,
            body_bounds,
            corner_radii: Corners {
                top_left: ScaledPixels(corners_css.top_left * scale),
                top_right: ScaledPixels(corners_css.top_right * scale),
                bottom_right: ScaledPixels(corners_css.bottom_right * scale),
                bottom_left: ScaledPixels(corners_css.bottom_left * scale),
            },
            surface_color: config.surface_color,
            border_color,
            outline_color,
            metrics: [unit, device_px, css_px, bevel],
            lighting_b: [0.0, 0.0, 0.0, border_width_css / unit_css],
            opacity: opacity.clamp(0.0, 1.0),
            ..Default::default()
        };
    }

    let (mut near_count, mut near_box, mut near_shape, mut max_bridge_px) =
        if let Some(group) = config.effective_cohesion_group() {
            let res = select_cohesion_neighbors(
                id,
                group,
                body_bounds_css,
                config.cohesion,
                unit_css,
                registry,
            );
            let mut state = registry.borrow_mut();
            state.curr_frame.push(GlassPaintedEntry {
                id,
                group: group.to_string(),
                body_bounds_css,
                corner_radius_css: avg_corner_css,
                field_radius_css: avg_field_css,
                bevel,
            });
            res
        } else {
            (0, [[0.0; 4]; 4], [[0.0; 4]; 4], 0.0)
        };
    let sibling_near_count = near_count.min(4);

    let mut extra_min_x_css = 0.0f32;
    let mut extra_min_y_css = 0.0f32;
    let mut extra_max_x_css = 0.0f32;
    let mut extra_max_y_css = 0.0f32;
    let half_body_w_css = body_w_css * 0.5;
    let half_body_h_css = body_h_css * 0.5;

    for droplet in config.droplets.iter() {
        let slot = near_count as usize;
        if slot >= 4 {
            break;
        }
        let max_drop_field = (droplet.hx.min(droplet.hy) - 0.5).max(0.0);
        let field_r_css = droplet.corner_radius.max(min_field_css).min(max_drop_field);
        near_box[slot] = [
            droplet.x / unit_css,
            droplet.y / unit_css,
            droplet.hx / unit_css,
            droplet.hy / unit_css,
        ];
        near_shape[slot] = [
            droplet.corner_radius / unit_css,
            field_r_css / unit_css,
            droplet.softness / unit_css,
            droplet.bevel.unwrap_or(bevel).max(2.0),
        ];
        near_count += 1;
        max_bridge_px = max_bridge_px.max(droplet.softness);

        let left_reach = (droplet.x - droplet.hx - droplet.softness) + half_body_w_css;
        let right_reach = (droplet.x + droplet.hx + droplet.softness) - half_body_w_css;
        let top_reach = (droplet.y - droplet.hy - droplet.softness) + half_body_h_css;
        let bottom_reach = (droplet.y + droplet.hy + droplet.softness) - half_body_h_css;
        if left_reach < 0.0 {
            extra_min_x_css = extra_min_x_css.max(-left_reach);
        }
        if right_reach > 0.0 {
            extra_max_x_css = extra_max_x_css.max(right_reach);
        }
        if top_reach < 0.0 {
            extra_min_y_css = extra_min_y_css.max(-top_reach);
        }
        if bottom_reach > 0.0 {
            extra_max_y_css = extra_max_y_css.max(bottom_reach);
        }
    }

    let is_clear = config.material == GlassMaterial::Clear;
    let strength = config.strength.clamp(0.0, 2.0);

    // Both materials refract the backdrop, as Liquid Glass does: tinted is
    // frosted glass with a tint over it, never an opaque surface.
    let mut flags = gpui::LiquidGlass::FLAG_TEXTURED;
    if !is_clear {
        flags |= gpui::LiquidGlass::FLAG_TINTED;
    }
    if config.shadow_flush {
        flags |= gpui::LiquidGlass::FLAG_SHADOW_FLUSH;
    }
    if config.cursor_light {
        flags |= gpui::LiquidGlass::FLAG_CURSOR_LIGHT;
    }
    let outline_width_css = config
        .outline_width
        .or_else(|| style.and_then(|s| s.outline_width).map(|w| w as f32))
        .unwrap_or(0.0)
        .max(0.0);
    if outline_width_css > 0.0 {
        flags |= gpui::LiquidGlass::FLAG_HAS_OUTLINE;
    }
    if config.mirror > 0.0 {
        flags |= gpui::LiquidGlass::FLAG_MIRROR_ENABLED;
    }
    for slot in 0..sibling_near_count {
        flags |= gpui::LiquidGlass::flag_near_sibling(slot);
    }

    let default_refract = match config.bend_mode {
        GlassBendMode::Radial => 28.0,
        _ => 37.0,
    };
    let refract = config.refract.unwrap_or(default_refract);
    let frost_blur_css = config.blur.unwrap_or(match config.bend_mode {
        GlassBendMode::Radial => 18.0,
        // Tinted glass blurs what it covers, so text over it stays legible.
        _ if !is_clear => 12.0,
        _ => 0.0,
    });
    let frost_cover = config
        .frost
        .unwrap_or(if is_clear { 0.0 } else { 0.25 })
        .clamp(0.0, 1.0);

    let default_tint = if is_clear {
        [1.0, 1.0, 1.0, 0.06]
    } else {
        [0.92, 0.95, 1.0, 0.24]
    };
    let mut tint_color = config.tint_color.unwrap_or(default_tint);
    if let Some(alpha) = config.tint_alpha {
        tint_color[3] = alpha.clamp(0.0, 1.0);
    }

    let shadow_opacity = config
        .shadow_opacity
        .unwrap_or(if is_clear { 0.14 } else { 0.1 });
    let shadow_softness = config
        .shadow_softness
        .max(1.0)
        .min(28.0 / unit_css)
        .max(1.0);
    let shadow_offset = config
        .shadow_offset
        .clamp(-16.0 / unit_css, 16.0 / unit_css);

    let mut light_dir = STUDIO_LIGHT_DIR;
    let mut light_mix = 0.2;
    let mut pointer_light = [0.0; 4];
    let _active_hover = !config.disabled && config.hovered.unwrap_or(anim.hovered);
    let active_press = !config.disabled && config.pressed.unwrap_or(anim.pressed_pointer);

    if let Some(cursor) = anim.cursor_pos {
        let dx_css = f32::from(cursor.x) - body_center_css_x;
        let dy_css = f32::from(cursor.y) - body_center_css_y;
        let len = (dx_css * dx_css + dy_css * dy_css).sqrt();
        if len > 1.0 && config.cursor_light {
            light_dir = [dx_css / len, dy_css / len];
            light_mix = 0.25 + 0.65 * anim.light_spring.value.clamp(0.0, 1.0);
        }
        if anim.light_spring.value > 1e-3 && config.cursor_light && config.interactive {
            pointer_light = [
                dx_css / unit_css,
                dy_css / unit_css,
                (body_w_css.max(body_h_css) * 0.72) / unit_css,
                0.16 * anim.light_spring.value.clamp(0.0, 1.2) * strength,
            ];
        }
    } else if active_press && anim.light_spring.value > 1e-3 && config.interactive {
        pointer_light = [
            0.0,
            0.0,
            (body_w_css.max(body_h_css) * 0.72) / unit_css,
            0.14 * anim.light_spring.value.clamp(0.0, 1.2) * strength,
        ];
    }

    let glow = if anim.press_spring.value > 1e-3 && config.press_glow > 0.0 {
        let (gx_du, gy_du) = anim
            .cursor_pos
            .map(|c| {
                (
                    (f32::from(c.x) - body_center_css_x) / unit_css,
                    (f32::from(c.y) - body_center_css_y) / unit_css,
                )
            })
            .unwrap_or((0.0, 0.0));
        [
            gx_du,
            gy_du,
            (body_w_css.max(body_h_css) * 0.65) / unit_css,
            anim.press_spring.value.max(0.0) * config.press_glow * strength,
        ]
    } else {
        [0.0; 4]
    };

    let radial_x =
        config.radial.max(0.0) * f32::from(viewport_size_css.width).max(body_w_css) / unit_css;
    let radial_y =
        config.radial.max(0.0) * f32::from(viewport_size_css.height).max(body_h_css) / unit_css;

    let reach_css = (body_h_css * 0.55).clamp(24.0, 90.0);
    let mirror_strength = (strength * config.mirror.max(0.0)).min(1.5);
    let mirror_depth_du = (0.28_f32 * body_w_css.min(body_h_css) * 0.5).max(8.0) / unit_css;
    let mirror_reach_du = reach_css / unit_css;

    let body_bounds = body_bounds_css.scale(scale);
    let cohesion_pad = max_bridge_px * scale;
    let pad_x = ((shadow_softness * 1.4 * unit).max(20.0 * scale) + 16.0 * scale).max(cohesion_pad);
    let pad_top =
        ((shadow_softness * 0.9 * unit).max(16.0 * scale) + 16.0 * scale).max(cohesion_pad);
    let pad_bottom = (((shadow_softness * 1.6 + shadow_offset * 1.6) * unit).max(24.0 * scale)
        + 16.0 * scale)
        .max(cohesion_pad);

    let extra_left = extra_min_x_css * scale;
    let extra_right = extra_max_x_css * scale;
    let extra_top = extra_min_y_css * scale;
    let extra_bottom = extra_max_y_css * scale;

    let paint_bounds = Bounds {
        origin: gpui::point(
            ScaledPixels(body_bounds.origin.x.0 - pad_x - extra_left),
            ScaledPixels(body_bounds.origin.y.0 - pad_top - extra_top),
        ),
        size: gpui::size(
            ScaledPixels(body_bounds.size.width.0 + pad_x * 2.0 + extra_left + extra_right),
            ScaledPixels(
                body_bounds.size.height.0 + pad_top + pad_bottom + extra_top + extra_bottom,
            ),
        ),
    };

    gpui::LiquidGlass {
        order: 0,
        bend_mode: config.bend_mode.as_u32(),
        flags,
        near_count,
        bounds: paint_bounds,
        content_mask: Default::default(),
        body_bounds,
        corner_radii: Corners {
            top_left: ScaledPixels(corners_css.top_left * scale),
            top_right: ScaledPixels(corners_css.top_right * scale),
            bottom_right: ScaledPixels(corners_css.bottom_right * scale),
            bottom_left: ScaledPixels(corners_css.bottom_left * scale),
        },
        field_radii: Corners {
            top_left: ScaledPixels(field_corners_css.top_left * scale),
            top_right: ScaledPixels(field_corners_css.top_right * scale),
            bottom_right: ScaledPixels(field_corners_css.bottom_right * scale),
            bottom_left: ScaledPixels(field_corners_css.bottom_left * scale),
        },
        surface_color: config.surface_color,
        tint_color,
        border_color,
        outline_color,
        metrics: [unit, device_px, css_px, bevel],
        refraction_a: [
            band_du,
            refract * (1.0 + travel * 0.15),
            config.magnify + travel * 0.12,
            config.dispersion,
        ],
        refraction_b: [
            config.blur_center,
            config.blur_edge,
            frost_cover,
            frost_blur_css.max(0.0) / unit_css,
        ],
        refraction_c: [
            config.blur_mix.clamp(0.0, 1.0),
            1.0,
            config.saturation.max(0.0),
            config.bend_curve.max(0.05),
        ],
        refraction_d: [
            0.35 * config.edge_band.max(0.05),
            config.edge_clear.clamp(0.0, 1.0),
            strength,
            light_mix,
        ],
        lighting_a: [
            0.55 * strength * config.rim,
            config.rim_width.max(0.05),
            0.02 * config.fresnel,
            0.10 * strength * config.inner_shading,
        ],
        lighting_b: [
            0.30 * strength * config.top_reflection,
            0.02 * strength * config.top_reflection,
            0.08 * strength * config.caustic,
            border_width_css / unit_css,
        ],
        shadow_params: [
            shadow_opacity,
            shadow_softness,
            shadow_offset,
            outline_width_css / unit_css,
        ],
        bezel_params: [
            config.bezel_depth.max(0.0) / unit_css,
            config.bezel_bend / unit_css,
            (config.bezel_zoom + travel * 0.08).clamp(0.25, 8.0),
            config.bezel_shine.clamp(0.0, 1.0),
        ],
        dir_radial: [light_dir[0], light_dir[1], radial_x, radial_y],
        mirror_params: [
            0.75 * mirror_strength,
            0.55 * mirror_strength,
            mirror_depth_du,
            mirror_reach_du,
        ],
        glow,
        pointer_light,
        near_box,
        near_shape,
        opacity: opacity.clamp(0.0, 1.0),
        ..Default::default()
    }
}

// ── Custom GPUI Element Wrapper ──────────────────────────────────────

struct LiquidGlassElement {
    id: u64,
    now: web_time::Instant,
    config: GlassConfig,
    style: Option<crate::style::StyleDesc>,
    anim_state: Rc<RefCell<GlassAnimState>>,
    registry: SharedGlassRegistry,
    child: gpui::AnyElement,
}

impl IntoElement for LiquidGlassElement {
    type Element = Self;

    fn into_element(self) -> Self::Element {
        self
    }
}

impl gpui::Element for LiquidGlassElement {
    type RequestLayoutState = ();
    type PrepaintState = ();

    fn id(&self) -> Option<ElementId> {
        None
    }

    fn source_location(&self) -> Option<&'static std::panic::Location<'static>> {
        None
    }

    fn request_layout(
        &mut self,
        _id: Option<&GlobalElementId>,
        _inspector_id: Option<&InspectorElementId>,
        window: &mut Window,
        cx: &mut gpui::App,
    ) -> (LayoutId, Self::RequestLayoutState) {
        (self.child.request_layout(window, cx), ())
    }

    fn prepaint(
        &mut self,
        _id: Option<&GlobalElementId>,
        _inspector_id: Option<&InspectorElementId>,
        _bounds: Bounds<Pixels>,
        _request_layout: &mut Self::RequestLayoutState,
        window: &mut Window,
        cx: &mut gpui::App,
    ) -> Self::PrepaintState {
        let _ = self.child.prepaint(window, cx);
    }

    fn paint(
        &mut self,
        _id: Option<&GlobalElementId>,
        _inspector_id: Option<&InspectorElementId>,
        bounds: Bounds<Pixels>,
        _request_layout: &mut Self::RequestLayoutState,
        _prepaint: &mut Self::PrepaintState,
        window: &mut Window,
        cx: &mut gpui::App,
    ) {
        // The lens paints before the styled child and must honor its visibility.
        if bounds.size.width <= gpui::px(0.0)
            || bounds.size.height <= gpui::px(0.0)
            || self
                .style
                .as_ref()
                .and_then(|style| style.visibility.as_deref())
                == Some("hidden")
        {
            self.child.paint(window, cx);
            return;
        }
        let now = self.now;
        let (moving, primitive) = {
            let mut anim = self.anim_state.borrow_mut();
            anim.last_bounds_css = Some(bounds);
            let moving = anim.step(&self.config, now);
            let opacity = self
                .style
                .as_ref()
                .and_then(|s| s.opacity)
                .map(|v| v as f32)
                .unwrap_or(1.0);
            let primitive = build_liquid_glass_primitive(
                self.id,
                bounds,
                window.viewport_size(),
                window.scale_factor(),
                opacity,
                self.style.as_ref(),
                &self.config,
                &anim,
                &self.registry,
            );
            (moving, primitive)
        };

        if moving {
            window.request_animation_frame();
        }

        if self.config.interactive && !self.config.disabled {
            let anim_move = self.anim_state.clone();
            // A hover only changes pixels through the cursor light; pull moves the
            // glass only while it is pressed. Any other move must not redraw the
            // window, which repaints every glass on it.
            let light_follows = self.config.cursor_light;
            let pull_follows = self.config.pull > 0.0;
            window.on_mouse_event(move |event: &MouseMoveEvent, phase, window, _cx| {
                if phase != DispatchPhase::Bubble {
                    return;
                }
                let mut anim = anim_move.borrow_mut();
                if !(anim.hovered || anim.pressed_pointer) {
                    return;
                }
                anim.cursor_pos = Some(event.position);
                if light_follows || (pull_follows && anim.pressed_pointer) {
                    window.refresh();
                }
            });

            let anim_up = self.anim_state.clone();
            window.on_mouse_event(move |event: &MouseUpEvent, phase, window, _cx| {
                if phase != DispatchPhase::Capture || event.button != MouseButton::Left {
                    return;
                }
                let mut anim = anim_up.borrow_mut();
                if anim.pressed_pointer {
                    anim.pressed_pointer = false;
                    anim.drag_origin = None;
                    window.refresh();
                }
            });
        }

        if self.config.reduced_transparency {
            let scale = window.scale_factor();
            window.paint_quad(opaque_glass_quad(&primitive, scale));
            for droplet_quad in opaque_droplet_quads(&primitive, &self.config.droplets, scale) {
                window.paint_quad(droplet_quad);
            }
        } else {
            window.paint_liquid_glass(primitive);
        }
        self.child.paint(window, cx);
    }
}

// ── CustomElement Adapter ────────────────────────────────────────────

fn opaque_glass_quad(primitive: &gpui::LiquidGlass, scale_factor: f32) -> gpui::PaintQuad {
    let [r, g, b, _] = primitive.surface_color;
    // The glass draws its outline on top of its rim. A light theme relies on that dark
    // outline: its white border alone is invisible on a near-white surface.
    let [border_r, border_g, border_b, border_alpha] = primitive.border_color;
    let [outline_r, outline_g, outline_b, outline_alpha] = primitive.outline_color;
    let alpha = outline_alpha + border_alpha * (1.0 - outline_alpha);
    let over = |outline: f32, border: f32| {
        if alpha > 0.0 {
            (outline * outline_alpha + border * border_alpha * (1.0 - outline_alpha)) / alpha
        } else {
            0.0
        }
    };
    gpui::fill(
        primitive
            .body_bounds
            .map(|value| gpui::px(value.0 / scale_factor)),
        gpui::Rgba {
            r,
            g,
            b,
            a: primitive.opacity,
        },
    )
    .corner_radii(
        primitive
            .corner_radii
            .map(|radius| gpui::px(radius.0 / scale_factor)),
    )
    // metrics[2] is design units per logical pixel.
    .border_widths(gpui::px(primitive.lighting_b[3] / primitive.metrics[2]))
    .border_color(gpui::Rgba {
        r: over(outline_r, border_r),
        g: over(outline_g, border_g),
        b: over(outline_b, border_b),
        a: alpha * primitive.opacity,
    })
}

fn opaque_droplet_quads(
    primitive: &gpui::LiquidGlass,
    droplets: &[GlassDropletConfig],
    scale_factor: f32,
) -> Vec<gpui::PaintQuad> {
    if droplets.is_empty() {
        return Vec::new();
    }
    let [r, g, b, _] = primitive.surface_color;
    let [border_r, border_g, border_b, border_alpha] = primitive.border_color;
    let [outline_r, outline_g, outline_b, outline_alpha] = primitive.outline_color;
    let alpha = outline_alpha + border_alpha * (1.0 - outline_alpha);
    let over = |outline: f32, border: f32| {
        if alpha > 0.0 {
            (outline * outline_alpha + border * border_alpha * (1.0 - outline_alpha)) / alpha
        } else {
            0.0
        }
    };
    let border_width = gpui::px(primitive.lighting_b[3] / primitive.metrics[2]);
    let border_color = gpui::Rgba {
        r: over(outline_r, border_r),
        g: over(outline_g, border_g),
        b: over(outline_b, border_b),
        a: alpha * primitive.opacity,
    };
    let fill = gpui::Rgba {
        r,
        g,
        b,
        a: primitive.opacity,
    };
    let scale = scale_factor.max(1e-3);
    let center_x =
        (primitive.body_bounds.origin.x.0 + primitive.body_bounds.size.width.0 * 0.5) / scale;
    let center_y =
        (primitive.body_bounds.origin.y.0 + primitive.body_bounds.size.height.0 * 0.5) / scale;

    droplets
        .iter()
        .take(4)
        .map(|droplet| {
            let corner = gpui::px(droplet.corner_radius.min(droplet.hx.min(droplet.hy)));
            gpui::fill(
                Bounds {
                    origin: gpui::point(
                        gpui::px(center_x + droplet.x - droplet.hx),
                        gpui::px(center_y + droplet.y - droplet.hy),
                    ),
                    size: gpui::size(gpui::px(droplet.hx * 2.0), gpui::px(droplet.hy * 2.0)),
                },
                fill,
            )
            .corner_radii(Corners {
                top_left: corner,
                top_right: corner,
                bottom_right: corner,
                bottom_left: corner,
            })
            .border_widths(border_width)
            .border_color(border_color)
        })
        .collect()
}

pub struct GlassElement {
    id: u64,
    raw_props: HashMap<String, serde_json::Value>,
    /// Parsed once after a mutation batch, not for every prop or animation frame.
    config: GlassConfig,
    config_dirty: bool,
    anim_state: Rc<RefCell<GlassAnimState>>,
}

impl GlassElement {
    pub fn new(id: u64) -> Self {
        Self {
            id,
            raw_props: HashMap::new(),
            config: GlassConfig::default(),
            config_dirty: false,
            anim_state: Rc::new(RefCell::new(GlassAnimState {
                press_spring: SpringState::new(0.0),
                hover_x_spring: SpringState::new(0.0),
                hover_y_spring: SpringState::new(0.0),
                pull_x_spring: SpringState::new(0.0),
                pull_y_spring: SpringState::new(0.0),
                ..Default::default()
            })),
        }
    }
}

impl CustomElement for GlassElement {
    fn render(
        &mut self,
        ctx: CustomRenderContext,
        _window: &mut Window,
        cx: &mut gpui::Context<GpuixView>,
    ) -> gpui::AnyElement {
        if self.config_dirty {
            self.config = GlassConfig::from_raw_props(&self.raw_props);
            self.config_dirty = false;
        }
        let mut config = self.config.clone();
        config.reduced_motion |= cx.reduce_motion();
        config.reduced_transparency |= cx.reduce_transparency();
        if config.reduced_motion {
            config.press_scale = 0.0;
            config.pull = 0.0;
            config.cursor_light = false;
        }
        if config.reduced_transparency {
            config.cohesion = 0.0;
        }
        let style_owned = ctx.style.cloned();

        let mut el = gpui::div().id(ElementId::Name(format!("__gpuix_glass_{}", self.id).into()));
        if let Some(style) = ctx.style {
            // Leave background and shadow to the optical Liquid Glass shader so a
            // caller-supplied border/layout style never paints an opaque slab behind
            // its own children unless explicitly styled by child elements.
            let mut inner_style = style.clone();
            inner_style.background = None;
            inner_style.background_color = None;
            inner_style.box_shadow = None;
            el = apply_interactive_styles(el, &inner_style);

            let pointer_events_none = style.pointer_events.as_deref() == Some("none");
            if crate::style::should_occlude(style) || (config.interactive && !pointer_events_none) {
                el = if style.pointer_events.as_deref() == Some("auto") {
                    el.occlude()
                } else {
                    el.block_mouse_except_scroll()
                };
            }
        } else if config.interactive {
            el = el.block_mouse_except_scroll();
        }

        if ctx.style.and_then(|s| s.position.as_deref()).is_none() {
            el = el.relative();
        }

        el = crate::automation::track_host_bounds(el, ctx.id, None, ctx.paint_reporter.clone());

        if let Some(handle) = ctx.focus_handle {
            el = el.track_focus(handle);
            el = apply_focus_visible(el, ctx.id, ctx.style, ctx.keyboard_focus.as_deref());
        }
        if let Some(tab_index) = ctx
            .props
            .get("tabIndex")
            .and_then(|value| value.as_i64())
            .and_then(|index| isize::try_from(index).ok())
        {
            el = el.tab_index(tab_index).tab_stop(tab_index >= 0);
        }

        el = crate::accessibility::apply_accessibility(el, ctx.props, None);

        // Wire JS events + internal optical hover/press feedback with a single `.on_hover` call.
        el = wire_glass_events(el, &ctx, &config, &self.anim_state);

        if ctx.events.contains("mouseDown") && ctx.events.contains("mouseMove") {
            el = el.capture_pointer();
        }

        for child in ctx.children {
            el = el.child(child);
        }

        LiquidGlassElement {
            id: self.id,
            now: ctx.now,
            config,
            style: style_owned,
            anim_state: self.anim_state.clone(),
            registry: ctx.glass_registry,
            child: el.into_any_element(),
        }
        .into_any_element()
    }

    fn set_prop(&mut self, key: &str, value: serde_json::Value) {
        if value.is_null() {
            self.raw_props.remove(key);
        } else {
            self.raw_props.insert(key.to_string(), value);
        }
        self.config_dirty = true;
    }

    fn supported_props(&self) -> &'static [&'static str] {
        SUPPORTED_PROPS
    }

    fn supported_events(&self) -> &'static [&'static str] {
        SUPPORTED_EVENTS
    }

    fn destroy(&mut self) {
        self.raw_props.clear();
    }
}

fn wire_glass_events(
    mut el: gpui::Stateful<gpui::Div>,
    ctx: &CustomRenderContext,
    config: &GlassConfig,
    anim_state: &Rc<RefCell<GlassAnimState>>,
) -> gpui::Stateful<gpui::Div> {
    let id = ctx.id;
    let has_click = ctx.events.contains("click");
    let has_aux_click = ctx.events.contains("auxClick");
    let has_mouse_down = ctx.events.contains("mouseDown");
    let has_mouse_up = ctx.events.contains("mouseUp");
    let has_mouse_move = ctx.events.contains("mouseMove");
    let has_enter = ctx.events.contains("mouseEnter");
    let has_leave = ctx.events.contains("mouseLeave");
    let has_outside = ctx.events.contains("mouseDownOutside");
    let has_key_down = ctx.events.contains("keyDown");
    let has_key_up = ctx.events.contains("keyUp");
    let has_file_drop = ctx.events.contains("fileDrop");

    // Click first (before mouseUp) to preserve standard JS mouseUp -> click order.
    if has_click {
        let callback = ctx.event_callback.clone();
        el = el.on_mouse_up(MouseButton::Left, move |mouse_event, _window, _cx| {
            emit_event_full(&callback, id, "click", |p| {
                let (x, y) = point_to_xy(mouse_event.position);
                p.x = Some(x);
                p.y = Some(y);
                p.button = Some(0);
                p.modifiers = Some(mouse_event.modifiers.into());
                p.click_count = Some(mouse_event.click_count as u32);
                p.is_right_click = Some(false);
            });
        });
        el = crate::accessibility::apply_a11y_click(el, ctx.events, id, ctx.event_callback);
    }

    if has_aux_click {
        let callback = ctx.event_callback.clone();
        el = el.on_aux_click(move |click_event, _window, _cx| {
            emit_event_full(&callback, id, "auxClick", |p| {
                let (x, y) = point_to_xy(click_event.position());
                p.x = Some(x);
                p.y = Some(y);
                p.modifiers = Some(click_event.modifiers().into());
                p.click_count = Some(click_event.click_count() as u32);
                p.is_right_click = Some(click_event.is_right_click());
            });
        });
    }

    if config.interactive || has_enter || has_leave {
        let anim_hover = anim_state.clone();
        let interactive = config.interactive && !config.disabled;
        let callback = ctx.event_callback.clone();
        el = el.on_hover(move |&hovered, window, _cx| {
            {
                let mut anim = anim_hover.borrow_mut();
                if anim.hovered != hovered {
                    anim.hovered = hovered;
                    if interactive {
                        window.refresh();
                    }
                }
            }
            if hovered && has_enter {
                emit_event_full(&callback, id, "mouseEnter", |p| {
                    p.hovered = Some(true);
                });
            } else if !hovered && has_leave {
                emit_event_full(&callback, id, "mouseLeave", |p| {
                    p.hovered = Some(false);
                });
            }
        });
    }

    if config.interactive && !config.disabled {
        let anim_down = anim_state.clone();
        let callback = ctx.event_callback.clone();
        el = el.on_mouse_down(MouseButton::Left, move |mouse_event, window, _cx| {
            {
                let mut anim = anim_down.borrow_mut();
                anim.pressed_pointer = true;
                anim.drag_origin = Some(mouse_event.position);
                anim.cursor_pos = Some(mouse_event.position);
            }
            window.refresh();
            if has_mouse_down {
                emit_mouse_payload(&callback, id, "mouseDown", mouse_event);
            }
        });
        if has_mouse_down {
            for &button in &[MouseButton::Middle, MouseButton::Right] {
                let callback = ctx.event_callback.clone();
                el = el.on_mouse_down(button, move |mouse_event, _window, _cx| {
                    emit_mouse_payload(&callback, id, "mouseDown", mouse_event);
                });
            }
        }
    } else if has_mouse_down {
        for &button in &[MouseButton::Left, MouseButton::Middle, MouseButton::Right] {
            let callback = ctx.event_callback.clone();
            el = el.on_mouse_down(button, move |mouse_event, _window, _cx| {
                emit_mouse_payload(&callback, id, "mouseDown", mouse_event);
            });
        }
    }

    if has_mouse_up {
        for &button in &[MouseButton::Left, MouseButton::Middle, MouseButton::Right] {
            let anim_up = anim_state.clone();
            let callback = ctx.event_callback.clone();
            el = el.on_mouse_up(button, move |mouse_event, window, _cx| {
                if button == MouseButton::Left {
                    let mut anim = anim_up.borrow_mut();
                    if anim.pressed_pointer {
                        anim.pressed_pointer = false;
                        anim.drag_origin = None;
                        window.refresh();
                    }
                }
                emit_mouse_up_payload(&callback, id, "mouseUp", mouse_event);
            });
        }
    }

    if has_mouse_move {
        let anim_move = anim_state.clone();
        let callback = ctx.event_callback.clone();
        el = el.on_mouse_move(move |mouse_event, _window, _cx| {
            anim_move.borrow_mut().cursor_pos = Some(mouse_event.position);
            emit_event_full(&callback, id, "mouseMove", |p| {
                let (x, y) = point_to_xy(mouse_event.position);
                p.x = Some(x);
                p.y = Some(y);
                p.modifiers = Some(mouse_event.modifiers.into());
                p.pressed_button = mouse_event.pressed_button.map(mouse_button_to_u32);
            });
        });
    }

    if has_outside {
        let callback = ctx.event_callback.clone();
        el = el.on_mouse_down_out(move |mouse_event, _window, _cx| {
            emit_mouse_payload(&callback, id, "mouseDownOutside", mouse_event);
        });
    }

    if has_key_down {
        let callback = ctx.event_callback.clone();
        el = el.on_key_down(move |key_event, _window, _cx| {
            emit_key_event(
                &callback,
                id,
                "keyDown",
                &key_event.keystroke,
                Some(key_event.is_held),
            );
        });
    }

    if has_key_up {
        let callback = ctx.event_callback.clone();
        el = el.on_key_up(move |key_event, _window, _cx| {
            emit_key_event(&callback, id, "keyUp", &key_event.keystroke, None);
        });
    }

    if has_file_drop {
        let callback = ctx.event_callback.clone();
        el = el.on_drop(move |dropped: &gpui::ExternalPaths, window, _cx| {
            emit_file_drop(&callback, id, dropped, window.mouse_position());
        });
    }

    el
}

fn emit_mouse_payload(
    callback: &Option<EventCallback>,
    id: u64,
    event_type: &str,
    mouse_event: &gpui::MouseDownEvent,
) {
    emit_event_full(callback, id, event_type, |p| {
        let (x, y) = point_to_xy(mouse_event.position);
        p.x = Some(x);
        p.y = Some(y);
        p.button = Some(mouse_button_to_u32(mouse_event.button));
        p.click_count = Some(mouse_event.click_count as u32);
        p.modifiers = Some(mouse_event.modifiers.into());
    });
}

fn emit_mouse_up_payload(
    callback: &Option<EventCallback>,
    id: u64,
    event_type: &str,
    mouse_event: &gpui::MouseUpEvent,
) {
    emit_event_full(callback, id, event_type, |p| {
        let (x, y) = point_to_xy(mouse_event.position);
        p.x = Some(x);
        p.y = Some(y);
        p.button = Some(mouse_button_to_u32(mouse_event.button));
        p.click_count = Some(mouse_event.click_count as u32);
        p.modifiers = Some(mouse_event.modifiers.into());
    });
}

/// Factory creating `<glass>` custom elements.
pub struct GlassFactory;

impl CustomElementFactory for GlassFactory {
    fn element_type(&self) -> &str {
        "glass"
    }

    fn create(&self, id: u64) -> Box<dyn CustomElement> {
        Box::new(GlassElement::new(id))
    }
}

struct LiquidGlassGroupElement {
    child: gpui::AnyElement,
}

impl IntoElement for LiquidGlassGroupElement {
    type Element = Self;

    fn into_element(self) -> Self::Element {
        self
    }
}

impl gpui::Element for LiquidGlassGroupElement {
    type RequestLayoutState = ();
    type PrepaintState = ();

    fn id(&self) -> Option<ElementId> {
        None
    }

    fn source_location(&self) -> Option<&'static std::panic::Location<'static>> {
        None
    }

    fn request_layout(
        &mut self,
        _id: Option<&GlobalElementId>,
        _inspector_id: Option<&InspectorElementId>,
        window: &mut Window,
        cx: &mut gpui::App,
    ) -> (LayoutId, Self::RequestLayoutState) {
        (self.child.request_layout(window, cx), ())
    }

    fn prepaint(
        &mut self,
        _id: Option<&GlobalElementId>,
        _inspector_id: Option<&InspectorElementId>,
        _bounds: Bounds<Pixels>,
        _request_layout: &mut Self::RequestLayoutState,
        window: &mut Window,
        cx: &mut gpui::App,
    ) -> Self::PrepaintState {
        let _ = self.child.prepaint(window, cx);
    }

    fn paint(
        &mut self,
        _id: Option<&GlobalElementId>,
        _inspector_id: Option<&InspectorElementId>,
        _bounds: Bounds<Pixels>,
        _request_layout: &mut Self::RequestLayoutState,
        _prepaint: &mut Self::PrepaintState,
        window: &mut Window,
        cx: &mut gpui::App,
    ) {
        window.with_liquid_glass_group(|window| {
            self.child.paint(window, cx);
        });
    }
}

/// Container custom element (`<glassgroup>`) whose sibling `<glass>` primitives share one
/// backdrop snapshot and do not see each other. A lens over something drawn inside the
/// group, such as a control nested on a card, still takes a new snapshot.
pub struct GlassGroupElement {
    id: u64,
}

impl GlassGroupElement {
    pub fn new(id: u64) -> Self {
        Self { id }
    }
}

impl CustomElement for GlassGroupElement {
    fn render(
        &mut self,
        ctx: CustomRenderContext,
        _window: &mut Window,
        _cx: &mut gpui::Context<GpuixView>,
    ) -> gpui::AnyElement {
        let mut el = gpui::div().id(ElementId::Name(
            format!("__gpuix_glassgroup_{}", self.id).into(),
        ));
        if let Some(style) = ctx.style {
            el = apply_interactive_styles(el, style);
            if crate::style::should_occlude(style) {
                el = if style.pointer_events.as_deref() == Some("auto") {
                    el.occlude()
                } else {
                    el.block_mouse_except_scroll()
                };
            }
        }
        if ctx.style.and_then(|s| s.position.as_deref()).is_none() {
            el = el.relative();
        }
        el = crate::automation::track_host_bounds(el, ctx.id, None, ctx.paint_reporter.clone());
        if let Some(handle) = ctx.focus_handle {
            el = el.track_focus(handle);
            el = apply_focus_visible(el, ctx.id, ctx.style, ctx.keyboard_focus.as_deref());
        }
        if let Some(tab_index) = ctx
            .props
            .get("tabIndex")
            .and_then(|value| value.as_i64())
            .and_then(|index| isize::try_from(index).ok())
        {
            el = el.tab_index(tab_index).tab_stop(tab_index >= 0);
        }
        el = crate::accessibility::apply_accessibility(el, ctx.props, None);
        el = super::wire_standard_events(el, &ctx);
        for child in ctx.children {
            el = el.child(child);
        }
        LiquidGlassGroupElement {
            child: el.into_any_element(),
        }
        .into_any_element()
    }

    fn set_prop(&mut self, _key: &str, _value: serde_json::Value) {}

    fn supported_props(&self) -> &'static [&'static str] {
        &[]
    }

    fn supported_events(&self) -> &'static [&'static str] {
        &["click", "mouseEnter", "mouseLeave", "fileDrop", "layout"]
    }

    fn destroy(&mut self) {}
}

/// Factory creating `<glassgroup>` custom elements.
pub struct GlassGroupFactory;

impl CustomElementFactory for GlassGroupFactory {
    fn element_type(&self) -> &str {
        "glassgroup"
    }

    fn create(&self, id: u64) -> Box<dyn CustomElement> {
        Box::new(GlassGroupElement::new(id))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reduced_motion_cancels_running_springs_without_losing_press_feedback() {
        let now = web_time::Instant::now();
        let mut anim = GlassAnimState {
            hovered: true,
            pressed_pointer: true,
            hover_x_spring: SpringState {
                value: 0.02,
                velocity: 0.2,
            },
            pull_x_spring: SpringState {
                value: 4.0,
                velocity: 50.0,
            },
            ..Default::default()
        };
        let config = GlassConfig {
            reduced_motion: true,
            ..Default::default()
        };
        assert!(!anim.step(&config, now));
        assert_eq!(anim.press_spring, SpringState::new(1.0));
        assert_eq!(anim.hover_x_spring, SpringState::default());
        assert_eq!(anim.pull_x_spring, SpringState::default());
        anim.pressed_pointer = false;
        assert!(!anim.step(&config, now));
        assert_eq!(anim.press_spring, SpringState::default());
    }

    #[test]
    fn lens_velocity_deforms_then_settles_and_reduced_motion_snaps() {
        let now = web_time::Instant::now();
        let mut config = GlassConfig {
            motion_position: Some([0.0, 0.0]),
            ..Default::default()
        };
        let mut anim = GlassAnimState::default();
        assert!(!anim.step(&config, now));
        config.motion_position = Some([120.0, 0.0]);
        assert!(anim.step(&config, now + std::time::Duration::from_millis(16)));
        let moving = anim.position_springs.unwrap();
        assert!(moving[0].value > 0.0 && moving[0].value < 120.0);
        assert!(moving[0].velocity > 0.0);
        assert_eq!(moving[1], SpringState::default());
        let bounds = Bounds::new(
            gpui::point(gpui::px(160.0), gpui::px(40.0)),
            gpui::size(gpui::px(80.0), gpui::px(32.0)),
        );
        let paint = |config: &GlassConfig, anim: &GlassAnimState| {
            build_liquid_glass_primitive(
                1,
                bounds,
                gpui::size(gpui::px(400.0), gpui::px(200.0)),
                1.0,
                1.0,
                None,
                config,
                anim,
                &Default::default(),
            )
        };
        let primitive = paint(&config, &anim);
        assert!(primitive.body_bounds.size.width.0 > 80.0);
        assert!(primitive.body_bounds.size.width.0 <= 89.6);
        assert!(primitive.body_bounds.size.height.0 < 32.0);
        assert!(primitive.refraction_a[2] > config.magnify);
        let mut slower = GlassAnimState::default();
        let mut slower_config = GlassConfig {
            motion_position: Some([0.0, 0.0]),
            ..Default::default()
        };
        slower.step(&slower_config, now);
        slower_config.motion_position = Some([30.0, 0.0]);
        slower.step(&slower_config, now + std::time::Duration::from_millis(16));
        let slower_primitive = paint(&slower_config, &slower);
        assert!(slower_primitive.body_bounds.size.width.0 < primitive.body_bounds.size.width.0);
        assert!(slower_primitive.refraction_a[2] < primitive.refraction_a[2]);
        let paused = paint(&config, &anim);
        anim.step(&config, now + std::time::Duration::from_millis(16));
        assert_eq!(
            paint(&config, &anim),
            paused,
            "a paused automation clock must freeze travel"
        );
        for frame in 2..180 {
            anim.step(&config, now + std::time::Duration::from_millis(frame * 16));
        }
        assert!(!anim.step(&config, now + std::time::Duration::from_secs(3)));
        assert_eq!(anim.position_springs.unwrap()[0], SpringState::new(120.0));
        assert_eq!(paint(&config, &anim).body_bounds.size.width.0, 80.0);
        config.motion_position = Some([10.0, 60.0]);
        anim.step(&config, now + std::time::Duration::from_millis(3016));
        let reverse = anim.position_springs.unwrap();
        assert!(reverse[0].velocity < 0.0 && reverse[1].velocity > 0.0);
        config.reduced_motion = true;
        assert!(!anim.step(&config, now + std::time::Duration::from_millis(3032)));
        assert_eq!(
            anim.position_springs.unwrap(),
            [SpringState::new(10.0), SpringState::new(60.0)]
        );
        assert_eq!(paint(&config, &anim).body_bounds.size.width.0, 80.0);
        assert_eq!(paint(&config, &anim).refraction_a[2], config.magnify);
    }

    #[cfg(target_os = "linux")]
    #[test]
    #[ignore = "requires a Vulkan adapter; run explicitly for Linux glass pixel verification"]
    fn glass_motion_and_opaque_fallback_render_offscreen() {
        use gpui::{point, px, size, ContentMask, DevicePixels, Quad, Scene};
        let context = gpui_wgpu::WgpuContext::new_offscreen().expect("GPU context");
        let dimensions = size(DevicePixels(480), DevicePixels(180));
        let mut renderer =
            gpui_wgpu::WgpuRenderer::new_offscreen(&context, dimensions).expect("renderer");
        let mask = ContentMask {
            bounds: Bounds::new(
                point(ScaledPixels(0.0), ScaledPixels(0.0)),
                size(ScaledPixels(480.0), ScaledPixels(180.0)),
            ),
        };
        let mut config = GlassConfig {
            bend_mode: GlassBendMode::Bezel,
            bezel_depth: 12.0,
            bezel_bend: 10.0,
            bezel_zoom: 1.06,
            motion_position: Some([0.0, 0.0]),
            surface_color: [0.1, 0.2, 0.3, 0.02],
            ..Default::default()
        };
        let mut anim = GlassAnimState::default();
        let now = web_time::Instant::now();
        anim.step(&config, now);
        let mut rendered = Vec::new();
        for (index, name) in [
            "rest",
            "travel",
            "reduced-motion",
            "opaque",
            "opaque-travel",
            "opaque-reduced-motion",
            "opaque-dark",
            "opaque-dark-no-border",
            "opaque-dark-faded",
            "opaque-light",
        ]
        .iter()
        .enumerate()
        {
            let x = if index == 0 || index >= 4 {
                60.0
            } else {
                240.0
            };
            let bounds = Bounds::new(point(px(x), px(55.0)), size(px(120.0), px(48.0)));
            if index == 1 {
                config.motion_position = Some([180.0, 0.0]);
            }
            if index == 2 || index == 5 {
                config.reduced_motion = true;
            }
            if index == 3 {
                config.reduced_transparency = true;
            }
            if index == 4 {
                config.reduced_motion = false;
                config.motion_position = Some([0.0, 0.0]);
            }
            if (6..9).contains(&index) {
                // Match the dark tab list and selected lens: both use #0f172a.
                config.surface_color = [15.0 / 255.0, 23.0 / 255.0, 42.0 / 255.0, 1.0];
                config.border_color = Some([1.0, 1.0, 1.0, 0.24]);
                config.border_width = Some(if index == 7 { 0.0 } else { 1.0 });
            }
            if index == 9 {
                // The light tokens: a white border is invisible on #f7f9fc, the
                // dark outline is what separates a lens from its tab list.
                config.surface_color = [247.0 / 255.0, 249.0 / 255.0, 252.0 / 255.0, 1.0];
                config.border_color = Some([1.0, 1.0, 1.0, 0.45]);
                config.outline_color = Some([15.0 / 255.0, 23.0 / 255.0, 42.0 / 255.0, 0.09]);
            }
            anim.step(
                &config,
                now + std::time::Duration::from_millis(index as u64 * 16),
            );
            let mut scene = Scene::default();
            for col in 0..40 {
                scene.insert_primitive(Quad {
                    bounds: Bounds::new(
                        point(ScaledPixels(col as f32 * 12.0), ScaledPixels(0.0)),
                        size(ScaledPixels(12.0), ScaledPixels(180.0)),
                    ),
                    content_mask: mask,
                    background: gpui::rgb(if index == 9 {
                        0xf7f9fc
                    } else if index >= 6 {
                        0x0f172a
                    } else if col % 2 == 0 {
                        0xe9c46a
                    } else {
                        0x264653
                    })
                    .into(),
                    ..Default::default()
                });
            }
            let mut primitive = build_liquid_glass_primitive(
                1,
                bounds,
                size(px(480.0), px(180.0)),
                1.0,
                if index == 8 { 0.5 } else { 1.0 },
                None,
                &config,
                &anim,
                &Default::default(),
            );
            if config.reduced_transparency {
                let quad = opaque_glass_quad(&primitive, 1.0);
                scene.insert_primitive(Quad {
                    bounds: quad.bounds.scale(1.0),
                    content_mask: mask,
                    background: quad.background,
                    border_color: quad.border_color,
                    border_widths: quad.border_widths.scale(1.0),
                    corner_radii: quad
                        .corner_radii
                        .map(|radius| ScaledPixels(f32::from(*radius))),
                    ..Default::default()
                });
            } else {
                primitive.content_mask = mask;
                scene.insert_primitive(primitive);
            }
            scene.finish();
            let mut pixels = vec![0; 480 * 180 * 4];
            renderer
                .render_to_pixels(&scene, dimensions, &mut pixels)
                .expect("pixels");
            if let Some(path) = std::env::var_os("GPUI_LIQUID_GLASS_DUMP_PNG") {
                image::save_buffer(
                    std::path::Path::new(&path).with_file_name(format!("glass-native-{name}.png")),
                    &pixels,
                    480,
                    180,
                    image::ColorType::Rgba8,
                )
                .expect("PNG");
            }
            rendered.push(pixels);
        }
        assert_ne!(rendered[0], rendered[1]);
        assert_ne!(rendered[1], rendered[2]);
        assert!(
            rendered[4] != rendered[5],
            "reducing transparency alone must retain animated travel"
        );
        for x in 250..280 {
            let offset = (80 * 480 + x) * 4;
            assert!(
                rendered[4][offset..offset + 4]
                    .iter()
                    .zip([26_u8, 51, 77, 255])
                    .all(|(actual, expected)| actual.abs_diff(expected) <= 1),
                "the opaque surface must travel with the spring rather than snap to the target"
            );
        }
        for x in 270..330 {
            let offset = (80 * 480 + x) * 4;
            assert!(
                rendered[3][offset..offset + 4]
                    .iter()
                    .zip([26_u8, 51, 77, 255])
                    .all(|(actual, expected)| actual.abs_diff(expected) <= 1),
                "opaque surface must hide every stripe, even with a transparent surfaceColor"
            );
        }
        let edge = (55 * 480 + 100) * 4;
        let inside = (80 * 480 + 100) * 4;
        assert_eq!(&rendered[6][inside..inside + 4], &[15, 23, 42, 255]);
        assert_eq!(&rendered[7][edge..edge + 4], &[15, 23, 42, 255]);
        assert!(
            rendered[6][edge] > rendered[7][edge] + 20,
            "the selected dark lens must be visible on a same-colored opaque tab list"
        );
        assert!(
            rendered[8][edge] > rendered[7][edge] && rendered[8][edge] < rendered[6][edge],
            "the opaque border must still respect element opacity"
        );
        assert_eq!(&rendered[9][inside..inside + 4], &[247, 249, 252, 255]);
        assert!(
            rendered[9][edge] + 12 < 247,
            "the selected light lens must be visible on a same-colored opaque tab list, got {}",
            rendered[9][edge]
        );
    }

    #[test]
    fn cohesion_changes_request_one_correction_frame() {
        let mut state = GlassRegistryState::default();
        let mut entry = GlassPaintedEntry {
            id: 1,
            group: "tabs".into(),
            body_bounds_css: Bounds::new(
                gpui::point(gpui::px(20.0), gpui::px(30.0)),
                gpui::size(gpui::px(80.0), gpui::px(40.0)),
            ),
            corner_radius_css: 10.0,
            field_radius_css: 12.0,
            bevel: 8.0,
        };
        for change in 0..5 {
            match change {
                1 => entry.corner_radius_css = 14.0,
                2 => entry.field_radius_css = 16.0,
                3 => entry.bevel = 11.0,
                4 => entry.group = "other".into(),
                _ => {}
            }
            state.curr_frame.push(entry.clone());
            assert!(
                state.finish_frame(),
                "change {change} must invalidate neighbours"
            );
            state.curr_frame.push(entry.clone());
            assert!(
                !state.finish_frame(),
                "stable geometry must stop scheduling frames"
            );
        }
        assert!(state.finish_frame(), "removal must invalidate neighbours");
        assert!(!state.finish_frame(), "empty frame must settle");
    }

    #[test]
    fn optics_reject_numbers_outside_f32_range() {
        let raw = HashMap::from([
            ("refract".to_string(), serde_json::json!(1e100)),
            ("pull".to_string(), serde_json::json!(-1e100)),
        ]);
        let config = GlassConfig::from_raw_props(&raw);
        assert_eq!(config.refract, None);
        assert_eq!(config.pull, GlassConfig::default().pull);
    }

    #[test]
    fn spring_converges_and_settles_smoothly() {
        let mut s = SpringState::new(0.0);
        let mut steps = 0;
        while step_spring(&mut s, 1.0, PRESS, 1.0 / 60.0) {
            steps += 1;
            assert!(steps < 300, "spring did not settle within 5s");
        }
        assert!((s.value - 1.0).abs() < 1e-4);
        assert_eq!(s.velocity, 0.0);
    }

    #[test]
    fn rubber_band_is_monotonic_and_bounded() {
        let limit = 12.0;
        let a = rubber_band(4.0, limit);
        let b = rubber_band(40.0, limit);
        let c = rubber_band(-400.0, limit);
        assert!(a > 0.0 && a < b && b < limit);
        assert!(c < 0.0 && c > -limit);
        assert_eq!(rubber_band(10.0, 0.0), 0.0);
    }

    #[test]
    fn cohesion_softness_falls_off_across_reach() {
        assert_eq!(cohesion_softness(0.0, 40.0, 14.0), 14.0);
        let mid = cohesion_softness(20.0, 40.0, 14.0);
        assert!(mid > 0.0 && mid < 14.0);
        assert_eq!(cohesion_softness(40.0, 40.0, 14.0), 0.0);
        assert_eq!(cohesion_softness(60.0, 40.0, 14.0), 0.0);
    }

    #[test]
    fn pressed_lens_swells_asymmetrically() {
        assert_eq!(pressed_lens(0.0, 0.06), (1.0, 1.0));
        let (sx, sy) = pressed_lens(1.0, 0.06);
        assert!(sx > sy && sy > 1.0);
    }

    #[test]
    fn optics_merge_and_primitive_units_stay_valid() {
        let raw = HashMap::from([
            ("material".to_string(), serde_json::json!("clear")),
            ("bendMode".to_string(), serde_json::json!("bezel")),
            ("blur".to_string(), serde_json::json!(12.0)),
            ("cohesion".to_string(), serde_json::json!(16.0)),
            ("cohesionGroup".to_string(), serde_json::json!("bar")),
            (
                "optics".to_string(),
                serde_json::json!({
                    "refract": 42.0,
                    "bezelDepth": 15.0,
                    "tintColor": "#3366ff"
                }),
            ),
        ]);
        let config = GlassConfig::from_raw_props(&raw);
        assert_eq!(config.material, GlassMaterial::Clear);
        assert_eq!(config.bend_mode, GlassBendMode::Bezel);
        assert_eq!(config.refract, Some(42.0));
        assert_eq!(config.bezel_depth, 15.0);

        let registry: SharedGlassRegistry = Default::default();
        let other = Bounds {
            origin: gpui::point(gpui::px(140.0), gpui::px(20.0)),
            size: gpui::size(gpui::px(100.0), gpui::px(40.0)),
        };
        registry.borrow_mut().prev_frame.push(GlassPaintedEntry {
            id: 2,
            group: "bar".to_string(),
            body_bounds_css: other,
            corner_radius_css: 20.0,
            field_radius_css: 20.0,
            bevel: 62.0,
        });

        let bounds = Bounds {
            origin: gpui::point(gpui::px(20.0), gpui::px(20.0)),
            size: gpui::size(gpui::px(108.0), gpui::px(40.0)),
        };
        let anim = GlassAnimState::default();
        let prim = build_liquid_glass_primitive(
            1,
            bounds,
            gpui::size(gpui::px(800.0), gpui::px(600.0)),
            2.0,
            1.0,
            None,
            &config,
            &anim,
            &registry,
        );
        assert_eq!(prim.bend_mode, gpui::LiquidGlass::BEND_BEZEL);
        assert_ne!(prim.flags & gpui::LiquidGlass::FLAG_TEXTURED, 0);
        assert_eq!(prim.near_count, 1);
        assert!(prim.bounds.size.width.0 > prim.body_bounds.size.width.0);
        assert!(prim.metrics[0] > 0.0);
        assert!((prim.refraction_b[3] * (40.0 / 120.0) - 12.0).abs() < 1e-3);
        for scale in [1.0, 1.25, 1.5, 2.0] {
            let scaled = build_liquid_glass_primitive(
                1,
                bounds,
                gpui::size(gpui::px(800.0), gpui::px(600.0)),
                scale,
                1.0,
                None,
                &config,
                &anim,
                &registry,
            );
            assert_eq!(scaled.body_bounds.origin.x.0, 20.0 * scale);
            assert_eq!(scaled.body_bounds.size.width.0, 108.0 * scale);
            assert!((scaled.metrics[0] - scale / 3.0).abs() < 1e-5);
            assert!((scaled.metrics[1] - 3.0 / scale).abs() < 1e-5);
            assert!((scaled.metrics[2] - 3.0).abs() < 1e-5);
            assert_eq!(scaled.bezel_params[0], 45.0);
            assert_eq!(
                scaled.near_box, prim.near_box,
                "cohesion must stay in design units"
            );
            let opaque = opaque_glass_quad(&scaled, scale);
            assert_eq!(opaque.bounds.origin.x, gpui::px(20.0));
            assert_eq!(opaque.bounds.size.width, gpui::px(108.0));
            assert_eq!(opaque.border_widths.top, gpui::px(1.0));
            // The reduced-transparency shortcut must paint the same quad as the full primitive.
            let reduced = GlassConfig {
                reduced_transparency: true,
                ..config.clone()
            };
            let fast = opaque_glass_quad(
                &build_liquid_glass_primitive(
                    1,
                    bounds,
                    gpui::size(gpui::px(800.0), gpui::px(600.0)),
                    scale,
                    1.0,
                    None,
                    &reduced,
                    &anim,
                    &registry,
                ),
                scale,
            );
            assert_eq!(fast.bounds, opaque.bounds);
            assert_eq!(fast.corner_radii, opaque.corner_radii);
            assert_eq!(fast.background, opaque.background);
            assert_eq!(fast.border_widths, opaque.border_widths);
            assert_eq!(fast.border_color, opaque.border_color);
        }
    }

    #[test]
    fn tinted_material_refracts_the_backdrop() {
        let build = |material: &str| {
            let raw = HashMap::from([("material".to_string(), serde_json::json!(material))]);
            let config = GlassConfig::from_raw_props(&raw);
            let registry: SharedGlassRegistry = Default::default();
            let bounds = Bounds {
                origin: gpui::point(gpui::px(20.0), gpui::px(20.0)),
                size: gpui::size(gpui::px(120.0), gpui::px(40.0)),
            };
            build_liquid_glass_primitive(
                1,
                bounds,
                gpui::size(gpui::px(800.0), gpui::px(600.0)),
                2.0,
                1.0,
                None,
                &config,
                &GlassAnimState::default(),
                &registry,
            )
        };
        let tinted = build("tinted");
        assert_ne!(tinted.flags & gpui::LiquidGlass::FLAG_TEXTURED, 0);
        assert_ne!(tinted.flags & gpui::LiquidGlass::FLAG_TINTED, 0);
        // Unset `blur` still frosts a tinted edge lens.
        assert!(tinted.refraction_b[3] > 0.0);

        let clear = build("clear");
        assert_ne!(clear.flags & gpui::LiquidGlass::FLAG_TEXTURED, 0);
        assert_eq!(clear.flags & gpui::LiquidGlass::FLAG_TINTED, 0);
        assert_eq!(clear.refraction_b[3], 0.0);
    }

    #[test]
    fn droplets_pack_into_near_slots_and_expand_paint_bounds() {
        let raw = HashMap::from([(
            "droplets".to_string(),
            serde_json::json!([
                { "x": 80.0, "y": 0.0, "radius": 18.0, "softness": 14.0 },
                { "x": 110.0, "y": -10.0, "width": 24.0, "height": 24.0 },
                { "x": 130.0, "y": 5.0, "radius": 10.0 },
                { "x": 150.0, "y": 0.0, "radius": 8.0 },
                { "x": 170.0, "y": 0.0, "radius": 8.0 }
            ]),
        )]);
        let config = GlassConfig::from_raw_props(&raw);
        assert_eq!(config.droplets.len(), 4);

        let registry: SharedGlassRegistry = Default::default();
        let bounds = Bounds {
            origin: gpui::point(gpui::px(20.0), gpui::px(20.0)),
            size: gpui::size(gpui::px(120.0), gpui::px(40.0)),
        };
        let without_droplets = build_liquid_glass_primitive(
            1,
            bounds,
            gpui::size(gpui::px(800.0), gpui::px(600.0)),
            2.0,
            1.0,
            None,
            &GlassConfig::default(),
            &GlassAnimState::default(),
            &registry,
        );
        let with_droplets = build_liquid_glass_primitive(
            2,
            bounds,
            gpui::size(gpui::px(800.0), gpui::px(600.0)),
            2.0,
            1.0,
            None,
            &config,
            &GlassAnimState::default(),
            &registry,
        );
        assert_eq!(with_droplets.near_count, 4);
        assert!(with_droplets.near_box[0][0] > 0.0);
        assert!(
            with_droplets.bounds.size.width.0 > without_droplets.bounds.size.width.0,
            "droplets past body edge must expand paint_bounds width"
        );
        for slot in 0..4 {
            assert_eq!(
                with_droplets.flags & gpui::LiquidGlass::flag_near_sibling(slot),
                0,
                "owned droplets must never be clipped by sibling ownership flags"
            );
        }
    }

    #[test]
    fn cohesion_siblings_set_sibling_flag_without_marking_owned_droplets() {
        let registry: SharedGlassRegistry = Default::default();
        let left_bounds = Bounds {
            origin: gpui::point(gpui::px(20.0), gpui::px(20.0)),
            size: gpui::size(gpui::px(120.0), gpui::px(40.0)),
        };
        let right_bounds = Bounds {
            origin: gpui::point(gpui::px(150.0), gpui::px(20.0)),
            size: gpui::size(gpui::px(120.0), gpui::px(40.0)),
        };
        let raw = HashMap::from([
            ("cohesion".to_string(), serde_json::json!(14.0)),
            ("cohesionGroup".to_string(), serde_json::json!("siblings")),
            (
                "droplets".to_string(),
                serde_json::json!([{ "x": 80.0, "y": 0.0, "radius": 14.0, "softness": 10.0 }]),
            ),
        ]);
        let config = GlassConfig::from_raw_props(&raw);
        let sibling_only = GlassConfig {
            cohesion: 14.0,
            cohesion_group: Some("siblings".to_string()),
            ..Default::default()
        };
        let _left = build_liquid_glass_primitive(
            1,
            left_bounds,
            gpui::size(gpui::px(800.0), gpui::px(600.0)),
            2.0,
            1.0,
            None,
            &sibling_only,
            &GlassAnimState::default(),
            &registry,
        );
        let right = build_liquid_glass_primitive(
            2,
            right_bounds,
            gpui::size(gpui::px(800.0), gpui::px(600.0)),
            2.0,
            1.0,
            None,
            &config,
            &GlassAnimState::default(),
            &registry,
        );
        assert_eq!(right.near_count, 2);
        assert_ne!(
            right.flags & gpui::LiquidGlass::flag_near_sibling(0),
            0,
            "cohesion sibling slot 0 must set its sibling ownership bit"
        );
        assert_eq!(
            right.flags & gpui::LiquidGlass::flag_near_sibling(1),
            0,
            "owned droplet appended in slot 1 must not set a sibling ownership bit"
        );
    }

    #[test]
    fn opaque_droplet_quads_match_surface_and_bounds() {
        let raw = HashMap::from([
            ("reducedTransparency".to_string(), serde_json::json!(true)),
            ("surfaceColor".to_string(), serde_json::json!("#0a84ff")),
            ("opacity".to_string(), serde_json::json!(0.8)),
            (
                "droplets".to_string(),
                serde_json::json!([
                    { "x": 85.0, "y": 0.0, "radius": 17.0, "softness": 14.0 },
                    { "x": 120.0, "y": 4.0, "width": 20.0, "height": 12.0 }
                ]),
            ),
        ]);
        let config = GlassConfig::from_raw_props(&raw);
        let registry: SharedGlassRegistry = Default::default();
        let bounds = Bounds {
            origin: gpui::point(gpui::px(20.0), gpui::px(40.0)),
            size: gpui::size(gpui::px(120.0), gpui::px(40.0)),
        };
        let scale = 2.0;
        let primitive = build_liquid_glass_primitive(
            1,
            bounds,
            gpui::size(gpui::px(800.0), gpui::px(600.0)),
            scale,
            0.8,
            None,
            &config,
            &GlassAnimState::default(),
            &registry,
        );
        let body = opaque_glass_quad(&primitive, scale);
        let quads = opaque_droplet_quads(&primitive, &config.droplets, scale);
        assert_eq!(quads.len(), 2);
        // Body center is (20 + 60, 40 + 20) = (80, 60). First droplet: (80+85-17, 60-17, 34, 34).
        assert_eq!(quads[0].bounds.origin.x, gpui::px(148.0));
        assert_eq!(quads[0].bounds.origin.y, gpui::px(43.0));
        assert_eq!(quads[0].bounds.size.width, gpui::px(34.0));
        assert_eq!(quads[0].bounds.size.height, gpui::px(34.0));
        assert_eq!(quads[0].corner_radii.top_left, gpui::px(17.0));
        assert_eq!(quads[0].background, body.background);
        assert_eq!(quads[0].border_widths, body.border_widths);
        assert_eq!(quads[0].border_color, body.border_color);
        assert_eq!(quads[1].corner_radii.top_left, gpui::px(6.0));
    }

    #[test]
    fn glass_group_element_registers_in_default_registry() {
        let mut registry = crate::custom_elements::CustomElementRegistry::with_defaults();
        let entry = registry.get_or_create(901, "glassgroup");
        assert!(
            entry.is_some(),
            "<glassgroup> factory must be registered in default CustomElementRegistry"
        );
        let entry = entry.unwrap();
        assert_eq!(entry.element.supported_props(), &[] as &[&str]);
        assert!(entry.element.supported_events().contains(&"layout"));
        assert!(entry.element.supported_events().contains(&"click"));
    }

    #[test]
    fn jelly_springs_settle_cleanly_within_budget() {
        for (name, spring, target) in [
            ("JELLY_X", JELLY_X, 1.0),
            ("JELLY_Y", JELLY_Y, 1.0),
            ("LIGHT_RAMP", LIGHT_RAMP, 1.0),
            ("LIGHT_DECAY", LIGHT_DECAY, 0.0),
            ("PULL_RETURN", PULL_RETURN, 0.0),
        ] {
            let mut s = SpringState::new(if target == 0.0 { 1.0 } else { 0.0 });
            let mut steps = 0;
            while step_spring(&mut s, target, spring, 1.0 / 60.0) {
                steps += 1;
                assert!(steps < 300, "{name} spring did not settle within 5s");
            }
            assert!((s.value - target).abs() < 1e-4, "{name} did not reach target");
            assert_eq!(s.velocity, 0.0);
        }
    }

    #[test]
    fn rubber_band_drag_respects_deadband_and_bounds() {
        let limit = 8.0;
        assert_eq!(rubber_band_drag(0.0, 3.0, limit), 0.0);
        assert_eq!(rubber_band_drag(3.0, 3.0, limit), 0.0);
        assert_eq!(rubber_band_drag(-2.5, 3.0, limit), 0.0);
        let small = rubber_band_drag(6.0, 3.0, limit);
        let large = rubber_band_drag(80.0, 3.0, limit);
        let neg = rubber_band_drag(-80.0, 3.0, limit);
        assert!(small > 0.0 && small < large && large < limit);
        assert!(neg < 0.0 && neg > -limit);
    }
}
