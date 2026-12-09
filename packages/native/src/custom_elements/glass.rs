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
    stiffness: 289.0,
    damping: 14.3,
};
pub const HOVER_Y: Spring = Spring {
    stiffness: 144.0,
    damping: 8.2,
};
#[cfg(test)]
pub const PRESS: Spring = Spring {
    stiffness: 680.0,
    damping: 36.0,
};
pub const PULL_RETURN: Spring = Spring {
    stiffness: 400.0,
    damping: 20.0,
};

// Exact reference liquid-lens springs (`omega=14, zeta=0.75` slide; `omega=40, zeta=1.0` drag; `omega=16, zeta=0.6` press/lift).
const LENS_SLIDE: Spring = Spring {
    stiffness: 196.0,
    damping: 21.0,
};
const LENS_DRAG: Spring = Spring {
    stiffness: 1600.0,
    damping: 80.0,
};
const TRAVEL_LIFT: Spring = Spring {
    stiffness: 256.0,
    damping: 19.2,
};

// Separate X/Y jelly springs give organic liquid squash-and-stretch on press/release.
const JELLY_X: Spring = Spring {
    stiffness: 320.0,
    damping: 18.5,
};
const JELLY_Y: Spring = Spring {
    stiffness: 410.0,
    damping: 22.5,
};
const LIGHT_RAMP: Spring = Spring {
    stiffness: 560.0,
    damping: 38.0,
};
const LIGHT_DECAY: Spring = Spring {
    stiffness: 1150.0,
    damping: 62.0,
};
const STRETCH_W: Spring = Spring {
    stiffness: 195.0,
    damping: 23.0,
};
const STRETCH_H: Spring = Spring {
    stiffness: 175.0,
    damping: 19.5,
};
const STRETCH_POS: Spring = Spring {
    stiffness: 180.0,
    damping: 24.0,
};
const STRETCH_RADIUS: Spring = Spring {
    stiffness: 180.0,
    damping: 24.0,
};
const STRETCH_CLOSE: Spring = Spring {
    stiffness: 290.0,
    damping: 29.0,
};
const MORPH_LEAD: Spring = Spring {
    stiffness: 360.0,
    damping: 32.0,
};
const MORPH_CROSS: Spring = Spring {
    stiffness: 215.0,
    damping: 18.5,
};
const MORPH_POS: Spring = Spring {
    stiffness: 270.0,
    damping: 27.0,
};
const MORPH_RADIUS: Spring = Spring {
    stiffness: 150.0,
    damping: 24.0,
};
const MORPH_CLOSE_SOFT: Spring = Spring {
    stiffness: 256.0,
    damping: 30.7,
};
const GROW_OPEN: Spring = Spring {
    stiffness: 165.0,
    damping: 18.2,
};
const GROW_CLOSE: Spring = Spring {
    stiffness: 320.0,
    damping: 32.0,
};
const MORPH_ALPHA: Spring = Spring {
    stiffness: 520.0,
    damping: 36.0,
};
const BRIDGE_ATTACH: Spring = Spring {
    stiffness: 520.0,
    damping: 45.0,
};
const BRIDGE_SNAP: Spring = Spring {
    stiffness: 38.0,
    damping: 12.4,
};
const DROPLET_OUT: Spring = Spring {
    stiffness: 240.0,
    damping: 21.5,
};
const DROPLET_IN: Spring = Spring {
    stiffness: 210.0,
    damping: 22.0,
};
const BOUNDS_W: Spring = Spring {
    stiffness: 260.0,
    damping: 19.5,
};
const BOUNDS_H: Spring = Spring {
    stiffness: 235.0,
    damping: 18.8,
};
const BOUNDS_R: Spring = Spring {
    stiffness: 250.0,
    damping: 20.5,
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
#[cfg(test)]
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

fn smoothstep(edge0: f32, edge1: f32, x: f32) -> f32 {
    let span = (edge1 - edge0).max(1e-5);
    let t = ((x - edge0) / span).clamp(0.0, 1.0);
    t * t * (3.0 - 2.0 * t)
}

/// Neighbor cohesion bridge softness in CSS px based on edge-to-edge gap.
pub fn cohesion_softness(gap_px: f32, reach_px: f32, max_softness: f32) -> f32 {
    if reach_px <= 0.0 || max_softness <= 0.0 || gap_px >= reach_px {
        return 0.0;
    }
    let t = (gap_px.max(0.0) / reach_px).clamp(0.0, 1.0);
    max_softness * (1.0 - t * t)
}

/// Subtle horizontal/vertical swell scales when a glass lens is pressed.
#[cfg(test)]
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
    pub effective_cohesion: f32,
    pub is_transient: bool,
}

#[derive(Clone)]
struct MorphSnapshot {
    id: u64,
    cohesion_group: Option<String>,
    base_bounds_css: Bounds<Pixels>,
    base_opacity: f32,
    config: GlassConfig,
    style: Option<crate::style::StyleDesc>,
    morph_x: SpringState,
    morph_y: SpringState,
    morph_w: SpringState,
    morph_h: SpringState,
    morph_r: SpringState,
    morph_alpha: SpringState,
    grow_spring: SpringState,
    bridge_spring: SpringState,
    resolved_anchor: Option<[f32; 5]>,
}

struct ClosingGlassMorph {
    id: u64,
    cohesion_group: Option<String>,
    base_bounds_css: Bounds<Pixels>,
    base_opacity: f32,
    config: GlassConfig,
    style: Option<crate::style::StyleDesc>,
    morph_x: SpringState,
    morph_y: SpringState,
    morph_w: SpringState,
    morph_h: SpringState,
    morph_r: SpringState,
    morph_alpha: SpringState,
    grow_spring: SpringState,
    bridge_spring: SpringState,
    target_x: f32,
    target_y: f32,
    target_w: f32,
    target_h: f32,
    target_r: f32,
    target_corners_avg: f32,
}

impl ClosingGlassMorph {
    fn from_snapshot(snap: MorphSnapshot) -> Option<Self> {
        let mf = snap.config.morph_from.as_ref()?;
        let base_w = f32::from(snap.base_bounds_css.size.width).max(1.0);
        let base_h = f32::from(snap.base_bounds_css.size.height).max(1.0);
        let corners = resolved_corner_radii_css(snap.style.as_ref(), base_w, base_h);
        let settled_r = (corners.top_left
            + corners.top_right
            + corners.bottom_right
            + corners.bottom_left)
            * 0.25;
        let (target_x, target_y, target_w, target_h, target_r) =
            if let Some([tx, ty, tw, th, tr]) = snap.resolved_anchor {
                (tx, ty, tw.max(8.0), th.max(8.0), tr.max(0.0))
            } else {
                let tw = mf
                    .width
                    .unwrap_or_else(|| base_w * mf.scale_x.unwrap_or(1.0))
                    .max(8.0);
                let th = mf
                    .height
                    .unwrap_or_else(|| base_h * mf.scale_y.unwrap_or(1.0))
                    .max(8.0);
                let tr = mf.radius.unwrap_or(settled_r).max(0.0);
                let (ax, ay) = anchor_origin_in_box(mf.anchor, base_w, base_h, tw, th);
                (ax + mf.offset_x, ay + mf.offset_y, tw, th, tr)
            };
        Some(Self {
            id: snap.id,
            cohesion_group: snap.cohesion_group,
            base_bounds_css: snap.base_bounds_css,
            base_opacity: snap.base_opacity,
            config: snap.config,
            style: snap.style,
            morph_x: snap.morph_x,
            morph_y: snap.morph_y,
            morph_w: snap.morph_w,
            morph_h: snap.morph_h,
            morph_r: snap.morph_r,
            morph_alpha: snap.morph_alpha,
            grow_spring: snap.grow_spring,
            bridge_spring: snap.bridge_spring,
            target_x,
            target_y,
            target_w,
            target_h,
            target_r,
            target_corners_avg: settled_r,
        })
    }

    fn step(&mut self, dt: f32) -> bool {
        let mode = self
            .config
            .morph_from
            .as_ref()
            .map(|m| m.mode)
            .unwrap_or_default();
        let scaled_dt = match self.config.tempo {
            GlassTempo::Quick => (dt * 1.35).min(0.05),
            GlassTempo::Default => dt,
        };
        let base_w = f32::from(self.base_bounds_css.size.width).max(1.0);
        let base_h = f32::from(self.base_bounds_css.size.height).max(1.0);

        let close_p = match mode {
            GlassMorphMode::Grow => {
                step_spring(&mut self.grow_spring, 0.0, GROW_CLOSE, scaled_dt);
                let g = self.grow_spring.value;
                let (gx, gy, gw, gh, gr) = evaluate_grow_geometry(
                    g,
                    [
                        self.target_x,
                        self.target_y,
                        self.target_w,
                        self.target_h,
                        self.target_r,
                    ],
                    base_w,
                    base_h,
                    self.target_corners_avg,
                );
                self.morph_x = SpringState::new(gx);
                self.morph_y = SpringState::new(gy);
                self.morph_w = SpringState::new(gw);
                self.morph_h = SpringState::new(gh);
                self.morph_r = SpringState::new(gr);
                g.clamp(0.0, 1.0)
            }
            GlassMorphMode::Morph => {
                step_spring(&mut self.morph_x, self.target_x, MORPH_CLOSE_SOFT, scaled_dt);
                step_spring(&mut self.morph_y, self.target_y, MORPH_CLOSE_SOFT, scaled_dt);
                step_spring(&mut self.morph_w, self.target_w, MORPH_CLOSE_SOFT, scaled_dt);
                step_spring(&mut self.morph_h, self.target_h, MORPH_CLOSE_SOFT, scaled_dt);
                step_spring(&mut self.morph_r, self.target_r, MORPH_CLOSE_SOFT, scaled_dt);
                morph_remaining_to_target(
                    [self.morph_x.value, self.morph_y.value, self.morph_w.value, self.morph_h.value],
                    [self.target_x, self.target_y, self.target_w, self.target_h],
                    [0.0, 0.0, base_w, base_h],
                )
            }
            GlassMorphMode::Stretch => {
                step_spring(&mut self.morph_x, self.target_x, STRETCH_CLOSE, scaled_dt);
                step_spring(&mut self.morph_y, self.target_y, STRETCH_CLOSE, scaled_dt);
                step_spring(&mut self.morph_w, self.target_w, STRETCH_CLOSE, scaled_dt);
                step_spring(&mut self.morph_h, self.target_h, STRETCH_CLOSE, scaled_dt);
                step_spring(&mut self.morph_r, self.target_r, STRETCH_CLOSE, scaled_dt);
                morph_remaining_to_target(
                    [self.morph_x.value, self.morph_y.value, self.morph_w.value, self.morph_h.value],
                    [self.target_x, self.target_y, self.target_w, self.target_h],
                    [0.0, 0.0, base_w, base_h],
                )
            }
        };

        if self.config.cohesion_mode == GlassCohesionMode::Transient && self.config.cohesion > 0.0 {
            if close_p > 0.12 && close_p < 0.92 {
                step_spring(&mut self.bridge_spring, 1.0, BRIDGE_ATTACH, scaled_dt);
            } else if close_p <= 0.12 {
                step_spring(&mut self.bridge_spring, 0.0, BRIDGE_ATTACH, scaled_dt);
            }
        }

        let alpha = if close_p > 0.28 {
            1.0
        } else {
            smoothstep(0.0, 0.28, close_p)
        };
        self.morph_alpha = SpringState::new(alpha);

        if mode == GlassMorphMode::Grow {
            return self.grow_spring.value > 0.025 || self.grow_spring.velocity.abs() > 0.08;
        }
        if close_p <= 0.03 {
            return false;
        }
        let pos_settled = |s: SpringState, target: f32| {
            (s.value - target).abs() <= 0.25 && s.velocity.abs() <= 0.8
        };
        !(pos_settled(self.morph_x, self.target_x)
            && pos_settled(self.morph_y, self.target_y)
            && pos_settled(self.morph_w, self.target_w)
            && pos_settled(self.morph_h, self.target_h)
            && pos_settled(self.morph_r, self.target_r))
    }

    fn as_anim_state(&self) -> GlassAnimState {
        GlassAnimState {
            morph_initialized: true,
            morph_active: true,
            morph_x: self.morph_x,
            morph_y: self.morph_y,
            morph_w: self.morph_w,
            morph_h: self.morph_h,
            morph_r: self.morph_r,
            morph_alpha: self.morph_alpha,
            grow_spring: self.grow_spring,
            bridge_spring: self.bridge_spring,
            resolved_anchor: Some([
                self.target_x,
                self.target_y,
                self.target_w,
                self.target_h,
                self.target_r,
            ]),
            content_opacity: 0.0,
            ..Default::default()
        }
    }
}

#[derive(Default)]
pub struct GlassRegistryState {
    pub prev_frame: Vec<GlassPaintedEntry>,
    pub curr_frame: Vec<GlassPaintedEntry>,
    prev_morphs: Vec<MorphSnapshot>,
    curr_morphs: Vec<MorphSnapshot>,
    closing_morphs: Vec<ClosingGlassMorph>,
    last_finish_tick: Option<web_time::Instant>,
}

impl GlassRegistryState {
    fn finish_frame(&mut self) -> bool {
        let changed = self.prev_frame != self.curr_frame;
        std::mem::swap(&mut self.prev_frame, &mut self.curr_frame);
        self.curr_frame.clear();
        changed
    }

    fn advance_morphs(&mut self, now: web_time::Instant) -> Vec<ClosingGlassMorph> {
        let dt = match self.last_finish_tick.replace(now) {
            Some(prev) => now.saturating_duration_since(prev).as_secs_f32().clamp(0.0, 0.05),
            None => 0.0,
        };

        // Cancel any closing morph whose cohesion group re-opened cleanly.
        self.closing_morphs.retain(|cm| {
            let Some(group) = cm.cohesion_group.as_deref() else {
                return true;
            };
            !self
                .curr_morphs
                .iter()
                .any(|m| m.cohesion_group.as_deref() == Some(group))
        });

        let prev_morphs = std::mem::take(&mut self.prev_morphs);
        for snap in prev_morphs {
            let still_mounted = self.curr_morphs.iter().any(|m| m.id == snap.id);
            if still_mounted {
                continue;
            }
            if let Some(group) = snap.cohesion_group.as_deref() {
                if self
                    .curr_morphs
                    .iter()
                    .any(|m| m.cohesion_group.as_deref() == Some(group))
                {
                    continue;
                }
            }
            if let Some(closing) = ClosingGlassMorph::from_snapshot(snap) {
                self.closing_morphs.push(closing);
            }
        }
        std::mem::swap(&mut self.prev_morphs, &mut self.curr_morphs);
        self.curr_morphs.clear();

        let mut active = std::mem::take(&mut self.closing_morphs);
        active.retain_mut(|cm| cm.step(dt));
        active
    }
}

pub type SharedGlassRegistry = Rc<RefCell<GlassRegistryState>>;

/// End-of-frame marker: removed or reshaped neighbours require a correction frame,
/// even when the surviving lenses did not move or animate. Also paints native
/// exit-morph contractions after deferred overlays at priority(10).
pub fn glass_frame_finish(
    registry: SharedGlassRegistry,
    now: web_time::Instant,
) -> gpui::AnyElement {
    gpui::deferred(GlassFrameFinishElement { registry, now })
        .with_priority(10)
        .into_any_element()
}

struct GlassFrameFinishElement {
    registry: SharedGlassRegistry,
    now: web_time::Instant,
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
        let active_closing = self.registry.borrow_mut().advance_morphs(self.now);
        let viewport = window.viewport_size();
        let scale = window.scale_factor();
        for cm in active_closing.iter() {
            let anim = cm.as_anim_state();
            let prim = build_liquid_glass_primitive(
                cm.id,
                cm.base_bounds_css,
                viewport,
                scale,
                cm.base_opacity,
                cm.style.as_ref(),
                &cm.config,
                &anim,
                &self.registry,
            );
            window.paint_liquid_glass(prim);
        }
        let has_closing = !active_closing.is_empty();
        let changed = {
            let mut state = self.registry.borrow_mut();
            state.closing_morphs = active_closing;
            state.finish_frame()
        };
        if changed || has_closing {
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

fn anchor_origin_in_box(
    anchor: GlassMorphAnchor,
    base_w: f32,
    base_h: f32,
    init_w: f32,
    init_h: f32,
) -> (f32, f32) {
    match anchor {
        GlassMorphAnchor::Center => ((base_w - init_w) * 0.5, (base_h - init_h) * 0.5),
        GlassMorphAnchor::Top => ((base_w - init_w) * 0.5, 0.0),
        GlassMorphAnchor::TopStart => (0.0, 0.0),
        GlassMorphAnchor::TopEnd => (base_w - init_w, 0.0),
        GlassMorphAnchor::Bottom => ((base_w - init_w) * 0.5, base_h - init_h),
        GlassMorphAnchor::BottomStart => (0.0, base_h - init_h),
        GlassMorphAnchor::BottomEnd => (base_w - init_w, base_h - init_h),
        GlassMorphAnchor::Left => (0.0, (base_h - init_h) * 0.5),
        GlassMorphAnchor::Right => (base_w - init_w, (base_h - init_h) * 0.5),
    }
}

fn morph_remaining_to_target(cur: [f32; 4], target: [f32; 4], start: [f32; 4]) -> f32 {
    let total = (target[0] - start[0]).abs()
        + (target[1] - start[1]).abs()
        + (target[2] - start[2]).abs()
        + (target[3] - start[3]).abs();
    if total <= 1.0 {
        return 0.0;
    }
    let remaining = (target[0] - cur[0]).abs()
        + (target[1] - cur[1]).abs()
        + (target[2] - cur[2]).abs()
        + (target[3] - cur[3]).abs();
    (remaining / total).clamp(0.0, 1.0)
}

fn evaluate_grow_geometry(
    g: f32,
    anchor: [f32; 5],
    base_w: f32,
    base_h: f32,
    target_r: f32,
) -> (f32, f32, f32, f32, f32) {
    let [init_x, init_y, init_w, init_h, init_r] = anchor;
    let init_cx = init_x + init_w * 0.5;
    let init_cy = init_y + init_h * 0.5;
    let base_cx = base_w * 0.5;
    let base_cy = base_h * 0.5;
    let along_y = (init_y + init_h <= 2.0)
        || (init_y >= base_h - 2.0)
        || (base_cy - init_cy).abs() >= (base_cx - init_cx).abs();
    let ease = |leads: bool| -> f32 {
        if g >= 1.0 {
            g
        } else if leads {
            1.0 - (1.0 - g.max(0.0)).powf(1.6)
        } else {
            g.max(0.0).powf(1.4)
        }
    };
    let px = ease(!along_y);
    let py = ease(along_y);
    let cur_w = (init_w + (base_w - init_w) * px).max(8.0);
    let cur_h = (init_h + (base_h - init_h) * py).max(8.0);
    let cur_cx = init_cx + (base_cx - init_cx) * px;
    let cur_cy = init_cy + (base_cy - init_cy) * py;
    let cur_x = cur_cx - cur_w * 0.5;
    let cur_y = cur_cy - cur_h * 0.5;
    let half = (cur_w * 0.5).min(cur_h * 0.5);
    let far = g.clamp(0.0, 1.0);
    let own = init_r.min(half) + (target_r.min(half) - init_r.min(half)) * far;
    let round = half.min(own.max(0.68 * half));
    let cur_r = half.min(own + (round - own) * (1.0 - smoothstep(0.35, 0.80, far)));
    (cur_x, cur_y, cur_w, cur_h, cur_r)
}

fn lookup_anchor_entry(
    id: u64,
    group: &str,
    registry: &SharedGlassRegistry,
) -> Option<GlassPaintedEntry> {
    if group.is_empty() {
        return None;
    }
    let state = registry.borrow();
    state
        .curr_frame
        .iter()
        .chain(state.prev_frame.iter())
        .find(|entry| entry.id != id && entry.group == group && !entry.is_transient)
        .or_else(|| {
            state
                .curr_frame
                .iter()
                .chain(state.prev_frame.iter())
                .find(|entry| entry.id != id && entry.group == group)
        })
        .cloned()
}

fn select_cohesion_neighbors(
    id: u64,
    group: &str,
    self_bounds_css: Bounds<Pixels>,
    cohesion: f32,
    self_is_transient: bool,
    unit_css: f32,
    registry: &SharedGlassRegistry,
) -> (u32, [[f32; 4]; 4], [[f32; 4]; 4], f32) {
    let mut near_box = [[0.0; 4]; 4];
    let mut near_shape = [[0.0; 4]; 4];
    if cohesion <= 0.0 || group.is_empty() {
        return (0, near_box, near_shape, 0.0);
    }

    let state = registry.borrow();

    // Prefer current-frame entries when available so first-frame order still
    // sees earlier siblings, and fall back to previous frame otherwise.
    let mut candidates: Vec<(&GlassPaintedEntry, f32, f32, f32)> = Vec::new();
    let mut seen_ids = Vec::new();
    for entry in state.curr_frame.iter().chain(state.prev_frame.iter()) {
        if entry.id == id
            || entry.group != group
            || entry.effective_cohesion <= 0.01
            || seen_ids.contains(&entry.id)
        {
            continue;
        }
        seen_ids.push(entry.id);
        let pair_cohesion = cohesion.min(entry.effective_cohesion);
        let pair_reach = (pair_cohesion * 3.0).max(48.0);
        let gap = edge_gap_px(self_bounds_css, entry.body_bounds_css);
        // Never let a static main control carve or discolor its face against an
        // overlapping transient derived glass (popup opening/retracting over it).
        if !self_is_transient && entry.is_transient && gap < -1.0 {
            continue;
        }
        if gap < pair_reach {
            candidates.push((entry, gap, pair_cohesion, pair_reach));
        }
    }

    candidates.sort_by(|a, b| {
        if self_is_transient {
            b.0.is_transient
                .cmp(&a.0.is_transient)
                .reverse()
                .then_with(|| a.1.total_cmp(&b.1))
        } else {
            a.1.total_cmp(&b.1)
        }
    });
    candidates.truncate(4);

    let self_cx = f32::from(self_bounds_css.origin.x) + f32::from(self_bounds_css.size.width) * 0.5;
    let self_cy =
        f32::from(self_bounds_css.origin.y) + f32::from(self_bounds_css.size.height) * 0.5;
    let mut max_bridge_px = 0.0f32;

    for (index, (other, gap, pair_cohesion, pair_reach)) in candidates.iter().enumerate() {
        let softness_px = cohesion_softness(*gap, *pair_reach, *pair_cohesion);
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
    "motionMode",
    "bud",
    "morphFrom",
    "tempo",
    "interactive",
    "pressScale",
    "pressGlow",
    "restFrost",
    "restOpacity",
    "openOpacity",
    "travelScale",
    "cursorLight",
    "pull",
    "cohesion",
    "cohesionGroup",
    "cohesionMode",
    "animateBounds",
    "pulse",
    "pulseHold",
    "sweep",
    "gather",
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
    Gather,
    Wave,
}

impl GlassBendMode {
    fn as_u32(self) -> u32 {
        match self {
            Self::Edge => gpui::LiquidGlass::BEND_EDGE,
            Self::Radial => gpui::LiquidGlass::BEND_RADIAL,
            Self::Bezel => gpui::LiquidGlass::BEND_BEZEL,
            Self::Gather => gpui::LiquidGlass::BEND_GATHER,
            Self::Wave => gpui::LiquidGlass::BEND_WAVE,
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Default)]
pub enum GlassCohesionMode {
    #[default]
    Static,
    Transient,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Default)]
pub enum GlassMotionMode {
    #[default]
    Slide,
    Drag,
    Snap,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Default)]
pub enum GlassSweepFrom {
    #[default]
    Center,
    Top,
    Bottom,
    Left,
    Right,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Default)]
pub enum GlassSweepStyle {
    #[default]
    Orb,
    Wave,
}

#[derive(Clone, Debug, PartialEq)]
pub struct GlassSweepConfig {
    pub style: GlassSweepStyle,
    pub from: GlassSweepFrom,
    pub duration_ms: f32,
    pub at_x: Option<f32>,
    pub at_y: Option<f32>,
    pub band_width: f32,
    pub colors: Option<[[f32; 4]; 4]>,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Default)]
pub enum GlassGatherKind {
    #[default]
    Ripple,
    Lean,
}

#[derive(Clone, Debug, PartialEq)]
pub struct GlassGatherConfig {
    pub kind: GlassGatherKind,
    pub at_x: Option<f32>,
    pub at_y: Option<f32>,
    pub hold_ms: f32,
    pub duration_ms: f32,
    pub speed: f32,
    pub decay: f32,
    pub band: f32,
    pub crest: f32,
    pub trough: f32,
    pub split: f32,
    pub strength: f32,
    pub seq: u64,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Default)]
pub enum GlassMorphMode {
    Stretch,
    #[default]
    Morph,
    Grow,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Default)]
pub enum GlassTempo {
    #[default]
    Default,
    Quick,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Default)]
pub enum GlassMorphAnchor {
    #[default]
    Center,
    Top,
    TopStart,
    TopEnd,
    Bottom,
    BottomStart,
    BottomEnd,
    Left,
    Right,
}

#[derive(Clone, Debug, PartialEq, Default)]
pub struct GlassMorphFromConfig {
    pub mode: GlassMorphMode,
    pub width: Option<f32>,
    pub height: Option<f32>,
    pub scale_x: Option<f32>,
    pub scale_y: Option<f32>,
    pub offset_x: f32,
    pub offset_y: f32,
    pub radius: Option<f32>,
    pub anchor: GlassMorphAnchor,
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
    pub rest_frost: f32,
    pub rest_opacity: Option<f32>,
    pub open_opacity: Option<f32>,
    pub travel_scale_x: f32,
    pub travel_scale_y: f32,
    pub cursor_light: bool,
    pub pull: f32,
    pub cohesion: f32,
    pub cohesion_group: Option<String>,
    pub cohesion_mode: GlassCohesionMode,
    pub animate_bounds: bool,
    pub pulse: Option<f32>,
    pub pulse_hold: f32,
    pub droplets: Vec<GlassDropletConfig>,
    pub pressed: Option<bool>,
    pub hovered: Option<bool>,
    pub disabled: bool,
    pub reduced_motion: bool,
    pub reduced_transparency: bool,
    pub motion_position: Option<[f32; 2]>,
    pub motion_mode: GlassMotionMode,
    pub bud: Option<f32>,
    pub morph_from: Option<GlassMorphFromConfig>,
    pub sweep: Option<GlassSweepConfig>,
    pub gather: Option<GlassGatherConfig>,
    pub tempo: GlassTempo,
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
            rest_frost: 0.0,
            rest_opacity: None,
            open_opacity: None,
            travel_scale_x: 0.0,
            travel_scale_y: 0.0,
            cursor_light: true,
            pull: 6.0,
            cohesion: 0.0,
            cohesion_group: None,
            cohesion_mode: GlassCohesionMode::Static,
            animate_bounds: false,
            pulse: None,
            pulse_hold: 0.0,
            droplets: Vec::new(),
            pressed: None,
            hovered: None,
            disabled: false,
            reduced_motion: false,
            reduced_transparency: false,
            motion_position: None,
            motion_mode: GlassMotionMode::Slide,
            bud: None,
            morph_from: None,
            sweep: None,
            gather: None,
            tempo: GlassTempo::Default,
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
                    Some("gather") => GlassBendMode::Gather,
                    Some("wave") => GlassBendMode::Wave,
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
            "restFrost" => self.rest_frost = val_f32(value, defaults.rest_frost).clamp(0.0, 1.0),
            "restOpacity" => {
                self.rest_opacity = opt_f32(value).map(|v| v.clamp(0.0, 1.0));
            }
            "openOpacity" => {
                self.open_opacity = opt_f32(value).map(|v| v.clamp(0.0, 1.0));
            }
            "travelScale" => {
                if let Some(obj) = value.as_object() {
                    self.travel_scale_x = obj.get("x").map(|v| val_f32(v, 0.0)).unwrap_or(0.0).clamp(0.0, 0.6);
                    self.travel_scale_y = obj.get("y").map(|v| val_f32(v, 0.0)).unwrap_or(0.0).clamp(0.0, 0.6);
                } else {
                    self.travel_scale_x = 0.0;
                    self.travel_scale_y = 0.0;
                }
            }
            "cursorLight" => self.cursor_light = value.as_bool().unwrap_or(defaults.cursor_light),
            "pull" => self.pull = val_f32(value, defaults.pull),
            "cohesion" => self.cohesion = val_f32(value, defaults.cohesion),
            "cohesionGroup" => {
                self.cohesion_group = value
                    .as_str()
                    .filter(|s| !s.is_empty())
                    .map(ToString::to_string)
            }
            "cohesionMode" => {
                self.cohesion_mode = match value.as_str() {
                    Some("transient") => GlassCohesionMode::Transient,
                    _ => GlassCohesionMode::Static,
                };
            }
            "animateBounds" => {
                self.animate_bounds = value.as_bool().unwrap_or(false);
            }
            "pulse" => {
                self.pulse = opt_f32(value);
            }
            "pulseHold" => {
                self.pulse_hold = val_f32(value, defaults.pulse_hold).clamp(0.0, 2.0);
            }
            "motionMode" => {
                self.motion_mode = match value.as_str() {
                    Some("drag") => GlassMotionMode::Drag,
                    Some("snap") => GlassMotionMode::Snap,
                    _ => GlassMotionMode::Slide,
                };
            }
            "bud" => {
                self.bud = opt_f32(value);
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
            "morphFrom" => {
                self.morph_from = if let Some(obj) = value.as_object() {
                    let mode = match obj.get("mode").and_then(|v| v.as_str()) {
                        Some("stretch") => GlassMorphMode::Stretch,
                        Some("grow") => GlassMorphMode::Grow,
                        _ => GlassMorphMode::Morph,
                    };
                    let anchor = match obj.get("anchor").and_then(|v| v.as_str()) {
                        Some("top") => GlassMorphAnchor::Top,
                        Some("top-start") => GlassMorphAnchor::TopStart,
                        Some("top-end") => GlassMorphAnchor::TopEnd,
                        Some("bottom") => GlassMorphAnchor::Bottom,
                        Some("bottom-start") => GlassMorphAnchor::BottomStart,
                        Some("bottom-end") => GlassMorphAnchor::BottomEnd,
                        Some("left") => GlassMorphAnchor::Left,
                        Some("right") => GlassMorphAnchor::Right,
                        _ => GlassMorphAnchor::Center,
                    };
                    Some(GlassMorphFromConfig {
                        mode,
                        width: obj.get("width").and_then(opt_f32).filter(|w| *w > 0.0),
                        height: obj.get("height").and_then(opt_f32).filter(|h| *h > 0.0),
                        scale_x: obj.get("scaleX").and_then(opt_f32).filter(|s| *s > 0.0),
                        scale_y: obj.get("scaleY").and_then(opt_f32).filter(|s| *s > 0.0),
                        offset_x: obj.get("offsetX").and_then(opt_f32).unwrap_or(0.0),
                        offset_y: obj.get("offsetY").and_then(opt_f32).unwrap_or(0.0),
                        radius: obj.get("radius").and_then(opt_f32).filter(|r| *r >= 0.0),
                        anchor,
                    })
                } else {
                    None
                };
            }
            "sweep" => {
                self.sweep = if let Some(obj) = value.as_object() {
                    let style = match obj.get("style").and_then(|v| v.as_str()) {
                        Some("wave") => GlassSweepStyle::Wave,
                        _ => GlassSweepStyle::Orb,
                    };
                    let from = match obj.get("from").and_then(|v| v.as_str()) {
                        Some("top") => GlassSweepFrom::Top,
                        Some("bottom") => GlassSweepFrom::Bottom,
                        Some("left") => GlassSweepFrom::Left,
                        Some("right") => GlassSweepFrom::Right,
                        _ => GlassSweepFrom::Center,
                    };
                    let colors = obj.get("colors").and_then(|v| v.as_array()).and_then(|arr| {
                        let parsed: Vec<[f32; 4]> = arr.iter().filter_map(opt_rgba).collect();
                        if parsed.is_empty() {
                            None
                        } else {
                            Some([
                                parsed[0],
                                *parsed.get(1).unwrap_or(&parsed[0]),
                                *parsed.get(2).unwrap_or(&parsed[parsed.len() - 1]),
                                *parsed.get(3).unwrap_or(&parsed[parsed.len() - 1]),
                            ])
                        }
                    });
                    Some(GlassSweepConfig {
                        style,
                        from,
                        duration_ms: obj.get("durationMs").and_then(opt_f32).unwrap_or(620.0).max(120.0),
                        at_x: obj.get("atX").and_then(opt_f32),
                        at_y: obj.get("atY").and_then(opt_f32),
                        band_width: obj.get("bandWidth").and_then(opt_f32).unwrap_or(140.0),
                        colors,
                    })
                } else {
                    None
                };
            }
            "gather" => {
                self.gather = if let Some(obj) = value.as_object() {
                    let kind = match obj.get("kind").and_then(|v| v.as_str()) {
                        Some("lean") => GlassGatherKind::Lean,
                        _ => GlassGatherKind::Ripple,
                    };
                    Some(GlassGatherConfig {
                        kind,
                        at_x: obj.get("atX").and_then(opt_f32),
                        at_y: obj.get("atY").and_then(opt_f32),
                        hold_ms: obj.get("holdMs").and_then(opt_f32).unwrap_or(110.0).max(0.0),
                        duration_ms: obj.get("durationMs").and_then(opt_f32).unwrap_or(920.0).max(120.0),
                        speed: obj.get("speed").and_then(opt_f32).unwrap_or(1450.0).max(200.0),
                        decay: obj.get("decay").and_then(opt_f32).unwrap_or(2.4).max(0.1),
                        band: obj.get("band").and_then(opt_f32).unwrap_or(48.0).max(8.0),
                        crest: obj.get("crest").and_then(opt_f32).unwrap_or(14.0),
                        trough: obj.get("trough").and_then(opt_f32).unwrap_or(5.0),
                        split: obj.get("split").and_then(opt_f32).unwrap_or(2.0).max(0.0),
                        strength: obj.get("strength").and_then(opt_f32).unwrap_or(1.0).clamp(0.0, 1.5),
                        seq: obj.get("seq").and_then(|v| v.as_u64()).unwrap_or(1),
                    })
                } else {
                    None
                };
            }
            "tempo" => {
                self.tempo = match value.as_str() {
                    Some("quick") => GlassTempo::Quick,
                    _ => GlassTempo::Default,
                };
            }
            _ => {}
        }
    }

    fn effective_cohesion_group(&self) -> Option<&str> {
        if self.cohesion <= 0.0 {
            return self.cohesion_group.as_deref();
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

#[derive(Clone, Debug, PartialEq)]
struct AnimatedDroplet {
    config: GlassDropletConfig,
    progress: SpringState,
    target: f32,
    closing: f32,
}

#[derive(Default)]
struct GlassAnimStateData {
    hovered: bool,
    pressed_pointer: bool,
    drag_origin: Option<Point<Pixels>>,
    cursor_pos: Option<Point<Pixels>>,
    last_bounds_css: Option<Bounds<Pixels>>,
    press_spring: SpringState,
    press_y_spring: SpringState,
    travel_lift_spring: SpringState,
    bud_initialized: bool,
    bud_spring: SpringState,
    last_bud: Option<f32>,
    was_traveling: bool,
    light_spring: SpringState,
    hover_x_spring: SpringState,
    hover_y_spring: SpringState,
    pull_x_spring: SpringState,
    pull_y_spring: SpringState,
    position_springs: Option<[SpringState; 2]>,
    morph_initialized: bool,
    morph_active: bool,
    morph_x: SpringState,
    morph_y: SpringState,
    morph_w: SpringState,
    morph_h: SpringState,
    morph_r: SpringState,
    morph_alpha: SpringState,
    grow_spring: SpringState,
    bridge_spring: SpringState,
    bridge_snapped: bool,
    resolved_anchor: Option<[f32; 5]>,
    content_opacity: f32,
    owner_id: u64,
    droplets_initialized: bool,
    droplet_anim: Vec<AnimatedDroplet>,
    sweep_initialized: bool,
    sweep_active: bool,
    sweep_elapsed: f32,
    gather_initialized: bool,
    gather_active: bool,
    gather_elapsed: f32,
    gather_seq: u64,
    gather_lean: SpringState,
    bounds_anim_active: bool,
    bounds_w: SpringState,
    bounds_h: SpringState,
    bounds_r: SpringState,
    last_layout_size: Option<(f32, f32, f32)>,
    last_pulse: Option<f32>,
    pulse_hold_remaining: f32,
    glow_hold: f32,
    glow_age: f32,
    last_tick: Option<web_time::Instant>,
}

type GlassAnimState = GlassAnimStateData;

impl GlassAnimState {
    fn step_dt(&mut self, now: web_time::Instant) -> f32 {
        match self.last_tick.replace(now) {
            Some(prev) => now.saturating_duration_since(prev).as_secs_f32(),
            None => 0.0,
        }
    }

    fn step_with_dt(&mut self, config: &GlassConfig, dt: f32) -> bool {
        let mut moving = false;
        let scaled_dt = match config.tempo {
            GlassTempo::Quick => (dt * 1.35).min(0.05),
            GlassTempo::Default => dt,
        };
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
        if let Some(target) = config.motion_position {
            if config.reduced_motion || config.disabled || config.motion_mode == GlassMotionMode::Snap {
                self.position_springs = Some(target.map(SpringState::new));
            } else {
                let pos_spring = if config.motion_mode == GlassMotionMode::Drag {
                    LENS_DRAG
                } else {
                    LENS_SLIDE
                };
                let position = self
                    .position_springs
                    .get_or_insert_with(|| target.map(SpringState::new));
                for (spring, target) in position.iter_mut().zip(target) {
                    let active = step_spring(spring, target, pos_spring, scaled_dt);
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

        if let Some(next_bud) = config.bud {
            if self.last_bud != Some(next_bud) {
                self.last_bud = Some(next_bud);
                if self.bud_initialized && !config.reduced_motion && !config.disabled {
                    self.bud_spring = SpringState::new(0.0);
                } else {
                    self.bud_spring = SpringState::new(1.0);
                }
                self.bud_initialized = true;
            }
        } else {
            self.last_bud = None;
        }
        if !self.bud_initialized {
            self.bud_spring = SpringState::new(1.0);
            self.bud_initialized = true;
        }

        let width_ref = self
            .last_layout_size
            .map(|(w, _, _)| w)
            .or_else(|| self.last_bounds_css.map(|b| f32::from(b.size.width)))
            .unwrap_or(96.0);
        let arrive_tol = (width_ref * 0.06).clamp(1.2, 6.0);
        let is_traveling = config.motion_position.is_some_and(|target| {
            !config.reduced_motion
                && !config.disabled
                && config.motion_mode == GlassMotionMode::Slide
                && self.position_springs.is_some_and(|p| {
                    (p[0].value - target[0]).hypot(p[1].value - target[1]) > arrive_tol
                })
        });
        let target_travel_lift =
            if config.motion_position.is_some() && (is_traveling || active_press) {
                1.0
            } else {
                0.0
            };

        if self.pulse_hold_remaining > 0.0 && !config.reduced_motion && !config.disabled {
            self.pulse_hold_remaining = (self.pulse_hold_remaining - scaled_dt).max(0.0);
            moving = true;
        } else {
            self.pulse_hold_remaining = 0.0;
        }
        let effective_press = active_press || self.pulse_hold_remaining > 0.0;
        if active_press && !config.reduced_motion && !config.disabled {
            self.glow_hold = 1.0;
            self.glow_age = 0.0;
        } else if self.glow_hold > 1e-3 && !config.reduced_motion && !config.disabled {
            self.glow_age += scaled_dt;
            self.glow_hold = (1.0 - self.glow_age / 0.28).max(0.0).powi(2);
            if self.glow_hold > 1e-3 {
                moving = true;
            } else {
                self.glow_hold = 0.0;
            }
        } else {
            self.glow_hold = 0.0;
            self.glow_age = 0.0;
        }

        let target_press = if effective_press { 1.0 } else { 0.0 };
        let mut target_light: f32 = if effective_press {
            1.0
        } else if active_hover && (config.interactive || config.cursor_light) {
            0.35
        } else {
            0.0
        };
        if self.was_traveling
            && !is_traveling
            && !active_press
            && config.motion_mode == GlassMotionMode::Slide
            && !config.reduced_motion
            && !config.disabled
        {
            self.light_spring.value = self.light_spring.value.max(0.42);
            target_light = target_light.max(0.18);
        }
        self.was_traveling = is_traveling;
        if config.reduced_motion {
            self.pulse_hold_remaining = 0.0;
            self.glow_hold = 0.0;
            self.glow_age = 0.0;
            self.press_spring = SpringState::new(target_press);
            self.press_y_spring = SpringState::new(target_press);
            self.travel_lift_spring = SpringState::new(if active_press { 1.0 } else { 0.0 });
            self.bud_spring = SpringState::new(1.0);
            self.light_spring = SpringState::new(target_light);
            self.hover_x_spring = SpringState::default();
            self.hover_y_spring = SpringState::default();
            self.pull_x_spring = SpringState::default();
            self.pull_y_spring = SpringState::default();
            return false;
        }
        let (target_hx, target_hy) = if active_hover && !active_press && config.interactive {
            (0.036, 0.032)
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
        moving |= step_spring(&mut self.press_spring, target_press, JELLY_X, scaled_dt);
        moving |= step_spring(&mut self.press_y_spring, target_press, JELLY_Y, scaled_dt);
        moving |= step_spring(&mut self.travel_lift_spring, target_travel_lift, TRAVEL_LIFT, scaled_dt);
        moving |= step_spring(&mut self.bud_spring, 1.0, TRAVEL_LIFT, scaled_dt);
        moving |= step_spring(&mut self.light_spring, target_light, light_spring_cfg, scaled_dt);
        moving |= step_spring(&mut self.hover_x_spring, target_hx, HOVER_X, scaled_dt);
        moving |= step_spring(&mut self.hover_y_spring, target_hy, HOVER_Y, scaled_dt);
        moving |= step_spring(&mut self.pull_x_spring, target_px, PULL_RETURN, scaled_dt);
        moving |= step_spring(&mut self.pull_y_spring, target_py, PULL_RETURN, scaled_dt);
        moving
    }

    #[cfg(test)]
    fn step(&mut self, config: &GlassConfig, now: web_time::Instant) -> bool {
        let dt = self.step_dt(now);
        self.step_with_dt(config, dt)
    }

    fn step_morph(
        &mut self,
        config: &GlassConfig,
        bounds_css: Bounds<Pixels>,
        target_r: f32,
        registry: Option<&SharedGlassRegistry>,
        dt: f32,
    ) -> bool {
        let base_x = f32::from(bounds_css.origin.x);
        let base_y = f32::from(bounds_css.origin.y);
        let base_w = f32::from(bounds_css.size.width).max(1.0);
        let base_h = f32::from(bounds_css.size.height).max(1.0);
        let Some(mf) = &config.morph_from else {
            self.morph_active = false;
            self.content_opacity = 1.0;
            return false;
        };
        let scaled_dt = match config.tempo {
            GlassTempo::Quick => (dt * 1.75).min(0.05),
            GlassTempo::Default => dt,
        };
        if !self.morph_initialized {
            self.morph_initialized = true;
            if config.reduced_motion || config.disabled {
                self.morph_x = SpringState::new(0.0);
                self.morph_y = SpringState::new(0.0);
                self.morph_w = SpringState::new(base_w);
                self.morph_h = SpringState::new(base_h);
                self.morph_r = SpringState::new(target_r);
                self.morph_alpha = SpringState::new(1.0);
                self.grow_spring = SpringState::new(1.0);
                self.bridge_spring = SpringState::new(0.0);
                self.bridge_snapped = true;
                self.resolved_anchor = None;
                self.content_opacity = 1.0;
                self.morph_active = false;
                return false;
            }

            let live_trigger = if mf.scale_x.is_none() && mf.scale_y.is_none() {
                registry
                    .zip(config.cohesion_group.as_deref())
                    .and_then(|(reg, group)| lookup_anchor_entry(self.id_hint(), group, reg))
            } else {
                None
            };

            let (init_x, init_y, init_w, init_h, init_r) = if let Some(tr) = live_trigger {
                let tx = f32::from(tr.body_bounds_css.origin.x) - base_x;
                let ty = f32::from(tr.body_bounds_css.origin.y) - base_y;
                let tw = f32::from(tr.body_bounds_css.size.width).max(8.0);
                let th = f32::from(tr.body_bounds_css.size.height).max(8.0);
                let tr_r = tr.corner_radius_css.max(0.0);
                match mf.mode {
                    GlassMorphMode::Stretch => {
                        let tr_cx = tx + tw * 0.5;
                        let tr_cy = ty + th * 0.5;
                        let base_cx = base_w * 0.5;
                        let base_cy = base_h * 0.5;
                        let dy = base_cy - tr_cy;
                        let dx = base_cx - tr_cx;
                        if dy.abs() >= dx.abs() && ty + th <= 2.0 {
                            let iw = (tw * 0.78).max(24.0);
                            let ih = (th * 0.65).max(20.0);
                            (tx + (tw - iw) * 0.5, (ty + th) - ih * 0.14, iw, ih, ih * 0.5)
                        } else if dy.abs() >= dx.abs() && ty >= base_h - 2.0 {
                            let iw = (tw * 0.78).max(24.0);
                            let ih = (th * 0.65).max(20.0);
                            (tx + (tw - iw) * 0.5, ty - ih * 0.86, iw, ih, ih * 0.5)
                        } else {
                            (tx, ty, tw, th, tr_r)
                        }
                    }
                    GlassMorphMode::Morph | GlassMorphMode::Grow => (tx, ty, tw, th, tr_r),
                }
            } else {
                let iw = mf
                    .width
                    .unwrap_or_else(|| base_w * mf.scale_x.unwrap_or(1.0))
                    .max(8.0);
                let ih = mf
                    .height
                    .unwrap_or_else(|| base_h * mf.scale_y.unwrap_or(1.0))
                    .max(8.0);
                let ir = mf.radius.unwrap_or(target_r).max(0.0);
                let (ax, ay) = anchor_origin_in_box(mf.anchor, base_w, base_h, iw, ih);
                (ax + mf.offset_x, ay + mf.offset_y, iw, ih, ir)
            };

            let init_alpha = if config.cohesion > 0.0 || mf.anchor != GlassMorphAnchor::Center || config.cohesion_group.is_some() {
                1.0
            } else {
                0.75
            };
            self.resolved_anchor = Some([init_x, init_y, init_w, init_h, init_r]);
            self.morph_x = SpringState::new(init_x);
            self.morph_y = SpringState::new(init_y);
            self.morph_w = SpringState::new(init_w);
            self.morph_h = SpringState::new(init_h);
            self.morph_r = SpringState::new(init_r);
            self.morph_alpha = SpringState::new(init_alpha);
            self.grow_spring = SpringState::new(0.0);
            self.content_opacity = 0.0;
            if config.cohesion_mode == GlassCohesionMode::Transient && config.cohesion > 0.0 {
                self.bridge_spring = SpringState::new(1.0);
                self.bridge_snapped = false;
            } else {
                self.bridge_spring = SpringState::new(0.0);
                self.bridge_snapped = true;
            }
            self.morph_active = true;
            return true;
        }
        if !self.morph_active {
            self.content_opacity = 1.0;
            return false;
        }
        if config.reduced_motion || config.disabled {
            self.morph_x = SpringState::new(0.0);
            self.morph_y = SpringState::new(0.0);
            self.morph_w = SpringState::new(base_w);
            self.morph_h = SpringState::new(base_h);
            self.morph_r = SpringState::new(target_r);
            self.morph_alpha = SpringState::new(1.0);
            self.grow_spring = SpringState::new(1.0);
            self.bridge_spring = SpringState::new(0.0);
            self.bridge_snapped = true;
            self.content_opacity = 1.0;
            self.morph_active = false;
            return false;
        }

        let anchor = self.resolved_anchor.unwrap_or([0.0, 0.0, base_w, base_h, target_r]);
        let anchor_xywh = [anchor[0], anchor[1], anchor[2], anchor[3]];

        let (p, geom_done) = match mf.mode {
            GlassMorphMode::Grow => {
                let g_active = step_spring(&mut self.grow_spring, 1.0, GROW_OPEN, scaled_dt);
                let g = self.grow_spring.value;
                let (gx, gy, gw, gh, gr) =
                    evaluate_grow_geometry(g, anchor, base_w, base_h, target_r);
                self.morph_x = SpringState::new(gx);
                self.morph_y = SpringState::new(gy);
                self.morph_w = SpringState::new(gw);
                self.morph_h = SpringState::new(gh);
                self.morph_r = SpringState::new(gr);
                step_spring(&mut self.morph_alpha, 1.0, MORPH_ALPHA, scaled_dt);
                let done = !g_active
                    || ((g - 1.0).abs() <= 0.008 && self.grow_spring.velocity.abs() <= 0.03);
                (g.clamp(0.0, 1.0), done)
            }
            GlassMorphMode::Morph => {
                let tall = (base_h - anchor[3]).abs() >= (base_w - anchor[2]).abs();
                let (w_spring, h_spring) = if tall {
                    (MORPH_CROSS, MORPH_LEAD)
                } else {
                    (MORPH_LEAD, MORPH_CROSS)
                };
                step_spring(&mut self.morph_x, 0.0, MORPH_POS, scaled_dt);
                step_spring(&mut self.morph_y, 0.0, MORPH_POS, scaled_dt);
                step_spring(&mut self.morph_w, base_w, w_spring, scaled_dt);
                step_spring(&mut self.morph_h, base_h, h_spring, scaled_dt);
                step_spring(&mut self.morph_r, target_r, MORPH_RADIUS, scaled_dt);
                step_spring(&mut self.morph_alpha, 1.0, MORPH_ALPHA, scaled_dt);

                let rem = morph_remaining_to_target(
                    [self.morph_x.value, self.morph_y.value, self.morph_w.value, self.morph_h.value],
                    [0.0, 0.0, base_w, base_h],
                    anchor_xywh,
                );
                let pos_settled = |s: SpringState, target: f32| {
                    (s.value - target).abs() <= 0.15 && s.velocity.abs() <= 0.5
                };
                let alpha_settled = (self.morph_alpha.value - 1.0).abs() <= 0.005
                    && self.morph_alpha.velocity.abs() <= 0.05;
                let done = alpha_settled
                    && pos_settled(self.morph_x, 0.0)
                    && pos_settled(self.morph_y, 0.0)
                    && pos_settled(self.morph_w, base_w)
                    && pos_settled(self.morph_h, base_h)
                    && pos_settled(self.morph_r, target_r);
                (1.0 - rem, done)
            }
            GlassMorphMode::Stretch => {
                step_spring(&mut self.morph_x, 0.0, STRETCH_POS, scaled_dt);
                step_spring(&mut self.morph_y, 0.0, STRETCH_POS, scaled_dt);
                step_spring(&mut self.morph_w, base_w, STRETCH_W, scaled_dt);
                step_spring(&mut self.morph_h, base_h, STRETCH_H, scaled_dt);
                step_spring(&mut self.morph_r, target_r, STRETCH_RADIUS, scaled_dt);
                step_spring(&mut self.morph_alpha, 1.0, MORPH_ALPHA, scaled_dt);

                let rem = morph_remaining_to_target(
                    [self.morph_x.value, self.morph_y.value, self.morph_w.value, self.morph_h.value],
                    [0.0, 0.0, base_w, base_h],
                    anchor_xywh,
                );
                let pos_settled = |s: SpringState, target: f32| {
                    (s.value - target).abs() <= 0.15 && s.velocity.abs() <= 0.5
                };
                let alpha_settled = (self.morph_alpha.value - 1.0).abs() <= 0.005
                    && self.morph_alpha.velocity.abs() <= 0.05;
                let done = alpha_settled
                    && pos_settled(self.morph_x, 0.0)
                    && pos_settled(self.morph_y, 0.0)
                    && pos_settled(self.morph_w, base_w)
                    && pos_settled(self.morph_h, base_h)
                    && pos_settled(self.morph_r, target_r);
                (1.0 - rem, done)
            }
        };

        self.content_opacity = match mf.mode {
            GlassMorphMode::Stretch => smoothstep(0.32, 0.82, p),
            GlassMorphMode::Grow => smoothstep(0.28, 0.78, p),
            GlassMorphMode::Morph => {
                if config.cohesion_group.is_some() || mf.anchor != GlassMorphAnchor::Center {
                    smoothstep(0.38, 0.86, p)
                } else {
                    smoothstep(0.10, 0.62, p)
                }
            }
        };

        let bridge_cutoff = if mf.mode == GlassMorphMode::Grow { 0.25 } else { 0.28 };
        let bridge_moving = if config.cohesion_mode == GlassCohesionMode::Transient
            && config.cohesion > 0.0
        {
            let target_bridge = if p < bridge_cutoff { 1.0 } else { 0.0 };
            let bridge_spring_cfg = if target_bridge > 0.5 {
                BRIDGE_ATTACH
            } else {
                BRIDGE_SNAP
            };
            step_spring(&mut self.bridge_spring, target_bridge, bridge_spring_cfg, scaled_dt);
            if self.bridge_spring.value < 0.14 && !self.bridge_snapped {
                self.bridge_snapped = true;
                self.press_y_spring.velocity += 1.1;
                self.press_spring.velocity -= 0.5;
            }
            self.bridge_spring.value > 0.01 || self.bridge_spring.velocity.abs() > 0.05
        } else {
            false
        };

        if !bridge_moving && geom_done {
            self.morph_x = SpringState::new(0.0);
            self.morph_y = SpringState::new(0.0);
            self.morph_w = SpringState::new(base_w);
            self.morph_h = SpringState::new(base_h);
            self.morph_r = SpringState::new(target_r);
            self.morph_alpha = SpringState::new(1.0);
            self.grow_spring = SpringState::new(1.0);
            self.bridge_spring = SpringState::new(0.0);
            self.content_opacity = 1.0;
            self.morph_active = false;
            false
        } else {
            true
        }
    }

    fn step_droplets(&mut self, config: &GlassConfig, dt: f32) -> bool {
        if !self.droplets_initialized {
            self.droplets_initialized = true;
            self.droplet_anim = config
                .droplets
                .iter()
                .take(4)
                .cloned()
                .map(|d| AnimatedDroplet {
                    config: d,
                    progress: SpringState::new(1.0),
                    target: 1.0,
                    closing: 0.0,
                })
                .collect();
            return false;
        }
        if config.reduced_motion || config.disabled {
            self.droplet_anim = config
                .droplets
                .iter()
                .take(4)
                .cloned()
                .map(|d| AnimatedDroplet {
                    config: d,
                    progress: SpringState::new(1.0),
                    target: 1.0,
                    closing: 0.0,
                })
                .collect();
            return false;
        }

        let active_press =
            config.interactive && !config.disabled && config.pressed.unwrap_or(self.pressed_pointer);
        let desired_len = config.droplets.len().min(4);
        let desired = &config.droplets[..desired_len];
        let mut matched_anim = vec![false; self.droplet_anim.len()];
        let mut unmatched_desired = Vec::new();

        // Match each desired droplet to the closest existing animated droplet by center
        // position so switching between bottom pills and right-side Clear never teleports.
        for next_cfg in desired {
            let mut best: Option<(usize, f32)> = None;
            for (i, d) in self.droplet_anim.iter().enumerate() {
                if matched_anim[i] {
                    continue;
                }
                let dist = (d.config.x - next_cfg.x).hypot(d.config.y - next_cfg.y);
                if dist <= 44.0 && best.is_none_or(|(_, best_d)| dist < best_d) {
                    best = Some((i, dist));
                }
            }
            if let Some((i, _)) = best {
                matched_anim[i] = true;
                let d = &mut self.droplet_anim[i];
                d.config = next_cfg.clone();
                d.target = if active_press { 0.0 } else { 1.0 };
            } else {
                unmatched_desired.push(next_cfg);
            }
        }
        for (i, d) in self.droplet_anim.iter_mut().enumerate() {
            if !matched_anim[i] {
                d.target = 0.0;
            }
        }
        for next_cfg in unmatched_desired {
            self.droplet_anim.push(AnimatedDroplet {
                config: next_cfg.clone(),
                progress: SpringState::new(0.0),
                target: if active_press { 0.0 } else { 1.0 },
                closing: 0.0,
            });
        }
        self.droplet_anim.sort_by(|a, b| {
            let a_active = a.target > 0.5;
            let b_active = b.target > 0.5;
            b_active
                .cmp(&a_active)
                .then_with(|| b.progress.value.total_cmp(&a.progress.value))
        });
        if self.droplet_anim.len() > 4 {
            self.droplet_anim.truncate(4);
        }

        let scaled_dt = match config.tempo {
            GlassTempo::Quick => (dt * 1.75).min(0.05),
            GlassTempo::Default => dt,
        };
        let mut moving = false;
        for d in self.droplet_anim.iter_mut() {
            let spring = if d.target > d.progress.value {
                DROPLET_OUT
            } else {
                DROPLET_IN
            };
            let active = step_spring(&mut d.progress, d.target, spring, scaled_dt);
            if (d.progress.value - d.target).abs() <= 0.005 && d.progress.velocity.abs() <= 0.02 {
                d.progress = SpringState::new(d.target);
            } else {
                moving |= active;
            }
            let target_closing = if d.target < 0.5 { 1.0 } else { 0.0 };
            if (d.closing - target_closing).abs() > 1e-3 {
                d.closing = (d.closing + (target_closing - d.closing) * (scaled_dt * 12.0).min(1.0))
                    .clamp(0.0, 1.0);
                moving = true;
            } else {
                d.closing = target_closing;
            }
        }

        self.droplet_anim.retain(|d| {
            d.target > 0.0 || d.progress.value > 0.015 || d.progress.velocity.abs() > 0.05
        });
        moving
    }

    fn step_bounds(
        &mut self,
        config: &GlassConfig,
        base_w: f32,
        base_h: f32,
        target_r: f32,
        dt: f32,
    ) -> bool {
        if !config.animate_bounds
            || config.reduced_motion
            || config.disabled
            || self.morph_active
            || config.motion_mode == GlassMotionMode::Snap
        {
            self.bounds_anim_active = false;
            self.bounds_w = SpringState::new(base_w);
            self.bounds_h = SpringState::new(base_h);
            self.bounds_r = SpringState::new(target_r);
            self.last_layout_size = Some((base_w, base_h, target_r));
            return false;
        }
        if let Some((prev_w, prev_h, prev_r)) = self.last_layout_size {
            let changed = (prev_w - base_w).abs() > 0.5
                || (prev_h - base_h).abs() > 0.5
                || (prev_r - target_r).abs() > 0.5;
            if changed && !self.bounds_anim_active {
                self.bounds_w = SpringState::new(prev_w);
                self.bounds_h = SpringState::new(prev_h);
                self.bounds_r = SpringState::new(prev_r);
                self.bounds_anim_active = true;
            }
        }
        self.last_layout_size = Some((base_w, base_h, target_r));
        if !self.bounds_anim_active {
            self.bounds_w = SpringState::new(base_w);
            self.bounds_h = SpringState::new(base_h);
            self.bounds_r = SpringState::new(target_r);
            return false;
        }

        let scaled_dt = match config.tempo {
            GlassTempo::Quick => (dt * 1.75).min(0.05),
            GlassTempo::Default => dt,
        };
        let (w_spring, h_spring, r_spring) = if config.motion_position.is_some() {
            let s = if config.motion_mode == GlassMotionMode::Drag {
                LENS_DRAG
            } else {
                LENS_SLIDE
            };
            (s, s, s)
        } else {
            (BOUNDS_W, BOUNDS_H, BOUNDS_R)
        };
        step_spring(&mut self.bounds_w, base_w, w_spring, scaled_dt);
        step_spring(&mut self.bounds_h, base_h, h_spring, scaled_dt);
        step_spring(&mut self.bounds_r, target_r, r_spring, scaled_dt);

        let settled = |s: SpringState, target: f32| {
            (s.value - target).abs() <= 0.15 && s.velocity.abs() <= 0.5
        };
        if settled(self.bounds_w, base_w)
            && settled(self.bounds_h, base_h)
            && settled(self.bounds_r, target_r)
        {
            self.bounds_w = SpringState::new(base_w);
            self.bounds_h = SpringState::new(base_h);
            self.bounds_r = SpringState::new(target_r);
            self.bounds_anim_active = false;
            false
        } else {
            true
        }
    }

    fn step_sweep(&mut self, config: &GlassConfig, dt: f32) -> bool {
        let Some(sw) = &config.sweep else {
            self.sweep_initialized = false;
            self.sweep_active = false;
            self.sweep_elapsed = 0.0;
            return false;
        };
        if config.reduced_motion || config.disabled {
            self.sweep_initialized = true;
            self.sweep_active = false;
            self.sweep_elapsed = (sw.duration_ms / 1000.0).max(0.12);
            return false;
        }
        if !self.sweep_initialized {
            self.sweep_initialized = true;
            self.sweep_active = true;
            self.sweep_elapsed = 0.0;
            return true;
        }
        if !self.sweep_active {
            return false;
        }
        self.sweep_elapsed += dt.clamp(0.0, 0.05);
        let duration_s = (sw.duration_ms / 1000.0).max(0.12);
        if self.sweep_elapsed >= duration_s {
            self.sweep_elapsed = duration_s;
            self.sweep_active = false;
            false
        } else {
            true
        }
    }

    fn step_gather(&mut self, config: &GlassConfig, dt: f32) -> bool {
        let Some(g) = &config.gather else {
            self.gather_initialized = false;
            self.gather_active = false;
            self.gather_elapsed = 0.0;
            self.gather_seq = 0;
            self.gather_lean = SpringState::new(0.0);
            return false;
        };
        if config.reduced_motion || config.disabled {
            self.gather_initialized = true;
            self.gather_active = false;
            self.gather_elapsed = (g.duration_ms / 1000.0).max(0.12);
            self.gather_seq = g.seq;
            self.gather_lean = SpringState::new(0.0);
            return false;
        }
        let scaled_dt = match config.tempo {
            GlassTempo::Quick => (dt * 1.4).min(0.05),
            GlassTempo::Default => dt.clamp(0.0, 0.05),
        };
        match g.kind {
            GlassGatherKind::Lean => {
                self.gather_initialized = true;
                self.gather_active = g.strength > 0.002;
                step_spring(
                    &mut self.gather_lean,
                    g.strength,
                    Spring {
                        stiffness: 196.0,
                        damping: 25.8,
                    },
                    scaled_dt,
                )
            }
            GlassGatherKind::Ripple => {
                if !self.gather_initialized || self.gather_seq != g.seq {
                    self.gather_initialized = true;
                    self.gather_active = true;
                    self.gather_elapsed = 0.0;
                    self.gather_seq = g.seq;
                    self.gather_lean = SpringState::new(g.strength);
                    return true;
                }
                if !self.gather_active {
                    return false;
                }
                self.gather_elapsed += scaled_dt;
                let total_s = (g.duration_ms / 1000.0).max(0.12);
                if self.gather_elapsed >= total_s {
                    self.gather_elapsed = total_s;
                    self.gather_active = false;
                    self.gather_lean = SpringState::new(0.0);
                    false
                } else {
                    true
                }
            }
        }
    }

    fn id_hint(&self) -> u64 {
        self.owner_id
    }

    #[cfg(test)]
    fn step_with_morph(
        &mut self,
        config: &GlassConfig,
        bounds_css: Bounds<Pixels>,
        style: Option<&crate::style::StyleDesc>,
        now: web_time::Instant,
    ) -> bool {
        self.step_with_morph_in_registry(config, bounds_css, style, None, now)
    }

    fn step_with_morph_in_registry(
        &mut self,
        config: &GlassConfig,
        bounds_css: Bounds<Pixels>,
        style: Option<&crate::style::StyleDesc>,
        registry: Option<&SharedGlassRegistry>,
        now: web_time::Instant,
    ) -> bool {
        let dt = self.step_dt(now);
        let mut moving = self.step_with_dt(config, dt);
        if let Some(next_pulse) = config.pulse {
            if let Some(prev_pulse) = self.last_pulse {
                if (next_pulse - prev_pulse).abs() > 1e-4
                    && !config.reduced_motion
                    && !config.disabled
                {
                    self.press_spring.velocity += 5.5;
                    self.press_y_spring.velocity += 4.5;
                    self.light_spring.value = self.light_spring.value.max(0.75);
                    self.glow_hold = 1.0;
                    self.glow_age = 0.0;
                    if config.pulse_hold > 0.0 {
                        self.pulse_hold_remaining = config.pulse_hold;
                    }
                    moving = true;
                }
            }
            self.last_pulse = Some(next_pulse);
        } else {
            self.last_pulse = None;
        }
        let base_w = f32::from(bounds_css.size.width).max(1.0);
        let base_h = f32::from(bounds_css.size.height).max(1.0);
        let corners = resolved_corner_radii_css(style, base_w, base_h);
        let target_r = (corners.top_left
            + corners.top_right
            + corners.bottom_right
            + corners.bottom_left)
            * 0.25;
        moving |= self.step_morph(config, bounds_css, target_r, registry, dt);
        moving |= self.step_bounds(config, base_w, base_h, target_r, dt);
        moving |= self.step_droplets(config, dt);
        moving |= self.step_sweep(config, dt);
        moving |= self.step_gather(config, dt);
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

fn effective_cohesion_strength(config: &GlassConfig, anim: &GlassAnimState) -> f32 {
    if config.cohesion <= 0.0 {
        return 0.0;
    }
    match config.cohesion_mode {
        GlassCohesionMode::Static => config.cohesion,
        GlassCohesionMode::Transient => {
            if anim.morph_active {
                config.cohesion * anim.bridge_spring.value.clamp(0.0, 1.0)
            } else {
                0.0
            }
        }
    }
}

fn motion_content_offset(config: &GlassConfig, anim: &GlassAnimState) -> (f32, f32) {
    let motion_offset = match (config.motion_position, anim.position_springs) {
        (Some(target), Some(position)) if !config.reduced_motion && !config.disabled => {
            [position[0].value - target[0], position[1].value - target[1]]
        }
        _ => [0.0, 0.0],
    };
    (
        anim.pull_x_spring.value + motion_offset[0],
        anim.pull_y_spring.value + motion_offset[1],
    )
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
    let (morph_w_base, morph_h_base, morph_offset_x, morph_offset_y, morph_alpha, morph_speed) =
        if anim.morph_active {
            let mw = anim.morph_w.value.max(8.0);
            let mh = anim.morph_h.value.max(8.0);
            let speed = anim.morph_w.velocity.hypot(anim.morph_h.velocity)
                + anim.morph_x.velocity.hypot(anim.morph_y.velocity);
            (
                mw,
                mh,
                anim.morph_x.value,
                anim.morph_y.value,
                anim.morph_alpha.value.clamp(0.0, 1.0),
                speed,
            )
        } else if anim.bounds_anim_active {
            let bw = anim.bounds_w.value.max(8.0);
            let bh = anim.bounds_h.value.max(8.0);
            let speed = anim.bounds_w.velocity.hypot(anim.bounds_h.velocity);
            (bw, bh, 0.0, 0.0, 1.0, speed)
        } else {
            (base_w, base_h, 0.0, 0.0, 1.0, 0.0)
        };
    let (stretch_gain, max_vel_stretch) = if config.motion_position.is_some() {
        (0.00038, 0.12)
    } else {
        (0.00016, 0.12)
    };
    let stretch = velocity.map(|speed| (speed.abs() * stretch_gain).min(max_vel_stretch));
    let vel_mag = velocity[0].hypot(velocity[1]);
    let travel_lift = if config.motion_position.is_some() && !config.reduced_motion && !config.disabled
    {
        (vel_mag / 520.0).min(1.0)
    } else {
        0.0
    };
    let press_open = anim.press_spring.value.clamp(0.0, 1.0);
    let lift_raw = anim.travel_lift_spring.value.clamp(-0.15, 1.25);
    let lens_open = press_open.max(lift_raw.clamp(0.0, 1.0));
    let travel = ((vel_mag + morph_speed * 0.45) / 600.0).min(1.0);
    let aspect = (morph_w_base / morph_h_base).clamp(1.0, 6.0);
    let x_swell_scale = config.press_scale / aspect.powf(0.35);
    let y_swell_scale = config.press_scale * 0.92;
    let press_x_delta = anim.press_spring.value.clamp(-0.25, 1.5) * x_swell_scale;
    let press_y_delta = anim.press_y_spring.value.clamp(-0.25, 1.5) * y_swell_scale;
    let travel_x_delta = lift_raw * config.travel_scale_x;
    let travel_y_delta = lift_raw * config.travel_scale_y;
    let swell_x = 1.0 + if config.travel_scale_x > 0.0 {
        press_x_delta.max(travel_x_delta)
    } else {
        press_x_delta
    };
    let swell_y = 1.0 + if config.travel_scale_y > 0.0 {
        press_y_delta.max(travel_y_delta)
    } else {
        press_y_delta
    };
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
    let total_stretch_x = (stretch[0] + pull_stretch_x).min(max_vel_stretch);
    let total_stretch_y = (stretch[1] + pull_stretch_y).min(max_vel_stretch);
    let max_hx = (6.0 / morph_w_base).min(0.06);
    let max_hy = (6.0 / morph_h_base).min(0.06);
    let hover_dx = anim.hover_x_spring.value.clamp(-max_hx, max_hx);
    let hover_dy = anim.hover_y_spring.value.clamp(-max_hy, max_hy);
    let scale_x = (swell_x + hover_dx + total_stretch_x - total_stretch_y * 0.55).clamp(0.80, 1.90);
    let scale_y = (swell_y + hover_dy + total_stretch_y - total_stretch_x * 0.55).clamp(0.80, 1.90);

    let bud_s = if anim.bud_initialized {
        anim.bud_spring.value.clamp(0.0, 1.15)
    } else {
        1.0
    };
    let body_w_css = (morph_w_base * scale_x * bud_s).max(1.0);
    let body_h_css = (morph_h_base * scale_y * bud_s).max(1.0);
    let center_dx = if anim.bounds_anim_active && config.motion_position.is_some() {
        (base_w - body_w_css) * 0.5
    } else {
        -(body_w_css - morph_w_base) * 0.5
    };
    let center_dy = if anim.bounds_anim_active && config.motion_position.is_some() {
        (base_h - body_h_css) * 0.5
    } else {
        -(body_h_css - morph_h_base) * 0.5
    };
    let body_x_css = f32::from(bounds_css.origin.x) + morph_offset_x
        + center_dx
        + anim.pull_x_spring.value
        + offset[0];
    let body_y_css = f32::from(bounds_css.origin.y) + morph_offset_y
        + center_dy
        + anim.pull_y_spring.value
        + offset[1];
    let mut opacity = opacity * morph_alpha;
    if bud_s < 0.02 {
        opacity = 0.0;
    }
    let mut body_bounds_css = Bounds {
        origin: gpui::point(gpui::px(body_x_css), gpui::px(body_y_css)),
        size: gpui::size(gpui::px(body_w_css), gpui::px(body_h_css)),
    };
    if config.sweep.is_none() && config.gather.is_none() {
        let open_alpha = smoothstep(0.02, 0.38, lens_open);
        if let Some(rest_op) = config.rest_opacity {
            opacity *= (rest_op + (1.0 - rest_op) * open_alpha).clamp(0.0, 1.0);
        }
        if let Some(open_op) = config.open_opacity {
            opacity *= (1.0 + (open_op - 1.0) * open_alpha).clamp(0.0, 1.0);
        }
    }
    if let Some(g) = &config.gather {
        let vw = f32::from(viewport_size_css.width).max(320.0);
        let vh = f32::from(viewport_size_css.height).max(240.0);
        let vp_bounds = Bounds {
            origin: gpui::point(gpui::px(0.0), gpui::px(0.0)),
            size: gpui::size(gpui::px(vw), gpui::px(vh)),
        }
        .scale(scale);
        let unit_css = (vh / DESIGN_HEIGHT).max(1e-4);
        let unit = unit_css * scale;
        let device_px = 1.0 / unit;
        let css_px = 1.0 / unit_css;
        let ox_css = g.at_x.unwrap_or(vw * 0.5);
        let oy_css = g.at_y.unwrap_or(vh * 0.5);
        let origin_du = [
            (ox_css - vw * 0.5) / unit_css,
            (oy_css - vh * 0.5) / unit_css,
        ];
        let span_du = vw.hypot(vh) / unit_css;
        let hold_s = (g.hold_ms / 1000.0).max(0.0);
        let t = anim.gather_elapsed;
        let (gather_amt, ripple_radius_du, ripple_amp) = match g.kind {
            GlassGatherKind::Lean => (anim.gather_lean.value.max(0.0) * g.strength, 0.0, 0.0),
            GlassGatherKind::Ripple => {
                let t_rel = (t - hold_s).max(0.0);
                let gather_amt = if t <= hold_s {
                    (t / hold_s.max(0.02)).clamp(0.0, 1.0)
                } else {
                    (-t_rel / 0.22).exp()
                } * g.strength;
                let s_in = (t_rel / 0.06).clamp(0.0, 1.0);
                let smooth_in = s_in * s_in * (3.0 - 2.0 * s_in);
                let amp = if t_rel > 0.0 {
                    smooth_in * (-g.decay * t_rel).exp() * g.strength
                } else {
                    0.0
                };
                (gather_amt, (t_rel * g.speed) / unit_css, amp)
            }
        };
        let eff_opacity = if config.reduced_motion
            || config.disabled
            || (!anim.gather_active && anim.gather_initialized)
        {
            0.0
        } else {
            opacity.clamp(0.0, 1.0)
        };
        let tint_rgb = config.tint_color.unwrap_or([0.38, 0.72, 1.0, 0.0]);
        return gpui::LiquidGlass {
            order: 0,
            bend_mode: gpui::LiquidGlass::BEND_GATHER,
            flags: gpui::LiquidGlass::FLAG_TEXTURED,
            near_count: 0,
            bounds: vp_bounds,
            content_mask: Default::default(),
            body_bounds: vp_bounds,
            corner_radii: Corners::default(),
            field_radii: Corners::default(),
            surface_color: config.surface_color,
            tint_color: [tint_rgb[0], tint_rgb[1], tint_rgb[2], 0.0],
            border_color: [0.0; 4],
            outline_color: [0.0; 4],
            metrics: [unit, device_px, css_px, 2.0],
            refraction_a: [
                g.band / unit_css,
                g.crest / unit_css,
                g.trough / unit_css,
                1.0,
            ],
            refraction_b: [0.0; 4],
            refraction_c: [1.0, 1.0, 1.0, 1.0],
            refraction_d: [0.0, 0.0, 1.0, 0.0],
            lighting_a: [0.0; 4],
            lighting_b: [0.0; 4],
            shadow_params: [0.0; 4],
            bezel_params: [gather_amt, ripple_radius_du, ripple_amp, g.split / unit_css],
            dir_radial: [0.0; 4],
            mirror_params: [0.0; 4],
            glow: [origin_du[0], origin_du[1], span_du, t],
            pointer_light: [0.0; 4],
            opacity: eff_opacity,
            ..Default::default()
        };
    }

    let mut sweep_corner_override: Option<f32> = None;
    if let Some(sw) = &config.sweep {
        match sw.style {
            GlassSweepStyle::Wave => {
                let vw = f32::from(viewport_size_css.width).max(320.0);
                let vh = f32::from(viewport_size_css.height).max(240.0);
                let vp_bounds = Bounds {
                    origin: gpui::point(gpui::px(0.0), gpui::px(0.0)),
                    size: gpui::size(gpui::px(vw), gpui::px(vh)),
                }
                .scale(scale);
                let unit_css = (vh / DESIGN_HEIGHT).max(1e-4);
                let unit = unit_css * scale;
                let device_px = 1.0 / unit;
                let css_px = 1.0 / unit_css;
                let dur = (sw.duration_ms / 1000.0).max(0.12);
                let p = (anim.sweep_elapsed / dur).clamp(0.0, 1.0);
                let eased = 1.0 - (1.0 - p).powf(2.4);
                let band_w = sw.band_width.clamp(64.0, 240.0);
                let cx = sw.at_x.unwrap_or(vw * 0.5);
                let cy = sw.at_y.unwrap_or(vh * 0.5);
                let origin_du = [(cx - vw * 0.5) / unit_css, (cy - vh * 0.5) / unit_css];
                let (dir_code, front_pos_css) = match sw.from {
                    GlassSweepFrom::Center => {
                        let d0 = cx.hypot(cy);
                        let d1 = (vw - cx).hypot(cy);
                        let d2 = cx.hypot(vh - cy);
                        let d3 = (vw - cx).hypot(vh - cy);
                        let max_r = d0.max(d1).max(d2).max(d3) + band_w;
                        (0.0, eased * max_r)
                    }
                    GlassSweepFrom::Top => (1.0, -band_w * 0.4 + eased * (vh + band_w * 0.8)),
                    GlassSweepFrom::Bottom => (2.0, -band_w * 0.4 + eased * (vh + band_w * 0.8)),
                    GlassSweepFrom::Left => (3.0, -band_w * 0.4 + eased * (vw + band_w * 0.8)),
                    GlassSweepFrom::Right => (4.0, -band_w * 0.4 + eased * (vw + band_w * 0.8)),
                };
                let default_palette = [
                    [0.08, 0.48, 1.0, 1.0],
                    [0.35, 0.72, 1.0, 1.0],
                    [0.58, 0.45, 0.98, 1.0],
                    [0.95, 0.98, 1.0, 1.0],
                ];
                let palette = sw.colors.unwrap_or(default_palette);
                let wave_refract = config.refract.unwrap_or(36.0);
                let eff_opacity = if config.reduced_motion
                    || config.disabled
                    || (!anim.sweep_active && anim.sweep_initialized)
                {
                    0.0
                } else {
                    opacity.clamp(0.0, 1.0)
                };
                return gpui::LiquidGlass {
                    order: 0,
                    bend_mode: gpui::LiquidGlass::BEND_WAVE,
                    flags: gpui::LiquidGlass::FLAG_TEXTURED,
                    near_count: 0,
                    bounds: vp_bounds,
                    content_mask: Default::default(),
                    body_bounds: vp_bounds,
                    corner_radii: Corners::default(),
                    field_radii: Corners::default(),
                    surface_color: palette[3],
                    tint_color: palette[0],
                    border_color: palette[1],
                    outline_color: palette[2],
                    metrics: [unit, device_px, css_px, 2.0],
                    refraction_a: [
                        band_w / unit_css,
                        wave_refract / unit_css,
                        0.0,
                        config.dispersion,
                    ],
                    refraction_b: [0.0; 4],
                    refraction_c: [1.0, 1.0, 1.0, 1.0],
                    refraction_d: [dir_code, 0.0, 1.0, 0.0],
                    lighting_a: [0.0; 4],
                    lighting_b: [0.0; 4],
                    shadow_params: [0.0; 4],
                    bezel_params: [
                        front_pos_css / unit_css,
                        band_w / unit_css,
                        wave_refract / unit_css,
                        config.dispersion,
                    ],
                    dir_radial: [0.0; 4],
                    mirror_params: [0.0; 4],
                    glow: [origin_du[0], origin_du[1], p, anim.sweep_elapsed],
                    pointer_light: [0.0; 4],
                    opacity: eff_opacity,
                    ..Default::default()
                };
            }
            GlassSweepStyle::Orb => {
                if !config.reduced_motion && !config.disabled {
                    if !anim.sweep_active && anim.sweep_initialized {
                        opacity = 0.0;
                    } else {
                        let dur = (sw.duration_ms / 1000.0).max(0.12);
                        let p = (anim.sweep_elapsed / dur).clamp(0.0, 1.0);
                        let eased = 1.0 - (1.0 - p).powf(2.4);
                        let vw = f32::from(viewport_size_css.width).max(320.0);
                        let vh = f32::from(viewport_size_css.height).max(240.0);
                        match sw.from {
                            GlassSweepFrom::Center => {
                                let max_dim = vw.hypot(vh) * 1.15;
                                let size = 84.0 + (max_dim - 84.0) * eased;
                                let cx = sw.at_x.unwrap_or(vw * 0.5);
                                let cy = sw.at_y.unwrap_or(vh * 0.5);
                                body_bounds_css = Bounds {
                                    origin: gpui::point(gpui::px(cx - size * 0.5), gpui::px(cy - size * 0.5)),
                                    size: gpui::size(gpui::px(size), gpui::px(size)),
                                };
                                sweep_corner_override = Some(size * 0.5);
                                opacity *= (1.0 - p).powf(1.2);
                            }
                            GlassSweepFrom::Top | GlassSweepFrom::Bottom => {
                                let band = sw.band_width.clamp(64.0, 220.0);
                                let y = if sw.from == GlassSweepFrom::Bottom {
                                    vh - band * 0.35 - (vh + band * 1.2) * eased
                                } else {
                                    -band * 0.65 + (vh + band * 1.2) * eased
                                };
                                body_bounds_css = Bounds {
                                    origin: gpui::point(gpui::px(-16.0), gpui::px(y)),
                                    size: gpui::size(gpui::px(vw + 32.0), gpui::px(band)),
                                };
                                sweep_corner_override = Some(band * 0.45);
                                opacity *= (p * std::f32::consts::PI).sin().clamp(0.0, 1.0);
                            }
                            GlassSweepFrom::Left | GlassSweepFrom::Right => {
                                let band = sw.band_width.clamp(64.0, 220.0);
                                let x = if sw.from == GlassSweepFrom::Right {
                                    vw - band * 0.35 - (vw + band * 1.2) * eased
                                } else {
                                    -band * 0.65 + (vw + band * 1.2) * eased
                                };
                                body_bounds_css = Bounds {
                                    origin: gpui::point(gpui::px(x), gpui::px(-16.0)),
                                    size: gpui::size(gpui::px(band), gpui::px(vh + 32.0)),
                                };
                                sweep_corner_override = Some(band * 0.45);
                                opacity *= (p * std::f32::consts::PI).sin().clamp(0.0, 1.0);
                            }
                        }
                    }
                }
            }
        }
    }

    let body_x_css = f32::from(body_bounds_css.origin.x);
    let body_y_css = f32::from(body_bounds_css.origin.y);
    let body_w_css = f32::from(body_bounds_css.size.width).max(1.0);
    let body_h_css = f32::from(body_bounds_css.size.height).max(1.0);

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

    let mut corners_css = resolved_corner_radii_css(style, body_w_css, body_h_css);
    if let Some(sweep_r) = sweep_corner_override {
        let clamped = sweep_r.clamp(0.0, (body_w_css.min(body_h_css) * 0.5 - 0.5).max(0.0));
        corners_css = Corners {
            top_left: clamped,
            top_right: clamped,
            bottom_right: clamped,
            bottom_left: clamped,
        };
    } else if anim.morph_active || anim.bounds_anim_active {
        let base_corners = resolved_corner_radii_css(style, base_w, base_h);
        let base_avg = (base_corners.top_left
            + base_corners.top_right
            + base_corners.bottom_right
            + base_corners.bottom_left)
            * 0.25;
        let current_r = if anim.morph_active {
            anim.morph_r.value
        } else {
            anim.bounds_r.value
        };
        let delta_r = current_r - base_avg;
        let max_r = (body_w_css.min(body_h_css) * 0.5 - 0.5).max(0.0);
        corners_css = Corners {
            top_left: (base_corners.top_left + delta_r).clamp(0.0, max_r),
            top_right: (base_corners.top_right + delta_r).clamp(0.0, max_r),
            bottom_right: (base_corners.bottom_right + delta_r).clamp(0.0, max_r),
            bottom_left: (base_corners.bottom_left + delta_r).clamp(0.0, max_r),
        };
    }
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

    let eff_cohesion = effective_cohesion_strength(config, anim);
    let self_is_transient = config.cohesion_mode == GlassCohesionMode::Transient || anim.morph_active;
    let (mut near_count, mut near_box, mut near_shape, mut max_bridge_px) =
        if let Some(group) = config.effective_cohesion_group() {
            let mut res = if eff_cohesion > 0.01 {
                select_cohesion_neighbors(
                    id,
                    group,
                    body_bounds_css,
                    eff_cohesion,
                    self_is_transient,
                    unit_css,
                    registry,
                )
            } else {
                (0, [[0.0; 4]; 4], [[0.0; 4]; 4], 0.0)
            };
            // Always shield the main control from overlapping derived popups during
            // Stretch/Grow open & retract even after transient cohesion snaps to 0.
            if res.0 == 0
                && anim.morph_active
                && config
                    .morph_from
                    .as_ref()
                    .is_some_and(|m| matches!(m.mode, GlassMorphMode::Stretch | GlassMorphMode::Grow))
            {
                if let Some(tr) = lookup_anchor_entry(id, group, registry) {
                    if !tr.is_transient && edge_gap_px(body_bounds_css, tr.body_bounds_css) < 64.0 {
                        let tr_cx = f32::from(tr.body_bounds_css.origin.x)
                            + f32::from(tr.body_bounds_css.size.width) * 0.5;
                        let tr_cy = f32::from(tr.body_bounds_css.origin.y)
                            + f32::from(tr.body_bounds_css.size.height) * 0.5;
                        let tr_hx = (f32::from(tr.body_bounds_css.size.width) * 0.5).max(0.5);
                        let tr_hy = (f32::from(tr.body_bounds_css.size.height) * 0.5).max(0.5);
                        res.0 = 1;
                        res.1[0] = [
                            (tr_cx - body_center_css_x) / unit_css,
                            (tr_cy - body_center_css_y) / unit_css,
                            tr_hx / unit_css,
                            tr_hy / unit_css,
                        ];
                        res.2[0] = [
                            tr.corner_radius_css / unit_css,
                            tr.field_radius_css / unit_css,
                            0.001 / unit_css,
                            tr.bevel,
                        ];
                    }
                }
            }
            let mut state = registry.borrow_mut();
            state.curr_frame.push(GlassPaintedEntry {
                id,
                group: group.to_string(),
                body_bounds_css,
                corner_radius_css: avg_corner_css,
                field_radius_css: avg_field_css,
                bevel,
                effective_cohesion: eff_cohesion,
                is_transient: self_is_transient,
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

    let mut push_droplet =
        |dx: f32, dy: f32, hx: f32, hy: f32, corner_r: f32, softness: f32, drop_bevel: Option<f32>| {
            let slot = near_count as usize;
            if slot >= 4 {
                return;
            }
            let max_drop_field = (hx.min(hy) - 0.5).max(0.0);
            let field_r_css = corner_r.max(min_field_css).min(max_drop_field);
            near_box[slot] = [
                dx / unit_css,
                dy / unit_css,
                hx / unit_css,
                hy / unit_css,
            ];
            near_shape[slot] = [
                corner_r / unit_css,
                field_r_css / unit_css,
                softness / unit_css,
                drop_bevel.unwrap_or(bevel).max(2.0),
            ];
            near_count += 1;
            max_bridge_px = max_bridge_px.max(softness);

            let left_reach = (dx - hx - softness) + half_body_w_css;
            let right_reach = (dx + hx + softness) - half_body_w_css;
            let top_reach = (dy - hy - softness) + half_body_h_css;
            let bottom_reach = (dy + hy + softness) - half_body_h_css;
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
        };

    if anim.droplets_initialized {
        for anim_drop in anim.droplet_anim.iter() {
            let t = anim_drop.progress.value.clamp(0.0, 1.08);
            if t <= 0.005 {
                continue;
            }
            let cfg = &anim_drop.config;
            let is_vertical = cfg.y.abs() > half_body_h_css;
            let (start_x, start_y) = if is_vertical {
                let clamp_x = (half_body_w_css - cfg.hx).max(0.0);
                (
                    cfg.x.clamp(-clamp_x, clamp_x),
                    cfg.y.signum() * (half_body_h_css - cfg.hy).max(0.0),
                )
            } else if cfg.x.abs() > 1e-3 {
                (cfg.x.signum() * (half_body_w_css - cfg.hx).max(0.0), 0.0)
            } else {
                (0.0, 0.0)
            };
            let cur_x = start_x + (cfg.x - start_x) * t;
            let cur_y = start_y + (cfg.y - start_y) * t;
            let raw_bridge = cfg.softness
                * smoothstep(0.0, 0.16, t)
                * (1.0 - smoothstep(0.72, 0.99, t));
            let travel = (cur_x - start_x).hypot(cur_y - start_y);
            let axis_half = if is_vertical {
                half_body_w_css.min(cfg.hx)
            } else {
                half_body_h_css
            };
            let dip = (axis_half.hypot(travel * 0.5) - axis_half).max(0.0);
            let closing_cap = (5.0 * dip + 12.0).max(0.0);
            let eff_softness =
                raw_bridge * (1.0 - anim_drop.closing) + raw_bridge.min(closing_cap) * anim_drop.closing;
            push_droplet(
                cur_x,
                cur_y,
                cfg.hx,
                cfg.hy,
                cfg.corner_radius,
                eff_softness.max(0.0),
                cfg.bevel,
            );
        }
    } else {
        for droplet in config.droplets.iter() {
            push_droplet(
                droplet.x,
                droplet.y,
                droplet.hx,
                droplet.hy,
                droplet.corner_radius,
                droplet.softness,
                droplet.bevel,
            );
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
    let mut frost_blur_css = config.blur.unwrap_or(match config.bend_mode {
        GlassBendMode::Radial => 18.0,
        // Tinted glass blurs what it covers, so text over it stays legible.
        _ if !is_clear => 12.0,
        _ => 0.0,
    });
    let mut frost_cover = config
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
    let eff_rest_frost = if config.rest_frost > 0.001 && config.sweep.is_none() {
        (config.rest_frost * (1.0 - lens_open)).clamp(0.0, 1.0)
    } else {
        0.0
    };
    let clear_factor = 1.0 - eff_rest_frost;
    if eff_rest_frost > 0.001 {
        let rest_alpha = (0.94 * config.rest_frost.max(0.80)).max(tint_color[3]);
        tint_color[3] = tint_color[3] + (rest_alpha - tint_color[3]) * eff_rest_frost;
        frost_cover = frost_cover.max(eff_rest_frost * 0.78);
        frost_blur_css = frost_blur_css.max(eff_rest_frost * 5.0);
    }
    let eff_refract = if config.rest_frost > 0.001 {
        refract * (0.20 + 0.80 * clear_factor)
    } else {
        refract
    };
    let eff_dispersion = if config.rest_frost > 0.001 {
        config.dispersion * clear_factor
    } else {
        config.dispersion
    };
    let eff_rim = if config.rest_frost > 0.001 {
        config.rim * (0.30 + 0.70 * clear_factor)
    } else {
        config.rim
    };
    let eff_bezel_zoom = if config.sweep.is_some() {
        config.bezel_zoom
    } else if config.rest_frost > 0.001 || config.rest_opacity.is_some() {
        1.0 + (config.bezel_zoom - 1.0 + 0.08 * lens_open + travel * 0.05 + travel_lift * 0.05)
            * lens_open
    } else {
        let open_boost = if config.motion_position.is_some() {
            0.06 * lens_open
        } else {
            0.0
        };
        config.bezel_zoom + open_boost + travel * 0.09 + travel_lift * 0.07
    };

    let base_shadow = config
        .shadow_opacity
        .unwrap_or(if is_clear { 0.14 } else { 0.1 });
    let shadow_opacity = if config.sweep.is_some() {
        0.0
    } else if config.rest_frost > 0.001 {
        base_shadow * (0.28 + 0.72 * clear_factor)
    } else {
        base_shadow
    };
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
        if anim.light_spring.value > 1e-3
            && config.cursor_light
            && (config.interactive || config.cursor_light)
        {
            pointer_light = [
                dx_css / unit_css,
                dy_css / unit_css,
                (body_w_css.max(body_h_css) * 0.72) / unit_css,
                0.16 * anim.light_spring.value.clamp(0.0, 1.2) * strength,
            ];
        }
    } else if active_press
        && anim.light_spring.value > 1e-3
        && (config.interactive || config.cursor_light)
    {
        pointer_light = [
            0.0,
            0.0,
            (body_w_css.max(body_h_css) * 0.72) / unit_css,
            0.14 * anim.light_spring.value.clamp(0.0, 1.2) * strength,
        ];
    }

    let glow_intensity = anim.press_spring.value.max(anim.glow_hold);
    let glow = if glow_intensity > 1e-3 && config.press_glow > 0.0 {
        let (gx_du, gy_du) = anim
            .cursor_pos
            .map(|c| {
                (
                    (f32::from(c.x) - body_center_css_x) / unit_css,
                    (f32::from(c.y) - body_center_css_y) / unit_css,
                )
            })
            .unwrap_or((0.0, 0.0));
        let spread = 0.65 + 0.80 * (anim.glow_age / 0.28).clamp(0.0, 1.0);
        [
            gx_du,
            gy_du,
            (body_w_css.max(body_h_css) * spread) / unit_css,
            glow_intensity.max(0.0) * config.press_glow * strength,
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
            eff_refract * (1.0 + travel * 0.15),
            config.magnify + travel * 0.12,
            eff_dispersion,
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
            0.55 * strength * eff_rim,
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
            eff_bezel_zoom.clamp(0.25, 8.0),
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

struct LiquidGlassPrepaint {
    moving: bool,
    primitive: gpui::LiquidGlass,
    morph_clip_bounds: Option<Bounds<Pixels>>,
    morph_snapshot: Option<MorphSnapshot>,
}

struct LiquidGlassElement {
    id: u64,
    now: web_time::Instant,
    config: GlassConfig,
    style: Option<crate::style::StyleDesc>,
    anim_state: Rc<RefCell<GlassAnimState>>,
    registry: SharedGlassRegistry,
    paint_reporter: Option<crate::automation::PaintReporter>,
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
    type PrepaintState = Option<LiquidGlassPrepaint>;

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
        bounds: Bounds<Pixels>,
        _request_layout: &mut Self::RequestLayoutState,
        window: &mut Window,
        cx: &mut gpui::App,
    ) -> Self::PrepaintState {
        if bounds.size.width <= gpui::px(0.0)
            || bounds.size.height <= gpui::px(0.0)
            || self
                .style
                .as_ref()
                .and_then(|style| style.visibility.as_deref())
                == Some("hidden")
        {
            let _ = self.child.prepaint(window, cx);
            return None;
        }

        let now = self.now;
        let scale = window.scale_factor().max(1e-4);
        let (prepaint_data, content_offset) = {
            let mut anim = self.anim_state.borrow_mut();
            anim.owner_id = self.id;
            anim.last_bounds_css = Some(bounds);
            let moving = anim.step_with_morph_in_registry(
                &self.config,
                bounds,
                self.style.as_ref(),
                Some(&self.registry),
                now,
            );
            let base_opacity = self
                .style
                .as_ref()
                .and_then(|s| s.opacity)
                .map(|v| v as f32)
                .unwrap_or(1.0);
            let primitive = build_liquid_glass_primitive(
                self.id,
                bounds,
                window.viewport_size(),
                scale,
                base_opacity,
                self.style.as_ref(),
                &self.config,
                &anim,
                &self.registry,
            );
            let body_x = primitive.body_bounds.origin.x.0 / scale;
            let body_y = primitive.body_bounds.origin.y.0 / scale;
            let body_w = primitive.body_bounds.size.width.0 / scale;
            let body_h = primitive.body_bounds.size.height.0 / scale;
            let base_x = f32::from(bounds.origin.x);
            let base_y = f32::from(bounds.origin.y);
            let base_w = f32::from(bounds.size.width).max(1.0);
            let base_h = f32::from(bounds.size.height).max(1.0);

            let (dx, dy) = if anim.morph_active {
                let (mode, anchor) = self
                    .config
                    .morph_from
                    .as_ref()
                    .map(|m| (m.mode, m.anchor))
                    .unwrap_or((GlassMorphMode::default(), GlassMorphAnchor::Center));
                match mode {
                    GlassMorphMode::Stretch => (
                        (body_x + body_w * 0.5) - (base_x + base_w * 0.5),
                        body_y - base_y,
                    ),
                    GlassMorphMode::Morph => {
                        let dx = match anchor {
                            GlassMorphAnchor::TopStart
                            | GlassMorphAnchor::BottomStart
                            | GlassMorphAnchor::Left => body_x - base_x,
                            GlassMorphAnchor::TopEnd
                            | GlassMorphAnchor::BottomEnd
                            | GlassMorphAnchor::Right => (body_x + body_w) - (base_x + base_w),
                            GlassMorphAnchor::Top
                            | GlassMorphAnchor::Bottom
                            | GlassMorphAnchor::Center => (body_x + body_w * 0.5) - (base_x + base_w * 0.5),
                        };
                        let dy = match anchor {
                            GlassMorphAnchor::TopStart
                            | GlassMorphAnchor::Top
                            | GlassMorphAnchor::TopEnd => body_y - base_y,
                            GlassMorphAnchor::BottomStart
                            | GlassMorphAnchor::Bottom
                            | GlassMorphAnchor::BottomEnd => (body_y + body_h) - (base_y + base_h),
                            GlassMorphAnchor::Left
                            | GlassMorphAnchor::Right
                            | GlassMorphAnchor::Center => (body_y + body_h * 0.5) - (base_y + base_h * 0.5),
                        };
                        (dx, dy)
                    }
                    GlassMorphMode::Grow => (
                        ((body_x + body_w * 0.5) - (base_x + base_w * 0.5)) * 0.35,
                        (body_y - base_y) * 0.35,
                    ),
                }
            } else {
                motion_content_offset(&self.config, &anim)
            };
            let content_offset = if dx.abs() > 0.05 || dy.abs() > 0.05 {
                gpui::point(gpui::px(dx), gpui::px(dy))
            } else {
                gpui::Point::default()
            };

            let morph_clip_bounds = if anim.morph_active || anim.bounds_anim_active {
                Some(Bounds {
                    origin: gpui::point(gpui::px(body_x), gpui::px(body_y)),
                    size: gpui::size(gpui::px(body_w), gpui::px(body_h)),
                })
            } else {
                None
            };
            let morph_snapshot = if self.config.morph_from.is_some()
                && !self.config.reduced_motion
                && !self.config.reduced_transparency
                && base_opacity > 0.01
            {
                let corners = resolved_corner_radii_css(self.style.as_ref(), base_w, base_h);
                let settled_r = (corners.top_left
                    + corners.top_right
                    + corners.bottom_right
                    + corners.bottom_left)
                    * 0.25;
                Some(MorphSnapshot {
                    id: self.id,
                    cohesion_group: self.config.cohesion_group.clone(),
                    base_bounds_css: bounds,
                    base_opacity,
                    config: self.config.clone(),
                    style: self.style.clone(),
                    morph_x: if anim.morph_active {
                        anim.morph_x
                    } else {
                        SpringState::new(0.0)
                    },
                    morph_y: if anim.morph_active {
                        anim.morph_y
                    } else {
                        SpringState::new(0.0)
                    },
                    morph_w: if anim.morph_active {
                        anim.morph_w
                    } else {
                        SpringState::new(base_w)
                    },
                    morph_h: if anim.morph_active {
                        anim.morph_h
                    } else {
                        SpringState::new(base_h)
                    },
                    morph_r: if anim.morph_active {
                        anim.morph_r
                    } else {
                        SpringState::new(settled_r)
                    },
                    morph_alpha: if anim.morph_active {
                        anim.morph_alpha
                    } else {
                        SpringState::new(1.0)
                    },
                    grow_spring: if anim.morph_active {
                        anim.grow_spring
                    } else {
                        SpringState::new(1.0)
                    },
                    bridge_spring: if anim.morph_active {
                        anim.bridge_spring
                    } else {
                        SpringState::new(0.0)
                    },
                    resolved_anchor: anim.resolved_anchor,
                })
            } else {
                None
            };
            (
                LiquidGlassPrepaint {
                    moving,
                    primitive,
                    morph_clip_bounds,
                    morph_snapshot,
                },
                content_offset,
            )
        };

        window.with_element_offset(content_offset, |window| {
            let _ = self.child.prepaint(window, cx);
        });
        Some(prepaint_data)
    }

    fn paint(
        &mut self,
        _id: Option<&GlobalElementId>,
        _inspector_id: Option<&InspectorElementId>,
        bounds: Bounds<Pixels>,
        _request_layout: &mut Self::RequestLayoutState,
        prepaint: &mut Self::PrepaintState,
        window: &mut Window,
        cx: &mut gpui::App,
    ) {
        crate::automation::record_bounds(self.id, bounds);
        if let Some(report) = &self.paint_reporter {
            report(bounds, cx);
        }

        let Some(prepaint_data) = prepaint.take() else {
            self.child.paint(window, cx);
            return;
        };

        if let Some(snapshot) = prepaint_data.morph_snapshot {
            self.registry.borrow_mut().curr_morphs.push(snapshot);
        }

        if prepaint_data.moving {
            window.request_animation_frame();
        }

        if !self.config.disabled && (self.config.interactive || self.config.cursor_light) {
            let anim_move = self.anim_state.clone();
            // A hover or controlled active state only changes pixels through the cursor light;
            // pull moves the glass only while it is pressed. Idle moves must never schedule redraws.
            let light_follows = self.config.cursor_light;
            let pull_follows = self.config.interactive && self.config.pull > 0.0;
            let controlled_active =
                self.config.pressed.unwrap_or(false) || self.config.hovered.unwrap_or(false);
            window.on_mouse_event(move |event: &MouseMoveEvent, phase, window, _cx| {
                if phase != DispatchPhase::Bubble {
                    return;
                }
                let mut anim = anim_move.borrow_mut();
                if !(anim.hovered || anim.pressed_pointer || controlled_active) {
                    return;
                }
                anim.cursor_pos = Some(event.position);
                if light_follows || (pull_follows && anim.pressed_pointer) {
                    window.refresh();
                }
            });
        }

        if self.config.interactive && !self.config.disabled {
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
            if prepaint_data.primitive.opacity > 0.001 {
                window.paint_quad(opaque_glass_quad(&prepaint_data.primitive, scale));
            }
            for droplet_quad in
                opaque_droplet_quads(&prepaint_data.primitive, &self.config.droplets, scale)
            {
                window.paint_quad(droplet_quad);
            }
        } else if prepaint_data.primitive.opacity > 0.001 || prepaint_data.primitive.near_count > 0 {
            window.paint_liquid_glass(prepaint_data.primitive);
        }
        if let Some(clip_bounds) = prepaint_data.morph_clip_bounds {
            window.with_content_mask(
                Some(gpui::ContentMask {
                    bounds: clip_bounds,
                }),
                |window| self.child.paint(window, cx),
            );
        } else {
            self.child.paint(window, cx);
        }
    }
}

// ── CustomElement Adapter ────────────────────────────────────────────

fn opaque_glass_quad(primitive: &gpui::LiquidGlass, scale_factor: f32) -> gpui::PaintQuad {
    let [r, g, b, sa] = primitive.surface_color;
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
            a: (sa * primitive.opacity).clamp(0.0, 1.0),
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
    let [r, g, b, sa] = primitive.surface_color;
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
        a: (sa * primitive.opacity).clamp(0.0, 1.0),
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
                content_opacity: 1.0,
                owner_id: id,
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

        let child_opacity = if config.morph_from.is_some()
            && !config.reduced_motion
            && !config.disabled
        {
            let anim = self.anim_state.borrow();
            if !anim.morph_initialized {
                0.0
            } else {
                anim.content_opacity.clamp(0.0, 1.0)
            }
        } else {
            1.0
        };
        if child_opacity < 0.999 {
            el = el.opacity(child_opacity);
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
            paint_reporter: ctx.paint_reporter.clone(),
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
            "opaque-translucent",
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
                config.surface_color = [0.1, 0.2, 0.3, 1.0];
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
            if index == 10 {
                // Translucent surfaceColor alpha must be preserved under reduced transparency
                // (e.g. GlassRestingPill's subtle surface tint).
                config.surface_color = [0.1, 0.2, 0.3, 0.5];
                config.border_color = None;
                config.border_width = Some(0.0);
                config.outline_color = None;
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
                    } else if (6..9).contains(&index) {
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
                "opaque surface with alpha 1.0 must hide every stripe"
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
        let light_stripe = (80 * 480 + 75) * 4;
        let dark_stripe = (80 * 480 + 87) * 4;
        assert!(
            rendered[10][light_stripe] > 60 && rendered[10][light_stripe] < 210,
            "translucent surfaceColor must alpha-blend over the backdrop rather than force opacity, got {}",
            rendered[10][light_stripe]
        );
        assert!(
            rendered[10][light_stripe] > rendered[10][dark_stripe] + 40,
            "backdrop stripes must remain distinguishable through a translucent surfaceColor (light={}, dark={})",
            rendered[10][light_stripe],
            rendered[10][dark_stripe]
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
            effective_cohesion: 12.0,
            is_transient: false,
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
            effective_cohesion: 16.0,
            is_transient: false,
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
    fn opaque_glass_and_droplets_respect_surface_color_alpha() {
        let raw = HashMap::from([
            ("reducedTransparency".to_string(), serde_json::json!(true)),
            (
                "surfaceColor".to_string(),
                serde_json::json!("rgba(10, 132, 255, 0.25)"),
            ),
            ("opacity".to_string(), serde_json::json!(0.8)),
            (
                "droplets".to_string(),
                serde_json::json!([
                    { "x": 85.0, "y": 0.0, "radius": 17.0, "softness": 14.0 }
                ]),
            ),
        ]);
        let config = GlassConfig::from_raw_props(&raw);
        let registry: SharedGlassRegistry = Default::default();
        let bounds = Bounds {
            origin: gpui::point(gpui::px(20.0), gpui::px(40.0)),
            size: gpui::size(gpui::px(120.0), gpui::px(40.0)),
        };
        let primitive = build_liquid_glass_primitive(
            1,
            bounds,
            gpui::size(gpui::px(800.0), gpui::px(600.0)),
            2.0,
            0.8,
            None,
            &config,
            &GlassAnimState::default(),
            &registry,
        );
        let body = opaque_glass_quad(&primitive, 2.0);
        let quads = opaque_droplet_quads(&primitive, &config.droplets, 2.0);
        let expected = gpui::fill(
            body.bounds,
            gpui::Rgba {
                r: primitive.surface_color[0],
                g: primitive.surface_color[1],
                b: primitive.surface_color[2],
                a: (primitive.surface_color[3] * 0.8).clamp(0.0, 1.0),
            },
        )
        .background;
        assert_eq!(quads.len(), 1);
        assert_eq!(body.background, expected);
        assert_eq!(quads[0].background, body.background);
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

    #[test]
    fn morph_from_starts_at_anchor_shape_settles_cleanly_and_reduced_motion_snaps() {
        let registry: SharedGlassRegistry = Default::default();
        let bounds = Bounds {
            origin: gpui::point(gpui::px(100.0), gpui::px(200.0)),
            size: gpui::size(gpui::px(288.0), gpui::px(180.0)),
        };
        let raw = HashMap::from([(
            "morphFrom".to_string(),
            serde_json::json!({
                "width": 120.0,
                "height": 40.0,
                "offsetY": -14.0,
                "radius": 20.0,
                "anchor": "top",
            }),
        )]);
        let config = GlassConfig::from_raw_props(&raw);
        let mut anim = GlassAnimState::default();
        let now = web_time::Instant::now();
        assert!(anim.step_with_morph(&config, bounds, None, now));
        assert!(anim.morph_active);
        let initial = build_liquid_glass_primitive(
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
        assert_eq!(initial.body_bounds.size.width.0, 240.0);
        assert_eq!(initial.body_bounds.size.height.0, 80.0);
        assert_eq!(initial.body_bounds.origin.y.0, (200.0 - 14.0) * 2.0);
        assert_eq!(initial.opacity, 1.0);

        let mut mid_refract = initial.refraction_a[1];
        for frame in 1..6 {
            anim.step_with_morph(
                &config,
                bounds,
                None,
                now + std::time::Duration::from_millis(frame * 16),
            );
            let p = build_liquid_glass_primitive(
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
            mid_refract = mid_refract.max(p.refraction_a[1]);
        }
        assert!(mid_refract > initial.refraction_a[1]);

        for frame in 6..240 {
            let moving = anim.step_with_morph(
                &config,
                bounds,
                None,
                now + std::time::Duration::from_millis(frame * 16),
            );
            if !moving {
                break;
            }
        }
        assert!(!anim.morph_active, "morph springs must settle cleanly");
        let settled = build_liquid_glass_primitive(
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
        assert_eq!(settled.body_bounds.size.width.0, 576.0);
        assert_eq!(settled.body_bounds.size.height.0, 360.0);
        assert_eq!(settled.opacity, 1.0);

        let mut reduced = GlassConfig::from_raw_props(&raw);
        reduced.reduced_motion = true;
        let mut snapped = GlassAnimState::default();
        assert!(!snapped.step_with_morph(&reduced, bounds, None, now));
        assert!(!snapped.morph_active);

        let top_start_raw = HashMap::from([(
            "morphFrom".to_string(),
            serde_json::json!({
                "width": 120.0,
                "height": 40.0,
                "anchor": "top-start",
            }),
        )]);
        let top_start_cfg = GlassConfig::from_raw_props(&top_start_raw);
        let mut top_start_anim = GlassAnimState::default();
        assert!(top_start_anim.step_with_morph(&top_start_cfg, bounds, None, now));
        let top_start_prim = build_liquid_glass_primitive(
            2,
            bounds,
            gpui::size(gpui::px(800.0), gpui::px(600.0)),
            2.0,
            1.0,
            None,
            &top_start_cfg,
            &top_start_anim,
            &registry,
        );
        assert_eq!(top_start_prim.body_bounds.origin.x.0, 100.0 * 2.0);
        assert_eq!(top_start_prim.body_bounds.origin.y.0, 200.0 * 2.0);

        let bottom_end_raw = HashMap::from([(
            "morphFrom".to_string(),
            serde_json::json!({
                "width": 120.0,
                "height": 40.0,
                "anchor": "bottom-end",
            }),
        )]);
        let bottom_end_cfg = GlassConfig::from_raw_props(&bottom_end_raw);
        let mut bottom_end_anim = GlassAnimState::default();
        assert!(bottom_end_anim.step_with_morph(&bottom_end_cfg, bounds, None, now));
        let bottom_end_prim = build_liquid_glass_primitive(
            3,
            bounds,
            gpui::size(gpui::px(800.0), gpui::px(600.0)),
            2.0,
            1.0,
            None,
            &bottom_end_cfg,
            &bottom_end_anim,
            &registry,
        );
        assert_eq!(
            bottom_end_prim.body_bounds.origin.x.0,
            (100.0 + 288.0 - 120.0) * 2.0
        );
        assert_eq!(
            bottom_end_prim.body_bounds.origin.y.0,
            (200.0 + 180.0 - 40.0) * 2.0
        );
    }

    #[test]
    fn transient_cohesion_peaks_mid_morph_and_drops_to_zero_when_settled() {
        let registry: SharedGlassRegistry = Default::default();
        let trigger_bounds = Bounds {
            origin: gpui::point(gpui::px(40.0), gpui::px(100.0)),
            size: gpui::size(gpui::px(200.0), gpui::px(40.0)),
        };
        let popup_bounds = Bounds {
            origin: gpui::point(gpui::px(40.0), gpui::px(148.0)),
            size: gpui::size(gpui::px(200.0), gpui::px(160.0)),
        };
        let trigger_cfg = GlassConfig::from_raw_props(&HashMap::from([
            ("cohesion".to_string(), serde_json::json!(48.0)),
            ("cohesionGroup".to_string(), serde_json::json!("select-grp")),
        ]));
        let popup_cfg = GlassConfig::from_raw_props(&HashMap::from([
            ("cohesion".to_string(), serde_json::json!(48.0)),
            ("cohesionGroup".to_string(), serde_json::json!("select-grp")),
            ("cohesionMode".to_string(), serde_json::json!("transient")),
            (
                "morphFrom".to_string(),
                serde_json::json!({
                    "width": 200.0,
                    "height": 40.0,
                    "offsetY": -48.0,
                    "radius": 20.0,
                    "anchor": "top-start"
                }),
            ),
        ]));
        let mut popup_anim = GlassAnimState::default();
        let trigger_anim = GlassAnimState::default();
        let now = web_time::Instant::now();
        popup_anim.step_with_morph(&popup_cfg, popup_bounds, None, now);

        let mut max_mid_softness_css = 0.0f32;
        for frame in 1..200 {
            let t = now + std::time::Duration::from_millis(frame * 16);
            let _ = build_liquid_glass_primitive(
                10,
                trigger_bounds,
                gpui::size(gpui::px(800.0), gpui::px(600.0)),
                2.0,
                1.0,
                None,
                &trigger_cfg,
                &trigger_anim,
                &registry,
            );
            let moving = popup_anim.step_with_morph(&popup_cfg, popup_bounds, None, t);
            let p_prim = build_liquid_glass_primitive(
                11,
                popup_bounds,
                gpui::size(gpui::px(800.0), gpui::px(600.0)),
                2.0,
                1.0,
                None,
                &popup_cfg,
                &popup_anim,
                &registry,
            );
            if p_prim.near_count > 0 {
                let unit_css = p_prim.metrics[0] / 2.0;
                max_mid_softness_css = max_mid_softness_css.max(p_prim.near_shape[0][2] * unit_css);
            }
            registry.borrow_mut().finish_frame();
            if !moving {
                break;
            }
        }
        assert!(
            max_mid_softness_css > 24.0,
            "transient cohesion must open a thick liquid bridge mid-morph across 8px gap (got {max_mid_softness_css})"
        );
        assert!(!popup_anim.morph_active);

        let settled_trigger = build_liquid_glass_primitive(
            10,
            trigger_bounds,
            gpui::size(gpui::px(800.0), gpui::px(600.0)),
            2.0,
            1.0,
            None,
            &trigger_cfg,
            &trigger_anim,
            &registry,
        );
        let settled_popup = build_liquid_glass_primitive(
            11,
            popup_bounds,
            gpui::size(gpui::px(800.0), gpui::px(600.0)),
            2.0,
            1.0,
            None,
            &popup_cfg,
            &popup_anim,
            &registry,
        );
        assert_eq!(settled_trigger.near_count, 0);
        assert_eq!(settled_popup.near_count, 0);
    }

    #[test]
    fn droplet_anim_merges_and_splits_continuously_with_zero_idle_pinch() {
        let registry: SharedGlassRegistry = Default::default();
        let bounds = Bounds {
            origin: gpui::point(gpui::px(20.0), gpui::px(40.0)),
            size: gpui::size(gpui::px(140.0), gpui::px(40.0)),
        };
        let idle_cfg = GlassConfig::from_raw_props(&HashMap::from([(
            "droplets".to_string(),
            serde_json::json!([{ "x": 95.0, "y": 0.0, "radius": 17.0, "softness": 36.0 }]),
        )]));
        let merged_cfg = GlassConfig::default();

        let mut anim = GlassAnimState::default();
        let now = web_time::Instant::now();
        anim.step_with_morph(&idle_cfg, bounds, None, now);
        let idle_prim = build_liquid_glass_primitive(
            20,
            bounds,
            gpui::size(gpui::px(800.0), gpui::px(600.0)),
            2.0,
            1.0,
            None,
            &idle_cfg,
            &anim,
            &registry,
        );
        assert_eq!(idle_prim.near_count, 1);
        assert_eq!(
            idle_prim.near_shape[0][2], 0.0,
            "resting detached droplet must have zero idle pinch softness"
        );

        let mut mid_softness_css = 0.0f32;
        let mut saw_mid_slide = false;
        for frame in 1..60 {
            let t = now + std::time::Duration::from_millis(frame * 16);
            let moving = anim.step_with_morph(&merged_cfg, bounds, None, t);
            let p = build_liquid_glass_primitive(
                20,
                bounds,
                gpui::size(gpui::px(800.0), gpui::px(600.0)),
                2.0,
                1.0,
                None,
                &merged_cfg,
                &anim,
                &registry,
            );
            if p.near_count > 0 {
                saw_mid_slide = true;
                let unit_css = p.metrics[0] / 2.0;
                mid_softness_css = mid_softness_css.max(p.near_shape[0][2] * unit_css);
            }
            if !moving {
                break;
            }
        }
        assert!(
            saw_mid_slide,
            "removed droplet must continue sliding inward across frames"
        );
        assert!(
            mid_softness_css >= 22.0,
            "merging droplet must open a thick liquid neck while sliding into pill (got {mid_softness_css})"
        );
        assert!(anim.droplet_anim.is_empty());
    }

    #[test]
    fn closing_morph_spawns_on_unmount_and_shrinks_cleanly_to_anchor() {
        let mut reg = GlassRegistryState::default();
        let bounds = Bounds {
            origin: gpui::point(gpui::px(40.0), gpui::px(120.0)),
            size: gpui::size(gpui::px(240.0), gpui::px(180.0)),
        };
        let cfg = GlassConfig::from_raw_props(&HashMap::from([
            ("cohesion".to_string(), serde_json::json!(48.0)),
            ("cohesionGroup".to_string(), serde_json::json!("pop-close")),
            ("cohesionMode".to_string(), serde_json::json!("transient")),
            (
                "morphFrom".to_string(),
                serde_json::json!({
                    "width": 200.0,
                    "height": 40.0,
                    "offsetY": -48.0,
                    "radius": 20.0,
                    "anchor": "top-start"
                }),
            ),
        ]));
        reg.curr_morphs.push(MorphSnapshot {
            id: 77,
            cohesion_group: Some("pop-close".to_string()),
            base_bounds_css: bounds,
            base_opacity: 1.0,
            config: cfg,
            style: None,
            morph_x: SpringState::new(0.0),
            morph_y: SpringState::new(0.0),
            morph_w: SpringState::new(240.0),
            morph_h: SpringState::new(180.0),
            morph_r: SpringState::new(22.0),
            morph_alpha: SpringState::new(1.0),
            grow_spring: SpringState::new(1.0),
            bridge_spring: SpringState::new(0.0),
            resolved_anchor: None,
        });
        let now = web_time::Instant::now();
        let initial = reg.advance_morphs(now);
        assert!(initial.is_empty());

        // Frame after unmount: curr_morphs is empty -> ClosingGlassMorph spawns and begins shrinking.
        let mut active = reg.advance_morphs(now + std::time::Duration::from_millis(16));
        assert_eq!(active.len(), 1);
        assert!(active[0].morph_h.value < 180.0);
        assert!(active[0].morph_alpha.value >= 0.99);

        let mut max_bridge = 0.0f32;
        for frame in 2..120 {
            reg.closing_morphs = active;
            active = reg.advance_morphs(now + std::time::Duration::from_millis(frame * 16));
            if let Some(cm) = active.first() {
                max_bridge = max_bridge.max(cm.bridge_spring.value);
            }
            if active.is_empty() {
                break;
            }
        }
        assert!(
            max_bridge > 0.3,
            "closing morph must re-engage transient liquid bridge mid-close (got {max_bridge})"
        );
        assert!(active.is_empty(), "closing morph must settle and drop cleanly");
    }

    #[test]
    fn animate_bounds_springs_size_change_and_pulse_kicks_swell() {
        let mut anim = GlassAnimState::default();
        let now = web_time::Instant::now();
        let cfg1 = GlassConfig::from_raw_props(&HashMap::from([
            ("animateBounds".to_string(), serde_json::json!(true)),
            ("pulse".to_string(), serde_json::json!(1.0)),
        ]));
        let cfg2 = GlassConfig::from_raw_props(&HashMap::from([
            ("animateBounds".to_string(), serde_json::json!(true)),
            ("pulse".to_string(), serde_json::json!(2.0)),
        ]));
        let b_small = Bounds {
            origin: gpui::point(gpui::px(0.0), gpui::px(0.0)),
            size: gpui::size(gpui::px(120.0), gpui::px(52.0)),
        };
        let b_large = Bounds {
            origin: gpui::point(gpui::px(0.0), gpui::px(0.0)),
            size: gpui::size(gpui::px(280.0), gpui::px(140.0)),
        };
        assert!(!anim.step_with_morph(&cfg1, b_small, None, now));
        assert!(!anim.bounds_anim_active);

        assert!(anim.step_with_morph(
            &cfg2,
            b_large,
            None,
            now + std::time::Duration::from_millis(16)
        ));
        assert!(anim.bounds_anim_active);
        assert!(anim.bounds_w.value < 280.0 && anim.bounds_h.value < 140.0);
        assert!(anim.press_spring.velocity > 0.0);
    }

    #[test]
    fn morph_modes_differentiate_grow_morph_stretch_live_anchor_and_quick_tempo() {
        let registry: SharedGlassRegistry = Default::default();
        let trigger_bounds = Bounds {
            origin: gpui::point(gpui::px(80.0), gpui::px(120.0)),
            size: gpui::size(gpui::px(140.0), gpui::px(40.0)),
        };
        let popup_bounds = Bounds {
            origin: gpui::point(gpui::px(80.0), gpui::px(168.0)),
            size: gpui::size(gpui::px(260.0), gpui::px(180.0)),
        };
        // Register a live trigger with cohesion=0 (like GlassPopoverTrigger) -> lookup must still find it.
        let trigger_cfg = GlassConfig::from_raw_props(&HashMap::from([
            ("cohesion".to_string(), serde_json::json!(0.0)),
            ("cohesionGroup".to_string(), serde_json::json!("mode-grp")),
        ]));
        let trigger_anim = GlassAnimState::default();
        let _ = build_liquid_glass_primitive(
            100,
            trigger_bounds,
            gpui::size(gpui::px(800.0), gpui::px(600.0)),
            2.0,
            1.0,
            None,
            &trigger_cfg,
            &trigger_anim,
            &registry,
        );

        // Morph mode starts at trigger rect cleanly with zero neighbor cohesion seam.
        let morph_cfg = GlassConfig::from_raw_props(&HashMap::from([
            ("cohesion".to_string(), serde_json::json!(0.0)),
            ("cohesionGroup".to_string(), serde_json::json!("mode-grp")),
            ("morphFrom".to_string(), serde_json::json!({ "mode": "morph" })),
        ]));
        let mut morph_anim = GlassAnimState {
            owner_id: 101,
            content_opacity: 1.0,
            ..Default::default()
        };
        let now = web_time::Instant::now();
        morph_anim.step_with_morph_in_registry(&morph_cfg, popup_bounds, None, Some(&registry), now);
        assert_eq!(morph_anim.content_opacity, 0.0);
        let m_init = build_liquid_glass_primitive(
            101,
            popup_bounds,
            gpui::size(gpui::px(800.0), gpui::px(600.0)),
            2.0,
            1.0,
            None,
            &morph_cfg,
            &morph_anim,
            &registry,
        );
        assert_eq!(m_init.body_bounds.origin.y.0, 120.0 * 2.0);
        assert_eq!(m_init.body_bounds.size.width.0, 140.0 * 2.0);
        assert_eq!(m_init.near_count, 0);

        // Grow mode leads vertically along the popup axis before widening horizontally.
        let grow_cfg = GlassConfig::from_raw_props(&HashMap::from([
            ("cohesion".to_string(), serde_json::json!(36.0)),
            ("cohesionGroup".to_string(), serde_json::json!("mode-grp")),
            ("cohesionMode".to_string(), serde_json::json!("transient")),
            ("morphFrom".to_string(), serde_json::json!({ "mode": "grow" })),
        ]));
        let mut grow_anim = GlassAnimState {
            owner_id: 102,
            content_opacity: 1.0,
            ..Default::default()
        };
        grow_anim.step_with_morph_in_registry(&grow_cfg, popup_bounds, None, Some(&registry), now);
        grow_anim.step_with_morph_in_registry(
            &grow_cfg,
            popup_bounds,
            None,
            Some(&registry),
            now + std::time::Duration::from_millis(64),
        );
        let h_frac = (grow_anim.morph_h.value - 40.0) / (180.0 - 40.0);
        let w_frac = (grow_anim.morph_w.value - 140.0) / (260.0 - 140.0);
        assert!(
            h_frac > w_frac,
            "grow mode vertical axis must lead horizontal axis (h_frac={h_frac}, w_frac={w_frac})"
        );
        grow_anim.step_with_morph_in_registry(
            &grow_cfg,
            popup_bounds,
            None,
            Some(&registry),
            now + std::time::Duration::from_millis(128),
        );
        assert!(grow_anim.content_opacity > 0.0);

        // Quick tempo settles significantly faster than default tempo.
        let default_stretch = GlassConfig::from_raw_props(&HashMap::from([(
            "morphFrom".to_string(),
            serde_json::json!({ "mode": "stretch", "width": 200.0, "height": 40.0, "offsetY": -52.0, "anchor": "top-start" }),
        )]));
        let quick_stretch = GlassConfig::from_raw_props(&HashMap::from([
            ("tempo".to_string(), serde_json::json!("quick")),
            (
                "morphFrom".to_string(),
                serde_json::json!({ "mode": "stretch", "width": 200.0, "height": 40.0, "offsetY": -52.0, "anchor": "top-start" }),
            ),
        ]));
        let mut a_def = GlassAnimState::default();
        let mut a_qck = GlassAnimState::default();
        a_def.step_with_morph(&default_stretch, popup_bounds, None, now);
        a_qck.step_with_morph(&quick_stretch, popup_bounds, None, now);
        let mut f_def = 0;
        let mut f_qck = 0;
        for f in 1..200 {
            let t = now + std::time::Duration::from_millis(f * 16);
            if a_def.morph_active {
                a_def.step_with_morph(&default_stretch, popup_bounds, None, t);
                f_def = f;
            }
            if a_qck.morph_active {
                a_qck.step_with_morph(&quick_stretch, popup_bounds, None, t);
                f_qck = f;
            }
        }
        assert!(
            f_qck < f_def,
            "quick tempo must settle faster than default tempo (quick={f_qck}, default={f_def})"
        );
    }

    #[test]
    fn transient_popup_never_contaminates_static_trigger_while_shielding_itself() {
        let registry: SharedGlassRegistry = Default::default();
        let trigger_bounds = Bounds {
            origin: gpui::point(gpui::px(40.0), gpui::px(200.0)),
            size: gpui::size(gpui::px(320.0), gpui::px(48.0)),
        };
        let popup_bounds = Bounds {
            origin: gpui::point(gpui::px(40.0), gpui::px(244.0)),
            size: gpui::size(gpui::px(320.0), gpui::px(180.0)),
        };
        let trigger_cfg = GlassConfig::from_raw_props(&HashMap::from([
            ("cohesion".to_string(), serde_json::json!(48.0)),
            ("cohesionGroup".to_string(), serde_json::json!("search-1")),
        ]));
        let popup_cfg = GlassConfig::from_raw_props(&HashMap::from([
            ("cohesion".to_string(), serde_json::json!(48.0)),
            ("cohesionGroup".to_string(), serde_json::json!("search-1")),
            ("cohesionMode".to_string(), serde_json::json!("transient")),
            ("morphFrom".to_string(), serde_json::json!({ "mode": "stretch" })),
        ]));

        let now = web_time::Instant::now();
        let trigger_anim = GlassAnimState::default();
        let mut popup_anim = GlassAnimState::default();
        popup_anim.step_with_morph_in_registry(&popup_cfg, popup_bounds, None, Some(&registry), now);
        // Settled transient bridge still keeps trigger shield active while morph_active = true.
        popup_anim.bridge_spring = SpringState::new(0.0);

        let popup_prim = build_liquid_glass_primitive(
            202,
            popup_bounds,
            gpui::size(gpui::px(800.0), gpui::px(600.0)),
            2.0,
            1.0,
            None,
            &popup_cfg,
            &popup_anim,
            &registry,
        );
        // Next frame: trigger evaluates against prev/curr frame containing overlapping popup.
        let trigger_prim = build_liquid_glass_primitive(
            201,
            trigger_bounds,
            gpui::size(gpui::px(800.0), gpui::px(600.0)),
            2.0,
            1.0,
            None,
            &trigger_cfg,
            &trigger_anim,
            &registry,
        );
        assert_eq!(
            trigger_prim.near_count, 0,
            "overlapping transient popup must not trigger cutout on static search bar"
        );

        let popup_prim_2 = build_liquid_glass_primitive(
            202,
            popup_bounds,
            gpui::size(gpui::px(800.0), gpui::px(600.0)),
            2.0,
            1.0,
            None,
            &popup_cfg,
            &popup_anim,
            &registry,
        );
        assert_eq!(
            popup_prim_2.near_count, 1,
            "transient popup must keep zero-bridge trigger cutout shield during stretch morph"
        );
        assert_ne!(
            popup_prim_2.flags & gpui::LiquidGlass::flag_near_sibling(0),
            0
        );
        let _ = popup_prim;
    }

    #[test]
    fn inertial_lens_travel_stretches_lifts_and_settles_cleanly() {
        let mut cfg = GlassConfig::from_raw_props(&HashMap::from([
            ("bezelZoom".to_string(), serde_json::json!(1.05)),
            ("motionPosition".to_string(), serde_json::json!({ "x": 0.0, "y": 0.0 })),
        ]));
        let bounds = Bounds {
            origin: gpui::point(gpui::px(0.0), gpui::px(0.0)),
            size: gpui::size(gpui::px(100.0), gpui::px(36.0)),
        };
        let mut anim = GlassAnimState::default();
        let t0 = web_time::Instant::now();
        anim.step(&cfg, t0);
        cfg.motion_position = Some([220.0, 0.0]);
        anim.step(&cfg, t0 + std::time::Duration::from_millis(32));

        let prim = build_liquid_glass_primitive(
            301,
            bounds,
            gpui::size(gpui::px(800.0), gpui::px(600.0)),
            2.0,
            1.0,
            None,
            &cfg,
            &anim,
            &Default::default(),
        );
        let width_scale = prim.body_bounds.size.width.0 / (100.0 * 2.0);
        assert!(
            width_scale > 1.06,
            "expected inertial velocity stretch > 6%, got {width_scale}"
        );
        assert!(
            prim.bezel_params[2] > 1.12,
            "expected travel flight magnification, got {}",
            prim.bezel_params[2]
        );

        let mut settled = false;
        for step in 3..=120 {
            if !anim.step(&cfg, t0 + std::time::Duration::from_millis(step * 16)) {
                settled = true;
                break;
            }
        }
        assert!(settled, "LENS_TRAVEL spring must settle to idle cleanly");
    }

    #[test]
    fn vertical_droplets_bud_downward_and_match_spatially_without_teleporting() {
        let cfg_pills = GlassConfig::from_raw_props(&HashMap::from([(
            "droplets".to_string(),
            serde_json::json!([
                { "x": -120.0, "y": 47.0, "hx": 36.0, "hy": 15.0, "cornerRadius": 15.0, "softness": 22.0 },
                { "x": -40.0, "y": 47.0, "hx": 36.0, "hy": 15.0, "cornerRadius": 15.0, "softness": 22.0 }
            ]),
        )]));
        let bounds = Bounds {
            origin: gpui::point(gpui::px(40.0), gpui::px(200.0)),
            size: gpui::size(gpui::px(320.0), gpui::px(48.0)),
        };
        let mut anim = GlassAnimState::default();
        let t0 = web_time::Instant::now();
        anim.step_with_morph(&cfg_pills, bounds, None, t0);
        // Switch immediately to a right-side Clear droplet (typing into search):
        // old vertical droplets must melt back (target=0) while Clear buds cleanly from progress=0.
        let cfg_clear = GlassConfig::from_raw_props(&HashMap::from([(
            "droplets".to_string(),
            serde_json::json!([
                { "x": 182.0, "y": 0.0, "hx": 16.0, "hy": 16.0, "cornerRadius": 16.0, "softness": 20.0 }
            ]),
        )]));
        anim.step_with_morph(
            &cfg_clear,
            bounds,
            None,
            t0 + std::time::Duration::from_millis(32),
        );
        assert_eq!(anim.droplet_anim.len(), 3);
        let clear = anim
            .droplet_anim
            .iter()
            .find(|d| d.config.x > 100.0)
            .expect("Clear droplet must spawn separately");
        assert!(
            clear.progress.value < 0.35,
            "new Clear droplet must bud from 0 rather than teleporting from 1.0 (got {})",
            clear.progress.value
        );
        let closing_count = anim.droplet_anim.iter().filter(|d| d.target == 0.0).count();
        assert_eq!(closing_count, 2);

        let prim = build_liquid_glass_primitive(
            401,
            bounds,
            gpui::size(gpui::px(800.0), gpui::px(600.0)),
            2.0,
            1.0,
            None,
            &cfg_pills,
            &anim,
            &Default::default(),
        );
        // Active vertical droplet in anim[0] must emerge downward from bottom edge with bridge softness.
        assert!(prim.near_shape[0][2] > 0.0);
    }

    #[test]
    fn native_sweep_expands_refracting_wave_and_settles_to_zero_opacity() {
        let cfg = GlassConfig::from_raw_props(&HashMap::from([
            (
                "sweep".to_string(),
                serde_json::json!({
                    "style": "wave",
                    "from": "center",
                    "durationMs": 500.0,
                    "atX": 180.0,
                    "atY": 420.0,
                    "colors": ["#112233", "#445566", "#778899", "#ffffff"]
                }),
            ),
            ("refract".to_string(), serde_json::json!(48.0)),
            ("dispersion".to_string(), serde_json::json!(0.38)),
        ]));
        let bounds = Bounds {
            origin: gpui::point(gpui::px(0.0), gpui::px(0.0)),
            size: gpui::size(gpui::px(1000.0), gpui::px(700.0)),
        };
        let mut anim = GlassAnimState::default();
        let t0 = web_time::Instant::now();
        assert!(anim.step_with_morph(&cfg, bounds, None, t0));
        assert!(anim.step_with_morph(
            &cfg,
            bounds,
            None,
            t0 + std::time::Duration::from_millis(50)
        ));
        let mid = build_liquid_glass_primitive(
            501,
            bounds,
            gpui::size(gpui::px(1000.0), gpui::px(700.0)),
            2.0,
            0.25,
            None,
            &cfg,
            &anim,
            &Default::default(),
        );
        assert_eq!(mid.bend_mode, gpui::LiquidGlass::BEND_WAVE);
        assert!(mid.body_bounds.size.width.0 > 84.0 * 2.0);
        assert!(mid.bezel_params[0] > 0.0);
        assert!(mid.opacity > 0.05);
        assert_eq!(mid.shadow_params[0], 0.0);
        assert!((mid.tint_color[0] - (0x11 as f32 / 255.0)).abs() < 0.02);
        assert!((mid.surface_color[0] - 1.0).abs() < 0.01);

        for i in 2..=20 {
            anim.step_with_morph(
                &cfg,
                bounds,
                None,
                t0 + std::time::Duration::from_millis(i * 50),
            );
        }
        assert!(!anim.sweep_active);
        let done = build_liquid_glass_primitive(
            501,
            bounds,
            gpui::size(gpui::px(1000.0), gpui::px(700.0)),
            2.0,
            0.25,
            None,
            &cfg,
            &anim,
            &Default::default(),
        );
        assert_eq!(done.opacity, 0.0);
    }

    #[test]
    fn rest_frost_and_travel_scale_open_into_magnifying_lens_and_settles_cleanly() {
        let mut cfg = GlassConfig::from_raw_props(&HashMap::from([
            ("bendMode".to_string(), serde_json::json!("bezel")),
            ("bezelZoom".to_string(), serde_json::json!(1.16)),
            ("restFrost".to_string(), serde_json::json!(0.92)),
            (
                "travelScale".to_string(),
                serde_json::json!({ "x": 0.34, "y": 0.34 }),
            ),
            ("tintAlpha".to_string(), serde_json::json!(0.06)),
            (
                "motionPosition".to_string(),
                serde_json::json!({ "x": 0.0, "y": 0.0 }),
            ),
        ]));
        let bounds = Bounds {
            origin: gpui::point(gpui::px(0.0), gpui::px(0.0)),
            size: gpui::size(gpui::px(36.0), gpui::px(24.0)),
        };
        let viewport = gpui::size(gpui::px(800.0), gpui::px(600.0));
        let mut anim = GlassAnimState::default();
        let t0 = web_time::Instant::now();
        assert!(!anim.step(&cfg, t0));
        let rest = build_liquid_glass_primitive(
            777,
            bounds,
            viewport,
            2.0,
            1.0,
            None,
            &cfg,
            &anim,
            &Default::default(),
        );
        assert!((rest.body_bounds.size.width.0 - 36.0 * 2.0).abs() < 0.1);
        assert!((rest.bezel_params[2] - 1.0).abs() < 1e-4);
        assert!(rest.tint_color[3] > 0.7);

        cfg.motion_position = Some([120.0, 0.0]);
        anim.step(&cfg, t0 + std::time::Duration::from_millis(16));
        anim.step(&cfg, t0 + std::time::Duration::from_millis(48));
        anim.step(&cfg, t0 + std::time::Duration::from_millis(96));
        let flying = build_liquid_glass_primitive(
            777,
            bounds,
            viewport,
            2.0,
            1.0,
            None,
            &cfg,
            &anim,
            &Default::default(),
        );
        assert!(
            flying.body_bounds.size.width.0 > 36.0 * 2.0 * 1.18,
            "expected travel swell while flying, got {}",
            flying.body_bounds.size.width.0
        );
        assert!(
            flying.bezel_params[2] > 1.12,
            "expected optical lens magnification > 1.12 while open, got {}",
            flying.bezel_params[2]
        );
        assert!(
            flying.tint_color[3] < 0.35,
            "expected frosted white tint to clear while open, got {}",
            flying.tint_color[3]
        );

        let mut settled = false;
        for step in 7..=160 {
            if !anim.step(&cfg, t0 + std::time::Duration::from_millis(step * 16)) {
                settled = true;
                break;
            }
        }
        assert!(settled, "expected lens travel/frost springs to settle");
        let after = build_liquid_glass_primitive(
            777,
            bounds,
            viewport,
            2.0,
            1.0,
            None,
            &cfg,
            &anim,
            &Default::default(),
        );
        assert!((after.bezel_params[2] - 1.0).abs() < 1e-3);
        assert!(after.tint_color[3] > 0.7);
    }

    #[test]
    fn orb_sweep_expands_bezel_ring_and_rest_opacity_fades_in_when_open() {
        let orb_cfg = GlassConfig::from_raw_props(&HashMap::from([
            ("bendMode".to_string(), serde_json::json!("bezel")),
            (
                "sweep".to_string(),
                serde_json::json!({
                    "style": "orb",
                    "from": "center",
                    "durationMs": 500.0,
                    "atX": 200.0,
                    "atY": 300.0
                }),
            ),
        ]));
        let vp_bounds = Bounds {
            origin: gpui::point(gpui::px(0.0), gpui::px(0.0)),
            size: gpui::size(gpui::px(1000.0), gpui::px(700.0)),
        };
        let mut orb_anim = GlassAnimState::default();
        let t0 = web_time::Instant::now();
        orb_anim.step_with_morph(&orb_cfg, vp_bounds, None, t0);
        orb_anim.step_with_morph(
            &orb_cfg,
            vp_bounds,
            None,
            t0 + std::time::Duration::from_millis(80),
        );
        let orb_mid = build_liquid_glass_primitive(
            901,
            vp_bounds,
            gpui::size(gpui::px(1000.0), gpui::px(700.0)),
            2.0,
            0.9,
            None,
            &orb_cfg,
            &orb_anim,
            &Default::default(),
        );
        assert_eq!(orb_mid.bend_mode, gpui::LiquidGlass::BEND_BEZEL);
        assert!(orb_mid.opacity > 0.1);

        let mut lens_cfg = GlassConfig::from_raw_props(&HashMap::from([
            ("bendMode".to_string(), serde_json::json!("bezel")),
            ("restOpacity".to_string(), serde_json::json!(0.0)),
            (
                "motionPosition".to_string(),
                serde_json::json!({ "x": 0.0, "y": 0.0 }),
            ),
        ]));
        let tab_bounds = Bounds {
            origin: gpui::point(gpui::px(10.0), gpui::px(10.0)),
            size: gpui::size(gpui::px(120.0), gpui::px(34.0)),
        };
        let mut lens_anim = GlassAnimState::default();
        assert!(!lens_anim.step(&lens_cfg, t0));
        let rest = build_liquid_glass_primitive(
            902,
            tab_bounds,
            gpui::size(gpui::px(1000.0), gpui::px(700.0)),
            2.0,
            1.0,
            None,
            &lens_cfg,
            &lens_anim,
            &Default::default(),
        );
        assert_eq!(rest.opacity, 0.0);

        lens_cfg.pressed = Some(true);
        lens_anim.step(&lens_cfg, t0 + std::time::Duration::from_millis(32));
        lens_anim.step(&lens_cfg, t0 + std::time::Duration::from_millis(80));
        let pressed = build_liquid_glass_primitive(
            902,
            tab_bounds,
            gpui::size(gpui::px(1000.0), gpui::px(700.0)),
            2.0,
            1.0,
            None,
            &lens_cfg,
            &lens_anim,
            &Default::default(),
        );
        assert!(pressed.opacity > 0.8, "expected pressed lens opacity > 0.8, got {}", pressed.opacity);
    }

    #[test]
    fn gather_ripple_pulls_inward_expands_crest_and_settles_to_zero() {
        let mut cfg = GlassConfig::from_raw_props(&HashMap::from([(
            "gather".to_string(),
            serde_json::json!({
                "kind": "ripple",
                "atX": 880.0,
                "atY": 44.0,
                "holdMs": 100.0,
                "durationMs": 600.0,
                "speed": 1400.0,
                "band": 48.0,
                "crest": 22.0,
                "trough": 8.0,
                "split": 2.0,
                "seq": 1
            }),
        )]));
        let bounds = Bounds {
            origin: gpui::point(gpui::px(0.0), gpui::px(0.0)),
            size: gpui::size(gpui::px(1000.0), gpui::px(700.0)),
        };
        let viewport = gpui::size(gpui::px(1000.0), gpui::px(700.0));
        let mut anim = GlassAnimState::default();
        let t0 = web_time::Instant::now();
        assert!(anim.step_with_morph(&cfg, bounds, None, t0));
        for step in 1..=3 {
            anim.step_with_morph(
                &cfg,
                bounds,
                None,
                t0 + std::time::Duration::from_millis(step * 25),
            );
        }
        let gathering = build_liquid_glass_primitive(
            801,
            bounds,
            viewport,
            2.0,
            1.0,
            None,
            &cfg,
            &anim,
            &Default::default(),
        );
        assert_eq!(gathering.bend_mode, gpui::LiquidGlass::BEND_GATHER);
        assert!(gathering.bezel_params[0] > 0.5);
        assert_eq!(gathering.bezel_params[2], 0.0);

        for step in 4..=10 {
            anim.step_with_morph(
                &cfg,
                bounds,
                None,
                t0 + std::time::Duration::from_millis(step * 25),
            );
        }
        let rippling = build_liquid_glass_primitive(
            801,
            bounds,
            viewport,
            2.0,
            1.0,
            None,
            &cfg,
            &anim,
            &Default::default(),
        );
        assert!(rippling.bezel_params[1] > 20.0);
        assert!(rippling.bezel_params[2] > 0.2);

        for step in 11..=32 {
            anim.step_with_morph(
                &cfg,
                bounds,
                None,
                t0 + std::time::Duration::from_millis(step * 25),
            );
        }
        assert!(!anim.gather_active);
        let done = build_liquid_glass_primitive(
            801,
            bounds,
            viewport,
            2.0,
            1.0,
            None,
            &cfg,
            &anim,
            &Default::default(),
        );
        assert_eq!(done.opacity, 0.0);

        cfg.gather.as_mut().unwrap().seq = 2;
        assert!(anim.step_with_morph(
            &cfg,
            bounds,
            None,
            t0 + std::time::Duration::from_millis(900),
        ));
        assert!(anim.gather_active);
    }

    #[test]
    fn lens_drag_slide_snap_and_bud_align_with_reference_physics() {
        let mut cfg = GlassConfig::from_raw_props(&HashMap::from([
            ("animateBounds".to_string(), serde_json::json!(true)),
            ("motionPosition".to_string(), serde_json::json!({ "x": 50.0, "y": 20.0 })),
            ("motionMode".to_string(), serde_json::json!("slide")),
            ("bud".to_string(), serde_json::json!(1)),
        ]));
        let b1 = Bounds {
            origin: gpui::point(gpui::px(0.0), gpui::px(0.0)),
            size: gpui::size(gpui::px(100.0), gpui::px(34.0)),
        };
        let b2 = Bounds {
            origin: gpui::point(gpui::px(120.0), gpui::px(0.0)),
            size: gpui::size(gpui::px(160.0), gpui::px(34.0)),
        };
        let mut anim = GlassAnimState::default();
        let t0 = web_time::Instant::now();
        anim.step_with_morph(&cfg, b1, None, t0);

        // Slide mode moves toward new target + width stays center-aligned.
        cfg.motion_position = Some([200.0, 20.0]);
        anim.step_with_morph(&cfg, b2, None, t0 + std::time::Duration::from_millis(48));
        let slide_pos_48 = anim.position_springs.unwrap()[0].value;
        assert!(slide_pos_48 > 50.0 && slide_pos_48 < 180.0);
        let mid_prim = build_liquid_glass_primitive(
            901,
            b2,
            gpui::size(gpui::px(800.0), gpui::px(600.0)),
            1.0,
            1.0,
            None,
            &cfg,
            &anim,
            &Default::default(),
        );
        let painted_cx = mid_prim.body_bounds.origin.x.0 + mid_prim.body_bounds.size.width.0 * 0.5;
        assert!(
            (painted_cx - slide_pos_48).abs() < 1.5,
            "center-anchored bounds must track position_springs center: painted_cx={painted_cx}, slide={slide_pos_48}"
        );

        // Drag mode converges much tighter than slide mode in 48ms.
        let mut cfg_drag = cfg.clone();
        cfg_drag.motion_mode = GlassMotionMode::Drag;
        cfg_drag.motion_position = Some([50.0, 20.0]);
        let mut anim_drag = GlassAnimState::default();
        anim_drag.step_with_morph(&cfg_drag, b1, None, t0);
        cfg_drag.motion_position = Some([200.0, 20.0]);
        anim_drag.step_with_morph(&cfg_drag, b2, None, t0 + std::time::Duration::from_millis(48));
        let drag_pos_48 = anim_drag.position_springs.unwrap()[0].value;
        assert!(
            drag_pos_48 > slide_pos_48 + 40.0,
            "LENS_DRAG must follow much tighter than LENS_SLIDE: drag={drag_pos_48}, slide={slide_pos_48}"
        );

        // Snap mode jumps immediately in 1 step.
        cfg.motion_mode = GlassMotionMode::Snap;
        cfg.bud = Some(2.0);
        anim.step_with_morph(&cfg, b2, None, t0 + std::time::Duration::from_millis(64));
        assert_eq!(anim.position_springs.unwrap()[0].value, 200.0);
        assert!(!anim.bounds_anim_active);
        // Bud starts near 0 at trigger then opens smoothly toward 1.0.
        assert!(anim.bud_spring.value < 0.65);
        for s in 1..=35 {
            anim.step_with_morph(&cfg, b2, None, t0 + std::time::Duration::from_millis(64 + s * 16));
        }
        assert!((anim.bud_spring.value - 1.0).abs() < 0.02);
    }

    #[test]
    fn open_opacity_and_rest_opacity_are_complementary_across_lens_handoff() {
        let mut rest_pill = GlassConfig::from_raw_props(&HashMap::from([
            ("reducedTransparency".to_string(), serde_json::json!(true)),
            ("openOpacity".to_string(), serde_json::json!(0.0)),
            ("motionPosition".to_string(), serde_json::json!({ "x": 40.0, "y": 20.0 })),
        ]));
        let mut clear_lens = GlassConfig::from_raw_props(&HashMap::from([
            ("restOpacity".to_string(), serde_json::json!(0.0)),
            ("motionPosition".to_string(), serde_json::json!({ "x": 40.0, "y": 20.0 })),
        ]));
        let bounds = Bounds {
            origin: gpui::point(gpui::px(0.0), gpui::px(0.0)),
            size: gpui::size(gpui::px(80.0), gpui::px(34.0)),
        };
        let vp = gpui::size(gpui::px(800.0), gpui::px(600.0));
        let mut anim_rest = GlassAnimState::default();
        let mut anim_lens = GlassAnimState::default();
        let t0 = web_time::Instant::now();
        anim_rest.step(&rest_pill, t0);
        anim_lens.step(&clear_lens, t0);

        let p_rest_0 = build_liquid_glass_primitive(1, bounds, vp, 1.0, 1.0, None, &rest_pill, &anim_rest, &Default::default());
        let p_lens_0 = build_liquid_glass_primitive(2, bounds, vp, 1.0, 1.0, None, &clear_lens, &anim_lens, &Default::default());
        assert_eq!(p_rest_0.opacity, 1.0);
        assert_eq!(p_lens_0.opacity, 0.0);

        rest_pill.pressed = Some(true);
        clear_lens.pressed = Some(true);
        for s in 1..=3 {
            let t = t0 + std::time::Duration::from_millis(s * 16);
            anim_rest.step(&rest_pill, t);
            anim_lens.step(&clear_lens, t);
        }
        let p_rest_mid = build_liquid_glass_primitive(1, bounds, vp, 1.0, 1.0, None, &rest_pill, &anim_rest, &Default::default());
        let p_lens_mid = build_liquid_glass_primitive(2, bounds, vp, 1.0, 1.0, None, &clear_lens, &anim_lens, &Default::default());
        assert!(p_rest_mid.opacity > 0.0 && p_rest_mid.opacity < 1.0);
        assert!((p_rest_mid.opacity + p_lens_mid.opacity - 1.0).abs() < 1e-4);

        for s in 4..=20 {
            let t = t0 + std::time::Duration::from_millis(s * 16);
            anim_rest.step(&rest_pill, t);
            anim_lens.step(&clear_lens, t);
        }
        let p_rest_open = build_liquid_glass_primitive(1, bounds, vp, 1.0, 1.0, None, &rest_pill, &anim_rest, &Default::default());
        let p_lens_open = build_liquid_glass_primitive(2, bounds, vp, 1.0, 1.0, None, &clear_lens, &anim_lens, &Default::default());
        assert_eq!(p_rest_open.opacity, 0.0);
        assert_eq!(p_lens_open.opacity, 1.0);
    }

    #[test]
    fn motion_content_offset_tracks_motion_position_spring() {
        let mut cfg = GlassConfig::from_raw_props(&HashMap::from([(
            "motionPosition".to_string(),
            serde_json::json!({ "x": 0.0, "y": 4.0 }),
        )]));
        let mut anim = GlassAnimState::default();
        let t0 = web_time::Instant::now();
        anim.step(&cfg, t0);
        cfg.motion_position = Some([120.0, 4.0]);
        anim.step(&cfg, t0 + std::time::Duration::from_millis(32));
        let (dx, dy) = motion_content_offset(&cfg, &anim);
        assert!(dx < -60.0, "child content offset must trail spring behind target: dx={dx}");
        assert!(dy.abs() < 1e-4);
    }

    #[test]
    fn passive_cursor_light_and_pulse_hold_work_as_configured() {
        let mut cfg = GlassConfig::from_raw_props(&HashMap::from([
            ("interactive".to_string(), serde_json::json!(false)),
            ("cursorLight".to_string(), serde_json::json!(true)),
            ("pressed".to_string(), serde_json::json!(true)),
            ("pressScale".to_string(), serde_json::json!(1.0)),
            ("pulse".to_string(), serde_json::json!(1.0)),
            ("pulseHold".to_string(), serde_json::json!(0.4)),
        ]));
        let bounds = Bounds {
            origin: gpui::point(gpui::px(0.0), gpui::px(0.0)),
            size: gpui::size(gpui::px(40.0), gpui::px(24.0)),
        };
        let vp = gpui::size(gpui::px(800.0), gpui::px(600.0));
        let mut anim = GlassAnimState::default();
        let t0 = web_time::Instant::now();
        anim.step_with_morph(&cfg, bounds, None, t0);
        for s in 1..=9 {
            anim.step_with_morph(&cfg, bounds, None, t0 + std::time::Duration::from_millis(s * 16));
        }
        let p = build_liquid_glass_primitive(1, bounds, vp, 1.0, 1.0, None, &cfg, &anim, &Default::default());
        assert!(p.lighting_b[3] >= 0.0);
        assert!(p.metrics[3] >= 0.0);
        assert!(p.pointer_light[3] > 0.0, "passive cursorLight must light when pressed=true");
        let w_css = p.body_bounds.size.width.0;
        assert!(w_css > 40.0 * 1.55, "scale clamp up to 1.90 should allow w > 1.55*40: w={w_css}");

        // Release pointer, trigger pulse + pulseHold
        cfg.pressed = Some(false);
        cfg.pulse = Some(2.0);
        anim.step_with_morph(&cfg, bounds, None, t0 + std::time::Duration::from_millis(120));
        assert!(anim.glow_hold > 0.5);
        assert!(anim.pulse_hold_remaining > 0.3);
        for s in 1..=20 {
            anim.step_with_morph(&cfg, bounds, None, t0 + std::time::Duration::from_millis(120 + s * 16));
        }
        assert!(anim.glow_hold < 0.05);
    }

    #[test]
    fn small_switch_arrive_tol_scales_below_legacy_3_5px_floor() {
        let mut cfg = GlassConfig::from_raw_props(&HashMap::from([(
            "motionPosition".to_string(),
            serde_json::json!({ "x": 2.0, "y": 2.0 }),
        )]));
        let small_bounds = Bounds {
            origin: gpui::point(gpui::px(0.0), gpui::px(0.0)),
            size: gpui::size(gpui::px(24.0), gpui::px(16.0)),
        };
        let mut anim = GlassAnimState::default();
        let t0 = web_time::Instant::now();
        anim.step_with_morph(&cfg, small_bounds, None, t0);
        cfg.motion_position = Some([16.0, 2.0]);
        for s in 1..=14 {
            anim.step_with_morph(&cfg, small_bounds, None, t0 + std::time::Duration::from_millis(s * 16));
        }
        // Within ~1.44..3.5px remaining, small 24px knob should still register traveling lift
        let dx = (anim.position_springs.unwrap()[0].value - 16.0).abs();
        if dx > 1.44 && dx < 3.5 {
            assert!(anim.was_traveling);
        }
    }
}
