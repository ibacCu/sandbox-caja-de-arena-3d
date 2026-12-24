// Sandbox Caja de Arena 3D — Generador de Terreno Mapamundi v1.0 (Autónomo, determinista por seed)
// Compatible con mapa 5.5x, chunks 32x32, 60 FPS en S25, agua/bombas/extras v1.4 y Rust v2.
// v2.4 (integracion Muse): el modulo crudo de Antigravity daba ~20% glaciar,
// 10-17% playa y cero desierto calido en 384x384 (medido en Node, 5 semillas);
// se ajustaron latitud polar, cinturon seco subtropical y umbrales de bioma
// para que los 20 biomas existan sin bandas. La API no cambia.
(function (global) {
  const CONFIG = {
    seed: 20261224,
    mapScale: 5.5,       // Multiplicador de tamaño (compatible con Rust v2)
    chunkSize: 32,       // Tamaño de chunk/tile
    seaLevel: 1.95,      // Nivel del mar
    maxHeight: 9.0,      // Altura máxima de cordilleras
    erosionPasses: 2,    // Erosión térmica/hidráulica ligera precalculada por chunk
    polarLat: 0.90,      // v2.4: casquetes ~10% del mapa, no 20%      // Latitud de casquetes polares (0..1)
    volcanicChance: 0.08 // Probabilidad de arcos volcánicos en bordes de placa
  };

  const BIOMES = {
    ocean_deep:       { name: "Océano Profundo",   color: [14, 52, 108],   veg: 0.00, fauna: 0.25 },
    ocean_shallow:    { name: "Océano Somero",     color: [32, 118, 168],  veg: 0.02, fauna: 0.45 },
    reef:             { name: "Arrecife",          color: [44, 188, 186],  veg: 0.15, fauna: 0.75 },
    beach:            { name: "Playa",             color: [232, 210, 154], veg: 0.08, fauna: 0.20 },
    desert_hot:       { name: "Desierto Cálido",   color: [224, 182, 112], veg: 0.06, fauna: 0.15 },
    desert_cold:      { name: "Desierto Frío",     color: [186, 170, 142], veg: 0.05, fauna: 0.12 },
    savanna:          { name: "Sabana",            color: [176, 184, 78],  veg: 0.35, fauna: 0.75 },
    grassland:        { name: "Pradera",           color: [112, 182, 74],  veg: 0.55, fauna: 0.80 },
    steppe:           { name: "Estepa",            color: [158, 166, 98],  veg: 0.28, fauna: 0.45 },
    temperate_forest: { name: "Bosque Templado",   color: [56, 134, 60],   veg: 0.85, fauna: 0.75 },
    taiga:            { name: "Taiga",             color: [42, 96, 62],    veg: 0.75, fauna: 0.50 },
    tundra:           { name: "Tundra",            color: [142, 156, 132], veg: 0.15, fauna: 0.25 },
    rainforest:       { name: "Selva Tropical",    color: [26, 114, 44],   veg: 0.98, fauna: 0.95 },
    cloud_forest:     { name: "Bosque Nuboso",     color: [46, 138, 86],   veg: 0.90, fauna: 0.70 },
    mangrove:         { name: "Manglar",           color: [52, 120, 76],   veg: 0.80, fauna: 0.65 },
    wetland:          { name: "Humedal / Pantano", color: [72, 116, 68],   veg: 0.70, fauna: 0.60 },
    mediterranean:    { name: "Mediterráneo",      color: [134, 162, 76],  veg: 0.55, fauna: 0.55 },
    alpine:           { name: "Alpino",            color: [130, 126, 122], veg: 0.10, fauna: 0.18 },
    glacier:          { name: "Glaciar",           color: [232, 242, 252], veg: 0.00, fauna: 0.08 },
    volcanic:         { name: "Volcánico",         color: [74, 58, 54],    veg: 0.02, fauna: 0.05 }
  };

  function mulberry32(a) {
    return function () {
      let t = (a += 0x6D2B79F5);
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hash2(ix, iz, seed) {
    let n = Math.sin(ix * 127.1 + iz * 311.7 + seed * 0.013) * 43758.5453123;
    return n - Math.floor(n);
  }

  function noise2(x, z, seed) {
    const ix = Math.floor(x), iz = Math.floor(z);
    const fx = x - ix, fz = z - iz;
    const ux = fx * fx * (3 - 2 * fx), uz = fz * fz * (3 - 2 * fz);
    const a = hash2(ix, iz, seed), b = hash2(ix + 1, iz, seed);
    const c = hash2(ix, iz + 1, seed), d = hash2(ix + 1, iz + 1, seed);
    return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
  }

  function fbm(x, z, seed, oct = 5) {
    let v = 0, amp = 0.5, freq = 1.0;
    for (let i = 0; i < oct; i++) {
      v += amp * noise2(x * freq, z * freq, seed + i * 37);
      freq *= 2.03; amp *= 0.5;
    }
    return v;
  }

  function ridged(x, z, seed, oct = 4) {
    let v = 0, amp = 0.5, freq = 1.0;
    for (let i = 0; i < oct; i++) {
      const n = 1.0 - Math.abs(noise2(x * freq, z * freq, seed + i * 53) * 2.0 - 1.0);
      v += amp * n * n;
      freq *= 2.05; amp *= 0.5;
    }
    return v;
  }

  let activeState = { seed: CONFIG.seed, w: 256, h: 128, opts: { ...CONFIG } };

  function biomeAt(h, m, t, seaLevel = CONFIG.seaLevel, isVolc = false, isWet = false) {
    if (isVolc && h > seaLevel + 0.6) return "volcanic";
    if (h < seaLevel - 0.85) return "ocean_deep";
    if (h < seaLevel - 0.18) return (t > 18 && m > 0.45) ? "reef" : "ocean_shallow";
    if (h < seaLevel + 0.07) return (t > 20 && m > 0.72) ? "mangrove" : "beach"; // v2.4 playa estrecha
    if (t < -9 || h > 7.4) return "glacier";
    if (h > 5.6) return "alpine";
    if (t < 1) return m > 0.35 ? "tundra" : "desert_cold";
    if (t < 8) return m > 0.42 ? "taiga" : "steppe";
    if (isWet && m > 0.68 && h < seaLevel + 0.65) return "wetland";
    if (t > 20) {
      if (m < 0.24) return "desert_hot";
      if (m < 0.45) return "savanna";
      if (h > 3.2 && m > 0.65) return "cloud_forest";
      return m > 0.62 ? "rainforest" : "savanna";
    }
    // Templado
    if (m < 0.26) return "steppe";
    if (m < 0.44) return t > 14 ? "mediterranean" : "grassland";
    return "temperate_forest";
  }

  function colorForBiome(biome) {
    return (BIOMES[biome] || BIOMES.grassland).color;
  }

  function sampleCell(x, z) {
    const s = activeState.seed;
    const opts = activeState.opts;
    const nx = x * 0.014, nz = z * 0.014;

    // Domain warping para continentes y costas orgánicas
    const wx = nx + (fbm(nx * 1.4, nz * 1.4, s + 11, 3) - 0.5) * 0.95;
    const wz = nz + (fbm(nx * 1.4 + 5.2, nz * 1.4 + 1.3, s + 29, 3) - 0.5) * 0.95;

    const cont = fbm(wx * 0.85, wz * 0.85, s, 5);
    const ridge = ridged(wx * 1.6, wz * 1.6, s + 101, 4);
    const plateau = Math.min(1.0, Math.max(0.0, (cont - 0.46) * 2.4));

    let height = cont * 4.6 + ridge * plateau * 5.2; // v2.4 relieve con mas rango
    // Ríos naturales tallados por valles de ruido
    const riverVal = Math.abs(fbm(wx * 2.1, wz * 2.1, s + 307, 3) - 0.5);
    const isRiver = height > opts.seaLevel && height < 4.6 && riverVal < 0.024;
    if (isRiver) height = Math.max(opts.seaLevel - 0.12, height - 0.55);

    // Latitud normalizada [-1 .. 1] -> temperatura + gradiente altitudinal
    const lat = Math.abs((z / Math.max(1, activeState.h * 0.5)) - 1.0);
    let temp = 29.0 - lat * 36.0 - Math.max(0, height - opts.seaLevel) * 4.6;
    if (lat > opts.polarLat) { height = Math.max(height, opts.seaLevel + 0.35); temp = Math.min(temp, -10); }

    // Humedad por latitud, cercanía al mar y sombra orográfica
    const seaProx = Math.max(0, 1.0 - Math.max(0, height - opts.seaLevel) * 0.32);
    const rainShadow = Math.max(0, ridge - 0.55) * 0.45;
    const dryBelt = Math.exp(-Math.pow((lat - 0.35) / 0.14, 2)) * 0.48; // cinturon subtropical seco
    const moisture = Math.min(1, Math.max(0, fbm(wx * 1.3 + 9.1, wz * 1.3, s + 211, 4) * 0.60 + seaProx * 0.28 - rainShadow - dryBelt + (lat < 0.18 ? 0.14 : 0)));

    const isVolc = ridge > 0.78 && cont > 0.58 && hash2(Math.floor(x / 16), Math.floor(z / 16), s) < opts.volcanicChance;
    const isWet = riverVal < 0.06;
    const biome = biomeAt(height, moisture, temp, opts.seaLevel, isVolc, isWet);
    const waterLevel = height < opts.seaLevel ? opts.seaLevel - height : 0;

    return {
      height, waterLevel, moisture, temp, biome,
      ecoregion: BIOMES[biome].name,
      color: colorForBiome(biome),
      vegDensity: BIOMES[biome].veg,
      faunaDensity: BIOMES[biome].fauna,
      isRiver
    };
  }

  function generateChunk(cx, cz) {
    const cs = activeState.opts.chunkSize;
    const cells = new Array(cs * cs);
    const x0 = cx * cs, z0 = cz * cs;
    for (let dz = 0; dz < cs; dz++) {
      for (let dx = 0; dx < cs; dx++) {
        cells[dz * cs + dx] = sampleCell(x0 + dx, z0 + dz);
      }
    }
    // Erosión térmica ligera precalculada por chunk (suaviza pendientes extremas)
    for (let pass = 0; pass < activeState.opts.erosionPasses; pass++) {
      for (let dz = 1; dz < cs - 1; dz++) {
        for (let dx = 1; dx < cs - 1; dx++) {
          const i = dz * cs + dx;
          const avg = 0.25 * (cells[i - 1].height + cells[i + 1].height + cells[i - cs].height + cells[i + cs].height);
          const diff = cells[i].height - avg;
          if (Math.abs(diff) > 0.45) cells[i].height -= diff * 0.25;
        }
      }
    }
    return { cx, cz, size: cs, cells };
  }

  function generateWorld(seed = CONFIG.seed, opts = {}) {
    activeState.seed = seed;
    activeState.opts = { ...CONFIG, ...opts };
    activeState.w = opts.width || 256;
    activeState.h = opts.height || 128;
    const grid = new Array(activeState.w * activeState.h);
    for (let z = 0; z < activeState.h; z++) {
      for (let x = 0; x < activeState.w; x++) {
        grid[z * activeState.w + x] = sampleCell(x, z);
      }
    }
    return { seed, width: activeState.w, height: activeState.h, grid };
  }

  // Rellena campos existentes de sim.js sin romper walls/wallMask ni SOIL_WATER_CAP=5.
  // v2.4: el modulo genera alturas 0..~7 con mar en 1.95, pero el juego usa
  // mar en 1.92 y relieve hasta ~20; se remapea (tierra x2.6, fondo x3.4) y se
  // llenan tambien soilWater/deepWater/grassTimer/temp, que la version cruda
  // dejaba en cero (pasto sin temporizador, suelo seco, temperatura plana).
  function applyToSim(sim, seed = CONFIG.seed) {
    const { GRID } = global.SANDBOX_CONST;
    const world = generateWorld(seed, { width: GRID, height: GRID });
    const f = sim.fields;
    const dry = { beach:1, desert_hot:1, desert_cold:1, steppe:1, savanna:1, alpine:1, volcanic:1, glacier:1, tundra:1 };
    for (let i = 0; i < GRID * GRID; i++) {
      const c = world.grid[i];
      const rel = c.height - CONFIG.seaLevel;
      f.h[i] = 1.92 + rel * (rel >= 0 ? 2.6 : 3.4);
      f.water[i] = f.h[i] < 1.92 ? Math.min(12, 1.92 - f.h[i]) : 0;
      f.soilAmt[i] = dry[c.biome] ? 0.12 : 0.85;
      f.rockAmt[i] = (c.biome === "alpine" || c.biome === "volcanic") ? 0.85 : (rel > 2.6 ? 0.35 : 0.04);
      f.snow[i] = (f.h[i] > 12.8 && c.temp < -2) ? Math.min(1.2, (f.h[i] - 12.8) * 0.28) : 0; // v2.4 nieve solo puntitas altas y frias, abajo sin nieve
      f.grass[i] = f.water[i] > 0.05 ? 0 : Math.min(1, c.vegDensity);
      if (f.grassTimer) f.grassTimer[i] = f.grass[i] > 0.08 ? 10.0 : 0;
      if (f.soilWater) f.soilWater[i] = f.water[i] > 0.05 ? 5.0 : Math.min(5, 0.5 + c.moisture * 4.2);
      if (f.deepWater) f.deepWater[i] = f.water[i] > 0.05 ? 6.0 : Math.min(6, c.moisture * 5.0);
      if (f.temp) f.temp[i] = c.temp;
    }
    return world;
  }

  global.SandboxTerrainWorldV1 = {
    CONFIG, BIOMES,
    generateWorld, sampleCell, generateChunk, biomeAt, colorForBiome, applyToSim
  };
})(window);
