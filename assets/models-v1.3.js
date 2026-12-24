// Sandbox Caja de Arena 3D — Modelos 3D Orgánicos v1.3 (Reemplazo drop-in de models-v1.1.js)
// Misma API: window.SandboxModelsV11.drawCreatureV11(ctx, cr, spec)
// Correcciones: orientación exacta al vector de movimiento (+X = frente), pies/pezuñas apoyados en suelo,
// vaca y oveja rehechas con proporciones reales, y humano legible de noche (sin silueta negra ni neón).
(function (global) {
  const CONFIG = {
    globalScale: 1.0,
    humanNightFill: 0.22 // relleno nocturno suave para evitar siluetas negras sin brillar como neón
  };

  const SCALE_MULT = {
    horse: 1.12, cow: 1.08, human: 0.96, wolf: 0.82,
    sheep: 0.78, fox: 0.76, rabbit: 0.62, bird: 0.65, fish: 0.70, ant: 0.55
  };

  // Espacio local: +X = frente (dirección cr.yaw), +Y = arriba, +Z = derecha
  function part(drawPrim, prim, cx, cy, cz, crYaw, lx, ly, lz, sx, sy, sz, r, g, b, a = 1, er = 0, eg = 0, eb = 0) {
    const c = Math.cos(crYaw), s = Math.sin(crYaw);
    const wx = cx + lx * c - lz * s;
    const wz = cz + lx * s + lz * c;
    drawPrim(prim, wx, cy + ly, wz, sx, sy, sz, -crYaw, r, g, b, a, er, eg, eb);
  }

  function drawCreatureV11(ctx, cr, spec) {
    const { drawPrim, prims, nightF = 0, simTime = 0 } = ctx;
    const s = spec.scale * (SCALE_MULT[cr.kind] || 1.0) * CONFIG.globalScale;
    const cyaw = cr.yaw || 0;
    const isMoving = cr.state !== "shelter" && cr.state !== "graze";
    const ph = cr.anim || 0;
    const bob = isMoving ? Math.abs(Math.sin(ph)) * 0.04 * s : 0;
    const y = cr.y + bob;
    const bl = cr.blessTimer > 0 ? 0.32 : 0;

    // 1. HUMANO — legible de noche (piel/túnica claras + rim/relleno nocturno suave), pies en el suelo
    if (cr.kind === "human") {
      const tc = cr.villageColor || [0.42, 0.70, 0.95];
      const nf = nightF * CONFIG.humanNightFill;
      const tr = Math.min(1, tc[0] * 1.12), tg = Math.min(1, tc[1] * 1.12), tb = Math.min(1, tc[2] * 1.12);
      const sw = isMoving ? Math.sin(ph) * 0.14 * s : 0;
      const armSw = cr.state === "work" ? Math.sin(simTime * 9 + cr.id) * 0.22 * s : -sw;
      // Piernas apoyadas en y=0
      part(drawPrim, prims.cyl, cr.x, y, cr.z, cyaw,  sw, 0,  0.085 * s, 0.08 * s, 0.34 * s, 0.08 * s, 0.34, 0.28, 0.24, 1, nf * 0.4, nf * 0.4, nf * 0.45);
      part(drawPrim, prims.cyl, cr.x, y, cr.z, cyaw, -sw, 0, -0.085 * s, 0.08 * s, 0.34 * s, 0.08 * s, 0.34, 0.28, 0.24, 1, nf * 0.4, nf * 0.4, nf * 0.45);
      // Torso túnica + cinturón
      part(drawPrim, prims.cyl, cr.x, y, cr.z, cyaw, 0, 0.33 * s, 0, 0.19 * s, 0.40 * s, 0.16 * s, tr, tg, tb, 1, bl + tr * nf, bl * 0.8 + tg * nf, tb * nf);
      part(drawPrim, prims.cyl, cr.x, y, cr.z, cyaw, 0, 0.36 * s, 0, 0.20 * s, 0.07 * s, 0.17 * s, 0.42, 0.28, 0.16);
      // Brazos
      part(drawPrim, prims.cyl, cr.x, y, cr.z, cyaw,  armSw, 0.40 * s,  0.21 * s, 0.065 * s, 0.28 * s, 0.065 * s, 0.96, 0.80, 0.68, 1, nf * 0.8, nf * 0.65, nf * 0.55);
      part(drawPrim, prims.cyl, cr.x, y, cr.z, cyaw, -armSw, 0.40 * s, -0.21 * s, 0.065 * s, 0.28 * s, 0.065 * s, 0.96, 0.80, 0.68, 1, nf * 0.8, nf * 0.65, nf * 0.55);
      // Cabeza, pelo, ojos y nariz
      part(drawPrim, prims.sphere, cr.x, y, cr.z, cyaw, 0, 0.86 * s, 0, 0.19 * s, 0.20 * s, 0.19 * s, 0.97, 0.82, 0.70, 1, bl + nf * 0.9, bl * 0.8 + nf * 0.75, nf * 0.62);
      part(drawPrim, prims.sphere, cr.x, y, cr.z, cyaw, -0.02 * s, 0.94 * s, 0, 0.19 * s, 0.12 * s, 0.19 * s, 0.32, 0.22, 0.14);
      part(drawPrim, prims.sphere, cr.x, y, cr.z, cyaw, 0.17 * s, 0.88 * s,  0.065 * s, 0.028 * s, 0.028 * s, 0.028 * s, 0.08, 0.08, 0.10);
      part(drawPrim, prims.sphere, cr.x, y, cr.z, cyaw, 0.17 * s, 0.88 * s, -0.065 * s, 0.028 * s, 0.028 * s, 0.028 * s, 0.08, 0.08, 0.10);
      part(drawPrim, prims.sphere, cr.x, y, cr.z, cyaw, 0.19 * s, 0.84 * s, 0, 0.032 * s, 0.032 * s, 0.032 * s, 0.88, 0.68, 0.56);
      // v2.7 EQUIPO visible segun nivel de la tribu + mangas de ropita de color
      const gear = cr.gear || 0;
      part(drawPrim, prims.cyl, cr.x, y, cr.z, cyaw, armSw * 0.6, 0.52 * s,  0.21 * s, 0.075 * s, 0.14 * s, 0.075 * s, tr, tg, tb);
      part(drawPrim, prims.cyl, cr.x, y, cr.z, cyaw, -armSw * 0.6, 0.52 * s, -0.21 * s, 0.075 * s, 0.14 * s, 0.075 * s, tr, tg, tb);
      // Lanza en la mano: palo -> punta piedra -> punta metal
      const spearTilt = cr.state === "war" ? 0.30 * s : 0.06 * s;
      part(drawPrim, prims.cyl, cr.x, y, cr.z, cyaw, spearTilt, 0.30 * s, 0.27 * s, 0.028 * s, 0.85 * s, 0.028 * s, 0.48, 0.34, 0.20);
      if (gear >= 1) part(drawPrim, prims.cone, cr.x, y, cr.z, cyaw, spearTilt * 1.7, 1.12 * s, 0.27 * s, 0.055 * s, 0.20 * s, 0.055 * s,
        gear >= 3 ? 0.82 : 0.55, gear >= 3 ? 0.85 : 0.54, gear >= 3 ? 0.90 : 0.52);
      if (gear >= 2) { // escudo de madera (hierro en nivel 3) + casco
        part(drawPrim, prims.cyl, cr.x, y, cr.z, cyaw, 0.10 * s, 0.42 * s, -0.30 * s, 0.20 * s, 0.30 * s, 0.045 * s,
          gear >= 3 ? 0.72 : 0.58, gear >= 3 ? 0.75 : 0.42, gear >= 3 ? 0.80 : 0.26);
        part(drawPrim, prims.sphere, cr.x, y, cr.z, cyaw, 0, 0.97 * s, 0, 0.20 * s, 0.13 * s, 0.20 * s,
          gear >= 3 ? 0.78 : 0.60, gear >= 3 ? 0.81 : 0.46, gear >= 3 ? 0.86 : 0.30);
      }
      return;
    }

    // 2. CABALLO — 4 patas en trote diagonal, pezuñas en y=0, cuello, crin, hocico, orejas, cola
    if (cr.kind === "horse") {
      const f1 = isMoving ? Math.sin(ph) * 0.13 * s : 0, f2 = -f1;
      for (const [lx, lz, sw] of [[0.26, 0.14, f1], [0.26, -0.14, f2], [-0.26, 0.14, f2], [-0.26, -0.14, f1]]) {
        part(drawPrim, prims.cyl, cr.x, y, cr.z, cyaw, lx * s + sw, 0.05 * s, lz * s, 0.06 * s, 0.34 * s, 0.06 * s, 0.52, 0.32, 0.18);
        part(drawPrim, prims.cyl, cr.x, y, cr.z, cyaw, lx * s + sw, 0, lz * s, 0.065 * s, 0.06 * s, 0.065 * s, 0.16, 0.13, 0.11);
      }
      part(drawPrim, prims.sphere, cr.x, y, cr.z, cyaw, 0, 0.44 * s, 0, 0.50 * s, 0.25 * s, 0.22 * s, 0.58, 0.36, 0.20, 1, bl, bl * 0.8, 0);
      part(drawPrim, prims.cyl, cr.x, y, cr.z, cyaw, 0.34 * s, 0.48 * s, 0, 0.12 * s, 0.32 * s, 0.11 * s, 0.56, 0.34, 0.18);
      part(drawPrim, prims.sphere, cr.x, y, cr.z, cyaw, 0.27 * s, 0.68 * s, 0, 0.14 * s, 0.16 * s, 0.05 * s, 0.18, 0.11, 0.07);
      part(drawPrim, prims.sphere, cr.x, y, cr.z, cyaw, 0.44 * s, 0.78 * s, 0, 0.18 * s, 0.13 * s, 0.12 * s, 0.52, 0.32, 0.18);
      part(drawPrim, prims.sphere, cr.x, y, cr.z, cyaw, 0.58 * s, 0.75 * s, 0, 0.10 * s, 0.08 * s, 0.09 * s, 0.40, 0.25, 0.16);
      part(drawPrim, prims.cone, cr.x, y, cr.z, cyaw, 0.38 * s, 0.87 * s,  0.07 * s, 0.035 * s, 0.11 * s, 0.035 * s, 0.50, 0.30, 0.16);
      part(drawPrim, prims.cone, cr.x, y, cr.z, cyaw, 0.38 * s, 0.87 * s, -0.07 * s, 0.035 * s, 0.11 * s, 0.035 * s, 0.50, 0.30, 0.16);
      part(drawPrim, prims.sphere, cr.x, y, cr.z, cyaw, 0.50 * s, 0.81 * s,  0.10 * s, 0.026 * s, 0.026 * s, 0.026 * s, 0.08, 0.08, 0.10);
      part(drawPrim, prims.sphere, cr.x, y, cr.z, cyaw, 0.50 * s, 0.81 * s, -0.10 * s, 0.026 * s, 0.026 * s, 0.026 * s, 0.08, 0.08, 0.10);
      part(drawPrim, prims.sphere, cr.x, y, cr.z, cyaw, -0.52 * s, 0.42 * s, Math.sin(simTime * 5 + cr.id) * 0.07 * s, 0.20 * s, 0.09 * s, 0.07 * s, 0.18, 0.11, 0.07);
      return;
    }

    // 3. VACA (rehecha) — cuerpo horizontal proporcionado, 4 patas rectas con pezuñas, manchas, ubre, cuernos, hocico rosado
    if (cr.kind === "cow") {
      const f1 = isMoving ? Math.sin(ph) * 0.08 * s : 0, f2 = -f1;
      const grazeY = cr.state === "graze" ? -0.10 * s : 0;
      for (const [lx, lz, sw] of [[0.24, 0.15, f1], [0.24, -0.15, f2], [-0.24, 0.15, f2], [-0.24, -0.15, f1]]) {
        part(drawPrim, prims.cyl, cr.x, y, cr.z, cyaw, lx * s + sw, 0.05 * s, lz * s, 0.062 * s, 0.26 * s, 0.062 * s, 0.92, 0.91, 0.88);
        part(drawPrim, prims.cyl, cr.x, y, cr.z, cyaw, lx * s + sw, 0, lz * s, 0.068 * s, 0.05 * s, 0.068 * s, 0.18, 0.16, 0.15);
      }
      // Barril horizontal
      part(drawPrim, prims.sphere, cr.x, y, cr.z, cyaw, 0, 0.39 * s, 0, 0.46 * s, 0.26 * s, 0.25 * s, 0.95, 0.94, 0.91, 1, bl, bl * 0.8, 0);
      part(drawPrim, prims.sphere, cr.x, y, cr.z, cyaw,  0.08 * s, 0.44 * s,  0.08 * s, 0.18 * s, 0.18 * s, 0.21 * s, 0.18, 0.16, 0.17);
      part(drawPrim, prims.sphere, cr.x, y, cr.z, cyaw, -0.16 * s, 0.43 * s, -0.08 * s, 0.16 * s, 0.16 * s, 0.20 * s, 0.18, 0.16, 0.17);
      part(drawPrim, prims.sphere, cr.x, y, cr.z, cyaw, -0.16 * s, 0.19 * s, 0, 0.11 * s, 0.08 * s, 0.11 * s, 0.96, 0.76, 0.78);
      // Cabeza, hocico rosado, cuernos, orejas y ojos
      part(drawPrim, prims.sphere, cr.x, y, cr.z, cyaw, 0.42 * s, 0.46 * s + grazeY, 0, 0.18 * s, 0.15 * s, 0.16 * s, 0.93, 0.91, 0.88);
      part(drawPrim, prims.sphere, cr.x, y, cr.z, cyaw, 0.56 * s, 0.41 * s + grazeY, 0, 0.10 * s, 0.09 * s, 0.12 * s, 0.95, 0.72, 0.74);
      part(drawPrim, prims.cone, cr.x, y, cr.z, cyaw, 0.38 * s, 0.58 * s + grazeY,  0.12 * s, 0.035 * s, 0.12 * s, 0.035 * s, 0.86, 0.80, 0.68);
      part(drawPrim, prims.cone, cr.x, y, cr.z, cyaw, 0.38 * s, 0.58 * s + grazeY, -0.12 * s, 0.035 * s, 0.12 * s, 0.035 * s, 0.86, 0.80, 0.68);
      part(drawPrim, prims.sphere, cr.x, y, cr.z, cyaw, 0.48 * s, 0.50 * s + grazeY,  0.13 * s, 0.026 * s, 0.026 * s, 0.026 * s, 0.08, 0.08, 0.10);
      part(drawPrim, prims.sphere, cr.x, y, cr.z, cyaw, 0.48 * s, 0.50 * s + grazeY, -0.13 * s, 0.026 * s, 0.026 * s, 0.026 * s, 0.08, 0.08, 0.10);
      part(drawPrim, prims.cyl, cr.x, y, cr.z, cyaw, -0.46 * s, 0.28 * s, 0, 0.025 * s, 0.20 * s, 0.025 * s, 0.20, 0.18, 0.17);
      return;
    }

    // 4. OVEJA (rehecha) — vellón compacto proporcionado, cara y 4 patas visibles (sin bola amorfa)
    if (cr.kind === "sheep") {
      const f1 = isMoving ? Math.sin(ph) * 0.08 * s : 0, f2 = -f1;
      for (const [lx, lz, sw] of [[0.16, 0.12, f1], [0.16, -0.12, f2], [-0.16, 0.12, f2], [-0.16, -0.12, f1]]) {
        part(drawPrim, prims.cyl, cr.x, y, cr.z, cyaw, lx * s + sw, 0, lz * s, 0.05 * s, 0.22 * s, 0.05 * s, 0.20, 0.18, 0.18);
      }
      part(drawPrim, prims.sphere, cr.x, y, cr.z, cyaw, 0, 0.34 * s, 0, 0.34 * s, 0.24 * s, 0.26 * s, 0.96, 0.95, 0.90, 1, bl, bl * 0.8, 0);
      part(drawPrim, prims.sphere, cr.x, y, cr.z, cyaw,  0.10 * s, 0.36 * s,  0.10 * s, 0.18 * s, 0.16 * s, 0.16 * s, 0.94, 0.93, 0.88);
      part(drawPrim, prims.sphere, cr.x, y, cr.z, cyaw, -0.10 * s, 0.36 * s, -0.10 * s, 0.18 * s, 0.16 * s, 0.16 * s, 0.94, 0.93, 0.88);
      // Cara oscura bien definida, orejas y ojos
      part(drawPrim, prims.sphere, cr.x, y, cr.z, cyaw, 0.34 * s, 0.39 * s, 0, 0.15 * s, 0.13 * s, 0.13 * s, 0.20, 0.18, 0.18);
      part(drawPrim, prims.sphere, cr.x, y, cr.z, cyaw, 0.30 * s, 0.41 * s,  0.13 * s, 0.07 * s, 0.04 * s, 0.04 * s, 0.20, 0.18, 0.18);
      part(drawPrim, prims.sphere, cr.x, y, cr.z, cyaw, 0.30 * s, 0.41 * s, -0.13 * s, 0.07 * s, 0.04 * s, 0.04 * s, 0.20, 0.18, 0.18);
      part(drawPrim, prims.sphere, cr.x, y, cr.z, cyaw, 0.43 * s, 0.42 * s,  0.07 * s, 0.025 * s, 0.025 * s, 0.025 * s, 0.95, 0.95, 0.95);
      part(drawPrim, prims.sphere, cr.x, y, cr.z, cyaw, 0.43 * s, 0.42 * s, -0.07 * s, 0.025 * s, 0.025 * s, 0.025 * s, 0.95, 0.95, 0.95);
      return;
    }

    // 5. ZORRO y LOBO — alineados al frente, hocico afilado, orejas, 4 patas y cola frondosa
    if (cr.kind === "fox" || cr.kind === "wolf") {
      const isFox = cr.kind === "fox";
      const fc = isFox ? [0.90, 0.44, 0.14] : [0.56, 0.59, 0.64];
      const f1 = isMoving ? Math.sin(ph) * 0.11 * s : 0, f2 = -f1;
      for (const [lx, lz, sw] of [[0.22, 0.11, f1], [0.22, -0.11, f2], [-0.22, 0.11, f2], [-0.22, -0.11, f1]]) {
        part(drawPrim, prims.cyl, cr.x, y, cr.z, cyaw, lx * s + sw, 0, lz * s, 0.05 * s, 0.24 * s, 0.05 * s, isFox ? 0.18 : 0.40, isFox ? 0.14 : 0.42, isFox ? 0.12 : 0.46);
      }
      part(drawPrim, prims.sphere, cr.x, y, cr.z, cyaw, 0, 0.30 * s, 0, 0.42 * s, 0.20 * s, 0.19 * s, fc[0], fc[1], fc[2]);
      part(drawPrim, prims.sphere, cr.x, y, cr.z, cyaw, 0.35 * s, 0.39 * s, 0, 0.19 * s, 0.15 * s, 0.14 * s, fc[0], fc[1], fc[2]);
      part(drawPrim, prims.cone, cr.x, y, cr.z, cyaw, 0.49 * s, 0.36 * s, 0, 0.09 * s, 0.12 * s, 0.08 * s, fc[0], fc[1], fc[2]);
      part(drawPrim, prims.sphere, cr.x, y, cr.z, cyaw, 0.56 * s, 0.36 * s, 0, 0.03 * s, 0.03 * s, 0.03 * s, 0.08, 0.08, 0.08);
      part(drawPrim, prims.cone, cr.x, y, cr.z, cyaw, 0.31 * s, 0.52 * s,  0.09 * s, 0.045 * s, 0.13 * s, 0.045 * s, fc[0], fc[1], fc[2]);
      part(drawPrim, prims.cone, cr.x, y, cr.z, cyaw, 0.31 * s, 0.52 * s, -0.09 * s, 0.045 * s, 0.13 * s, 0.045 * s, fc[0], fc[1], fc[2]);
      part(drawPrim, prims.sphere, cr.x, y, cr.z, cyaw, 0.43 * s, 0.43 * s,  0.08 * s, 0.026 * s, 0.026 * s, 0.026 * s, 0.08, 0.08, 0.10);
      part(drawPrim, prims.sphere, cr.x, y, cr.z, cyaw, 0.43 * s, 0.43 * s, -0.08 * s, 0.026 * s, 0.026 * s, 0.026 * s, 0.08, 0.08, 0.10);
      const tw = Math.sin(simTime * 6 + cr.id) * 0.08 * s;
      part(drawPrim, prims.sphere, cr.x, y, cr.z, cyaw, -0.44 * s, 0.32 * s, tw, 0.24 * s, 0.11 * s, 0.11 * s, fc[0], fc[1], fc[2]);
      if (isFox) part(drawPrim, prims.sphere, cr.x, y, cr.z, cyaw, -0.62 * s, 0.33 * s, tw, 0.10 * s, 0.08 * s, 0.08 * s, 0.97, 0.95, 0.90);
      return;
    }

    // 6. CONEJO — orejas largas, ojos, nariz rosada, colita algodón, apoyado en suelo
    if (cr.kind === "rabbit") {
      part(drawPrim, prims.sphere, cr.x, y, cr.z, cyaw, 0, 0.22 * s, 0, 0.30 * s, 0.22 * s, 0.22 * s, 0.90, 0.86, 0.80);
      part(drawPrim, prims.sphere, cr.x, y, cr.z, cyaw, 0.21 * s, 0.33 * s, 0, 0.16 * s, 0.15 * s, 0.14 * s, 0.92, 0.88, 0.82);
      part(drawPrim, prims.cyl, cr.x, y, cr.z, cyaw, 0.16 * s, 0.45 * s,  0.06 * s, 0.045 * s, 0.24 * s, 0.035 * s, 0.93, 0.84, 0.82);
      part(drawPrim, prims.cyl, cr.x, y, cr.z, cyaw, 0.16 * s, 0.45 * s, -0.06 * s, 0.045 * s, 0.24 * s, 0.035 * s, 0.93, 0.84, 0.82);
      part(drawPrim, prims.sphere, cr.x, y, cr.z, cyaw, 0.36 * s, 0.31 * s, 0, 0.035 * s, 0.035 * s, 0.035 * s, 0.96, 0.62, 0.68);
      part(drawPrim, prims.sphere, cr.x, y, cr.z, cyaw, 0.30 * s, 0.36 * s,  0.08 * s, 0.025 * s, 0.025 * s, 0.025 * s, 0.08, 0.08, 0.10);
      part(drawPrim, prims.sphere, cr.x, y, cr.z, cyaw, 0.30 * s, 0.36 * s, -0.08 * s, 0.025 * s, 0.025 * s, 0.025 * s, 0.08, 0.08, 0.10);
      part(drawPrim, prims.sphere, cr.x, y, cr.z, cyaw, -0.28 * s, 0.18 * s, 0, 0.09 * s, 0.09 * s, 0.09 * s, 0.98, 0.98, 0.98);
      return;
    }

    // 7. PÁJARO — aleteo/planeo suave, pico dorado, cola
    if (cr.kind === "bird") {
      const flap = Math.sin(ph * 2.2) * 0.24 * s;
      part(drawPrim, prims.sphere, cr.x, y, cr.z, cyaw, 0, 0, 0, 0.34 * s, 0.18 * s, 0.20 * s, 0.26, 0.58, 0.90);
      part(drawPrim, prims.sphere, cr.x, y, cr.z, cyaw, 0.24 * s, 0.09 * s, 0, 0.15 * s, 0.14 * s, 0.14 * s, 0.30, 0.64, 0.94);
      part(drawPrim, prims.cone, cr.x, y, cr.z, cyaw, 0.37 * s, 0.07 * s, 0, 0.055 * s, 0.09 * s, 0.055 * s, 0.96, 0.72, 0.18);
      part(drawPrim, prims.sphere, cr.x, y, cr.z, cyaw, 0, flap,  0.34 * s, 0.20 * s, 0.05 * s, 0.36 * s, 0.34, 0.70, 0.98);
      part(drawPrim, prims.sphere, cr.x, y, cr.z, cyaw, 0, flap, -0.34 * s, 0.20 * s, 0.05 * s, 0.36 * s, 0.34, 0.70, 0.98);
      part(drawPrim, prims.sphere, cr.x, y, cr.z, cyaw, -0.32 * s, 0.03 * s, 0, 0.16 * s, 0.04 * s, 0.12 * s, 0.20, 0.44, 0.74);
      return;
    }

    // 8. PEZ — aleta dorsal, ojos, cola ondulante
    if (cr.kind === "fish") {
      const wag = Math.sin(ph * 2.5) * 0.12 * s;
      part(drawPrim, prims.sphere, cr.x, y, cr.z, cyaw, 0, 0, 0, 0.42 * s, 0.20 * s, 0.16 * s, 0.96, 0.50, 0.22);
      part(drawPrim, prims.cone, cr.x, y, cr.z, cyaw, 0, 0.16 * s, 0, 0.12 * s, 0.12 * s, 0.04 * s, 0.98, 0.64, 0.24);
      part(drawPrim, prims.sphere, cr.x, y, cr.z, cyaw, 0.25 * s, 0.04 * s,  0.11 * s, 0.035 * s, 0.035 * s, 0.035 * s, 0.08, 0.08, 0.10);
      part(drawPrim, prims.sphere, cr.x, y, cr.z, cyaw, 0.25 * s, 0.04 * s, -0.11 * s, 0.035 * s, 0.035 * s, 0.035 * s, 0.08, 0.08, 0.10);
      part(drawPrim, prims.cone, cr.x, y, cr.z, cyaw, -0.40 * s, 0, wag, 0.16 * s, 0.22 * s, 0.05 * s, 0.98, 0.66, 0.26);
      return;
    }

    // 9. HORMIGA — 3 segmentos, 6 patitas animadas, 2 antenas, grano si carga
    if (cr.kind === "ant") {
      part(drawPrim, prims.sphere, cr.x, y, cr.z, cyaw, -0.24 * s, 0.14 * s, 0, 0.20 * s, 0.16 * s, 0.16 * s, 0.22, 0.12, 0.08);
      part(drawPrim, prims.sphere, cr.x, y, cr.z, cyaw,  0.00 * s, 0.13 * s, 0, 0.15 * s, 0.12 * s, 0.12 * s, 0.26, 0.14, 0.09);
      part(drawPrim, prims.sphere, cr.x, y, cr.z, cyaw,  0.20 * s, 0.15 * s, 0, 0.14 * s, 0.13 * s, 0.13 * s, 0.20, 0.11, 0.07);
      const sw = isMoving ? Math.sin(ph * 2.0) * 0.07 * s : 0;
      for (const lx of [-0.08, 0.0, 0.08]) {
        part(drawPrim, prims.cyl, cr.x, y, cr.z, cyaw, lx * s + sw, 0,  0.16 * s, 0.028 * s, 0.12 * s, 0.028 * s, 0.18, 0.10, 0.06);
        part(drawPrim, prims.cyl, cr.x, y, cr.z, cyaw, lx * s - sw, 0, -0.16 * s, 0.028 * s, 0.12 * s, 0.028 * s, 0.18, 0.10, 0.06);
      }
      part(drawPrim, prims.cyl, cr.x, y, cr.z, cyaw, 0.31 * s, 0.20 * s,  0.06 * s, 0.02 * s, 0.12 * s, 0.02 * s, 0.18, 0.10, 0.06);
      part(drawPrim, prims.cyl, cr.x, y, cr.z, cyaw, 0.31 * s, 0.20 * s, -0.06 * s, 0.02 * s, 0.12 * s, 0.02 * s, 0.18, 0.10, 0.06);
      if (cr.carrying) part(drawPrim, prims.sphere, cr.x, y, cr.z, cyaw, 0.34 * s, 0.22 * s, 0, 0.14 * s, 0.12 * s, 0.12 * s, 0.96, 0.82, 0.28);
    }
  }

  global.SandboxModelsV11 = { drawCreatureV11, CONFIG };
})(window);
