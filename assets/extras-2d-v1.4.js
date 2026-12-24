// Sandbox Caja de Arena 3D — Faltantes del Sandbox 2D v1.4 (Autónomo para Muse)
// Incluye SOLO elementos simples, útiles y naturales del 2D compatibles con 3D (sin materiales raros ni duplicados):
// 1) Semilla de Árbol/Planta (seedPlant), 2) Géiser termal (geyser). v2.8: Rayo eliminado de raíz.
(function (global) {
  const geysers = []; // { x, z, timer }

  // 1. Semilla inteligente: elige roble, pino, palma, cactus o flor según altura y humedad local
  function applySeedPlant(sim, x, z) {
    const h = sim.sampleHeight(x, z);
    const w = sim.sampleWater(x, z);
    if (w > 0.12 || sim.sampleLava(x, z) > 0.02) return false;
    const soil = sim.sampleField(sim.fields.soilAmt, x, z);
    let type = "flower";
    if (h > 4.2) type = "pine";
    else if (soil < 0.35 && h < 2.6) type = "palm";
    else if (soil < 0.38) type = "cactus";
    else if (Math.random() < 0.65) type = "oak";
    return !!sim.spawnPlant(type, x, z, 0.35);
  }

  // Géiser termal: brota agua y vapor periódicamente sobre el terreno
  function placeGeyser(sim, x, z) {
    if (geysers.length >= 12) geysers.shift();
    geysers.push({ x, z, timer: 0.2 });
    return true;
  }

  function stepExtras2D(sim, dt) {
    for (let i = geysers.length - 1; i >= 0; i--) {
      const g = geysers[i];
      g.timer -= dt;
      if (g.timer <= 0) {
        g.timer = 2.6 + Math.random() * 1.6;
        const gx = Math.round(sim.worldToGridX(g.x)), gz = Math.round(sim.worldToGridZ(g.z));
        if (sim.inGrid(gx, gz)) {
          const k = sim.idx(gx, gz);
          sim.fields.water[k] = Math.min(40.0, sim.fields.water[k] + 0.32);
          if (global.SandboxWaterV12) global.SandboxWaterV12.addRipple(g.x, g.z, 0.8);
          const gh = sim.sampleHeight(g.x, g.z);
          for (let p = 0; p < 4; p++) {
            sim.particles.push({
              type: "vapor", x: g.x, y: gh + 0.3, z: g.z,
              vx: (Math.random() - 0.5) * 0.5, vy: 2.2 + Math.random() * 1.1, vz: (Math.random() - 0.5) * 0.5,
              size: 0.45, life: 1.1, maxLife: 1.1, r: 0.90, g: 0.95, b: 1.0
            });
          }
        }
      }
    }
  }

  global.SandboxExtras2D = { geysers, applySeedPlant, placeGeyser, stepExtras2D };
})(window);
