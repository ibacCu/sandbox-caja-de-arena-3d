// Sandbox Caja de Arena 3D — Agua volumétrica 3D v1.8
// Shallow-water real en rejilla MAC (velocidades en caras, momento, flujo
// upwind con limitador de volumen): el agua corre cuesta abajo según el
// terreno, llena huecos, se nivela en valles y tiene corriente/arrastre.
// El núcleo principal es Rust/WASM (rust-water.js, mismo algoritmo); este
// archivo es el respaldo JS idéntico + shaders del cuerpo de agua 3D +
// partículas de espuma advectadas por la corriente real.
// Reglas intactas: SOIL_WATER_CAP=5 (sim.js), cero burbujas, una sola luna.
(function (global) {
  const MAX_RIPPLES = 12;
  const ripples = [];

  const CONFIG = {
    gravity: 30.0,
    maxSpeed: 12.0,
    mapScale: 5.5,        // Rust v2: mapa 5.5x por lado
    chunkSize: 32,        // Rust v2: caja activa por chunks logicos
    cflFactor: 0.40,      // Rust v2
    maxSubsteps: 3,       // Rust v2 presupuesto S25
    budgetMs: 3.5,
    deepSoilCap: 8.0,
    waterfallDrop: 0.45,
    currentSpeed: 2.35,   // compatibilidad (arrastre usa velocidad real)
    dragStrength: 0.72,
    erosionRate: 0.0016,
    wallThreshold: 0.40
  };

  function addRipple(x, z, amp = 1.0) {
    if (ripples.length >= MAX_RIPPLES) ripples.shift();
    ripples.push({ x, z, t0: performance.now() * 0.001, amp: Math.min(1.6, Math.max(0.2, amp)) });
  }

  function getRippleUniformArray(nowSec) {
    const out = new Float32Array(MAX_RIPPLES * 4);
    for (let i = ripples.length - 1; i >= 0; i--) {
      if (nowSec - ripples[i].t0 > 2.4) ripples.splice(i, 1);
    }
    for (let i = 0; i < ripples.length && i < MAX_RIPPLES; i++) {
      const r = ripples[i];
      out[i * 4] = r.x; out[i * 4 + 1] = r.z;
      out[i * 4 + 2] = nowSec - r.t0; out[i * 4 + 3] = r.amp;
    }
    return out;
  }

  // ---- Estado MAC (mismo que el núcleo Rust) ----
  let GRID = 0, N = 0, DX = 1.1257;
  let U = null, V = null, QX = null, QZ = null, LIM = null;
  let velX = null, velZ = null, speedF = null;

  function ensureState() {
    const c = global.SANDBOX_CONST;
    if (!c) return false;
    if (GRID !== c.GRID) {
      GRID = c.GRID; N = c.N; DX = c.CELL;
      U = new Float32Array((GRID + 1) * GRID);
      V = new Float32Array(GRID * (GRID + 1));
      QX = new Float32Array((GRID + 1) * GRID);
      QZ = new Float32Array(GRID * (GRID + 1));
      LIM = new Float32Array(N);
      velX = new Float32Array(N);
      velZ = new Float32Array(N);
      speedF = new Float32Array(N);
    }
    return true;
  }

  function reset() {
    if (!ensureState()) return;
    U.fill(0); V.fill(0); QX.fill(0); QZ.fill(0);
    velX.fill(0); velZ.fill(0); speedF.fill(0);
    if (global.SandboxRustReset) { try { global.SandboxRustReset(); } catch (e) { /* sigue JS */ } }
  }

  function getVelocityFields() {
    if (!ensureState()) return null;
    return { velX, velZ, speed: speedF };
  }
  function setVelocityFields(vx, vz, sp) {
    if (!ensureState()) return;
    velX.set(vx); velZ.set(vz); speedF.set(sp);
  }

  function addRadialImpulse(sim, x, z, power, radiusWorld) {
    if (!ensureState()) return;
    const cx = sim.worldToGridX(x), cz = sim.worldToGridZ(z);
    const cell = 431.11 / (GRID - 1);
    const rC = Math.max(2, radiusWorld / cell);
    const x0 = Math.max(1, Math.floor(cx - rC)), x1 = Math.min(GRID - 2, Math.ceil(cx + rC));
    const z0 = Math.max(1, Math.floor(cz - rC)), z1 = Math.min(GRID - 2, Math.ceil(cz + rC));
    for (let gz = z0; gz <= z1; gz++) for (let gx = x0; gx <= x1; gx++) {
      const dx = gx - cx, dz = gz - cz, d = Math.hypot(dx, dz);
      if (d < 0.5 || d > rC) continue;
      const fall = Math.cos((d / rC) * Math.PI * 0.5);
      const sp = power * fall * fall;
      U[gz * (GRID + 1) + gx] += (dx / d) * sp;
      V[gz * GRID + gx] += (dz / d) * sp;
      const k = gz * GRID + gx;
      velX[k] += (dx / d) * sp; velZ[k] += (dz / d) * sp;
      speedF[k] = Math.hypot(velX[k], velZ[k]);
      if (sim.fields.foam) sim.fields.foam[k] = 1;
    }
  }
  function sampleCurrent(sim, x, z) {
    if (!ensureState() || sim.sampleWater(x, z) < 0.02) return { vx: 0, vz: 0, speed: 0 };
    let vx = sim.sampleField(velX, x, z);
    let vz = sim.sampleField(velZ, x, z);
    let sp = Math.hypot(vx, vz);
    if (sp > 4.5) { vx *= 4.5 / sp; vz *= 4.5 / sp; sp = 4.5; }
    return { vx, vz, speed: sp };
  }

  const clampSp = (u) => u > CONFIG.maxSpeed ? CONFIG.maxSpeed : u < -CONFIG.maxSpeed ? -CONFIG.maxSpeed : u;

  // Física JS idéntica a src/lib.rs (respaldo si WASM no carga).
  function stepPhysicsJS(sim, dtIn) {
    if (!ensureState()) return;
    const { h, water, ice, rockAmt, wallMask } = sim.fields;
    const walls = sim.state.walls;
    const wt = CONFIG.wallThreshold;
    // CFL Rust v2: dt <= 0.40*DX/sqrt(g*profundidad), max 3 subpasos.
    let maxD = 0.25;
    for (let i = 0; i < N; i++) if (water[i] > maxD) maxD = water[i];
    const cflDt = Math.max(0.006, Math.min(0.02, CONFIG.cflFactor * DX / Math.sqrt(CONFIG.gravity * maxD)));
    let sub = Math.ceil(dtIn / cflDt);
    sub = Math.max(1, Math.min(CONFIG.maxSubsteps, sub));
    const dt = dtIn / sub;

    let x0 = GRID, x1 = 0, z0 = GRID, z1 = 0;
    for (let gz = 0; gz < GRID; gz++) {
      const row = gz * GRID;
      for (let gx = 0; gx < GRID; gx++) {
        if (water[row + gx] > 0.0005) {
          if (gx < x0) x0 = gx;
          if (gx > x1) x1 = gx;
          if (gz < z0) z0 = gz;
          if (gz > z1) z1 = gz;
        }
      }
    }
    if (x0 === GRID) { velX.fill(0); velZ.fill(0); speedF.fill(0); return; }
    const pad = sub * 2 + 3;
    x0 = Math.max(0, x0 - pad); z0 = Math.max(0, z0 - pad);
    x1 = Math.min(GRID - 1, x1 + pad); z1 = Math.min(GRID - 1, z1 + pad);
    const fx0 = Math.max(1, x0), fx1 = Math.min(GRID - 1, x1 + 1);
    const fz0 = Math.max(1, z0), fz1 = Math.min(GRID - 1, z1 + 1);

    for (let s = 0; s < sub; s++) {
      for (let gz = z0; gz <= z1; gz++) {
        const row = gz * GRID, frow = gz * (GRID + 1);
        QX[frow + x0] = 0;
        for (let gx = fx0; gx <= fx1; gx++) {
          const fi = frow + gx, l = row + gx - 1, r = row + gx;
          if (wallMask[l] > wt || wallMask[r] > wt) { U[fi] = 0; QX[fi] = 0; continue; }
          const etaL = h[l] + water[l], etaR = h[r] + water[r];
          const dface = Math.max(etaL, etaR) - Math.max(h[l], h[r]);
          if (dface <= 0.001) { U[fi] = 0; QX[fi] = 0; continue; }
          const iceF = Math.max(0.08, 1.0 - 0.92 * Math.min(1, Math.max(ice[l], ice[r])));
          const fr = Math.exp(-(0.16 + 0.45 / (dface + 0.30) + 0.045 * Math.abs(U[fi])) * dt);
          const uf = clampSp((U[fi] - CONFIG.gravity * (etaR - etaL) / DX * dt) * fr * iceF);
          U[fi] = uf;
          let q = uf * (uf > 0 ? water[l] : water[r]);
          if (q > 0 && h[r] >= etaL) q = 0;
          if (q < 0 && h[l] >= etaR) q = 0;
          QX[fi] = q;
        }
        if (x0 === 0) {
          if (walls) { U[frow] = 0; QX[frow] = 0; }
          else {
            const l = row;
            U[frow] = (water[l] > 0.001 && wallMask[l] <= wt) ? clampSp(U[frow] - CONFIG.gravity * water[l] / DX * dt) : 0;
            QX[frow] = U[frow] < 0 ? U[frow] * water[l] : 0;
          }
        }
        if (x1 === GRID - 1) {
          if (walls) { U[frow + GRID] = 0; QX[frow + GRID] = 0; }
          else {
            const r = row + GRID - 1;
            U[frow + GRID] = (water[r] > 0.001 && wallMask[r] <= wt) ? clampSp(U[frow + GRID] + CONFIG.gravity * water[r] / DX * dt) : 0;
            QX[frow + GRID] = U[frow + GRID] > 0 ? U[frow + GRID] * water[r] : 0;
          }
        } else QX[frow + x1 + 1] = 0;
      }
      for (let gx = x0; gx <= x1; gx++) QZ[z0 * GRID + gx] = 0;
      for (let gz = fz0; gz <= fz1; gz++) {
        const row = gz * GRID;
        for (let gx = x0; gx <= x1; gx++) {
          const fi = row + gx, u = row - GRID + gx, dn = row + gx;
          if (wallMask[u] > wt || wallMask[dn] > wt) { V[fi] = 0; QZ[fi] = 0; continue; }
          const etaU = h[u] + water[u], etaD = h[dn] + water[dn];
          const dface = Math.max(etaU, etaD) - Math.max(h[u], h[dn]);
          if (dface <= 0.001) { V[fi] = 0; QZ[fi] = 0; continue; }
          const iceF = Math.max(0.08, 1.0 - 0.92 * Math.min(1, Math.max(ice[u], ice[dn])));
          const fr = Math.exp(-(0.16 + 0.45 / (dface + 0.30) + 0.045 * Math.abs(V[fi])) * dt);
          const uf = clampSp((V[fi] - CONFIG.gravity * (etaD - etaU) / DX * dt) * fr * iceF);
          V[fi] = uf;
          let q = uf * (uf > 0 ? water[u] : water[dn]);
          if (q > 0 && h[dn] >= etaU) q = 0;
          if (q < 0 && h[u] >= etaD) q = 0;
          QZ[fi] = q;
        }
      }
      if (z0 === 0) {
        for (let gx = x0; gx <= x1; gx++) {
          if (walls) { V[gx] = 0; QZ[gx] = 0; }
          else {
            V[gx] = (water[gx] > 0.001 && wallMask[gx] <= wt) ? clampSp(V[gx] - CONFIG.gravity * water[gx] / DX * dt) : 0;
            QZ[gx] = V[gx] < 0 ? V[gx] * water[gx] : 0;
          }
        }
      }
      if (z1 === GRID - 1) {
        for (let gx = x0; gx <= x1; gx++) {
          const b = (GRID - 1) * GRID + gx;
          if (walls) { V[GRID * GRID + gx] = 0; QZ[GRID * GRID + gx] = 0; }
          else {
            V[GRID * GRID + gx] = (water[b] > 0.001 && wallMask[b] <= wt) ? clampSp(V[GRID * GRID + gx] + CONFIG.gravity * water[b] / DX * dt) : 0;
            QZ[GRID * GRID + gx] = V[GRID * GRID + gx] > 0 ? V[GRID * GRID + gx] * water[b] : 0;
          }
        }
      } else {
        for (let gx = x0; gx <= x1; gx++) QZ[(z1 + 1) * GRID + gx] = 0;
      }

      for (let gz = z0; gz <= z1; gz++) {
        const row = gz * GRID, frow = gz * (GRID + 1);
        for (let gx = x0; gx <= x1; gx++) {
          const k = row + gx;
          let out = 0;
          if (QX[frow + gx + 1] > 0) out += QX[frow + gx + 1];
          if (QX[frow + gx] < 0) out -= QX[frow + gx];
          if (QZ[k + GRID] > 0) out += QZ[k + GRID];
          if (QZ[k] < 0) out -= QZ[k];
          const maxOut = water[k] * DX / dt;
          LIM[k] = out > maxOut ? maxOut / (out + 1e-9) : 1.0;
        }
      }
      for (let gz = z0; gz <= z1; gz++) {
        const row = gz * GRID, frow = gz * (GRID + 1);
        for (let gx = x0; gx <= x1; gx++) {
          const k = row + gx;
          if (wallMask[k] > wt) { water[k] = 0; continue; }
          const qr = QX[frow + gx + 1], ql = QX[frow + gx], qd = QZ[k + GRID], qu = QZ[k];
          const qrS = qr * (qr > 0 ? LIM[k] : gx < GRID - 1 ? LIM[k + 1] : 1);
          const qlS = ql * (ql < 0 ? LIM[k] : gx > 0 ? LIM[k - 1] : 1);
          const qdS = qd * (qd > 0 ? LIM[k] : gz < GRID - 1 ? LIM[k + GRID] : 1);
          const quS = qu * (qu < 0 ? LIM[k] : gz > 0 ? LIM[k - GRID] : 1);
          let d = water[k] - (qrS - qlS + qdS - quS) / DX * dt;
          if (d < 0.0003) d = 0;
          if (d > 40.0) d = 40.0;
          water[k] = d;
        }
      }
    }

    for (let gz = z0; gz <= z1; gz++) {
      const row = gz * GRID, frow = gz * (GRID + 1);
      for (let gx = x0; gx <= x1; gx++) {
        const k = row + gx;
        const vx = 0.5 * (U[frow + gx] + U[frow + gx + 1]);
        const vz = 0.5 * (V[k] + V[k + GRID]);
        velX[k] = vx; velZ[k] = vz;
        const sp = Math.hypot(vx, vz);
        speedF[k] = sp;
        // Espuma Rust v2: nace con corriente/cascada, decae suave.
        const foamF = sim.fields.foam;
        if (foamF) {
          let f = foamF[k] * Math.max(0, 1 - dtIn * 0.45);
          if (water[k] > 0.02 && sp > 0.85) f = Math.min(1, f + (sp - 0.85) * dtIn * 0.6);
          if (water[k] > 0.02 && gx > 0 && gx < GRID - 1 && gz > 0 && gz < GRID - 1) {
            const drop = h[k] - Math.min(h[k - 1], h[k + 1], h[k - GRID], h[k + GRID]);
            if (drop > CONFIG.waterfallDrop && sp > 0.35) f = Math.min(1, f + dtIn * 1.8);
          }
          foamF[k] = water[k] < 0.02 ? Math.max(0, f - dtIn * 0.8) : f;
        }
        if (sp > 2.4 && water[k] > 0.05 && rockAmt[k] < 0.45 && wallMask[k] < 0.10 && h[k] > -11.5) {
          h[k] = Math.max(-11.6, h[k] - Math.min(0.0025, (sp - 2.4) * CONFIG.erosionRate * dtIn));
        }
      }
    }
  }

  // Arrastre de canoas + partículas de espuma que viajan con la corriente real.
  function afterStep(sim, dt) {
    if (!ensureState()) return;
    const HALF = global.SANDBOX_CONST.HALF;
    const wt = CONFIG.wallThreshold;
    const drag = CONFIG.dragStrength * dt;
    for (const cn of sim.canoes) {
      const cur = sampleCurrent(sim, cn.x, cn.z);
      if (cur.speed > 0.05) {
        const nx = cn.x + cur.vx * drag, nz = cn.z + cur.vz * drag;
        if (Math.abs(nx) < HALF - 1.0 && Math.abs(nz) < HALF - 1.0 &&
            sim.sampleField(sim.fields.wallMask, nx, nz) <= wt && sim.sampleWater(nx, nz) > 0.08) {
          cn.x = nx; cn.z = nz;
        }
      }
    }
    // Espuma volumétrica: nace donde la corriente es fuerte y se mueve con ella.
    if (sim.particles.length < 820) {
      let spawned = 0;
      const maxSpawn = Math.max(1, Math.round(160 * dt));
      for (let i = 0; i < 42 && spawned < maxSpawn; i++) {
        const x = (Math.random() * 2 - 1) * (HALF - 1.5);
        const z = (Math.random() * 2 - 1) * (HALF - 1.5);
        const depth = sim.sampleWater(x, z);
        if (depth < 0.04) continue;
        const vx = sim.sampleField(velX, x, z);
        const vz = sim.sampleField(velZ, x, z);
        const sp = Math.hypot(vx, vz);
        if (sp < 1.15) continue;
        const spray = sp > 3.4 && depth < 0.55;
        sim.particles.push({
          type: "wake", x, z,
          y: sim.sampleHeight(x, z) + depth + 0.05,
          vx: vx * 0.92, vz: vz * 0.92,
          vy: spray ? 0.9 + Math.random() * 0.9 : 0,
          size: Math.min(0.44, 0.15 + sp * 0.055),
          life: 0.55 + Math.random() * 0.45, maxLife: 1.0,
          r: 0.88, g: 0.97, b: 1.0
        });
        spawned++;
      }
    }
  }

  function stepCurrentAndDrag(sim, dt) {
    stepPhysicsJS(sim, dt);
    afterStep(sim, dt);
  }

  // ---- Shaders del cuerpo de agua 3D (superficie + paredes laterales) ----
  const WATER_VS_V18 = `#version 300 es
  layout(location=0) in vec2 aUv;
  layout(location=1) in float aSkirt;
  uniform sampler2D uTexA;
  uniform sampler2D uTexB;
  uniform sampler2D uTexD;
  uniform mat4 uViewProj;
  uniform float uWorld;
  uniform float uSimTime;
  uniform vec4 uRipples[12];
  out vec2 vUv;
  out vec3 vWorldPos;
  out float vWater;
  out vec2 vFlow;
  out float vSpeed;

  void main() {
    vUv = aUv;
    float h = texture(uTexA, aUv).r * 44.0 - 12.0;
    float w = pow(texture(uTexB, aUv).r, 2.0) * 40.0;
    vWater = w;
    vec4 vel = texture(uTexD, aUv);
    vFlow = (vel.rg * 2.0 - 1.0) * 12.0;
    vSpeed = vel.b * 12.0;
    vec2 xz = (aUv - 0.5) * uWorld;
    // v2.0: superficie suavizada con vecinos (sin picos ni barras de celda)
    float e = 1.0 / 383.0;
    float etaC = h + w;
    // v2.4: promedio SOLO con vecinos mojados. Antes entraba la orilla seca
    // (eta = altura del banco) y levantaba un borde/franja rara en la orilla.
    float etaSum = etaC; float etaW = 1.0;
    float wL = pow(texture(uTexB, aUv - vec2(e, 0.0)).r, 2.0) * 40.0;
    float wR = pow(texture(uTexB, aUv + vec2(e, 0.0)).r, 2.0) * 40.0;
    float wD = pow(texture(uTexB, aUv - vec2(0.0, e)).r, 2.0) * 40.0;
    float wU = pow(texture(uTexB, aUv + vec2(0.0, e)).r, 2.0) * 40.0;
    if (wL > 0.02) { etaSum += texture(uTexA, aUv - vec2(e, 0.0)).r * 44.0 - 12.0 + wL; etaW += 1.0; }
    if (wR > 0.02) { etaSum += texture(uTexA, aUv + vec2(e, 0.0)).r * 44.0 - 12.0 + wR; etaW += 1.0; }
    if (wD > 0.02) { etaSum += texture(uTexA, aUv - vec2(0.0, e)).r * 44.0 - 12.0 + wD; etaW += 1.0; }
    if (wU > 0.02) { etaSum += texture(uTexA, aUv + vec2(0.0, e)).r * 44.0 - 12.0 + wU; etaW += 1.0; }
    float etaSmooth = mix(etaC, etaSum / etaW, 0.55 * min(1.0, w * 2.0));
    etaSmooth = min(etaSmooth, etaC + 0.04); // nunca por encima del nivel real
    float wave = 0.0;
    if (w > 0.08) {
      float mask = min(1.0, w * 2.2);
      vec2 fp = xz - vFlow * uSimTime * 0.55;
      float amp = 0.011 + min(0.022, vSpeed * 0.005);
      wave += (sin(fp.x * 0.42 + uSimTime * 1.15) * 0.6
             + sin(fp.y * 0.36 - uSimTime * 0.95 + fp.x * 0.18) * 0.4) * amp * mask;
      for (int i = 0; i < 12; i++) {
        float a = uRipples[i].w;
        if (a <= 0.01) continue;
        float age = uRipples[i].z;
        float d = length(xz - uRipples[i].xy);
        float front = age * 4.4;
        float ring = exp(-pow(d - front, 2.0) * 1.4) * exp(-age * 1.35);
        wave += sin((d - front) * 3.1) * ring * 0.024 * a * mask;
      }
    }
    vec3 wp = vec3(xz.x, max(etaSmooth + wave, h + 0.045), xz.y); // sobre el fondo cafe, sin z-fighting
    vWorldPos = wp;
    gl_Position = uViewProj * vec4(wp, 1.0);
  }`;

  const WATER_FS_V18 = `#version 300 es
  precision highp float;
  in vec2 vUv;
  in vec3 vWorldPos;
  in float vWater;
  in vec2 vFlow;
  in float vSpeed;
  out vec4 fragColor;

  uniform sampler2D uTexA;
  uniform sampler2D uTexB;
  uniform sampler2D uTexC;
  uniform sampler2D uTexD;
  uniform vec3 uSunDir;
  uniform vec3 uLightCol;
  uniform vec3 uCamPos;
  uniform float uSimTime;
  uniform float uNight;
  uniform vec4 uRipples[12];

  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
  float vnoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
               mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
  }

  void main() {
    if (vWater < 0.004) discard; // capa delgada visible
    float ice = texture(uTexC, vUv).r;
    // Normal real de la superficie libre (eta = terreno + profundidad):
    // en una pendiente/cascada la superficie se inclina de verdad.
    float e = 1.0 / 383.0;
    float etaL = texture(uTexA, vUv - vec2(e, 0.0)).r * 44.0 + texture(uTexB, vUv - vec2(e, 0.0)).r * 12.0;
    float etaR = texture(uTexA, vUv + vec2(e, 0.0)).r * 44.0 + texture(uTexB, vUv + vec2(e, 0.0)).r * 12.0;
    float etaD = texture(uTexA, vUv - vec2(0.0, e)).r * 44.0 + texture(uTexB, vUv - vec2(0.0, e)).r * 12.0;
    float etaU = texture(uTexA, vUv + vec2(0.0, e)).r * 44.0 + texture(uTexB, vUv + vec2(0.0, e)).r * 12.0;
    float cell = 431.11 / 383.0;
    vec2 p = vWorldPos.xz - vFlow * uSimTime * 0.80;
    float wx = cos(p.x * 0.55 + uSimTime * 1.2) * 0.020 + sin((p.x + p.y) * 0.34 - uSimTime * 0.9) * 0.014;
    float wz = sin(p.y * 0.50 - uSimTime * 1.05) * 0.020 + cos((p.x - p.y) * 0.38 + uSimTime * 0.85) * 0.014;
    for (int i = 0; i < 12; i++) {
      float a = uRipples[i].w;
      if (a <= 0.01) continue;
      float age = uRipples[i].z;
      vec2 dv = vWorldPos.xz - uRipples[i].xy;
      float d = length(dv) + 0.001;
      float front = age * 4.4;
      float ring = exp(-pow(d - front, 2.0) * 1.4) * exp(-age * 1.35);
      float g = cos((d - front) * 3.1) * ring * 0.065 * a;
      wx += (dv.x / d) * g; wz += (dv.y / d) * g;
    }
    vec3 N = normalize(vec3(
      clamp(((etaL - etaR) / (2.0 * cell)) * 0.26, -0.35, 0.35) + wx * (1.0 - ice * 0.82),
      1.0,
      clamp(((etaD - etaU) / (2.0 * cell)) * 0.26, -0.35, 0.35) + wz * (1.0 - ice * 0.82)));
    vec3 V = normalize(uCamPos - vWorldPos);
    vec3 L = normalize(uSunDir);
    vec3 H = normalize(V + L);

    // Volumen: absorción Beer-Lambert por profundidad real.
    float depthF = 1.0 - exp(-vWater * 1.15);
    vec3 shallowCol = mix(vec3(0.22, 0.68, 0.74), vec3(0.11, 0.38, 0.50), uNight);
    vec3 deepCol    = mix(vec3(0.08, 0.26, 0.40), vec3(0.02, 0.09, 0.21), uNight);
    vec3 col = mix(shallowCol, deepCol, depthF);

    float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.2);
    col = mix(col, mix(vec3(0.62, 0.78, 0.88), vec3(0.13, 0.22, 0.40), uNight), fresnel * 0.22);
    float spec = pow(max(dot(N, H), 0.0), 46.0);
    col += uLightCol * spec * (0.28 - ice * 0.10);

    // Espuma de corriente: vetas que viajan con el flujo real + orilla.
    float shore = smoothstep(0.10, 0.015, vWater);
    vec2 fp = vWorldPos.xz - vFlow * uSimTime * 0.92;
    float streak = vnoise(fp * 0.85) * 0.6 + vnoise(fp * 1.9 + 7.0) * 0.4;
    float flowFoam = clamp((vSpeed - 1.4) / 3.6, 0.0, 1.0) * smoothstep(0.55, 0.85, streak);
    float foamAdv = texture(uTexD, vUv).a; // espuma Rust v2 advectada
    flowFoam = clamp(flowFoam + foamAdv * 0.45, 0.0, 1.0);
    // Causticas ligeras del shader WGSL v2, traducidas a GLSL ES 3.00.
    float caust = smoothstep(0.55, 0.85, vnoise(p * 0.7 + vec2(uSimTime * 0.12, -uSimTime * 0.09)));
    col += vec3(0.14, 0.34, 0.38) * caust * (1.0 - depthF) * 0.06 * (1.0 - uNight * 0.6);
    float foamWave = 0.55 + 0.45 * vnoise(fp * 1.3 + uSimTime * 0.25);
    col = mix(col, vec3(0.90, 0.95, 0.97),
              clamp(shore * foamWave * 0.06 + flowFoam * 0.26, 0.0, 1.0) * (1.0 - uNight * 0.45));

    if (ice > 0.05) {
      vec3 iceCol = mix(vec3(0.76, 0.91, 0.98), vec3(0.45, 0.62, 0.78), uNight);
      col = mix(col, iceCol + vec3(0.06) * spec, smoothstep(0.05, 0.6, ice));
    }
    // v2.9 poquita agua sobre fondo cafe: superficie turquesa visible,
    // no se difumina a cero ni se confunde con la textura del crater.
    float alpha = clamp(0.62 + depthF * 0.30 + flowFoam * 0.08 + ice * 0.25, 0.0, 0.94);
    alpha *= smoothstep(0.003, 0.035, vWater);
    fragColor = vec4(col, alpha);
  }`;

  // Paredes laterales del cuerpo de agua (orillas y cascadas): entidad 3D,
  // no una lámina. aData = [profundidad, rapidez, 1=arriba/0=abajo].
  const WATER_SIDE_VS = `#version 300 es
  layout(location=0) in vec3 aPos;
  layout(location=1) in vec3 aData;
  uniform mat4 uViewProj;
  out vec3 vWorldPos;
  out vec3 vData;
  void main() {
    vWorldPos = aPos;
    vData = aData;
    gl_Position = uViewProj * vec4(aPos, 1.0);
  }`;

  const WATER_SIDE_FS = `#version 300 es
  precision highp float;
  in vec3 vWorldPos;
  in vec3 vData;
  out vec4 fragColor;
  uniform vec3 uCamPos;
  uniform float uSimTime;
  uniform float uNight;
  void main() {
    float depth = vData.x;
    float speed = vData.y;
    float top = vData.z;
    float depthF = 1.0 - exp(-depth * 1.05);
    vec3 shallowCol = mix(vec3(0.30, 0.56, 0.59), vec3(0.09, 0.29, 0.41), uNight);
    vec3 deepCol    = mix(vec3(0.06, 0.25, 0.40), vec3(0.02, 0.08, 0.20), uNight);
    // Gradiente vertical: fondo oscuro y denso, superficie luminosa.
    vec3 col = mix(deepCol, shallowCol, top * (1.0 - depthF * 0.55));
    float fall = clamp(speed / 5.0, 0.0, 1.0);
    float streak = 0.5 + 0.5 * sin((vWorldPos.x * 0.8 + vWorldPos.z * 0.7) - uSimTime * (1.1 + speed * 0.7) + vWorldPos.y * 1.4);
    col = mix(col, vec3(0.86, 0.92, 0.95), fall * streak * 0.07 * (1.0 - uNight * 0.4));
    col = mix(col, vec3(0.88, 0.93, 0.96), smoothstep(0.90, 1.0, top) * (0.02 + fall * 0.07));
    float alpha = clamp(0.42 + depthF * 0.32 + fall * 0.05, 0.0, 0.88) * sin(3.14159 * clamp(top, 0.02, 0.98)); // bordes difuminados
    fragColor = vec4(col, alpha);
  }`;

  const api = {
    WATER_VS_V18, WATER_FS_V18, WATER_SIDE_VS, WATER_SIDE_FS,
    WATER_VS_V12: WATER_VS_V18, WATER_FS_V12: WATER_FS_V18,
    addRipple, getRippleUniformArray, sampleCurrent,
    stepCurrentAndDrag, stepPhysicsJS, afterStep,
    reset, getVelocityFields, setVelocityFields, addRadialImpulse, CONFIG
  };
  global.SandboxWaterV12 = api;
  global.SandboxWaterV13 = api;
  global.SandboxWaterV14 = api;
  global.SandboxWaterV15 = api;
  global.SandboxWaterV17 = api;
  global.SandboxWaterV18 = api;
})(window);
