// Sandbox Caja de Arena 3D — Módulo de Bomba v1.4 (Autónomo para Muse)
// Colocación con mecha o detonación instantánea, onda expansiva, cráter limitado, escombros con gravedad,
// empuje radial con caída por distancia sobre entidades y desplazamiento de agua respetando muros.
(function (global) {
  const bombs = []; // { x, z, fuse }

  const CONFIG = {
    defaultFuse: 1.4,     // segundos antes de detonar
    radius: 6.2,          // radio de cráter/explosión en unidades del mundo
    craterDepth: 4.6,    // profundidad máxima de cráter
    entityPush: 4.8,      // empuje radial sobre criaturas/canoas
    maxDamage: 65,        // daño máximo en el epicentro
    waterPush: 0.45       // fracción de agua desplazada hacia el anillo exterior
  };

  function placeBomb(sim, x, z, opts = {}) {
    if (bombs.length >= 20) bombs.shift();
    bombs.push({
      x, z,
      fuse: opts.fuse !== undefined ? opts.fuse : CONFIG.defaultFuse,
      opts
    });
    if (global.SandboxAudio?.fx) global.SandboxAudio.fx("build");
  }

  function detonateBomb(sim, x, z, opts = {}) {
    const { GRID, HALF } = global.SANDBOX_CONST;
    const { h, water, grass, snow, scorch, fire, wallMask } = sim.fields;
    const rad = opts.radius || CONFIG.radius;
    const depth = opts.craterDepth || CONFIG.craterDepth;
    const dmgMax = opts.maxDamage !== undefined ? opts.maxDamage : CONFIG.maxDamage;
    const pushMax = opts.entityPush !== undefined ? opts.entityPush : CONFIG.entityPush;

    const cx = sim.worldToGridX(x), cz = sim.worldToGridZ(z);
    const cellSpan = Math.ceil(rad / global.SANDBOX_CONST.CELL);

    // 1. Cráter limitado en terreno + desplazamiento de agua respetando muros (sin teletransportar ni atravesar wallMask)
    for (let dz = -cellSpan; dz <= cellSpan; dz++) {
      for (let dx = -cellSpan; dx <= cellSpan; dx++) {
        const gx = Math.round(cx + dx), gz = Math.round(cz + dz);
        if (!sim.inGrid(gx, gz)) continue;
        const wx = sim.gridToWorldX(gx), wz = sim.gridToWorldZ(gz);
        const dist = Math.hypot(wx - x, wz - z);
        if (dist >= rad) continue;
        const t = 1.0 - dist / rad;
        const k = sim.idx(gx, gz);
        if (wallMask[k] > 0.40) continue; // respeta muros duros

        if (dist < rad * 0.68) {
          const f = Math.cos((dist / (rad * 0.68)) * Math.PI * 0.5);
          h[k] = Math.max(-12.0, h[k] - f * depth);
          scorch[k] = Math.min(1.0, scorch[k] + f * 0.95);
          grass[k] *= (1 - f);
          snow[k] *= (1 - f);
          if (water[k] < 0.05 && f > 0.45) fire[k] = Math.max(fire[k], 0.65);

          // Empujar agua hacia el borde exterior si el destino no es muro
          if (water[k] > 0.04) {
            const pushW = water[k] * CONFIG.waterPush * f;
            const ang = Math.atan2(wz - z, wx - x);
            const tx = Math.round(gx + Math.cos(ang) * 3), tz = Math.round(gz + Math.sin(ang) * 3);
            if (sim.inGrid(tx, tz)) {
              const tk = sim.idx(tx, tz);
              if (wallMask[tk] <= 0.40) { water[k] -= pushW; water[tk] += pushW; }
            }
          }
        } else {
          // Labio sutil del cráter
          h[k] = Math.min(32.0, h[k] + t * 0.25);
        }
      }
    }

    // 2. Empuje radial con caída por distancia sobre criaturas y canoas
    const pushR = rad * 1.45;
    for (const cr of sim.creatures) {
      const d = Math.hypot(cr.x - x, cr.z - z);
      if (d < pushR && d > 0.01) {
        const fall = 1.0 - d / pushR;
        const nx = Math.max(-HALF + 0.8, Math.min(HALF - 0.8, cr.x + ((cr.x - x) / d) * pushMax * fall));
        const nz = Math.max(-HALF + 0.8, Math.min(HALF - 0.8, cr.z + ((cr.z - z) / d) * pushMax * fall));
        if (sim.sampleField(wallMask, nx, nz) <= 0.40) { cr.x = nx; cr.z = nz; }
        cr.hp -= dmgMax * fall;
      }
    }
    for (const cn of sim.canoes) {
      const d = Math.hypot(cn.x - x, cn.z - z);
      if (d < pushR && d > 0.01) {
        const fall = 1.0 - d / pushR;
        const nx = Math.max(-HALF + 1.0, Math.min(HALF - 1.0, cn.x + ((cn.x - x) / d) * pushMax * 0.7 * fall));
        const nz = Math.max(-HALF + 1.0, Math.min(HALF - 1.0, cn.z + ((cn.z - z) / d) * pushMax * 0.7 * fall));
        if (sim.sampleField(wallMask, nx, nz) <= 0.40 && sim.sampleWater(nx, nz) > 0.06) { cn.x = nx; cn.z = nz; }
      }
    }

    // 3. Onda expansiva en agua + escombros/chispas con gravedad + temblor
    if (global.SandboxWaterV12) global.SandboxWaterV12.addRipple(x, z, 1.6);
    const gh = sim.sampleHeight(x, z);
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2;
      const spd = 2.0 + Math.random() * 2.5;
      sim.particles.push({
        type: i % 3 === 0 ? "vapor" : "flame",
        x, y: gh + 0.4, z,
        vx: Math.cos(a) * spd, vy: 2.4 + Math.random() * 2.2, vz: Math.sin(a) * spd,
        size: i % 3 === 0 ? 0.65 : 0.42, life: 0.75, maxLife: 0.75,
        r: i % 3 === 0 ? 0.75 : 1.0, g: i % 3 === 0 ? 0.76 : 0.55, b: i % 3 === 0 ? 0.78 : 0.14
      });
    }
    sim.state.quakeTimer = Math.max(sim.state.quakeTimer, 0.75);
    sim.state.quakeIntensity = Math.max(sim.state.quakeIntensity, 0.35);
    if (global.SandboxAudio?.fx) global.SandboxAudio.fx("explosion");
  }

  function stepBombs(sim, dt) {
    for (let i = bombs.length - 1; i >= 0; i--) {
      bombs[i].fuse -= dt;
      if (bombs[i].fuse <= 0) {
        const b = bombs.splice(i, 1)[0];
        detonateBomb(sim, b.x, b.z, b.opts);
      }
    }
  }

  global.SandboxBombV14 = { bombs, placeBomb, detonateBomb, stepBombs, CONFIG };
})(window);
