// Sandbox Caja de Arena 3D — núcleo Rust/WASM v1.8 (motor de agua Rust v2 adaptado a no_std/WASM; fuente v2 en src/water_engine_rust_v2.rs)
// Agua volumétrica 3D: shallow-water real en rejilla MAC (velocidades U/V en las
// caras entre celdas, como el AR Sandbox de Kinect): momento por gradiente de la
// superficie libre eta=h+profundidad, flujo upwind con limitador de volumen
// (conserva el agua, nunca profundidad negativa), frente húmedo/seco que corre
// cuesta abajo y llena huecos, nivelación en valles, corriente con arrastre,
// erosión suave limitada y barrera dura wallMask>0.40. SOIL_WATER_CAP=5 intacto
// en sim.js (la absorción ya no se traga el lago: ver sim.js v1.8).
#![no_std]
use core::panic::PanicInfo;
#[panic_handler]
fn panic(_: &PanicInfo) -> ! { loop {} }

const GRID: usize = 384; // v1.8 mapa 5.5x por lado que v1.7
const N: usize = GRID * GRID;
const DX: f32 = 431.11 / 383.0; // celda del mapa 5.5x por lado // tamaño de celda en unidades de mundo
const GRAV: f32 = 30.0;
const MAX_SPEED: f32 = 12.0;
const MAP_SCALE: f32 = 5.5; // motor Rust v2
const CFL_FACTOR: f32 = 0.40;
const MAX_SUBSTEPS: i32 = 3;
const DEEP_SOIL_CAP: f32 = 8.0;
const WATERFALL_DROP: f32 = 0.45;
const WALL_THRESHOLD: f32 = 0.40;

static mut H: [f32; N] = [0.0; N];
static mut WATER: [f32; N] = [0.0; N];
static mut ICE: [f32; N] = [0.0; N];
static mut ROCK: [f32; N] = [0.0; N];
static mut WALL: [f32; N] = [0.0; N];
// Velocidades en caras (MAC): U = cara izquierda de cada celda (+1 columna),
// V = cara superior de cada celda (+1 fila). Persisten entre frames: el agua
// tiene momento/corriente real, no solo nivelación instantánea.
static mut U: [f32; (GRID + 1) * GRID] = [0.0; (GRID + 1) * GRID];
static mut V: [f32; GRID * (GRID + 1)] = [0.0; GRID * (GRID + 1)];
static mut QX: [f32; (GRID + 1) * GRID] = [0.0; (GRID + 1) * GRID];
static mut QZ: [f32; GRID * (GRID + 1)] = [0.0; GRID * (GRID + 1)];
static mut LIM: [f32; N] = [0.0; N];
// Velocidad por celda (promedio de caras) para arrastre, espuma y render.
static mut VELX: [f32; N] = [0.0; N];
static mut VELZ: [f32; N] = [0.0; N];
static mut SPEED: [f32; N] = [0.0; N];
static mut FOAM: [f32; N] = [0.0; N];
static mut DEEP: [f32; N] = [0.0; N];
static mut SOIL_AMT: [f32; N] = [0.0; N];
static mut SOIL_WATER: [f32; N] = [0.0; N];

#[no_mangle] pub extern "C" fn ptr_h() -> *mut f32 { unsafe { H.as_mut_ptr() } }
#[no_mangle] pub extern "C" fn ptr_water() -> *mut f32 { unsafe { WATER.as_mut_ptr() } }
#[no_mangle] pub extern "C" fn ptr_ice() -> *mut f32 { unsafe { ICE.as_mut_ptr() } }
#[no_mangle] pub extern "C" fn ptr_rock() -> *mut f32 { unsafe { ROCK.as_mut_ptr() } }
#[no_mangle] pub extern "C" fn ptr_wall() -> *mut f32 { unsafe { WALL.as_mut_ptr() } }
#[no_mangle] pub extern "C" fn ptr_velx() -> *mut f32 { unsafe { VELX.as_mut_ptr() } }
#[no_mangle] pub extern "C" fn ptr_velz() -> *mut f32 { unsafe { VELZ.as_mut_ptr() } }
#[no_mangle] pub extern "C" fn ptr_speed() -> *mut f32 { unsafe { SPEED.as_mut_ptr() } }
#[no_mangle] pub extern "C" fn ptr_foam() -> *mut f32 { unsafe { FOAM.as_mut_ptr() } }
#[no_mangle] pub extern "C" fn ptr_deep() -> *mut f32 { unsafe { DEEP.as_mut_ptr() } }
#[no_mangle] pub extern "C" fn ptr_soil_amt() -> *mut f32 { unsafe { SOIL_AMT.as_mut_ptr() } }
#[no_mangle] pub extern "C" fn ptr_soil_water() -> *mut f32 { unsafe { SOIL_WATER.as_mut_ptr() } }
#[no_mangle] pub extern "C" fn grid_n() -> usize { N }
#[no_mangle] pub extern "C" fn map_scale() -> f32 { MAP_SCALE }

#[no_mangle]
pub extern "C" fn reset_water() {
    unsafe {
        for i in 0..(GRID + 1) * GRID { U[i] = 0.0; QX[i] = 0.0; }
        for i in 0..GRID * (GRID + 1) { V[i] = 0.0; QZ[i] = 0.0; }
        for i in 0..N { VELX[i] = 0.0; VELZ[i] = 0.0; SPEED[i] = 0.0; FOAM[i] = 0.0; }
    }
}

fn clamp_speed(u: f32) -> f32 {
    if u > MAX_SPEED { MAX_SPEED } else if u < -MAX_SPEED { -MAX_SPEED } else { u }
}

#[no_mangle]
pub extern "C" fn step_water(dt_in: f32, walls: i32) {
    let wt = WALL_THRESHOLD;
    // CFL motor Rust v2: dt <= 0.40*DX/sqrt(g*profundidad), max 3 subpasos.
    let mut max_d = 0.25f32;
    unsafe { for i in 0..N { if WATER[i] > max_d { max_d = WATER[i]; } } }
    let wave = libm_sqrt(GRAV * max_d);
    let mut cfl_dt = CFL_FACTOR * DX / if wave > 1.0 { wave } else { 1.0 };
    if cfl_dt < 0.006 { cfl_dt = 0.006; }
    if cfl_dt > 0.02 { cfl_dt = 0.02; }
    let mut sub = (dt_in / cfl_dt) as i32;
    if (sub as f32) * cfl_dt < dt_in { sub += 1; }
    if sub < 1 { sub = 1; }
    if sub > MAX_SUBSTEPS { sub = MAX_SUBSTEPS; }
    let dt = dt_in / sub as f32;
    unsafe {
        // Caja activa: solo se simula donde hay agua (expandida para el avance
        // del frente en este frame). En mundos con lagos locales ahorra mucho.
        let mut x0 = GRID; let mut x1 = 0usize;
        let mut z0 = GRID; let mut z1 = 0usize;
        for gz in 0..GRID {
            let row = gz * GRID;
            for gx in 0..GRID {
                if WATER[row + gx] > 0.0005 {
                    if gx < x0 { x0 = gx; }
                    if gx > x1 { x1 = gx; }
                    if gz < z0 { z0 = gz; }
                    if gz > z1 { z1 = gz; }
                }
            }
        }
        if x0 == GRID {
            for i in 0..N { VELX[i] = 0.0; VELZ[i] = 0.0; SPEED[i] = 0.0; FOAM[i] = 0.0; }
            return;
        }
        let pad = (sub as usize) * 2 + 3;
        x0 = x0.saturating_sub(pad);
        z0 = z0.saturating_sub(pad);
        x1 = (x1 + pad).min(GRID - 1);
        z1 = (z1 + pad).min(GRID - 1);
        // Caras interiores a procesar (incluye la cara de salida del borde activo).
        let fx0 = if x0 < 1 { 1 } else { x0 };
        let fx1 = (x1 + 1).min(GRID - 1);
        let fz0 = if z0 < 1 { 1 } else { z0 };
        let fz1 = (z1 + 1).min(GRID - 1);

        for _s in 0..sub {
            // 1) Momento U + flujo QX en la misma pasada.
            for gz in z0..=z1 {
                let row = gz * GRID;
                let frow = gz * (GRID + 1);
                QX[frow + x0] = 0.0;
                for gx in fx0..=fx1 {
                    let fi = frow + gx;
                    let l = row + gx - 1;
                    let r = row + gx;
                    if WALL[l] > wt || WALL[r] > wt { U[fi] = 0.0; QX[fi] = 0.0; continue; }
                    let eta_l = H[l] + WATER[l];
                    let eta_r = H[r] + WATER[r];
                    let dface = eta_l.max(eta_r) - H[l].max(H[r]);
                    if dface <= 0.001 { U[fi] = 0.0; QX[fi] = 0.0; continue; }
                    let ice_f = (1.0 - 0.92 * ICE[l].max(ICE[r]).min(1.0)).max(0.08);
                    let fr = libm_exp(-(0.16 + 0.45 / (dface + 0.30) + 0.045 * U[fi].abs()) * dt);
                    let uf = clamp_speed((U[fi] - GRAV * (eta_r - eta_l) / DX * dt) * fr * ice_f);
                    U[fi] = uf;
                    let mut q = uf * if uf > 0.0 { WATER[l] } else { WATER[r] };
                    if q > 0.0 && H[r] >= eta_l { q = 0.0; }
                    if q < 0.0 && H[l] >= eta_r { q = 0.0; }
                    QX[fi] = q;
                }
                // Bordes de la caja de arena.
                if x0 == 0 {
                    if walls != 0 { U[frow] = 0.0; QX[frow] = 0.0; }
                    else {
                        let l = row;
                        U[frow] = if WATER[l] > 0.001 && WALL[l] <= wt {
                            clamp_speed(U[frow] - GRAV * WATER[l] / DX * dt)
                        } else { 0.0 };
                        QX[frow] = if U[frow] < 0.0 { U[frow] * WATER[l] } else { 0.0 };
                    }
                }
                if x1 == GRID - 1 {
                    if walls != 0 { U[frow + GRID] = 0.0; QX[frow + GRID] = 0.0; }
                    else {
                        let r = row + GRID - 1;
                        U[frow + GRID] = if WATER[r] > 0.001 && WALL[r] <= wt {
                            clamp_speed(U[frow + GRID] + GRAV * WATER[r] / DX * dt)
                        } else { 0.0 };
                        QX[frow + GRID] = if U[frow + GRID] > 0.0 { U[frow + GRID] * WATER[r] } else { 0.0 };
                    }
                } else {
                    QX[frow + x1 + 1] = 0.0;
                }
            }
            // 2) Momento V + flujo QZ en la misma pasada.
            for gx in x0..=x1 { QZ[z0 * GRID + gx] = 0.0; }
            for gz in fz0..=fz1 {
                let row = gz * GRID;
                for gx in x0..=x1 {
                    let fi = row + gx;
                    let u = row - GRID + gx;
                    let dn = row + gx;
                    if WALL[u] > wt || WALL[dn] > wt { V[fi] = 0.0; QZ[fi] = 0.0; continue; }
                    let eta_u = H[u] + WATER[u];
                    let eta_d = H[dn] + WATER[dn];
                    let dface = eta_u.max(eta_d) - H[u].max(H[dn]);
                    if dface <= 0.001 { V[fi] = 0.0; QZ[fi] = 0.0; continue; }
                    let ice_f = (1.0 - 0.92 * ICE[u].max(ICE[dn]).min(1.0)).max(0.08);
                    let fr = libm_exp(-(0.16 + 0.45 / (dface + 0.30) + 0.045 * V[fi].abs()) * dt);
                    let uf = clamp_speed((V[fi] - GRAV * (eta_d - eta_u) / DX * dt) * fr * ice_f);
                    V[fi] = uf;
                    let mut q = uf * if uf > 0.0 { WATER[u] } else { WATER[dn] };
                    if q > 0.0 && H[dn] >= eta_u { q = 0.0; }
                    if q < 0.0 && H[u] >= eta_d { q = 0.0; }
                    QZ[fi] = q;
                }
            }
            if z0 == 0 {
                for gx in x0..=x1 {
                    if walls != 0 { V[gx] = 0.0; QZ[gx] = 0.0; }
                    else {
                        V[gx] = if WATER[gx] > 0.001 && WALL[gx] <= wt {
                            clamp_speed(V[gx] - GRAV * WATER[gx] / DX * dt)
                        } else { 0.0 };
                        QZ[gx] = if V[gx] < 0.0 { V[gx] * WATER[gx] } else { 0.0 };
                    }
                }
            }
            if z1 == GRID - 1 {
                for gx in x0..=x1 {
                    let b = (GRID - 1) * GRID + gx;
                    if walls != 0 { V[GRID * GRID + gx] = 0.0; QZ[GRID * GRID + gx] = 0.0; }
                    else {
                        V[GRID * GRID + gx] = if WATER[b] > 0.001 && WALL[b] <= wt {
                            clamp_speed(V[GRID * GRID + gx] + GRAV * WATER[b] / DX * dt)
                        } else { 0.0 };
                        QZ[GRID * GRID + gx] = if V[GRID * GRID + gx] > 0.0 { V[GRID * GRID + gx] * WATER[b] } else { 0.0 };
                    }
                }
            } else {
                for gx in x0..=x1 { QZ[(z1 + 1) * GRID + gx] = 0.0; }
            }

            // 3) Limitador de volumen por celda.
            for gz in z0..=z1 {
                let row = gz * GRID;
                let frow = gz * (GRID + 1);
                for gx in x0..=x1 {
                    let k = row + gx;
                    let mut out = 0.0f32;
                    if QX[frow + gx + 1] > 0.0 { out += QX[frow + gx + 1]; }
                    if QX[frow + gx] < 0.0 { out -= QX[frow + gx]; }
                    if QZ[k + GRID] > 0.0 { out += QZ[k + GRID]; }
                    if QZ[k] < 0.0 { out -= QZ[k]; }
                    let max_out = WATER[k] * DX / dt;
                    LIM[k] = if out > max_out { max_out / (out + 1e-9) } else { 1.0 };
                }
            }

            // 4) Continuidad con flujos ya limitados (escala al vuelo).
            for gz in z0..=z1 {
                let row = gz * GRID;
                let frow = gz * (GRID + 1);
                for gx in x0..=x1 {
                    let k = row + gx;
                    if WALL[k] > wt { WATER[k] = 0.0; continue; }
                    let qr = QX[frow + gx + 1];
                    let ql = QX[frow + gx];
                    let qd = QZ[k + GRID];
                    let qu = QZ[k];
                    let qr_s = qr * if qr > 0.0 { LIM[k] } else if gx < GRID - 1 { LIM[k + 1] } else { 1.0 };
                    let ql_s = ql * if ql < 0.0 { LIM[k] } else if gx > 0 { LIM[k - 1] } else { 1.0 };
                    let qd_s = qd * if qd > 0.0 { LIM[k] } else if gz < GRID - 1 { LIM[k + GRID] } else { 1.0 };
                    let qu_s = qu * if qu < 0.0 { LIM[k] } else if gz > 0 { LIM[k - GRID] } else { 1.0 };
                    let div = (qr_s - ql_s + qd_s - qu_s) / DX;
                    let mut d = WATER[k] - div * dt;
                    if d < 0.0003 { d = 0.0; }
                    if d > 40.0 { d = 40.0; } // v3.0 agua sobre agua, sin tope bajo
                    WATER[k] = d;
                }
            }
        }

        // 5) Velocidad por celda + erosión suave donde la corriente es fuerte.
        for gz in z0..=z1 {
            let row = gz * GRID;
            let frow = gz * (GRID + 1);
            for gx in x0..=x1 {
                let k = row + gx;
                let vx = 0.5 * (U[frow + gx] + U[frow + gx + 1]);
                let vz = 0.5 * (V[k] + V[k + GRID]);
                VELX[k] = vx;
                VELZ[k] = vz;
                let sp = libm_sqrt(vx * vx + vz * vz);
                SPEED[k] = sp;
                // Espuma/cascadas Rust v2 + suelo profundo por capas.
                let mut f = FOAM[k] * (1.0 - dt_in * 0.45).max(0.0);
                if WATER[k] > 0.02 && sp > 0.85 { f = (f + (sp - 0.85) * dt_in * 0.6).min(1.0); }
                if WATER[k] > 0.02 && gx > 0 && gx < GRID - 1 && gz > 0 && gz < GRID - 1 {
                    let drop = H[k] - H[k - 1].min(H[k + 1]).min(H[k - GRID]).min(H[k + GRID]);
                    if drop > WATERFALL_DROP && sp > 0.35 { f = (f + dt_in * 1.8).min(1.0); }
                }
                FOAM[k] = if WATER[k] < 0.02 { (f - dt_in * 0.8).max(0.0) } else { f };
                if SOIL_AMT[k] >= 0.35 {
                    if SOIL_WATER[k] > 3.5 && DEEP[k] < DEEP_SOIL_CAP {
                        let perc = (dt_in * 0.15).min(DEEP_SOIL_CAP - DEEP[k]).min(SOIL_WATER[k]);
                        SOIL_WATER[k] -= perc; DEEP[k] += perc;
                    } else if SOIL_WATER[k] < 1.0 && DEEP[k] > 0.1 {
                        let rise = (dt_in * 0.08).min(DEEP[k]).min(5.0 - SOIL_WATER[k]);
                        DEEP[k] -= rise; SOIL_WATER[k] += rise;
                    }
                }
                if sp > 2.4 && WATER[k] > 0.05 && ROCK[k] < 0.45 && WALL[k] < 0.10 && H[k] > -11.5 {
                    let ero = ((sp - 2.4) * 0.0016 * dt_in).min(0.0025);
                    H[k] = (H[k] - ero).max(-11.6);
                }
            }
        }
    }
}

// exp/sqrt sin std (aproximaciones suficientes para fricción y rapidez).
fn libm_exp(x: f32) -> f32 {
    // x está en [-0.05, 0]: serie de Taylor precisa.
    1.0 + x + x * x * 0.5 + x * x * x / 6.0
}
fn libm_sqrt(x: f32) -> f32 {
    if x <= 0.0 { return 0.0; }
    let mut y = x;
    // Newton desde una semilla burda; 6 iteraciones bastan para render/arrastre.
    y = 0.5 * (y + 1.0);
    for _ in 0..6 { y = 0.5 * (y + x / y); }
    y
}
