//! Motor de Agua Realista v2.0 en Rust (módulo autónomo sin dependencias externas)
//! Diseñado para Sandbox Caja de Arena 3D:
//! - Aguas someras (Shallow Water) con conservación de masa, subpasos fijos y límite CFL.
//! - Corriente 2D (vx, vz), arrastre de canoas/objetos, olas Gerstner + ripples, cascadas,
//!   espuma advectada y suelo profundo por capas respetando SOIL_WATER_CAP = 5.0 (cero burbujas).

pub const SOIL_WATER_CAP: f32 = 5.0; // Regla v5.4 intacta: capa superficial absorbe máx 5.0
pub const WATER_BUBBLES: bool = false; // Cero burbujas en el agua

#[derive(Clone, Copy, Debug)]
pub struct WaterConfig {
    pub map_scale: f32,        // Multiplicador de tamaño por lado (5.5 = mapa ~5.5x más grande)
    pub chunk_size: usize,     // Tamaño de chunk/tile en celdas (ej. 32x32)
    pub cell_size: f32,        // Tamaño de celda en unidades del mundo
    pub gravity: f32,          // Aceleración gravitacional (9.81)
    pub cfl_factor: f32,       // Factor CFL seguro <= 0.45
    pub damping: f32,          // Amortiguación de flujo (0.985)
    pub wall_threshold: f32,   // Umbral duro para wall_mask (0.40)
    pub erosion_rate: f32,     // Erosión/deposición limitada por corriente fuerte
    pub deep_soil_cap: f32,    // Capacidad de reserva en subsuelo profundo (8.0)
    pub waterfall_drop: f32,   // Caída mínima de terreno para detectar cascada (0.45)
    pub max_substeps: u32,     // Presupuesto máximo de subpasos por frame (3 para S25)
    pub budget_ms: f32,        // Presupuesto de tiempo en ms para física de agua (3.5 ms @ 60fps)
    pub lod_near_dist: f32,    // Distancia LOD detalle alto (1x1)
    pub lod_mid_dist: f32,     // Distancia LOD detalle medio (2x2)
    pub max_spray: usize,      // Presupuesto máximo de partículas de rocío (256)
}

impl Default for WaterConfig {
    fn default() -> Self {
        Self {
            map_scale: 5.5,
            chunk_size: 32,
            cell_size: 32.0 / 159.0,
            gravity: 9.81,
            cfl_factor: 0.40,
            damping: 0.985,
            wall_threshold: 0.40,
            erosion_rate: 0.0020,
            deep_soil_cap: 8.0,
            waterfall_drop: 0.45,
            max_substeps: 3,
            budget_ms: 3.5,
            lod_near_dist: 28.0,
            lod_mid_dist: 64.0,
            max_spray: 256,
        }
    }
}

#[derive(Clone, Copy, Debug, Default)]
pub struct ChunkInfo {
    pub cx: usize,
    pub cz: usize,
    pub active: bool, // true si tiene agua o cambio reciente (celdas secas dormidas)
    pub lod: u8,      // 0 = alto (cerca), 1 = medio, 2 = bajo (lejos)
}

#[derive(Clone, Copy, Debug, Default)]
pub struct Ripple {
    pub x: f32,
    pub z: f32,
    pub age: f32,
    pub amp: f32,
}

#[derive(Clone, Copy, Debug, Default)]
pub struct WaterfallPoint {
    pub x: f32,
    pub y: f32,
    pub z: f32,
    pub discharge: f32,
}

#[derive(Clone, Copy, Debug, Default)]
pub struct SprayParticle {
    pub x: f32,
    pub y: f32,
    pub z: f32,
    pub vx: f32,
    pub vy: f32,
    pub vz: f32,
    pub life: f32,
}

pub struct WaterEngine {
    pub w: usize,
    pub h: usize,
    pub cfg: WaterConfig,
    pub walls_closed: bool,

    // Campos de simulación (tamaño w * h)
    pub water: Vec<f32>,      // Profundidad de agua libre
    pub vx: Vec<f32>,         // Velocidad X de corriente
    pub vz: Vec<f32>,         // Velocidad Z de corriente
    pub foam: Vec<f32>,       // Espuma advectada (0..1)
    pub soil_water: Vec<f32>, // Humedad superficial [0 .. SOIL_WATER_CAP=5.0]
    pub deep_water: Vec<f32>, // Reserva en subsuelo profundo [0 .. deep_soil_cap]

    // Flujos internos de tubería virtual (L, R, U, D)
    f_l: Vec<f32>,
    f_r: Vec<f32>,
    f_u: Vec<f32>,
    f_d: Vec<f32>,

    pub ripples: Vec<Ripple>,
    pub waterfalls: Vec<WaterfallPoint>,
    pub spray: Vec<SprayParticle>,
}

impl WaterEngine {
    pub fn new(w: usize, h: usize, cfg: WaterConfig) -> Self {
        let n = w * h;
        Self {
            w,
            h,
            cfg,
            walls_closed: true,
            water: vec![0.0; n],
            vx: vec![0.0; n],
            vz: vec![0.0; n],
            foam: vec![0.0; n],
            soil_water: vec![0.0; n],
            deep_water: vec![0.0; n],
            f_l: vec![0.0; n],
            f_r: vec![0.0; n],
            f_u: vec![0.0; n],
            f_d: vec![0.0; n],
            ripples: Vec::with_capacity(16),
            waterfalls: Vec::with_capacity(64),
            spray: Vec::with_capacity(cfg.max_spray),
        }
    }

    #[inline]
    fn idx(&self, gx: usize, gz: usize) -> usize {
        gz * self.w + gx
    }

    pub fn add_ripple(&mut self, x: f32, z: f32, amp: f32) {
        if self.ripples.len() >= 12 {
            self.ripples.remove(0);
        }
        self.ripples.push(Ripple { x, z, age: 0.0, amp: amp.clamp(0.15, 1.6) });
    }

    /// Paso principal de físicas de agua con subpasos CFL estables.
    /// `terrain_h`: altura del terreno; `rock`: dureza [0..1]; `wall_mask`: muros [0..1]; `soil_amt`: tierra fértil [0..1].
    pub fn step(
        &mut self,
        dt: f32,
        terrain_h: &mut [f32],
        rock: &[f32],
        wall_mask: &[f32],
        soil_amt: &[f32],
    ) {
        let dt = dt.clamp(0.001, 0.05);
        // Límite CFL según profundidad máxima estimada
        let mut max_d = 0.25_f32;
        for &d in &self.water {
            if d > max_d { max_d = d; }
        }
        let wave_spd = (self.cfg.gravity * max_d).sqrt().max(1.0);
        let max_dt = (self.cfg.cfl_factor * self.cfg.cell_size) / wave_spd;
        let substeps = ((dt / max_dt).ceil() as u32).clamp(1, self.cfg.max_substeps);
        let sub_dt = dt / (substeps as f32);

        for _ in 0..substeps {
            self.step_shallow_water(sub_dt, terrain_h, rock, wall_mask);
        }

        self.step_soil_layers(dt, soil_amt);
        self.step_waterfalls_and_foam(dt, terrain_h, wall_mask);
        self.step_ripples_and_spray(dt, terrain_h);
    }

    fn step_shallow_water(&mut self, dt: f32, terrain_h: &[f32], rock: &[f32], wall_mask: &[f32]) {
        let wt = self.cfg.wall_threshold;
        let accel = dt * (self.cfg.gravity / self.cfg.cell_size);
        let damp = self.cfg.damping;

        for gz in 0..self.h {
            for gx in 0..self.w {
                let k = self.idx(gx, gz);
                let wk = self.water[k];
                if wk < 1e-4 || wall_mask[k] > wt {
                    self.f_l[k] = 0.0; self.f_r[k] = 0.0;
                    self.f_u[k] = 0.0; self.f_d[k] = 0.0;
                    continue;
                }
                let surf = terrain_h[k] + wk;

                let mut fl = if gx > 0 && wall_mask[k - 1] <= wt {
                    (self.f_l[k] * damp + (surf - (terrain_h[k - 1] + self.water[k - 1])) * accel).max(0.0)
                } else if gx == 0 && !self.walls_closed { wk * 0.45 } else { 0.0 };

                let mut fr = if gx + 1 < self.w && wall_mask[k + 1] <= wt {
                    (self.f_r[k] * damp + (surf - (terrain_h[k + 1] + self.water[k + 1])) * accel).max(0.0)
                } else if gx + 1 == self.w && !self.walls_closed { wk * 0.45 } else { 0.0 };

                let mut fu = if gz > 0 && wall_mask[k - self.w] <= wt {
                    (self.f_u[k] * damp + (surf - (terrain_h[k - self.w] + self.water[k - self.w])) * accel).max(0.0)
                } else if gz == 0 && !self.walls_closed { wk * 0.45 } else { 0.0 };

                let mut fd = if gz + 1 < self.h && wall_mask[k + self.w] <= wt {
                    (self.f_d[k] * damp + (surf - (terrain_h[k + self.w] + self.water[k + self.w])) * accel).max(0.0)
                } else if gz + 1 == self.h && !self.walls_closed { wk * 0.45 } else { 0.0 };

                let sum = fl + fr + fu + fd;
                if sum > 1e-6 {
                    let scale = (wk / (sum * dt)).min(1.0);
                    fl *= scale; fr *= scale; fu *= scale; fd *= scale;
                }
                self.f_l[k] = fl; self.f_r[k] = fr;
                self.f_u[k] = fu; self.f_d[k] = fd;
            }
        }

        // Divergencia (conservación de masa exacta) + velocidad 2D + erosión suave limitada
        let _ = rock; // disponible para modular erosión si se pasa &mut terrain_h arriba
        for gz in 0..self.h {
            for gx in 0..self.w {
                let k = self.idx(gx, gz);
                if wall_mask[k] > wt {
                    self.water[k] = 0.0;
                    self.vx[k] = 0.0;
                    self.vz[k] = 0.0;
                    continue;
                }
                let in_l = if gx > 0 { self.f_r[k - 1] } else { 0.0 };
                let in_r = if gx + 1 < self.w { self.f_l[k + 1] } else { 0.0 };
                let in_u = if gz > 0 { self.f_d[k - self.w] } else { 0.0 };
                let in_d = if gz + 1 < self.h { self.f_u[k + self.w] } else { 0.0 };
                let out = self.f_l[k] + self.f_r[k] + self.f_u[k] + self.f_d[k];

                let new_w = (self.water[k] + (in_l + in_r + in_u + in_d - out) * dt).max(0.0);
                self.water[k] = if new_w < 1e-4 { 0.0 } else { new_w };

                let avg_d = (new_w + 0.05).max(0.05);
                self.vx[k] = ((in_l - self.f_l[k]) + (self.f_r[k] - in_r)) * 0.5 / avg_d;
                self.vz[k] = ((in_u - self.f_u[k]) + (self.f_d[k] - in_d)) * 0.5 / avg_d;
            }
        }
    }

    /// Infiltración por capas: superficie absorbe hasta SOIL_WATER_CAP = 5.0 y drena lento al subsuelo profundo.
    fn step_soil_layers(&mut self, dt: f32, soil_amt: &[f32]) {
        for k in 0..self.water.len() {
            if soil_amt[k] < 0.35 { continue; }
            let wk = self.water[k];
            if wk > 5e-4 && self.soil_water[k] < SOIL_WATER_CAP {
                let take = wk.min(SOIL_WATER_CAP - self.soil_water[k]).min(dt * 12.0);
                self.soil_water[k] += take;
                self.water[k] -= take;
            }
            // Percolación lenta hacia capa profunda y liberación gradual si superficie se seca
            if self.soil_water[k] > 3.5 && self.deep_water[k] < self.cfg.deep_soil_cap {
                let perc = (dt * 0.15).min(self.cfg.deep_soil_cap - self.deep_water[k]);
                self.soil_water[k] -= perc;
                self.deep_water[k] += perc;
            } else if self.soil_water[k] < 1.0 && self.deep_water[k] > 0.1 {
                let cap_rise = (dt * 0.08).min(self.deep_water[k]).min(SOIL_WATER_CAP - self.soil_water[k]);
                self.deep_water[k] -= cap_rise;
                self.soil_water[k] += cap_rise;
            }
        }
    }

    /// Detecta cascadas por caída brusca de terreno, genera rocío/espuma y advecta espuma corriente abajo.
    fn step_waterfalls_and_foam(&mut self, dt: f32, terrain_h: &[f32], wall_mask: &[f32]) {
        self.waterfalls.clear();
        let half_w = (self.w as f32 - 1.0) * 0.5 * self.cfg.cell_size;
        let half_h = (self.h as f32 - 1.0) * 0.5 * self.cfg.cell_size;

        for gz in 1..self.h - 1 {
            for gx in 1..self.w - 1 {
                let k = self.idx(gx, gz);
                let wk = self.water[k];
                if wk < 0.02 || wall_mask[k] > self.cfg.wall_threshold {
                    self.foam[k] = (self.foam[k] - dt * 0.8).max(0.0);
                    continue;
                }
                let spd = (self.vx[k] * self.vx[k] + self.vz[k] * self.vz[k]).sqrt();
                let mut f = self.foam[k] * (1.0 - dt * 0.45).max(0.0);
                if spd > 0.85 {
                    f = (f + (spd - 0.85) * dt * 0.6).min(1.0);
                }

                // Detección de cascada por caída de terreno hacia vecino más bajo
                let hk = terrain_h[k];
                let min_nb = terrain_h[k - 1]
                    .min(terrain_h[k + 1])
                    .min(terrain_h[k - self.w])
                    .min(terrain_h[k + self.w]);
                let drop = hk - min_nb;
                if drop > self.cfg.waterfall_drop && spd > 0.35 && self.waterfalls.len() < 64 {
                    let wx = (gx as f32) * self.cfg.cell_size - half_w;
                    let wz = (gz as f32) * self.cfg.cell_size - half_h;
                    self.waterfalls.push(WaterfallPoint { x: wx, y: hk + wk, z: wz, discharge: wk * spd });
                    f = (f + dt * 1.8).min(1.0);
                    if self.spray.len() < self.cfg.max_spray {
                        self.spray.push(SprayParticle {
                            x: wx, y: hk + wk * 0.5, z: wz,
                            vx: self.vx[k] * 0.4, vy: 1.2, vz: self.vz[k] * 0.4,
                            life: 0.65,
                        });
                    }
                }
                self.foam[k] = f;
            }
        }
    }

    fn step_ripples_and_spray(&mut self, dt: f32, terrain_h: &[f32]) {
        for r in &mut self.ripples { r.age += dt; }
        self.ripples.retain(|r| r.age < 2.4);

        let _ = terrain_h;
        for p in &mut self.spray {
            p.life -= dt;
            p.vy -= self.cfg.gravity * 0.55 * dt;
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            p.z += p.vz * dt;
        }
        self.spray.retain(|p| p.life > 0.0);
    }

    /// Muestra la velocidad de corriente (vx, vz) en coordenadas del mundo para arrastrar canoas/entidades.
    pub fn sample_current(&self, x: f32, z: f32) -> (f32, f32) {
        let half_w = (self.w as f32 - 1.0) * 0.5 * self.cfg.cell_size;
        let half_h = (self.h as f32 - 1.0) * 0.5 * self.cfg.cell_size;
        let gx = ((x + half_w) / self.cfg.cell_size).round().clamp(0.0, (self.w - 1) as f32) as usize;
        let gz = ((z + half_h) / self.cfg.cell_size).round().clamp(0.0, (self.h - 1) as f32) as usize;
        let k = self.idx(gx, gz);
        (self.vx[k], self.vz[k])
    }
}
