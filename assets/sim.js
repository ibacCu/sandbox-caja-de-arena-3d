// Sandbox Caja de Arena 3D — Core Physics, Ecology, Weather & Civilization Engine
// Inspired by Kinect AR Sandboxes & living-world god sandboxes (100% original code).
(function (global) {
  const GRID = 384;
  const N = GRID * GRID;
  // v1.8: mapa 5.5 veces mas grande POR LADO que v1.7 (78.38 -> 431.11,
  // area x30.25). La rejilla sube 320 -> 384 (celda 1.126 u): mantener la
  // celda de v1.7 pediria 1760x1760 y no seria jugable; el detalle por celda
  // es mas grueso a cambio de un mundo enorme con el mismo orden de costo.
  const WORLD = 32.0 * Math.sqrt(6.0) * 5.5; // 431.11, spans [-215.55, +215.55]
  const HALF = WORLD * 0.5;
  const CELL = WORLD / (GRID - 1);
  const H_MIN = -12.0; // v1.8: suelo mucho mas profundo (v1.7: -4)
  const H_MAX = 32.0;  // v1.8: mas altitud (v1.7: 20)
  const WATER_MAX = 40.0; // v3.0 agua sobre agua sin tope bajo

  // Exact verified v5.4 constants
  const SOIL_WATER_CAP = 5.0;      // Tierra absorbe exactamente hasta 5 unidades de agua
  const GRASS_GROW_SECONDS = 10.0; // Pasto tarda exactamente 10 segundos en brotar
  const MOON_COUNT = 1;            // Estrictamente UNA sola luna (nunca dos)
  const WATER_BUBBLES = false;     // Cero burbujas en el agua

  // Clean natural palette — strictly NO Oro, Humo, Soda, Jabón, Alcohol, Miel, Cera
  const FORBIDDEN_MATERIALS = ["oro", "humo", "soda", "jabon", "jabón", "alcohol", "miel", "cera"];

  const SPECIES_INFO = {
    human:  { name: "Humano",  scale: 0.62, speed: 1.55, swim: true,  fly: false, aquatic: false, hp: 120 },
    horse:  { name: "Caballo", scale: 0.78, speed: 2.35, swim: true,  fly: false, aquatic: false, hp: 130 },
    cow:    { name: "Vaca",    scale: 0.74, speed: 1.15, swim: true,  fly: false, aquatic: false, hp: 130 },
    sheep:  { name: "Oveja",   scale: 0.46, speed: 1.20, swim: true,  fly: false, aquatic: false, hp: 85  },
    wolf:   { name: "Lobo",    scale: 0.48, speed: 2.05, swim: true,  fly: false, aquatic: false, hp: 100 },
    fox:    { name: "Zorro",   scale: 0.42, speed: 1.95, swim: true,  fly: false, aquatic: false, hp: 75  },
    rabbit: { name: "Conejo",  scale: 0.28, speed: 1.85, swim: false, fly: false, aquatic: false, hp: 45  },
    bird:   { name: "Pájaro",  scale: 0.26, speed: 3.10, swim: false, fly: true,  aquatic: false, hp: 40  },
    fish:   { name: "Pez",     scale: 0.24, speed: 1.40, swim: true,  fly: false, aquatic: true,  hp: 40  },
    ant:    { name: "Hormiga", scale: 0.15, speed: 1.10, swim: false, fly: false, aquatic: false, hp: 25  }
  };

  const ERA_NAMES = [
    "Banda nómada",
    "Aldea agrícola",
    "Pueblo artesano",
    "Reino / ciudad temprana"
  ];

  const VILLAGE_NAMES = [
    "Valle Sol", "Puerto Arena", "Cumbre Verde", "Río Claro",
    "Monte Brisa", "Lago Azul", "Bosque Alto", "Costa Viva"
  ];

  // Continuous simulation fields
  const h          = new Float32Array(N); // Terrain height [H_MIN .. H_MAX] = [-12 .. 32]
  const soilAmt    = new Float32Array(N); // 0 = sand, 1 = fertile soil/earth
  const rockAmt    = new Float32Array(N); // 0..1 rocky cliff / volcanic basalt
  const soilWater  = new Float32Array(N); // [0 .. 5.0] exact water units absorbed by earth
  const grassTimer = new Float32Array(N); // [0 .. 10.0+] exact seconds hydrated before grass sprouts
  const grass      = new Float32Array(N); // 0..1 grass coverage
  const snow       = new Float32Array(N); // 0..1.5 snow depth
  const ice        = new Float32Array(N); // 0..1 frozen water cover
  const water      = new Float32Array(N); // 0..6 free water depth
  const lava       = new Float32Array(N); // 0..4 molten lava depth
  const fire       = new Float32Array(N); // 0..1 active fire
  const temp       = new Float32Array(N); // local temperature °C
  const scorch     = new Float32Array(N); // 0..1 burn scar
  const wallMask   = new Float32Array(N); // 0..1 user stone wall / dam
  const deepWater  = new Float32Array(N); // v1.8 subsuelo profundo [0..8] (motor Rust v2)
  const foam       = new Float32Array(N); // v1.8 espuma advectada 0..1 (motor Rust v2)
  const trail      = new Float32Array(N); // v2.9 senderos pisados por humanos/fauna

  // v1.7: el flujo shallow-water vive en el núcleo Rust/WASM (o su respaldo JS MAC)
  const lavaNext = new Float32Array(N);
  const fireNext = new Float32Array(N);

  // Dynamic world entities
  let plants     = []; // { id, type: 'oak'|'pine'|'palm'|'flower'|'cactus', x, z, scale, age, hp, hue }
  let structures = []; // { id, type: 'house'|'cave'|'campfire', x, z, yaw, era, villageId, hp, occupants, seed }
  let canoes     = []; // { id, x, z, yaw, vx, vz, riderId, villageId }
  let anthills   = []; // { id, x, z, food, spawnTimer }
  let villages   = []; // { id, name, x, z, era, xp, wood, food, color, buildTimer }
  let creatures  = []; // { id, kind, x, z, y, vx, vz, yaw, hp, maxHp, age, anim, hunger, thirst, state, homeId, villageId, shelterTimer, blessTimer, carrying }
  let clouds     = []; // { x, z, y, r, moisture, vx, vz, raining }
  let volcanoes  = []; // { x, z, power, timer }
  let meteors    = []; // { x, y, z, vx, vy, vz }
  let activeQuakes = []; // v2.6 { x,z,timer,duration,angle,seed,carved }
  let waveEvents = [];   // v2.6 olas viajeras { x,z,t,radius,amp }
  let tornados   = []; // v2.8 eliminado: solo se vacia guardados viejos
  let shockwaves = []; // v2.8 onda de choque de meteoritos {x,z,t,size}
  let particles  = []; // Soft volumetric splats: { type: 'vapor'|'flame'|'ember'|'rain'|'snow'|'bless'|'dust'|'wake', x, y, z, vx, vy, vz, size, life, maxLife, r, g, b }

  let nextId = 1;
  const state = {
    paused: false,
    walls: true,
    contours: false, // v2.1 sin anillos por defecto; opcional en Menú
    dayNightCycle: true,
    timeOfDay: 0.34, // 0..1 (0.25..0.75 = day, 0.0..0.20 & 0.80..1.0 = night)
    simTime: 0,
    quakeTimer: 0,
    quakeIntensity: 0,
    ambientTemp: 22,
    worldName: "Valle Vivo",
    evapPool: 0,
    rainIntensity: 0, // v2.4 lluvia directa (sin nubes), para sonido
    windAngle: 0.7, windSpeed: 0.55, lastStageEvent: "", lastStageEventAt: -99, seasonT: 0.12, season: 0, seasonName: "Primavera", pendingDisaster: null, lightningFlash: 0,
    moonCount: MOON_COUNT,
    waterBubbles: WATER_BUBBLES,
    stats: {
      rainHigh: 0,
      rainLow: 0,
      lavaWaterReactions: 0,
      fireExtinguished: 0,
      grassSprouted: 0,
      fps: 60
    }
  };

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function idx(gx, gz) { return gz * GRID + gx; }
  function inGrid(gx, gz) { return gx >= 0 && gz >= 0 && gx < GRID && gz < GRID; }
  function worldToGridX(x) { return ((x + HALF) / WORLD) * (GRID - 1); }
  function worldToGridZ(z) { return ((z + HALF) / WORLD) * (GRID - 1); }
  function gridToWorldX(gx) { return (gx / (GRID - 1)) * WORLD - HALF; }
  function gridToWorldZ(gz) { return (gz / (GRID - 1)) * WORLD - HALF; }

  // Deterministic hash & smooth 2D value noise for organic procedural terrain
  function hash2(ix, iz) {
    let n = Math.sin(ix * 127.1 + iz * 311.7) * 43758.5453123;
    return n - Math.floor(n);
  }
  function noise2(x, z) {
    const ix = Math.floor(x), iz = Math.floor(z);
    const fx = x - ix, fz = z - iz;
    const ux = fx * fx * (3 - 2 * fx);
    const uz = fz * fz * (3 - 2 * fz);
    const a = hash2(ix, iz), b = hash2(ix + 1, iz);
    const c = hash2(ix, iz + 1), d = hash2(ix + 1, iz + 1);
    return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
  }
  function fbm(x, z, oct = 4) {
    let val = 0, amp = 0.5, freq = 1;
    for (let i = 0; i < oct; i++) {
      val += amp * noise2(x * freq, z * freq);
      freq *= 2.02;
      amp *= 0.5;
    }
    return val;
  }

  function sampleField(arr, x, z) {
    const fx = clamp(worldToGridX(x), 0, GRID - 1.001);
    const fz = clamp(worldToGridZ(z), 0, GRID - 1.001);
    const x0 = fx | 0, z0 = fz | 0;
    const tx = fx - x0, tz = fz - z0;
    const i00 = z0 * GRID + x0;
    const a = arr[i00] * (1 - tx) + arr[i00 + 1] * tx;
    const b = arr[i00 + GRID] * (1 - tx) + arr[i00 + GRID + 1] * tx;
    return a * (1 - tz) + b * tz;
  }

  function sampleHeight(x, z) { return sampleField(h, x, z); }
  function sampleWater(x, z) { return sampleField(water, x, z); }
  function sampleLava(x, z) { return sampleField(lava, x, z); }
  function sampleFire(x, z) { return sampleField(fire, x, z); }

  function isNight() {
    return state.timeOfDay < 0.22 || state.timeOfDay > 0.78;
  }

  function getSunElevation() {
    // 0.25 = dawn, 0.5 = noon (+1), 0.75 = dusk, 0.0/1.0 = midnight (-1)
    return Math.sin((state.timeOfDay - 0.25) * Math.PI * 2);
  }

  function spawnParticle(type, x, y, z, vx, vy, vz, size, maxLife, r, g, b) {
    if (particles.length >= 900) return;
    particles.push({ type, x, y, z, vx, vy, vz, size, life: maxLife, maxLife, r, g, b });
  }

  function clearAllFields() {
    h.fill(1.6);
    soilAmt.fill(0.3);
    rockAmt.fill(0);
    soilWater.fill(0);
    grassTimer.fill(0);
    grass.fill(0);
    snow.fill(0);
    ice.fill(0);
    water.fill(0);
    lava.fill(0);
    fire.fill(0);
    temp.fill(state.ambientTemp);
    scorch.fill(0);
    wallMask.fill(0);
    deepWater.fill(0);
    foam.fill(0);
    trail.fill(0);
    if (global.SandboxWaterV18) global.SandboxWaterV18.reset();
    plants = [];
    structures = [];
    canoes = [];
    anthills = [];
    villages = [];
    creatures = [];
    clouds = [];
    volcanoes = [];
    meteors = [];
    activeQuakes = [];
    waveEvents = [];
    tornados = []; shockwaves = [];
    particles = [];
    state.simTime = 0;
    state.evapPool = 0;
    state.quakeTimer = 0;
    state.quakeIntensity = 0;
    state.stats.rainHigh = 0;
    state.stats.rainLow = 0;
    state.stats.lavaWaterReactions = 0;
    state.stats.fireExtinguished = 0;
    state.stats.grassSprouted = 0;
  }

  function spawnPlant(type, x, z, initialScale = 0.35) {
    if (plants.length >= 600) return null;
    if (Math.abs(x) > HALF - 1.0 || Math.abs(z) > HALF - 1.0) return null;
    if (sampleWater(x, z) > 0.14 || sampleLava(x, z) > 0.02) return null;
    // Prevent tight overlap
    for (let i = 0; i < plants.length; i++) {
      const p = plants[i];
      const minD = (type === "flower" || p.type === "flower") ? 0.55 : 0.95;
      if (Math.hypot(p.x - x, p.z - z) < minD) return null;
    }
    const pl = {
      id: nextId++,
      type,
      x, z,
      scale: initialScale,
      age: 0,
      hp: type === "flower" ? 30 : 100,
      hue: Math.random()
    };
    plants.push(pl);
    return pl;
  }

  // v2.7 TRIBUS: ropita de color vivo por tribu (azul/amarilla/roja/...)
  const TRIBE_COLORS = [
    [0.16, 0.45, 0.98], // azul
    [0.98, 0.80, 0.10], // amarilla
    [0.92, 0.20, 0.16], // roja
    [0.18, 0.78, 0.34], // verde
    [0.68, 0.30, 0.95], // morada
    [0.98, 0.52, 0.12], // naranja
    [0.10, 0.82, 0.82], // turquesa
    [0.95, 0.40, 0.70]  // rosa
  ];
  const TRIBE_NAMES = ["Azul", "Amarilla", "Roja", "Verde", "Morada", "Naranja", "Turquesa", "Rosa"];
  const GEAR_NAMES = ["Palos", "Piedra", "Madera y cuero", "Hierro"];

  // v2.9 EVOLUCION SOCIAL: 30 creaciones funcionales por etapa (120 en
  // total). Cada una se construye en el mundo como modelo 3D procedural,
  // cuesta recursos, la levanta un rol constructor/cuidador/artesano y al
  // terminar produce un efecto real (comida, madera, piedra, agua, XP,
  // defensa, curacion, comercio, artesania o poblacion).
  const CREATION_DEFS = [
    // Etapa 0 — Banda nomada cazadora-recolectora (30)
    ["Refugio de ramas","shelter","pop"],["Tienda de pieles","tent","pop"],["Fogata de cocina","fire","food"],["Asador de piedra","fire","food"],["Tendedero de carne","rack","food"],
    ["Cesta recolectora","basket","food"],["Trampa para conejos","trap","hunt"],["Rack de lanzas","tool","hunt"],["Arco y flechas","tool","hunt"],["Hacha de piedra","tool","wood"],
    ["Cuchillo de silex","tool","craft"],["Mortero de piedra","storage","food"],["Cuencos de barro","basket","food"],["Antorcha de resina","light","light"],["Mochila de piel","basket","trade"],
    ["Red de pesca","trap","fish"],["Anzuelos y sedal","tool","fish"],["Balsa de troncos","boat","fish"],["Canoa tallada","boat","fish"],["Puente de troncos","bridge","trade"],
    ["Sendero de piedras","path","trade"],["Cerca de ramas","fence","defense"],["Vigia en arbol","tower","defense"],["Altar de piedras","altar","xp"],["Pintura rupestre","art","xp"],
    ["Tambor de piel","music","xp"],["Flauta de hueso","music","xp"],["Cama de hojas","bed","heal"],["Almacen de bellotas","storage","food"],["Pozo somero","well","water"],
    // Etapa 1 — Aldea agricola (30)
    ["Casa de adobe","house","pop"],["Granero","storage","food"],["Huerto familiar","farm","farm"],["Milpa","farm","farm"],["Surcos de riego","canal","farm"],
    ["Canal de agua","canal","water"],["Presa pequena","canal","water"],["Molino de mano","workshop","food"],["Horno de barro","fire","food"],["Corral","fence","food"],
    ["Gallinero","shelter","food"],["Establo","shelter","pop"],["Cerca de madera","fence","defense"],["Camino de tierra","path","trade"],["Puente de tablones","bridge","trade"],
    ["Pozo con brocal","well","water"],["Cisterna","storage","water"],["Silo de grano","silo","food"],["Secadero de cosecha","rack","food"],["Taller de ceramica","workshop","craft"],
    ["Telar de lana","workshop","craft"],["Taller de cesteria","workshop","craft"],["Arado de madera","tool","farm"],["Azadas y hoces","tool","farm"],["Carreta de bueyes","cart","trade"],
    ["Cobertizo de herramientas","storage","wood"],["Mercado de trueque","market","trade"],["Casa del consejo","house","xp"],["Acequia maestra","canal","water"],["Era de trilla","plaza","food"],
    // Etapa 2 — Pueblo artesano (30)
    ["Casa de piedra y madera","house","pop"],["Herreria","forge","craft"],["Carpinteria","workshop","wood"],["Alfareria","workshop","craft"],["Panaderia","workshop","food"],
    ["Mercado artesanal","market","trade"],["Plaza del pueblo","plaza","xp"],["Fuente publica","fountain","water"],["Acueducto","canal","water"],["Molino de agua","mill","food"],
    ["Molino de viento","mill","food"],["Fragua mayor","forge","craft"],["Cantera","mine","stone"],["Aserradero","workshop","wood"],["Curtiduria","workshop","craft"],
    ["Tintoreria","workshop","craft"],["Vidrieria","workshop","craft"],["Joyeria","workshop","trade"],["Biblioteca","library","xp"],["Escuela","library","xp"],
    ["Casa de hierbas","house","heal"],["Posada","house","trade"],["Almacen mayor","storage","trade"],["Muelle","dock","fish"],["Faro costero","lighthouse","defense"],
    ["Puente de arco","bridge","trade"],["Muralla baja","wall","defense"],["Puerta del pueblo","gate","defense"],["Torre de guardia","tower","defense"],["Camino empedrado","path","trade"],
    // Etapa 3 — Reino / ciudad temprana (30)
    ["Castillo","castle","defense"],["Palacio real","castle","xp"],["Templo mayor","temple","xp"],["Ayuntamiento","house","xp"],["Universidad","library","xp"],
    ["Observatorio","tower","xp"],["Teatro","theatre","xp"],["Banos publicos","bath","heal"],["Acueducto mayor","canal","water"],["Alcantarillado","canal","heal"],
    ["Muralla alta","wall","defense"],["Torreones","tower","defense"],["Puerta fortificada","gate","defense"],["Cuartel","house","defense"],["Armeria real","forge","craft"],
    ["Caballerizas","shelter","trade"],["Puerto","dock","trade"],["Faro mayor","lighthouse","defense"],["Puente de piedra","bridge","trade"],["Plaza mayor","plaza","trade"],
    ["Mercado cubierto","market","trade"],["Tesoro y banco","storage","trade"],["Imprenta","workshop","xp"],["Torre del reloj","clock","xp"],["Jardin botanico","garden","heal"],
    ["Invernadero","greenhouse","farm"],["Molino industrial","mill","food"],["Fundicion","forge","stone"],["Astillero","dock","wood"],["Camino real","path","trade"]
  ];
  const CREATION_CATALOG = CREATION_DEFS.map((d, i) => ({
    id: "c" + i, name: d[0], arch: d[1], effect: d[2],
    stage: Math.floor(i / 30), slot: i % 30,
    costWood: 2 + Math.floor(i / 30) * 3 + (i % 5),
    costStone: Math.floor(i / 30) * 2 + (i % 4 === 0 ? 2 : 0),
    costFood: i % 7 === 0 ? 2 : 0
  }));
  function creationDef(id) { return CREATION_CATALOG.find(c => c.id === id) || null; }
  // v2.9 ROLES: cada humano tiene nombre, personalidad y un oficio distinto
  // segun la etapa social. Nadie queda quieto: va, trabaja, carga y regresa
  // a aportar a su pueblo (salvo dormir/comer; guardia y cuidador velan).
  const HUMAN_NAMES = ["Ari","Nia","Toma","Luna","Iker","Mara","Santi","Auro","Kian","Yara","Elio","Noa","Runa","Tavo","Inti","Alma","Brio","Ciro","Duna","Enea","Faro","Gaia","Haro","Iris","Jano","Kira","Lio","Mina","Nilo","Ona","Paz","Quimey","Roca","Sol","Tala","Uma","Vera","Wari","Xana","Yago","Zoe","Amaru","Brisa","Cielo","Dario","Estrella","Flora","Gala","Hugo"];
  const ROLE_DEFS = [
    { id:"recolector", name:"Recolector/a", stage:0, verb:"Recolectando frutos y semillas" },
    { id:"lenador", name:"Lenador/a", stage:0, verb:"Cortando lena" },
    { id:"cazador", name:"Cazador/a", stage:0, verb:"Cazando" },
    { id:"pescador", name:"Pescador/a", stage:0, verb:"Pescando en la orilla" },
    { id:"explorador", name:"Explorador/a", stage:0, verb:"Explorando el territorio" },
    { id:"cuidador", name:"Cuidador/a", stage:0, verb:"Cuidando casas y fogata" },
    { id:"agricultor", name:"Agricultor/a", stage:1, verb:"Cultivando la tierra" },
    { id:"aguador", name:"Aguador/a", stage:1, verb:"Trayendo agua" },
    { id:"constructor", name:"Constructor/a", stage:1, verb:"Construyendo" },
    { id:"artesano", name:"Artesano/a", stage:2, verb:"Creando en el taller" },
    { id:"comerciante", name:"Comerciante", stage:2, verb:"Comerciando" },
    { id:"guardia", name:"Guardia", stage:2, verb:"Patrullando el pueblo" },
    { id:"herrero", name:"Herrero/a", stage:3, verb:"Forjando herramientas" }
  ];
  function roleDef(id) { return ROLE_DEFS.find(r => r.id === id) || ROLE_DEFS[0]; }
  function ensureVillageFields(v) {
    if (!v) return v;
    if (v.stone === undefined) v.stone = 4;
    if (v.waterStore === undefined) v.waterStore = 0;
    if (v.age === undefined) v.age = 0;
    if (v.buildProgress === undefined) v.buildProgress = 0;
    if (v.craftProgress === undefined) v.craftProgress = 0;
    if (v.creationTimer === undefined) v.creationTimer = 2.5;
    if (v.food === undefined) v.food = 18;
    if (v.wood === undefined) v.wood = 14;
    if (v.xp === undefined) v.xp = 0;
    if (v.era === undefined) v.era = 0;
    return v;
  }
  function villageCreations(v, completeOnly) {
    return structures.filter(st => st.type === "creation" && st.villageId === v.id && (!completeOnly || (st.progress ?? 1) >= 1));
  }
  function assignRole(cr, v) {
    ensureVillageFields(v);
    const stage = v ? (v.era || 0) : 0;
    const available = ROLE_DEFS.filter(r => r.stage <= stage);
    const counts = {};
    for (const c of creatures) if (c.kind === "human" && c.villageId === (v && v.id) && c !== cr && c.role) counts[c.role] = (counts[c.role] || 0) + 1;
    // Pesos: primero un especialista de cada oficio; despues mas de los que
    // alimentan/construyen. La personalidad inclina un poco la eleccion.
    const weights = { recolector:2.2, lenador:1.8, cazador:1.4, pescador:1.4, explorador:1.0, cuidador:1.2, agricultor:2.4, aguador:1.5, constructor:2.0, artesano:1.8, comerciante:1.2, guardia:1.6, herrero:1.4 };
    let best = available[0], bestScore = 1e9;
    for (const r of available) {
      const pref = Math.sin((cr.id * 12.9898) + r.id.length * 78.233) * 0.5 + 0.5;
      const score = (counts[r.id] || 0) / (weights[r.id] || 1) - pref * 0.18;
      if (score < bestScore) { bestScore = score; best = r; }
    }
    cr.role = best.id;
    cr.activity = best.verb;
    cr.taskPhase = "go"; cr.taskTimer = 0; cr.taskTarget = null; cr.carryType = null; cr.carryAmt = 0;
    return best;
  }
  function ensureHumanIdentity(cr) {
    if (!cr || cr.kind !== "human") return cr;
    if (!cr.name) {
      const used = new Set(creatures.filter(c => c.kind === "human" && c !== cr).map(c => c.name));
      let ni = Math.abs(cr.id * 7 + 3) % HUMAN_NAMES.length;
      while (used.has(HUMAN_NAMES[ni]) && used.size < HUMAN_NAMES.length) ni = (ni + 1) % HUMAN_NAMES.length;
      cr.name = HUMAN_NAMES[ni];
    }
    if (cr.trait === undefined) cr.trait = ["curioso/a","trabajador/a","valiente","tranquilo/a","ingenioso/a","protector/a"][Math.abs(cr.id) % 6];
    if (!cr.activity) cr.activity = "Buscando que hacer";
    const v = villages.find(vv => vv.id === cr.villageId);
    if (v && (!cr.role || roleDef(cr.role).stage > (v.era || 0))) assignRole(cr, v);
    if (!v && !cr.role) cr.role = "explorador";
    return cr;
  }
  function rebalanceRoles(v) {
    ensureVillageFields(v);
    const people = creatures.filter(c => c.kind === "human" && c.villageId === v.id);
    for (const c of people) ensureHumanIdentity(c);
    // Al desbloquear etapa, alguien aprende cada oficio nuevo si hay gente.
    for (const r of ROLE_DEFS.filter(r => r.stage <= (v.era || 0))) {
      if (people.some(c => c.role === r.id)) continue;
      const counts = {};
      for (const c of people) counts[c.role] = (counts[c.role] || 0) + 1;
      const donor = people.filter(c => counts[c.role] > 1 && !c.carryType)
        .sort((a,b) => counts[b.role] - counts[a.role])[0];
      if (donor) { donor.role = r.id; donor.activity = r.verb; donor.taskPhase = "go"; donor.taskTarget = null; donor.thinkTimer = 0; }
    }
  }
  function socialStageTarget(v, pop, houses) {
    ensureVillageFields(v);
    const built = villageCreations(v, true).length;
    let target = 0;
    if (v.xp >= 34 && pop >= 5 && houses >= 3 && v.food >= 16 && built >= 5) target = 1;
    if (v.xp >= 105 && pop >= 8 && houses >= 5 && v.wood >= 28 && v.food >= 28 && built >= 16) target = 2;
    if (v.xp >= 225 && pop >= 12 && houses >= 7 && v.wood >= 48 && v.food >= 48 && (v.stone || 0) >= 18 && built >= 34) target = 3;
    return Math.max(v.era || 0, target);
  }
  function advanceVillageStage(v, pop, houses) {
    ensureVillageFields(v);
    const target = socialStageTarget(v, pop, houses);
    if (target > (v.era || 0)) {
      v.era = target;
      for (const st of structures) if (st.villageId === v.id) st.era = v.era;
      rebalanceRoles(v);
      state.lastStageEvent = "🌱 " + v.name + " ahora es: " + ERA_NAMES[v.era];
      state.lastStageEventAt = state.simTime;
      for (let pp = 0; pp < 24; pp++) spawnParticle("bless",
        v.x + (Math.random() - 0.5) * 7, sampleHeight(v.x, v.z) + 1 + Math.random() * 2.2,
        v.z + (Math.random() - 0.5) * 7, 0, 1.5, 0, 0.38, 1.5, v.color[0], v.color[1], v.color[2]);
      return true;
    }
    return false;
  }
  function nextCreationForVillage(v) {
    const builtIds = new Set(villageCreations(v, false).map(st => st.kind));
    // Prioridad a las 30 de la etapa actual; luego completar etapas previas.
    for (let stage = v.era || 0; stage >= 0; stage--) {
      const def = CREATION_CATALOG.find(c => c.stage === stage && !builtIds.has(c.id));
      if (def) return def;
    }
    return null;
  }
  function findCreationSite(v, def) {
    const existing = villageCreations(v, false).length;
    for (let tries = 0; tries < 42; tries++) {
      const ring = Math.floor((existing + tries) / 10);
      const a = (existing + tries) * 2.39996 + v.id * 0.7; // espiral dorada
      const r = 4.6 + ring * 2.35 + (tries % 3) * 0.55;
      const x = clamp(v.x + Math.cos(a) * r, -HALF + 2, HALF - 2);
      const z = clamp(v.z + Math.sin(a) * r, -HALF + 2, HALF - 2);
      if (sampleWater(x, z) > 0.10 || sampleLava(x, z) > 0.02) continue;
      if ((def.arch === "bridge" || def.arch === "dock" || def.arch === "boat") && tries < 30) {
        let wet = 0;
        for (let b = 0; b < 8; b++) wet = Math.max(wet, sampleWater(x + Math.cos(b * 0.785) * 2.2, z + Math.sin(b * 0.785) * 2.2));
        if (wet < 0.08) continue; // puentes/muelles/balsas junto al agua
      }
      if (structures.some(st => Math.hypot(st.x - x, st.z - z) < 1.85)) continue;
      return { x, z };
    }
    return null;
  }
  function startNextCreation(v) {
    ensureVillageFields(v);
    if (villageCreations(v, false).some(st => (st.progress ?? 1) < 1)) return null;
    if (villageCreations(v, false).length >= 120) return null;
    const def = nextCreationForVillage(v);
    if (!def) return null;
    if (v.wood < def.costWood || (v.stone || 0) < def.costStone || v.food < def.costFood) return null;
    const site = findCreationSite(v, def);
    if (!site) return null;
    v.wood -= def.costWood; v.stone -= def.costStone; v.food -= def.costFood;
    const st = {
      id: nextId++, type: "creation", kind: def.id, name: def.name, arch: def.arch,
      effect: def.effect, stage: def.stage, x: site.x, z: site.z,
      yaw: Math.atan2(v.z - site.z, v.x - site.x), era: v.era || 0,
      villageId: v.id, hp: 140, occupants: 0, seed: Math.random(), progress: 0.04
    };
    structures.push(st);
    return st;
  }
  function applyCreationEffects(v, dt) {
    ensureVillageFields(v);
    for (const st of villageCreations(v, true)) {
      const k = dt * 0.055 * (1 + st.stage * 0.45);
      switch (st.effect) {
        case "food": case "farm": v.food = Math.min(999, v.food + k * 1.25); break;
        case "wood": v.wood = Math.min(999, v.wood + k); break;
        case "stone": v.stone = Math.min(999, v.stone + k); break;
        case "water": v.waterStore = Math.min(999, v.waterStore + k * 1.4); break;
        case "xp": v.xp += k * 0.9; break;
        case "craft": v.craftProgress += k; break;
        case "trade": v.food = Math.min(999, v.food + k * 0.45); v.wood = Math.min(999, v.wood + k * 0.35); v.xp += k * 0.35; break;
        case "defense": if ((v.flagHp ?? 100) < 100) v.flagHp = Math.min(100, v.flagHp + dt * 0.22); break;
        case "heal": for (const c of creatures) if (c.kind === "human" && c.villageId === v.id) c.hp = Math.min(c.maxHp, c.hp + dt * 0.10); break;
        case "hunt": case "fish": v.food = Math.min(999, v.food + k * 0.8); break;
        default: v.xp += k * 0.22; break;
      }
    }
  }
  let tribeSeq = 0;
  function createVillage(x, z) {
    const ci = tribeSeq % TRIBE_COLORS.length; tribeSeq++;
    const v = {
      id: nextId++,
      name: "Tribu " + TRIBE_NAMES[ci],
      x, z,
      era: 0, xp: 0, wood: 20, food: 22, stone: 8, waterStore: 0, age: 0, buildProgress: 0, craftProgress: 0, creationTimer: 2.5,
      color: TRIBE_COLORS[ci], colorName: TRIBE_NAMES[ci],
      buildTimer: 8.0,
      gear: 0,                 // equipo 0..3, mejora con era/recursos
      territory: 9.0,          // radio de territorio dominado
      relations: {},           // id otra tribu -> -100 guerra .. +100 amistad
      diplomacyTimer: 2 + Math.random() * 3,
      campReady: false,
      personality: Math.random(), // 0 pacifica .. 1 guerrera
      // v2.8 CAPITAL: la banderita junto a la fogata ES el pueblo.
      // Si se destruye, el pueblo se acaba aunque quede gente viva;
      // si otro bando la captura, cambia de bando (conquista).
      flagHp: 100, flagX: x + 0.9, flagZ: z, declineTimer: 0
    };
    villages.push(v);
    return v;
  }
  function relationOf(a, b) {
    if (a.relations[b.id] === undefined) {
      const base = (0.5 - (a.personality + b.personality) / 2) * 46 + (Math.random() - 0.5) * 24;
      a.relations[b.id] = base; b.relations[a.id] = base;
    }
    return a.relations[b.id];
  }
  function setRelation(a, b, val) {
    val = clamp(val, state.peaceful ? 0 : -100, 100); a.relations[b.id] = val; b.relations[a.id] = val; return val;
  }
  // v2.8: la capital cae -> el pueblo deja de existir. Los sobrevivientes
  // quedan independientes (sin tribu) y las casas como ruinas sin dueño,
  // salvo captura: entonces gente y casas pasan al bando vencedor.
  function fallCapital(v, captor) {
    const vi = villages.indexOf(v);
    if (vi < 0) return;
    for (let pp = 0; pp < 26; pp++) spawnParticle(pp % 3 ? "dust" : "ember",
      (v.flagX ?? v.x) + (Math.random() - 0.5) * 1.6, sampleHeight(v.x, v.z) + 0.4 + Math.random() * 1.4,
      (v.flagZ ?? v.z) + (Math.random() - 0.5) * 1.6, (Math.random() - 0.5) * 2.2, 1.2 + Math.random() * 1.6,
      (Math.random() - 0.5) * 2.2, 0.5, 1.4, v.color[0], v.color[1], v.color[2]);
    for (const st of structures) if (st.villageId === v.id) {
      if (captor) { st.villageId = captor.id; st.era = captor.era; st.hp = Math.max(st.hp, 70); }
      else st.villageId = null; // ruina sin dueño
    }
    for (const c of creatures) if (c.kind === "human" && c.villageId === v.id) {
      c.villageId = captor ? captor.id : null; // se unen al vencedor o quedan libres
      if (captor) { c.gear = captor.gear || 0; assignRole(c, captor); } else { c.role = "explorador"; c.activity = "Buscando un nuevo hogar"; }
    }
    for (const cn of canoes) if (cn.villageId === v.id) cn.villageId = captor ? captor.id : null;
    if (captor) {
      captor.territory = Math.min(46, (captor.territory || 9) + 7);
      captor.food += Math.max(0, v.food); captor.wood += Math.max(0, v.wood); captor.xp += 22;
    }
    villages.splice(vi, 1);
  }
  function damageFlag(v, dmg, captor) {
    if (!villages.includes(v)) return;
    v.flagHp = (v.flagHp ?? 100) - dmg;
    if (v.flagHp <= 0) fallCapital(v, captor || null);
  }
  // Fogata central + casitas en anillo alrededor (una sola vez por tribu)
  function ensureTribeCamp(v) {
    if (v.flagHp === undefined) { v.flagHp = 100; v.flagX = v.x + 0.9; v.flagZ = v.z; v.declineTimer = 0; }
    if (v.campReady) return;
    v.campReady = true;
    for (const st of structures) if ((st.type === "campfire" || st.type === "house") && !st.villageId && Math.hypot(st.x - v.x, st.z - v.z) < 6) st.villageId = v.id;
    const hasFire = structures.some(st => st.type === "campfire" && Math.hypot(st.x - v.x, st.z - v.z) < 2.4);
    if (!hasFire) {
      let cf = spawnStructure("campfire", v.x, v.z, v.id);
      for (let i = 0; i < 10 && !cf; i++) {
        const a = (i / 10) * Math.PI * 2;
        cf = spawnStructure("campfire", v.x + Math.cos(a) * 2.3, v.z + Math.sin(a) * 2.3, v.id);
      }
      if (cf) cf.villageId = v.id;
    }
    let houses = structures.filter(st => st.type === "house" && st.villageId === v.id).length;
    for (let i = 0; i < 8 && houses < 3; i++) {
      const a = (i / 8) * Math.PI * 2 + v.id * 0.7;
      const hx = v.x + Math.cos(a) * 3.4, hz = v.z + Math.sin(a) * 3.4;
      if (sampleWater(hx, hz) < 0.10 && sampleLava(hx, hz) < 0.02) {
        if (spawnStructure("house", hx, hz, v.id)) houses++;
      }
    }
  }

  // ===== v2.9 MOTOR DE OFICIOS: ir -> trabajar -> cargar -> regresar =====
  function nearestOf(list, x, z, maxD, filter) {
    let best = null, bestD = maxD;
    for (const o of list) {
      if (filter && !filter(o)) continue;
      const d = Math.hypot(o.x - x, o.z - z);
      if (d < bestD) { bestD = d; best = o; }
    }
    return best;
  }
  function shorePoint(cx, cz, maxR) {
    let best = null, bestScore = 1e9;
    for (let a = 0; a < 20; a++) {
      for (let r = 2; r <= maxR; r += 1.6) {
        const x = clamp(cx + Math.cos(a * 0.314) * r, -HALF + 1, HALF - 1);
        const z = clamp(cz + Math.sin(a * 0.314) * r, -HALF + 1, HALF - 1);
        if (sampleWater(x, z) > 0.16 || sampleLava(x, z) > 0.02) continue;
        // Orilla: seco aqui, agua muy cerca en alguna direccion.
        let wet = 0;
        for (let b = 0; b < 8; b++) wet = Math.max(wet, sampleWater(x + Math.cos(b * 0.785) * 1.5, z + Math.sin(b * 0.785) * 1.5));
        if (wet > 0.10) {
          const score = r - wet * 3;
          if (score < bestScore) { bestScore = score; best = { x, z }; }
        }
      }
    }
    return best;
  }
  function villagePoint(v, radius) {
    const a = Math.random() * Math.PI * 2;
    const r = radius * (0.35 + Math.random() * 0.65);
    return { x: clamp(v.x + Math.cos(a) * r, -HALF + 1, HALF - 1), z: clamp(v.z + Math.sin(a) * r, -HALF + 1, HALF - 1) };
  }
  function setTask(cr, activity, x, z, phase, targetKind, targetId) {
    cr.activity = activity;
    cr.tx = clamp(x, -HALF + 0.8, HALF - 0.8);
    cr.tz = clamp(z, -HALF + 0.8, HALF - 0.8);
    cr.taskPhase = phase || "go";
    cr.taskTarget = { x: cr.tx, z: cr.tz, kind: targetKind || "point", id: targetId || null };
    cr.state = "work";
  }
  function depositCarry(cr, v) {
    if (!v || !cr.carryType) return;
    ensureVillageFields(v);
    const amt = cr.carryAmt || 0;
    if (cr.carryType === "food") v.food = Math.min(999, v.food + amt);
    else if (cr.carryType === "wood") v.wood = Math.min(999, v.wood + amt);
    else if (cr.carryType === "stone") v.stone = Math.min(999, v.stone + amt);
    else if (cr.carryType === "water") {
      v.waterStore = Math.min(999, v.waterStore + amt);
      // Riega huertos/casas alrededor de la capital.
      const cgx = Math.round(worldToGridX(v.x)), cgz = Math.round(worldToGridZ(v.z));
      for (let dz = -4; dz <= 4; dz++) for (let dx = -4; dx <= 4; dx++) {
        if (inGrid(cgx + dx, cgz + dz)) {
          const k = idx(cgx + dx, cgz + dz);
          soilWater[k] = Math.min(SOIL_WATER_CAP, soilWater[k] + 0.35);
        }
      }
    }
    else if (cr.carryType === "craft") { v.craftProgress += amt; v.xp += amt * 0.8; }
    else if (cr.carryType === "trade") { v.food = Math.min(999, v.food + amt * 0.6); v.wood = Math.min(999, v.wood + amt * 0.4); }
    v.xp += 0.55 + amt * 0.12;
    cr.carryType = null; cr.carryAmt = 0; cr.carrying = false;
  }
  function finishWork(cr, v) {
    ensureVillageFields(v);
    const role = cr.role;
    const t = cr.taskTarget || {};
    const gain = 2.2 + (cr.gear || 0) * 0.55 + Math.random() * 1.4;
    if (role === "recolector") { cr.carryType = "food"; cr.carryAmt = gain; }
    else if (role === "lenador") {
      cr.carryType = "wood"; cr.carryAmt = gain + 0.8;
      const tree = plants.find(p => p.id === t.id);
      if (tree) { tree.hp -= 34; if (tree.hp <= 0 && plants.length < 560) spawnPlant(tree.type, tree.x + 1.2, tree.z + 0.8, 0.25); }
    }
    else if (role === "cazador") {
      const prey = creatures.find(c => c.id === t.id);
      if (prey && Math.hypot(prey.x - cr.x, prey.z - cr.z) < 2.2) { prey.hp = 0; cr.carryType = "food"; cr.carryAmt = gain + 2.2; }
      else { cr.carryType = "food"; cr.carryAmt = 1.2; }
    }
    else if (role === "pescador") { cr.carryType = "food"; cr.carryAmt = gain + 0.7; }
    else if (role === "agricultor") {
      cr.carryType = "food"; cr.carryAmt = gain + 1.1;
      const cgx = Math.round(worldToGridX(cr.x)), cgz = Math.round(worldToGridZ(cr.z));
      for (let dz = -3; dz <= 3; dz++) for (let dx = -3; dx <= 3; dx++) if (inGrid(cgx + dx, cgz + dz)) {
        const k = idx(cgx + dx, cgz + dz);
        soilAmt[k] = Math.max(soilAmt[k], 0.82);
        soilWater[k] = Math.min(SOIL_WATER_CAP, soilWater[k] + 0.5);
        grass[k] = Math.min(1, grass[k] + 0.16);
      }
      if (Math.random() < 0.45) spawnPlant("flower", cr.x + (Math.random() - 0.5) * 2, cr.z + (Math.random() - 0.5) * 2, 0.7);
    }
    else if (role === "aguador") { cr.carryType = "water"; cr.carryAmt = gain + 1.5; }
    else if (role === "explorador") { v.xp += 2.4; cr.carryType = Math.random() < 0.5 ? "food" : "stone"; cr.carryAmt = 1.4; }
    else if (role === "cuidador") {
      const st = structures.find(s => s.id === t.id);
      if (st && st.type === "creation" && (st.progress ?? 1) < 1) {
        st.progress = Math.min(1, (st.progress || 0) + 0.38);
        v.buildProgress += 1;
        if (st.progress >= 1) { v.xp += 4 + st.stage * 3; state.lastStageEvent = "🏗️ " + v.name + " construyo: " + st.name; state.lastStageEventAt = state.simTime; }
      } else if (st) st.hp = Math.min(180, st.hp + 26);
      if ((v.flagHp ?? 100) < 100) v.flagHp = Math.min(100, v.flagHp + 5);
      for (const c of creatures) if (c.kind === "human" && c.villageId === v.id && Math.hypot(c.x - cr.x, c.z - cr.z) < 4) c.hp = Math.min(c.maxHp, c.hp + 7);
      v.xp += 0.8;
    }
    else if (role === "constructor") {
      const st = structures.find(s => s.id === t.id);
      if (st && st.type === "creation" && (st.progress ?? 1) < 1) {
        st.progress = Math.min(1, (st.progress || 0) + 0.42 + (cr.gear || 0) * 0.05);
        v.buildProgress += 1;
        if (st.progress >= 1) {
          v.xp += 4 + st.stage * 3;
          state.lastStageEvent = "🏗️ " + v.name + " construyo: " + st.name;
          state.lastStageEventAt = state.simTime;
          for (let pp = 0; pp < 12; pp++) spawnParticle("bless", st.x + (Math.random() - 0.5) * 2, sampleHeight(st.x, st.z) + 1 + Math.random(), st.z + (Math.random() - 0.5) * 2, 0, 1.2, 0, 0.3, 1.1, 1, 0.9, 0.45);
        }
      } else if (st) { st.hp = Math.min(220, st.hp + 34); v.xp += 0.8; }
      else { cr.carryType = Math.random() < 0.65 ? "wood" : "stone"; cr.carryAmt = gain; }
    }
    else if (role === "artesano" || role === "herrero") {
      if (v.wood >= 1) v.wood -= 0.6;
      if (role === "herrero" && v.stone >= 1) v.stone -= 0.7;
      cr.carryType = "craft"; cr.carryAmt = gain;
    }
    else if (role === "comerciante") { cr.carryType = "trade"; cr.carryAmt = gain + 1; }
    else if (role === "guardia") { v.xp += 0.55; if ((v.flagHp ?? 100) < 100) v.flagHp = Math.min(100, v.flagHp + 2); }
    cr.carrying = !!cr.carryType;
    // Regresa a la capital a aportar (guardia/cuidador siguen en su ronda).
    if (role === "guardia" || role === "cuidador") {
      cr.taskPhase = "go"; cr.taskTarget = null; cr.thinkTimer = 0;
    } else {
      setTask(cr, "Regresando a aportar a " + v.name, v.flagX ?? v.x, v.flagZ ?? v.z, "return", "capital", v.id);
    }
  }
  function planHumanTask(cr, v, night) {
    ensureHumanIdentity(cr); ensureVillageFields(v);
    const role = cr.role;
    const distTarget = cr.taskTarget ? Math.hypot(cr.taskTarget.x - cr.x, cr.taskTarget.z - cr.z) : 999;
    // Llegada a destino de trabajo.
    if (cr.taskPhase === "go" && cr.taskTarget && distTarget < 1.05) {
      cr.taskPhase = "work";
      cr.taskTimer = role === "constructor" ? 2.6 : role === "guardia" ? 1.6 : 2.0 + Math.random() * 1.6;
      cr.activity = roleDef(role).verb + (cr.taskName ? ": " + cr.taskName : "");
      cr.tx = cr.x; cr.tz = cr.z;
      return;
    }
    if (cr.taskPhase === "work") return; // el temporizador corre por frame
    if (cr.taskPhase === "return") {
      if (distTarget < 1.25) {
        depositCarry(cr, v);
        cr.taskPhase = "go"; cr.taskTarget = null;
      } else return;
    }
    if (cr.taskPhase === "eat") {
      if (distTarget < 1.1) { cr.taskPhase = "work"; cr.taskTimer = 1.8; cr.eating = true; cr.activity = "Comiendo junto a la fogata"; cr.tx = cr.x; cr.tz = cr.z; }
      return;
    }
    // Hambre: comer en la fogata (no todos a la vez por su reloj personal).
    if (cr.hunger > 0.78 && v.food > 1) {
      setTask(cr, "Yendo a comer", v.x, v.z, "eat", "campfire", null);
      cr.taskName = "fogata";
      return;
    }
    // Noche: duermen en casa; guardia patrulla y cuidador vela la fogata.
    if (night && role !== "guardia" && role !== "cuidador") {
      const home = nearestOf(structures, cr.x, cr.z, 26, st => (st.type === "house" || st.type === "cave") && (!st.villageId || st.villageId === v.id));
      if (home) { cr.state = "shelter"; cr.activity = "Durmiendo en su casita"; cr.tx = home.x; cr.tz = home.z; cr.taskPhase = "sleep"; cr.taskTarget = { x: home.x, z: home.z, kind: "house", id: home.id }; return; }
    }
    if (!night && cr.taskPhase === "sleep") { cr.taskPhase = "go"; cr.taskTarget = null; }
    const creations = villageCreations(v, true);
    const byEffect = (eff) => nearestOf(creations, cr.x, cr.z, 60, st => st.effect === eff);
    const byArch = (arch) => nearestOf(creations, cr.x, cr.z, 60, st => st.arch === arch);
    let p = null, target = null;
    switch (role) {
      case "recolector": {
        target = nearestOf(plants, cr.x, cr.z, 34, pl => pl.type === "flower" || pl.type === "cactus");
        p = target || villagePoint(v, 13);
        setTask(cr, "Buscando frutos y semillas", p.x, p.z, "go", "plant", target && target.id); cr.taskName = "frutos"; break;
      }
      case "lenador": {
        target = nearestOf(plants, cr.x, cr.z, 42, pl => pl.type === "oak" || pl.type === "pine" || pl.type === "palm");
        p = target || villagePoint(v, 16);
        setTask(cr, "Yendo por lena al bosque", p.x, p.z, "go", "tree", target && target.id); cr.taskName = "arbol"; break;
      }
      case "cazador": {
        target = nearestOf(creatures, cr.x, cr.z, 46, c => c.kind === "rabbit" || c.kind === "sheep" || c.kind === "fox");
        p = target || villagePoint(v, 20);
        setTask(cr, target ? "Siguiendo el rastro de una presa" : "Buscando presas", p.x, p.z, "go", "prey", target && target.id); cr.taskName = "presa"; break;
      }
      case "pescador": {
        const canoe = nearestOf(canoes, cr.x, cr.z, 30, cn => !cn.villageId || cn.villageId === v.id);
        target = byArch("dock") || byEffect("fish");
        p = canoe || target || shorePoint(v.x, v.z, 34) || villagePoint(v, 10);
        if (canoe) canoe.riderId = cr.id;
        setTask(cr, canoe ? "Pescando desde la canoa" : target ? "Yendo a pescar al muelle/red" : "Yendo a pescar a la orilla", p.x, p.z, "go", "shore", canoe ? canoe.id : target && target.id); cr.taskName = "peces"; break;
      }
      case "explorador": {
        const a = Math.random() * Math.PI * 2, r = 17 + Math.random() * 20;
        p = { x: clamp(v.x + Math.cos(a) * r, -HALF + 2, HALF - 2), z: clamp(v.z + Math.sin(a) * r, -HALF + 2, HALF - 2) };
        if (sampleWater(p.x, p.z) > 0.25) p = villagePoint(v, 18);
        setTask(cr, "Explorando tierras nuevas", p.x, p.z, "go", "explore", null); cr.taskName = "horizonte"; break;
      }
      case "cuidador": {
        target = villageCreations(v, false).find(st => (st.progress ?? 1) < 1)
          || nearestOf(structures, cr.x, cr.z, 30, st => st.villageId === v.id && (st.type === "house" || st.type === "campfire" || st.type === "creation"));
        p = target || v;
        setTask(cr, target && target.type === "creation" && (target.progress ?? 1) < 1 ? "Ayudando a construir" : night ? "Velando la fogata y las casitas" : "Revisando casas y vecinos", p.x, p.z, "go", "care", target && target.id); cr.taskName = target ? (target.name || target.type) : "pueblo"; break;
      }
      case "agricultor": {
        target = byArch("farm") || byEffect("farm");
        p = target || villagePoint(v, 9);
        setTask(cr, "Yendo a su cultivo", p.x, p.z, "go", "farm", target && target.id); cr.taskName = target ? target.name : "huerto"; break;
      }
      case "aguador": {
        target = byArch("well") || byEffect("water");
        p = shorePoint(v.x, v.z, 36) || target || villagePoint(v, 10);
        setTask(cr, "Yendo por agua", p.x, p.z, "go", "water", target && target.id); cr.taskName = "agua"; break;
      }
      case "constructor": {
        target = villageCreations(v, false).find(st => (st.progress ?? 1) < 1)
          || nearestOf(structures, cr.x, cr.z, 34, st => st.villageId === v.id && st.hp < 85);
        if (target) {
          setTask(cr, "Yendo a construir", target.x, target.z, "go", "build", target.id);
          cr.taskName = target.name || "casita";
        } else {
          const tree = nearestOf(plants, cr.x, cr.z, 36, pl => pl.type === "oak" || pl.type === "pine");
          p = tree || villagePoint(v, 14);
          setTask(cr, "Buscando materiales de construccion", p.x, p.z, "go", "materials", tree && tree.id); cr.taskName = "materiales";
        }
        break;
      }
      case "artesano": case "herrero": {
        target = byArch(role === "herrero" ? "forge" : "workshop") || byEffect("craft");
        p = target || villagePoint(v, 7);
        setTask(cr, role === "herrero" ? "Yendo a la fragua" : "Yendo a su taller", p.x, p.z, "go", "craft", target && target.id); cr.taskName = target ? target.name : "taller"; break;
      }
      case "comerciante": {
        const other = villages.filter(o => o !== v && relationOf(v, o) > -20)
          .sort((a,b) => Math.hypot(a.x-v.x,a.z-v.z) - Math.hypot(b.x-v.x,b.z-v.z))[0];
        target = byArch("market");
        p = (other && Math.hypot(other.x - v.x, other.z - v.z) < 90 && Math.random() < 0.55) ? other : (target || villagePoint(v, 11));
        setTask(cr, other && p === other ? "Viajando a comerciar con " + other.name : "Yendo al mercado", p.x, p.z, "go", "trade", target && target.id); cr.taskName = "mercado"; break;
      }
      case "guardia": {
        const foe = nearestOf(creatures, cr.x, cr.z, 22, c => (c.kind === "wolf" || c.kind === "fox") || (c.kind === "human" && c.villageId && c.villageId !== v.id && relationOf(v, villages.find(o => o.id === c.villageId) || v) < -35));
        if (foe) { setTask(cr, "Defendiendo el pueblo", foe.x, foe.z, "go", "foe", foe.id); cr.taskName = "amenaza"; }
        else {
          target = byArch("tower") || byArch("wall") || byArch("gate");
          const a = (state.simTime * 0.05 + cr.id) % (Math.PI * 2);
          p = target && Math.random() < 0.4 ? target : { x: v.x + Math.cos(a) * (v.territory || 10), z: v.z + Math.sin(a) * (v.territory || 10) };
          setTask(cr, night ? "Guardia nocturna en la frontera" : "Patrullando la frontera", p.x, p.z, "go", "patrol", target && target.id); cr.taskName = "frontera";
        }
        break;
      }
      default: p = villagePoint(v, 10); setTask(cr, roleDef(role).verb, p.x, p.z, "go", "point", null);
    }
  }

  function findNearestVillage(x, z, maxDist = 11.0) {
    let best = null, bestD = maxDist;
    for (let i = 0; i < villages.length; i++) {
      const d = Math.hypot(villages[i].x - x, villages[i].z - z);
      if (d < bestD) { bestD = d; best = villages[i]; }
    }
    return best;
  }

  function spawnStructure(type, x, z, villageId = null) {
    if (structures.length >= 360) return null;
    x = clamp(x, -HALF + 1.4, HALF - 1.4);
    z = clamp(z, -HALF + 1.4, HALF - 1.4);
    if (sampleWater(x, z) > 0.16 || sampleLava(x, z) > 0.02) return null;
    for (let i = 0; i < structures.length; i++) {
      if (Math.hypot(structures[i].x - x, structures[i].z - z) < 1.65) return null;
    }
    // Gently flatten a small cozy pad for houses & campfires
    if (type === "house" || type === "campfire") {
      const cx = worldToGridX(x), cz = worldToGridZ(z);
      const targetH = sampleHeight(x, z);
      const rad = type === "house" ? 5 : 3;
      for (let dz = -rad; dz <= rad; dz++) {
        for (let dx = -rad; dx <= rad; dx++) {
          const gx = Math.round(cx + dx), gz = Math.round(cz + dz);
          if (!inGrid(gx, gz)) continue;
          const dist = Math.hypot(dx, dz) / rad;
          if (dist < 1) {
            const w = (1 - dist) * 0.55;
            const k = idx(gx, gz);
            h[k] = h[k] * (1 - w) + targetH * w;
          }
        }
      }
    }
    let era = 0;
    if (type === "campfire" || type === "cave") {
      const vv = villageId ? villages.find(v2 => v2.id === villageId) : findNearestVillage(x, z, 10.0);
      if (vv) { villageId = vv.id; era = vv.era; }
    }
    if (type === "house") {
      let v = villageId ? villages.find(vv => vv.id === villageId) : findNearestVillage(x, z, 10.0);
      if (!v) v = createVillage(x, z);
      villageId = v.id;
      era = v.era;
    }
    const st = {
      id: nextId++,
      type,
      x, z,
      yaw: (Math.random() - 0.5) * 1.4,
      era,
      villageId,
      hp: type === "cave" ? 260 : 120,
      occupants: 0,
      seed: Math.random()
    };
    structures.push(st);
    return st;
  }

  function spawnCanoe(x, z, villageId = null) {
    if (canoes.length >= 48) return null;
    x = clamp(x, -HALF + 1.0, HALF - 1.0);
    z = clamp(z, -HALF + 1.0, HALF - 1.0);
    // If placed near water, snap smoothly onto nearest water cell within 3.5 units
    if (sampleWater(x, z) < 0.10) {
      let bestX = x, bestZ = z, bestW = 0;
      for (let a = 0; a < 16; a++) {
        for (let r = 0.6; r <= 3.6; r += 0.6) {
          const tx = clamp(x + Math.cos(a * 0.39) * r, -HALF + 1, HALF - 1);
          const tz = clamp(z + Math.sin(a * 0.39) * r, -HALF + 1, HALF - 1);
          const wd = sampleWater(tx, tz);
          if (wd > bestW) { bestW = wd; bestX = tx; bestZ = tz; }
        }
      }
      if (bestW >= 0.08) { x = bestX; z = bestZ; }
    }
    const c = {
      id: nextId++,
      x, z,
      yaw: Math.random() * Math.PI * 2,
      vx: 0, vz: 0,
      riderId: null,
      villageId
    };
    canoes.push(c);
    return c;
  }

  function spawnAnthill(x, z) {
    if (anthills.length >= 32) return null;
    x = clamp(x, -HALF + 1.4, HALF - 1.4);
    z = clamp(z, -HALF + 1.4, HALF - 1.4);
    if (sampleWater(x, z) > 0.12 || sampleLava(x, z) > 0.02) return null;
    // Sculpt a tiny smooth sandy mound around the anthill
    const cx = worldToGridX(x), cz = worldToGridZ(z);
    for (let dz = -5; dz <= 5; dz++) {
      for (let dx = -5; dx <= 5; dx++) {
        const gx = Math.round(cx + dx), gz = Math.round(cz + dz);
        if (!inGrid(gx, gz)) continue;
        const d = Math.hypot(dx, dz) / 5.0;
        if (d < 1.0) {
          const k = idx(gx, gz);
          const bump = Math.cos(d * Math.PI * 0.5) * 0.38;
          h[k] = clamp(h[k] + bump, H_MIN, H_MAX);
          soilAmt[k] = Math.min(soilAmt[k], 0.25);
          grass[k] *= 0.4;
        }
      }
    }
    const ah = { id: nextId++, x, z, food: 4, spawnTimer: 1.5 };
    anthills.push(ah);
    // Spawn initial active worker ants
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const ant = spawnCreature("ant", x + Math.cos(a) * 0.65, z + Math.sin(a) * 0.65);
      if (ant) ant.homeId = ah.id;
    }
    return ah;
  }

  function spawnCreature(kind, x, z) {
    const spec = SPECIES_INFO[kind];
    if (!spec) return null;
    const cap = kind === "ant" ? 420 : 340;
    if (creatures.length >= cap) return null;
    x = clamp(x, -HALF + 0.8, HALF - 0.8);
    z = clamp(z, -HALF + 0.8, HALF - 0.8);
    let villageId = null, founded = null;
    if (kind === "human") {
      let v = findNearestVillage(x, z, 13.0);
      if (!v && sampleWater(x, z) < 0.12) { v = createVillage(x, z); founded = v; }
      if (v) villageId = v.id;
    }
    const cr = {
      id: nextId++,
      kind,
      x, z,
      y: sampleHeight(x, z) + (spec.fly ? 3.2 : 0),
      vx: 0, vz: 0,
      yaw: Math.random() * Math.PI * 2,
      hp: spec.hp,
      maxHp: spec.hp,
      age: 0,
      anim: Math.random() * 10,
      hunger: 0.2,
      thirst: 0.2,
      state: "roam",
      tx: x, tz: z,
      thinkTimer: Math.random() * 1.2,
      homeId: null,
      villageId,
      sheltered: false,
      blessTimer: 0,
      carrying: false,
      canoeId: null
    };
    creatures.push(cr);
    if (kind === "human") ensureHumanIdentity(cr);
    if (founded) { // v2.7 nace una tribu: fogata central, casitas en anillo, 2 companeros
      ensureTribeCamp(founded);
      for (let i = 0; i < 2; i++) {
        const a = Math.random() * Math.PI * 2;
        const mate = spawnCreature("human", x + Math.cos(a) * 1.6, z + Math.sin(a) * 1.6);
        if (mate) mate.villageId = founded.id;
      }
    }
    return cr;
  }

  // v2.4: SIN NUBES. Se pidio quitarlas: eran billboards 2D, no volumen
  // real, y no se disfraza lo que no se puede hacer. La herramienta Lluvia
  // sigue funcionando directa sobre el terreno (applyTool "rain").
  function spawnCloud(x, z, moisture = 0.65) { return null; }

  // ==================== CURATED WORLD GENERATORS ====================
  function applyWorldOpts(opts = {}) {
    if (opts.name) state.worldName = String(opts.name).trim().slice(0, 32) || state.worldName;
    if (opts.time === "dia") state.timeOfDay = 0.36;
    else if (opts.time === "atardecer") state.timeOfDay = 0.68;
    else if (opts.time === "noche") state.timeOfDay = 0.96;
    state.peaceful = opts.mode === "pacifico";
    const sizeF = opts.size === "pequeno" ? 0.72 : opts.size === "enorme" ? 1.28 : 1.0;
    if (sizeF !== 1.0) for (let k = 0; k < N; k++) {
      const surf = h[k] + water[k];
      h[k] = clamp(1.92 + (h[k] - 1.92) * sizeF, H_MIN, H_MAX);
      water[k] = Math.max(0, Math.min(WATER_MAX, surf - h[k]));
    }
    if (opts.life === "poca") {
      creatures = creatures.filter(c => c.kind === "human" || Math.random() < 0.4);
      plants = plants.filter(() => Math.random() < 0.6);
    } else if (opts.life === "mucha") {
      for (let i = 0; i < 140; i++) {
        const gx = (Math.random() * GRID) | 0, gz = (Math.random() * GRID) | 0, k = idx(gx, gz);
        const x = gridToWorldX(gx), z = gridToWorldZ(gz);
        if (water[k] > 0.3) spawnCreature("fish", x, z);
        else if (water[k] === 0 && grass[k] > 0.25) spawnCreature(["cow","horse","sheep","rabbit","bird"][(Math.random()*5)|0], x, z);
        if (creatures.length >= 90) break;
      }
      for (let i = 0; i < 160; i++) {
        const gx = (Math.random() * GRID) | 0, gz = (Math.random() * GRID) | 0, k = idx(gx, gz);
        if (water[k] === 0 && grass[k] > 0.3) spawnPlant(Math.random() < 0.7 ? "oak" : "flower", gridToWorldX(gx), gridToWorldZ(gz), 0.92);
        if (plants.length >= 560) break;
      }
    }
    const wantVillages = opts.villages === undefined ? villages.length : Math.max(0, Math.min(3, opts.villages | 0));
    if (wantVillages === 0) {
      villages = [];
      creatures = creatures.filter(c => c.kind !== "human");
      structures = structures.filter(st => st.type !== "house" && st.type !== "campfire" && st.type !== "creation");
    }
    let guard = 0;
    while (villages.length < wantVillages && guard++ < 40) {
      const gx = (GRID * 0.15 + Math.random() * GRID * 0.7) | 0;
      const gz = (GRID * 0.15 + Math.random() * GRID * 0.7) | 0, k = idx(gx, gz);
      const x = gridToWorldX(gx), z = gridToWorldZ(gz);
      if (water[k] > 0 || h[k] < 2.0 || h[k] > 6.0) continue;
      if (villages.some(v => Math.hypot(v.x - x, v.z - z) < 55)) continue;
      const v = createVillage(x, z);
      spawnStructure("house", x - 1.1, z + 0.4, v.id);
      spawnStructure("house", x + 1.2, z - 0.6, v.id);
      spawnStructure("campfire", x, z + 0.2, v.id);
      for (let i = 0; i < 6; i++) { const hu = spawnCreature("human", x + (Math.random()-0.5)*4, z + (Math.random()-0.5)*3.6); if (hu) hu.villageId = v.id; }
    }
    if (state.peaceful) {
      creatures = creatures.filter(c => c.kind !== "wolf" && c.kind !== "fox");
      for (const a of villages) for (const b of villages) if (a !== b) a.relations[b.id] = 80;
    }
  }

  function buildWorld(preset = "valle", opts = {}) {
    clearAllFields();
    // v3.0 semilla elegible (terreno reproducible) o aleatoria.
    let seedInt = (Math.random() * 1e9) | 0;
    if (opts.seed !== undefined && String(opts.seed).trim() !== "") {
      const str = String(opts.seed).trim(); let hh = 2166136261;
      for (let i = 0; i < str.length; i++) { hh ^= str.charCodeAt(i); hh = Math.imul(hh, 16777619); }
      seedInt = hh >>> 0;
    }
    state.seed = seedInt;
    const seed = (seedInt % 99700) / 100.0;
    const seed2 = ((seedInt >> 8) % 61300) / 100.0;
    state.worldName = preset === "archipielago" ? "Archipiélago Volcánico"
      : preset === "cumbres" ? "Cumbres Nevadas"
      : preset === "volcan" ? "Erupción Viva"
      : preset === "desierto" ? "Oasis Dorado"
      : preset === "selva" ? "Selva y Cascadas"
      : preset === "mapamundi" ? "Mapamundi" : "Valle Vivo";
    // v2.1: cada mundo abre con su luz propia (volcán al atardecer, desierto
    // a mediodía, selva de mañana húmeda).
    state.timeOfDay = preset === "volcan" ? 0.68 : preset === "desierto" ? 0.50
      : preset === "selva" ? 0.33 : preset === "cumbres" ? 0.40 : 0.36;

    // v2.4 MAPAMUNDI: generador de Antigravity (terrain-world-v1.js, 20
    // biomas/ecorregiones, continentes, rios tallados, semilla nueva cada vez)
    // adaptado a las alturas/campos reales del juego. Los demas mundos no
    // cambian: su terreno ya gusto y no se arriesga.
    // v2.8: TODOS los mundos listos usan la generacion/relieve Mapamundi
    // (continentes, rios, 20 biomas) con identidad propia encima.
    if (global.SandboxTerrainWorldV1) {
      const tw = global.SandboxTerrainWorldV1;
      const world = tw.generateWorld(seedInt, { width: GRID, height: GRID });
      for (let gz = 0; gz < GRID; gz++) for (let gx = 0; gx < GRID; gx++) {
        const k = idx(gx, gz), c = world.grid[k];
        const rel = c.height - tw.CONFIG.seaLevel;
        h[k] = clamp(1.92 + rel * (rel >= 0 ? 2.6 : 3.4), H_MIN, H_MAX);
        water[k] = h[k] < 1.92 ? Math.min(12, 1.92 - h[k]) : 0;
        const b = c.biome;
        // Playa de verdad solo pegada al agua; el resto del "beach" del modulo
        // (10-18% del mapa) se pinta segun humedad, sin bandas de arena.
        if (b === "beach" || b === "desert_hot") { soilAmt[k] = rel < 0.22 ? 0.08 : 0.30; grass[k] = rel < 0.22 ? 0 : c.moisture * 0.35; }
        else if (b === "desert_cold" || b === "steppe") { soilAmt[k] = 0.38; grass[k] = 0.30; }
        else if (b === "savanna" || b === "mediterranean") { soilAmt[k] = 0.55; grass[k] = 0.55; }
        else if (b === "grassland") { soilAmt[k] = 0.85; grass[k] = 0.80; }
        else if (b === "temperate_forest" || b === "cloud_forest") { soilAmt[k] = 0.90; grass[k] = 0.90; }
        else if (b === "rainforest" || b === "mangrove" || b === "wetland") { soilAmt[k] = 0.92; grass[k] = 0.95; }
        else if (b === "taiga") { soilAmt[k] = 0.70; grass[k] = 0.55; }
        else if (b === "tundra") { soilAmt[k] = 0.45; grass[k] = 0.25; }
        else if (b === "alpine") { soilAmt[k] = 0.20; grass[k] = 0.08; rockAmt[k] = 0.85; }
        else if (b === "volcanic") { soilAmt[k] = 0.15; grass[k] = 0.02; rockAmt[k] = 0.90; scorch[k] = 0.45; }
        else if (b === "glacier") { soilAmt[k] = 0.30; grass[k] = 0; rockAmt[k] = 0.35; }
        else { soilAmt[k] = 0.16; grass[k] = 0; } // oceano/arrecife: fondo marino
        if (rel > 2.6 && rockAmt[k] < 0.35) rockAmt[k] = 0.35;
        grass[k] *= clamp(1.15 - Math.max(0, h[k] - 7.0) * 0.16, 0, 1); // se ralea en altura
        if (water[k] > 0.05) grass[k] = 0;
        // NIEVE SOLO PUNTITAS: montanas mas altas y frias; abajo sin nieve,
        // ni tundra ni polos pintan nieve por bioma/latitud.
        snow[k] = (h[k] > 12.8 && c.temp < -2) ? Math.min(1.1, (h[k] - 12.8) * 0.30)
                : (h[k] > 14.5 && c.temp < 2) ? Math.min(0.8, 0.25 + (h[k] - 14.5) * 0.20) : 0;
        if (grass[k] > 0.08) grassTimer[k] = GRASS_GROW_SECONDS;
        soilWater[k] = water[k] > 0.05 ? SOIL_WATER_CAP : clamp(0.5 + c.moisture * 4.2, 0, SOIL_WATER_CAP);
        deepWater[k] = water[k] > 0.05 ? 6.0 : clamp(c.moisture * 5.0, 0, 6.0);
        temp[k] = c.temp;
      }
      // Erosion termica suave global (sin agujas) y recalculo de agua/orilla
      for (let pass = 0; pass < 2; pass++) {
        const src = Float32Array.from(h);
        for (let gz = 1; gz < GRID - 1; gz++) for (let gx = 1; gx < GRID - 1; gx++) {
          const k = idx(gx, gz);
          const avg = 0.25 * (src[k - 1] + src[k + 1] + src[k - GRID] + src[k + GRID]);
          const diff = src[k] - avg;
          if (Math.abs(diff) > 0.85) h[k] = src[k] - diff * 0.22;
        }
      }
      for (let gz = 0; gz < GRID; gz++) for (let gx = 0; gx < GRID; gx++) {
        const k = idx(gx, gz);
        water[k] = h[k] < 1.92 ? Math.min(12, 1.92 - h[k]) : 0;
        if (water[k] > 0.05) { grass[k] = 0; snow[k] = 0; }
        // Orilla de arena estrecha y rota por ruido, solo junto al agua
        const shoreJ = Math.abs(h[k] - 1.92) < 0.9 ? (fbm(gridToWorldX(gx) * 0.05 + 5.0, gridToWorldZ(gz) * 0.05 + 9.0, 3) - 0.5) * 0.4 : 0;
        const sd = h[k] - 1.92 + shoreJ;
        if (sd > -0.55 && sd < 0.42 && rockAmt[k] < 0.55) {
          const sandF = clamp(1 - Math.abs(sd - 0.02) / 0.5, 0, 1);
          soilAmt[k] = soilAmt[k] * (1 - sandF) + 0.05 * sandF;
          grass[k] *= 1 - sandF * 0.92;
        }
      }
      // v2.8 identidad de cada mundo sobre la base Mapamundi
      if (preset !== "mapamundi") {
        for (let k = 0; k < N; k++) {
          if (preset === "archipielago") { h[k] = clamp(h[k] - 1.35, H_MIN, H_MAX); } // mas mar, islas
          else if (preset === "cumbres") { if (h[k] > 1.92) h[k] = clamp(1.92 + (h[k] - 1.92) * 1.38, H_MIN, H_MAX); temp[k] -= 9; }
          else if (preset === "desierto") { temp[k] += 11; if (h[k] < 2.7) h[k] = clamp(h[k] + 0.95, H_MIN, H_MAX); if (water[k] <= 0.05) { grass[k] *= 0.12; soilAmt[k] = Math.min(soilAmt[k], 0.10); soilWater[k] *= 0.25; deepWater[k] *= 0.3; } }
          else if (preset === "selva") { temp[k] += 5; if (water[k] <= 0.05 && h[k] < 9) { grass[k] = clamp(Math.max(grass[k], 0.82), 0, 1); soilAmt[k] = Math.max(soilAmt[k], 0.88); soilWater[k] = SOIL_WATER_CAP; } }
          else if (preset === "volcan") { temp[k] += 6; if (h[k] > 5.0) { rockAmt[k] = Math.max(rockAmt[k], 0.85); scorch[k] = Math.max(scorch[k], 0.45); grass[k] *= 0.25; } }
          else if (preset === "valle") { if (water[k] <= 0.05 && h[k] > 2.0 && h[k] < 7.0) grass[k] = clamp(Math.max(grass[k], 0.62), 0, 1); }
        }
        for (let k = 0; k < N; k++) {
          water[k] = h[k] < 1.92 ? Math.min(12, 1.92 - h[k]) : (preset === "desierto" ? Math.min(water[k], 0.0) : water[k]);
          if (h[k] >= 1.92 && preset === "archipielago") water[k] = 0;
          if (water[k] > 0.05) { grass[k] = 0; snow[k] = 0; }
          if (preset === "cumbres" && h[k] > 11.5 && water[k] <= 0.05) snow[k] = Math.max(snow[k], clamp((h[k] - 11.5) * 0.28, 0, 1.1)); // puntitas
          if (preset === "desierto" || preset === "selva" || preset === "volcan") snow[k] = h[k] > 15.5 ? snow[k] : 0;
        }
        if (preset === "volcan") { // volcan activo en la cumbre de tierra mas alta
          let bk = -1, bh = -99;
          for (let gz = 30; gz < GRID - 30; gz += 3) for (let gx = 30; gx < GRID - 30; gx += 3) {
            const k = idx(gx, gz);
            if (water[k] <= 0.05 && h[k] > bh) { bh = h[k]; bk = k; }
          }
          if (bk >= 0) {
            const vx = gridToWorldX(bk % GRID), vz = gridToWorldZ((bk / GRID) | 0);
            volcanoes.push({ x: vx, z: vz, power: 1.5, timer: 0.8, eruptTimer: 4.0, erupting: 0 });
            const cx = worldToGridX(vx), cz = worldToGridZ(vz);
            for (let dz = -4; dz <= 4; dz++) for (let dx = -4; dx <= 4; dx++) {
              if (dx * dx + dz * dz <= 16 && inGrid(Math.round(cx + dx), Math.round(cz + dz))) {
                const kk = idx(Math.round(cx + dx), Math.round(cz + dz));
                lava[kk] = Math.max(lava[kk], 1.1); water[kk] = 0; grass[kk] = 0; snow[kk] = 0;
              }
            }
          }
        }
      }
      // Vida segun bioma (intentos aleatorios, spawnPlant valida agua/choques)
      for (let i = 0; i < 900; i++) {
        const gx = (Math.random() * GRID) | 0, gz = (Math.random() * GRID) | 0, k = idx(gx, gz);
        if (water[k] > 0.05) continue;
        const b = world.grid[k].biome, x = gridToWorldX(gx), z = gridToWorldZ(gz);
        const type = preset === "desierto" ? (water[k] > 0.05 ? null : (Math.random() < 0.75 ? "cactus" : "palm"))
          : preset === "selva" ? (Math.random() < 0.55 ? "palm" : "oak")
          : (b === "taiga" || b === "tundra" || b === "cloud_forest") ? "pine"
          : (b === "desert_hot" || b === "desert_cold") ? "cactus"
          : (b === "beach" || b === "mangrove" || b === "rainforest") ? (Math.random() < 0.5 ? "palm" : "oak")
          : (b === "grassland" || b === "mediterranean") ? (Math.random() < 0.4 ? "flower" : "oak")
          : (b === "temperate_forest" || b === "savanna" || b === "wetland") ? "oak" : null;
        if (type && Math.random() < world.grid[k].vegDensity + 0.15) spawnPlant(type, x, z, 0.92);
        if (plants.length >= 420) break;
      }
      // Aldea en tierra verde habitable, no en el centro a ciegas
      let vx = 0, vz = 0, found = false;
      for (let i = 0; i < 6000 && !found; i++) {
        const gx = (GRID * 0.22 + Math.random() * GRID * 0.56) | 0;
        const gz = (GRID * 0.22 + Math.random() * GRID * 0.56) | 0, k = idx(gx, gz);
        if (water[k] === 0 && (grass[k] > 0.45 || preset === "desierto") && h[k] > 2.0 && h[k] < 5.2 && snow[k] === 0) {
          vx = gridToWorldX(gx); vz = gridToWorldZ(gz); found = true;
        }
      }
      if (found) {
        const v = createVillage(vx, vz);
        spawnStructure("house", vx - 1.1, vz + 0.4, v.id);
        spawnStructure("house", vx + 1.2, vz - 0.6, v.id);
        spawnStructure("campfire", vx, vz + 0.2, v.id);
        for (let i = 0; i < 6; i++) {
          const hu = spawnCreature("human", vx + (Math.random() - 0.5) * 4.0, vz + (Math.random() - 0.5) * 3.6);
          if (hu) hu.villageId = v.id;
        }
        spawnAnthill(vx + 3.2, vz + 2.4);
      }
      for (let i = 0; i < 260; i++) {
        const gx = (Math.random() * GRID) | 0, gz = (Math.random() * GRID) | 0, k = idx(gx, gz);
        const x = gridToWorldX(gx), z = gridToWorldZ(gz), b = world.grid[k].biome;
        if (water[k] > 0.25 && Math.random() < 0.3) spawnCreature("fish", x, z);
        else if (water[k] === 0 && grass[k] > 0.3 && snow[k] === 0 && Math.random() < world.grid[k].faunaDensity * 0.35) {
          spawnCreature(["cow", "horse", "sheep", "rabbit", "fox", "bird"][(Math.random() * 6) | 0], x, z);
        }
        if (creatures.length >= 46) break;
      }
      applyWorldOpts(opts);
      return;
    }

    for (let gz = 0; gz < GRID; gz++) {
      for (let gx = 0; gx < GRID; gx++) {
        const k = idx(gx, gz);
        const x = gridToWorldX(gx);
        const z = gridToWorldZ(gz);
        const nx = (gx / GRID) * 3.8;
        const nz = (gz / GRID) * 3.8;
        const n = fbm(nx + 4.2, nz + 1.9, 4);

        let elev = 1.6;
        let sm = 0.55;
        let rm = 0.0;

        if (preset === "valle") {
          // Matches our approved design sheet:
          // - High snow-capped mountain range in upper-center
          // - Lush turquoise lake on upper-left feeding a winding river to the lower-right bay
          // - Cozy fertile green valley on lower-left for the village + hillside cave
          // - Warm sandy central-bottom beach with cactus & anthill
          // - Active smooth volcano on mid-right pouring lava toward the bay
          elev = 2.0 + n * 1.35;

          // Upper-center snowy mountain range
          const dMt1 = Math.hypot((x - 1.5) * 0.85, (z + 8.5) * 1.15);
          const dMt2 = Math.hypot((x - 6.0) * 1.1, (z + 6.5) * 1.1);
          elev += Math.max(0, 1 - dMt1 / 7.8) ** 1.65 * 5.2;
          elev += Math.max(0, 1 - dMt2 / 5.5) ** 1.7 * 3.3;

          // Left hillside for cave & forest ridge
          const dHillL = Math.hypot(x + 11.2, z + 1.8);
          elev += Math.max(0, 1 - dHillL / 5.6) ** 1.7 * 2.2;

          // Upper-left turquoise lake basin
          const dLake = Math.hypot((x + 6.8) * 0.9, (z + 4.8) * 1.1);
          if (dLake < 5.2) elev -= Math.cos((dLake / 5.2) * Math.PI * 0.5) * 2.0;

          // Winding river from lake (-6.8,-4.8) down to lower-right bay (+4,+10)
          const tRiv = clamp((z + 5.0) / 17.0, 0, 1);
          const rx = -6.2 + tRiv * 10.5 + Math.sin(tRiv * 5.2) * 2.1;
          const dRiv = Math.abs(x - rx);
          if (z > -5.5 && z < 13.5 && dRiv < 2.2) {
            elev -= Math.cos((dRiv / 2.2) * Math.PI * 0.5) * 1.55;
          }

          // Lower-right ocean bay
          const dBay = Math.hypot((x - 7.5) * 0.72, (z - 10.5) * 1.05);
          if (dBay < 8.5) elev -= Math.cos((dBay / 8.5) * Math.PI * 0.5) * 2.15;

          // Active Volcano on mid-right (+9.5, -0.8) with carved lava channel toward bay
          const dVol = Math.hypot(x - 9.5, z + 0.8);
          if (dVol < 5.6) {
            const ridge = 0.85 + 0.30 * fbm(x * 0.75 + 2.0, z * 0.75 + 1.0, 3);
            const cone = Math.max(0, 1 - dVol / 5.6) ** 1.35 * 4.8 * ridge;
            const crater = dVol < 1.35 ? (1 - dVol / 1.35) * 1.25 : 0;
            // Subtle lava gully facing south-southwest toward bay
            const gully = (z > -0.8 && Math.abs((x - 9.5) + (z + 0.8) * 0.25) < 0.75 && dVol > 0.9) ? 0.55 : 0;
            elev += cone - crater - gully;
            if (dVol < 5.1) rm = Math.max(rm, clamp((1 - dVol / 5.1) * 1.25, 0, 1));
          }

          // Material zones (smooth organic curved sandy cove, fertile valley soil, rocky peaks)
          const dBeach = Math.hypot((x + 0.6) * 0.85, (z - 7.4) * 1.05) + (n - 0.5) * 2.6;
          if (elev < 2.08 || dBeach < 4.9) sm = 0.08; // organic sandy beaches & cove
          else if (elev > 4.4) { sm = 0.12; rm = Math.max(rm, clamp((elev - 4.1) / 2.0, 0, 1)); }
          else sm = 0.85;
        } else if (preset === "archipielago") {
          elev = 0.7 + n * 0.9;
          const islands = [[-6.5, -5.0, 6.2, 3.0], [6.5, -3.5, 5.8, 4.6], [-2.5, 6.5, 6.8, 3.2], [7.8, 7.2, 4.8, 2.4]];
          for (const [ix, iz, ir, ih] of islands) {
            const d = Math.hypot(x - ix, z - iz);
            if (d < ir) elev += Math.cos((d / ir) * Math.PI * 0.5) ** 1.4 * ih;
          }
          // Crater on NE island
          const dv = Math.hypot(x - 6.5, z + 3.5);
          if (dv < 1.3) elev -= (1 - dv / 1.3) * 1.1;
          if (dv < 4.2) rm = clamp((1 - dv / 4.2) * 0.9, 0, 1);
          sm = elev > 2.25 && elev < 4.5 ? 0.82 : 0.12;
        } else if (preset === "volcan") {
          // v2.1 ERUPCIÓN VIVA: llanura de basalto y ceniza, cono grande con
          // cráter y barrancas radiales, cono chico y río de lava al sur.
          elev = 1.55 + n * 0.75;
          const coneAt = (cx0, cz0, r0, h0) => {
            const d = Math.hypot(x - cx0, z - cz0);
            if (d >= r0) return;
            const ang = Math.atan2(z - cz0, x - cx0);
            const gully = Math.pow(Math.max(0, Math.sin(ang * 7.0 + fbm(x * 0.35, z * 0.35, 2) * 3.0)), 3.0);
            const ridge = 0.88 + 0.24 * fbm(x * 0.55 + 6.0, z * 0.55 + 2.0, 3);
            elev += Math.max(0, 1 - d / r0) ** 1.30 * h0 * ridge
              - gully * Math.max(0, 1 - d / r0) * 1.15
              - (d < r0 * 0.20 ? (1 - d / (r0 * 0.20)) * h0 * 0.30 : 0);
            rm = Math.max(rm, clamp(1.15 - d / r0, 0, 1));
          };
          coneAt(2.0, -2.0, 9.5, 7.6);
          coneAt(-10.5, 7.5, 5.6, 4.1);
          coneAt(11.5, 8.5, 4.6, 3.0);
          // Canal de lava del cráter grande hacia el sur
          const dChan = Math.abs((x - 2.0) - Math.sin((z + 2.0) * 0.35) * 1.3);
          if (z > -2.0 && z < 13.0 && dChan < 1.15) elev -= Math.cos((dChan / 1.15) * Math.PI * 0.5) * 1.05;
          // Laguna fría al noroeste para el contraste lava/agua
          const dLag = Math.hypot((x + 11.0) * 0.9, (z + 8.0) * 1.1);
          if (dLag < 4.6) elev -= Math.cos((dLag / 4.6) * Math.PI * 0.5) * 1.9;
          sm = elev > 3.1 ? 0.06 : 0.30; // ceniza y tierra pobre en las faldas
        } else if (preset === "desierto") {
          // v2.1 OASIS DORADO: dunas en crestas suaves, mesa rocosa y oasis.
          const duneWarp = fbm(x * 0.06 + 4.0, z * 0.06 + 9.0, 3) * 5.0;
          const dOasis0 = Math.hypot((x + 4.5) * 0.92, (z - 3.5) * 1.08);
          const duneAmp = clamp((dOasis0 - 3.0) / 5.0, 0.12, 1.0); // calma junto al oasis
          elev = 2.55 + Math.pow(0.5 + 0.5 * Math.sin((x * 0.55 + z * 0.20 + duneWarp) * 1.15), 1.6) * 2.1 * duneAmp + n * 0.55;
          const dMesa = Math.hypot((x - 8.5) * 0.85, (z + 6.5) * 1.1);
          if (dMesa < 6.4) {
            const mesa = clamp((6.4 - dMesa) / 1.8, 0, 1);
            elev = Math.max(elev, 2.6 + mesa * mesa * (3 - 2 * mesa) * 4.6);
            rm = Math.max(rm, mesa * 0.9);
          }
          const dOasis = Math.hypot((x + 4.5) * 0.92, (z - 3.5) * 1.08);
          if (dOasis < 5.4) elev -= Math.cos((dOasis / 5.4) * Math.PI * 0.5) * 3.9;
          sm = dOasis < 6.6 ? 0.78 : 0.05; // solo el anillo del oasis es fértil
        } else if (preset === "selva") {
          // v2.1 SELVA Y CASCADAS: meseta norte, río en cañón serpenteante
          // que baja a una poza, colinas verdes por todos lados.
          elev = 2.7 + n * 1.7;
          if (z < -5.0) elev += clamp((-5.0 - z) / 6.0, 0, 1) * 3.4; // meseta
          const tR = clamp((z + 11.0) / 24.0, 0, 1);
          const rx2 = Math.sin(tR * 6.4) * 4.6 - 1.0;
          const dRiv2 = Math.abs(x - rx2);
          if (dRiv2 < 2.5) elev -= Math.cos((dRiv2 / 2.5) * Math.PI * 0.5) * 2.5;
          const dPool = Math.hypot((x - 2.5) * 0.9, (z - 9.5) * 1.05);
          if (dPool < 5.2) elev -= Math.cos((dPool / 5.2) * Math.PI * 0.5) * 2.2;
          const dHill2 = Math.hypot(x - 10.5, z - 1.0);
          elev += Math.max(0, 1 - dHill2 / 6.0) ** 1.6 * 3.0;
          sm = elev > 5.6 ? 0.35 : 0.92;
          if (elev > 5.6) rm = Math.max(rm, clamp((elev - 5.2) / 2.4, 0, 1));
        } else {
          // Cumbres Nevadas
          elev = 2.4 + n * 1.8;
          const peaks = [[-7, -7, 8, 5.2], [6, -6, 8.5, 5.8], [0, 2, 7.5, 4.0]];
          for (const [px, pz, pr, ph] of peaks) {
            const d = Math.hypot(x - px, z - pz);
            if (d < pr) elev += Math.max(0, 1 - d / pr) ** 1.5 * ph;
          }
          const dVal = Math.hypot(x + 1.5, z - 8.5);
          if (dVal < 6.5) elev -= Math.cos((dVal / 6.5) * Math.PI * 0.5) * 2.1;
          rm = clamp((elev - 4.0) / 2.4, 0, 1);
          sm = elev > 2.1 && elev < 4.6 ? 0.8 : 0.15;
        }

        // v1.6: tierras nuevas alrededor del mundo original (que queda en el centro).
        // Fuera del cuadrado original aparecen cordilleras altas, valles y cuencas profundas.
        // v2.0 biomas naturales: clima coherente a gran escala (humedad y
        // temperatura), cordilleras solo donde la cresta es alta y cuencas
        // lacustres poco frecuentes. Nada de manchas de nieve/lagos al azar.
        // v2.2 MAPAMUNDI: biomas por latitud (z), altura y humedad.
        const lat = clamp(z / HALF, -1, 1);       // -1 polo norte .. 0 ecuador .. 1 polo sur
        const absLat = Math.abs(lat);
        const moistNoise = fbm(x * 0.011 + 31.7 + seed, z * 0.011 + 17.3 + seed2, 3);
        const tempNoise  = fbm(x * 0.009 + 53.1 + seed2, z * 0.009 + 41.9 + seed, 3);
        // Humedad: ecuador muy humedo, cinturon subtropical seco (~0.34),
        // templado medio (~0.65), polos secos.
        const latMoist = clamp(0.92 - Math.exp(-Math.pow((absLat - 0.34) / 0.16, 2)) * 0.62
          - clamp((absLat - 0.72) / 0.28, 0, 1) * 0.38 + clamp((absLat - 0.55) / 0.2, 0, 1) * clamp((0.85 - absLat) / 0.2, 0, 1) * 0.18, 0.05, 1);
        let moistN = clamp(latMoist * 0.72 + moistNoise * 0.42, 0, 1);
        let tempN  = clamp((1.0 - absLat * 1.08) * 0.78 + tempNoise * 0.34, 0, 1); // ecuador calido, polos frios
        // v2.1: clima propio de cada mundo en todo el mapa enorme.
        if (preset === "desierto") { moistN = clamp(moistN - 0.34, 0, 1); tempN = clamp(tempN + 0.30, 0, 1); }
        else if (preset === "selva") { moistN = clamp(moistN + 0.34, 0, 1); tempN = clamp(tempN + 0.12, 0, 1); }
        else if (preset === "volcan") { moistN = clamp(moistN - 0.10, 0, 1); tempN = clamp(tempN + 0.14, 0, 1); }
        else if (preset === "cumbres") { tempN = clamp(tempN - 0.30, 0, 1); }
        else if (preset === "archipielago") { moistN = clamp(moistN + 0.16, 0, 1); }
        const edgeDist = Math.max(Math.abs(x), Math.abs(z));
        const outerRaw = clamp((edgeDist - 13.5) / 14.0, 0, 1);
        const outerT = outerRaw * outerRaw * (3 - 2 * outerRaw);
        if (outerT > 0) {
          // Domain-warp: deforma las coordenadas para cordilleras y valles
          // orgánicos que serpentean, sin círculos ni anillos concéntricos.
          const warpX = x + (fbm(x * 0.008 + seed, z * 0.008 + seed2, 3) - 0.5) * 74.0;
          const warpZ = z + (fbm(x * 0.008 + seed2 + 40.0, z * 0.008 + seed + 40.0, 3) - 0.5) * 74.0;
          const continent = fbm(warpX * 0.014 + 11.3 + seed, warpZ * 0.014 + 7.1 + seed2, 4);
          const hills = fbm(warpX * 0.045 + 3.7 + seed2, warpZ * 0.045 + 9.2 + seed, 3);
          const ridgeN = 1 - Math.abs(2 * fbm(warpX * 0.020 + 23.5 + seed, warpZ * 0.020 + 5.5 + seed2, 3) - 1);
          const mmRaw = clamp((ridgeN - 0.66) / 0.34, 0, 1);
          const mountainMask = mmRaw * mmRaw * (3 - 2 * mmRaw); // v2.3 cordilleras anchas y redondeadas
          const basinN = fbm(warpX * 0.016 + 71.0 + seed2, warpZ * 0.016 + 63.0 + seed, 3);
          const basinMask = clamp((0.385 - basinN) / 0.18, 0, 1);
          // v2.2: continentes sobre un oceano continuo (como un mapamundi):
          // bajo el umbral continental hay fondo marino que baja suave,
          // sobre el, costa baja que sube a llanuras y cordilleras tierra adentro.
          const seaThr = preset === "archipielago" ? 0.42 : preset === "selva" ? 0.355
            : preset === "volcan" ? 0.40 : preset === "cumbres" ? 0.37 : 0.37;
          const landT = clamp((continent - seaThr) / 0.15, 0, 1);
          const landS = landT * landT * (3 - 2 * landT);
          let outer = 1.92
            - (1 - landS) * (1.1 + clamp((seaThr - continent) * 5.2, 0, 2.6))   // oceano y plataforma
            + landS * (0.55 + clamp((continent - seaThr - 0.09) * 4.4, 0, 1.9) + (hills - 0.5) * 1.15)
            + mountainMask * mountainMask * (5.5 + ridgeN * 4.5) * landS       // montanas solo en tierra
            - basinMask * basinMask * 3.0 * landS;                             // cuencas/lagos tierra adentro
          elev = elev * (1 - outerT) + outer * outerT;
          // Suelo segun clima: arido = arena/tierra seca, humedo = tierra fertil.
          const climateSoil = clamp(0.10 + clamp((moistN - 0.16) / 0.52, 0, 1) * 0.85, 0.08, 0.92);
          sm = sm * (1 - outerT) + climateSoil * outerT;
          if (elev > 5.2) { rm = Math.max(rm, clamp((elev - 4.6) / 3.2, 0, 1)); sm = Math.min(sm, 0.35); }
          // v2.1: el mapa enorme deja de ser genérico; cada mundo tiene su
          // geografía lejana (conos, dunas, selva, islas o cordillera).
          if (preset === "volcan") {
            const farCones = [[72, -58, 46, 10.5], [-98, 62, 38, 8.6], [34, 124, 52, 9.4], [-64, -124, 42, 9.0], [132, 44, 40, 8.2]];
            for (const [cx0, cz0, r0, h0] of farCones) {
              const d = Math.hypot(x - cx0, z - cz0);
              if (d < r0) {
                const ang = Math.atan2(z - cz0, x - cx0);
                const gully = Math.pow(Math.max(0, Math.sin(ang * 9.0 + 1.7)), 3.0);
                elev += (Math.max(0, 1 - d / r0) ** 1.30 * h0 - gully * Math.max(0, 1 - d / r0) * 2.2
                  - (d < r0 * 0.16 ? (1 - d / (r0 * 0.16)) * h0 * 0.30 : 0)) * outerT;
                rm = Math.max(rm, clamp(1.2 - d / r0, 0, 1));
                sm = Math.min(sm, 0.22);
              }
            }
            elev += mountainMask * mountainMask * 1.5 * outerT;
            sm = Math.min(sm, 0.40); // ceniza/tierra pobre en todo el mundo volcánico
          } else if (preset === "desierto") {
            const duneWarp2 = fbm(x * 0.008 + 4.0, z * 0.008 + 9.0, 3) * 60.0;
            const dunes = 2.7 + Math.pow(0.5 + 0.5 * Math.sin((x * 0.055 + z * 0.020 + duneWarp2) * 1.15), 1.6) * 3.4;
            const mesaN = fbm(x * 0.010 + 87.0, z * 0.010 + 33.0, 3);
            const mesa = clamp((mesaN - 0.62) / 0.10, 0, 1);
            elev = elev * (1 - outerT) + Math.max(dunes, 2.7 + mesa * mesa * 6.5) * outerT;
            sm = Math.min(sm, basinMask > 0.55 ? 0.75 : 0.06); // oasis raros
            elev -= basinMask * basinMask * 2.3 * outerT; // cuenca con agua
            if (mesa > 0.4) rm = Math.max(rm, mesa * 0.85);
          } else if (preset === "selva") {
            const riverN = Math.abs(fbm(x * 0.012 + 47.0, z * 0.012 + 21.0, 3) - 0.5);
            const channel = clamp((0.045 - riverN) / 0.045, 0, 1);
            elev -= channel * channel * 2.6 * outerT; // red de ríos en cañón
            elev += mountainMask * mountainMask * 1.6 * outerT;
            sm = Math.max(sm, 0.88);
          } else if (preset === "archipielago") {
            elev -= 1.85 * outerT; // mar entre islas lejanas
            const isleN = fbm(x * 0.016 + 59.0, z * 0.016 + 15.0, 4);
            elev += clamp((isleN - 0.52) / 0.20, 0, 1) ** 1.5 * 5.6 * outerT;
          } else if (preset === "cumbres") {
            elev += mountainMask * mountainMask * 4.2 * outerT; // cordillera seria
          }
        }
        // v1.6: mas altitud y mas profundidad en todo el mapa (escala sobre el nivel del mar)
        elev = Math.max(-9.5, 1.92 + (elev - 1.92) * 1.34); // v2.3 relieve suave, sin agujas
        h[k] = clamp(elev, H_MIN, H_MAX);
        soilAmt[k] = clamp(sm, 0, 1);
        rockAmt[k] = clamp(rm, 0, 1);

        // Fill natural sea/lake level at y = 1.92
        const seaLevel = preset === "archipielago" ? 2.15 : preset === "desierto" ? 1.55 : preset === "volcan" ? 1.78 : 1.92;
        if (h[k] < seaLevel) {
          water[k] = Math.min(12.0, seaLevel - h[k]);
          soilWater[k] = sm >= 0.35 ? SOIL_WATER_CAP : 0;
          deepWater[k] = sm >= 0.35 ? 6.0 : 0;
        } else {
          // v2.0: pasto segun humedad, temperatura y altura (pradera humeda,
          // pastizal seco, tundra alta), con variacion organica, no verde parejo.
          const patch = fbm(x * 0.08 + 91.0, z * 0.08 + 77.0, 3);
          const moistHere = clamp(clamp((moistN - 0.16) / 0.52, 0, 1) * 1.1 - Math.max(0, h[k] - 4.5) * 0.05, 0, 1);
          soilWater[k] = clamp(0.6 + moistHere * 3.6, 0, SOIL_WATER_CAP);
          deepWater[k] = clamp(moistHere * 4.5, 0, 6.0);
          const warmth = clamp(clamp((tempN - 0.16) / 0.52, 0, 1) * 1.25 - Math.max(0, h[k] - 5.0) * 0.10, 0, 1);
          let g = clamp((moistHere - 0.18) * 1.55, 0, 1) * clamp(warmth * 1.5, 0.12, 1);
          g *= clamp(1.15 - Math.max(0, h[k] - 6.0) * 0.22, 0, 1); // se ralea en altura
          g *= 0.86 + patch * 0.28;                                   // claros suaves, sin manchas
          if (sm < 0.30) g *= 0.25;                                   // arena casi sin pasto
          grass[k] = clamp(g, 0, 1);
          if (grass[k] > 0.08) grassTimer[k] = GRASS_GROW_SECONDS;
        }

        // v2.2 ORILLAS: banda de arena continua alrededor de mar y lagos
        // (ancho con jitter organico, sin anillos perfectos ni manchas).
        const shoreJitter = (fbm(x * 0.05 + 5.0, z * 0.05 + 9.0, 3) - 0.5) * 0.55;
        const shoreDist = h[k] - seaLevel + shoreJitter;
        if (shoreDist > -0.85 && shoreDist < 0.62 && rockAmt[k] < 0.55) {
          const sandF = clamp(1 - Math.abs(shoreDist - 0.02) / 0.72, 0, 1);
          soilAmt[k] = soilAmt[k] * (1 - sandF) + 0.04 * sandF;  // arena
          grass[k] *= 1 - sandF * 0.92;
          if (h[k] > seaLevel) soilWater[k] = Math.min(soilWater[k], 1.2);
        }
        // Fondo marino: arena clara en lo somero, fango oscuro en lo profundo
        if (h[k] < seaLevel - 0.85) {
          const deepF = clamp((seaLevel - 0.85 - h[k]) / 3.2, 0, 1);
          soilAmt[k] = 0.10 + deepF * 0.55;
          grass[k] = 0;
        }
        // v2.4 NIEVE SOLO PUNTITAS: linea alta segun mundo, la latitud solo
        // la baja un poco; abajo sin nieve y sin casquetes hasta la costa.
        const snowLine = (preset === "cumbres" ? 19.0 : preset === "selva" ? 18.0
          : (preset === "volcan" || preset === "desierto") ? 18.0 : 16.0)
          + (clamp((tempN - 0.16) / 0.52, 0, 1) - 0.5) * 1.0
          - absLat * absLat * 1.2;
        if (h[k] > snowLine) {
          snow[k] = clamp((h[k] - snowLine) * 0.22, 0, 1.1); // blanco fuerte solo en la cima
          grass[k] *= clamp(1 - (h[k] - snowLine) * 0.40, 0.05, 1);
        }
        temp[k] = state.ambientTemp - h[k] * 5.0;
      }
    }

    // v2.1 helpers de siembra de mundos
    const fillLavaDisc = (lx, lz, rCells, amt) => {
      const vx0 = worldToGridX(lx), vz0 = worldToGridZ(lz);
      for (let dz = -rCells; dz <= rCells; dz++) for (let dx = -rCells; dx <= rCells; dx++) {
        if (dx * dx + dz * dz <= rCells * rCells && inGrid(Math.round(vx0 + dx), Math.round(vz0 + dz))) {
          const kk = idx(Math.round(vx0 + dx), Math.round(vz0 + dz));
          lava[kk] = Math.max(lava[kk], amt); water[kk] = 0; grass[kk] = 0; snow[kk] = 0;
        }
      }
    };
    const scatterPlants = (type, count, cx0, cz0, spread, scale0) => {
      const tries = count * 3;
      for (let i = 0; i < tries && count > 0; i++) {
        if (spawnPlant(type, cx0 + (Math.random() - 0.5) * spread, cz0 + (Math.random() - 0.5) * spread, scale0)) count--;
      }
    };
    const addVolcano = (vx0, vz0, power, firstIn) => {
      volcanoes.push({ x: vx0, z: vz0, power, timer: 0.8, eruptTimer: firstIn, erupting: 0 });
    };

    // Active volcano vent + initial glowing lava river flowing down the gully
    if (preset === "valle") {
      addVolcano(9.5, -0.8, 1.0, 14.0);
      const vx = worldToGridX(9.5), vz = worldToGridZ(-0.8);
      for (let dz = -3; dz <= 16; dz++) for (let dx = -4; dx <= 3; dx++) {
        const inCrater = (dx * dx + dz * dz <= 9);
        const inStream = (dz > 1 && Math.abs(dx + dz * 0.22) < 1.35);
        if (inCrater || inStream) {
          const gx = Math.round(vx + dx), gz = Math.round(vz + dz);
          if (inGrid(gx, gz)) lava[idx(gx, gz)] = inCrater ? 0.72 : 0.35;
        }
      }

      // Cozy village on lower-left green valley (matching design sheet!)
      const v = createVillage(-9.2, 5.2);
      spawnStructure("house", -10.2, 5.5, v.id);
      spawnStructure("house", -7.2, 4.0, v.id);
      spawnStructure("house", -7.4, 7.2, v.id);
      spawnStructure("campfire", -8.8, 5.7, v.id);
      spawnStructure("cave", -11.0, 1.0, v.id);

      // Humans inhabiting the village
      for (let i = 0; i < 6; i++) {
        const hu = spawnCreature("human", -9.0 + (Math.random() - 0.5) * 4.5, 5.4 + (Math.random() - 0.5) * 4.0);
        if (hu) hu.villageId = v.id;
      }

      // Canoe on the river / bay
      spawnCanoe(2.2, 8.8, v.id);

      // Anthill on dry warm sandy beach
      spawnAnthill(-2.2, 6.2);

      // Lush flora matching terrain zones
      const oakSpots = [[-12.2, 4.2], [-12.5, 7.5], [-5.2, 1.6], [-11.5, -9.2], [-2.5, -8.5], [-4.8, 6.2], [2.5, -1.8]];
      for (const [tx, tz] of oakSpots) spawnPlant("oak", tx, tz, 0.92);
      const pineSpots = [[-9.2, 2.5], [-11.5, 6.0], [-4.0, -9.8], [0.5, -4.5], [5.8, -10.2]];
      for (const [tx, tz] of pineSpots) spawnPlant("pine", tx, tz, 0.95);
      const palmSpots = [[8.4, 6.2], [11.8, 4.5], [-0.4, 9.8]];
      for (const [tx, tz] of palmSpots) spawnPlant("palm", tx, tz, 0.9);
      const cactusSpots = [[-3.2, 7.8], [-1.0, 8.2], [-2.4, 9.4]];
      for (const [tx, tz] of cactusSpots) spawnPlant("cactus", tx, tz, 0.9);
      for (let i = 0; i < 18; i++) {
        spawnPlant("flower", -11.5 + Math.random() * 7.5, 3.0 + Math.random() * 6.5, 0.95);
      }

      // Proportional animated wildlife
      spawnCreature("cow", -0.8, 0.8);
      spawnCreature("cow", -1.8, 1.3);
      spawnCreature("horse", 0.6, 0.6);
      spawnCreature("horse", 2.8, 3.8);
      spawnCreature("sheep", -4.8, 3.6);
      spawnCreature("sheep", -5.6, 4.4);
      spawnCreature("fox", 4.0, 2.2);
      spawnCreature("rabbit", 4.5, 5.0);
      spawnCreature("rabbit", -5.2, 8.2);
      spawnCreature("wolf", 2.8, -4.2);
      spawnCreature("bird", -3.0, -3.5);
      spawnCreature("bird", 5.5, 1.5);
      spawnCreature("bird", -8.0, 2.0);
      spawnCreature("fish", -6.5, -4.8);
      spawnCreature("fish", 7.8, 9.6);
      spawnCreature("fish", 9.6, 10.8);

      // 3 airy volumetric clouds positioned gently over the upper mountain range
    } else if (preset === "archipielago") {
      addVolcano(6.5, -3.5, 1.1, 9.0); fillLavaDisc(6.5, -3.5, 2, 0.8);
      const v = createVillage(-6.5, -5.0);
      spawnStructure("house", -6.8, -5.2, v.id);
      spawnStructure("campfire", -5.6, -4.5, v.id);
      for (let i = 0; i < 4; i++) spawnCreature("human", -6.2 + (Math.random() - 0.5) * 3, -5.0 + (Math.random() - 0.5) * 3);
      spawnCanoe(-1.5, -2.0, v.id);
      spawnCanoe(2.5, 3.5, v.id);
      spawnAnthill(-2.2, 6.8);
      for (let i = 0; i < 12; i++) spawnPlant("palm", -8 + Math.random() * 16, -7 + Math.random() * 14, 0.9);
      for (let i = 0; i < 5; i++) spawnCreature("fish", -10 + Math.random() * 20, -10 + Math.random() * 20);
      spawnCreature("bird", 0, 0);
      spawnCreature("bird", -4, 3);
    } else if (preset === "volcan") {
      addVolcano(2.0, -2.0, 1.7, 5.0);    // el grande, erupciona pronto
      addVolcano(-10.5, 7.5, 1.0, 22.0);
      addVolcano(72.0, -58.0, 1.4, 16.0); // cono lejano del mapa enorme
      fillLavaDisc(2.0, -2.0, 3, 1.05);
      fillLavaDisc(-10.5, 7.5, 2, 0.8);
      // Río de lava inicial por el canal del sur
      for (let zz = 0.5; zz < 12.5; zz += 0.55) {
        fillLavaDisc(2.0 + Math.sin((zz + 2.0) * 0.35) * 1.3, zz, 1, 0.42);
      }
      const v = createVillage(-6.2, -8.6); // aldea a salvo en la orilla de la laguna
      spawnStructure("house", -6.9, -8.9, v.id);
      spawnStructure("house", -5.1, -7.7, v.id);
      spawnStructure("campfire", -6.1, -8.0, v.id);
      spawnStructure("cave", -4.6, -11.2, v.id);
      for (let i = 0; i < 5; i++) {
        const hu = spawnCreature("human", -6.2 + (Math.random() - 0.5) * 3.6, -8.6 + (Math.random() - 0.5) * 3.0);
        if (hu) hu.villageId = v.id;
      }
      spawnCanoe(-11.0, -8.2, v.id);
      scatterPlants("pine", 10, -11.0, -4.0, 9.0, 0.92);
      scatterPlants("cactus", 8, 8.0, 3.0, 10.0, 0.9);
      spawnCreature("wolf", 6.5, -8.5);
      spawnCreature("fox", -6.0, 9.0);
      spawnCreature("bird", 2.0, -6.0);
      spawnCreature("bird", -9.0, -2.0);
      spawnCreature("fish", -11.2, -8.0);
    } else if (preset === "desierto") {
      const v = createVillage(-8.6, 6.4); // aldea en la orilla del oasis
      spawnStructure("house", -9.3, 6.7, v.id);
      spawnStructure("house", -7.8, 7.6, v.id);
      spawnStructure("campfire", -8.6, 6.0, v.id);
      for (let i = 0; i < 5; i++) {
        const hu = spawnCreature("human", -8.6 + (Math.random() - 0.5) * 3.4, 6.4 + (Math.random() - 0.5) * 3.0);
        if (hu) hu.villageId = v.id;
      }
      spawnCanoe(-5.2, 4.2, v.id);
      spawnAnthill(3.5, 8.5);
      // Anillo verde y húmedo alrededor del oasis (el clima seco no lo da solo)
      for (let gz = 0; gz < GRID; gz++) for (let gx = 0; gx < GRID; gx++) {
        const wx0 = gridToWorldX(gx), wz0 = gridToWorldZ(gz);
        const dO = Math.hypot(wx0 + 4.5, wz0 - 3.5);
        if (dO > 3.4 && dO < 7.6) {
          const kk = idx(gx, gz);
          if (water[kk] < 0.05 && lava[kk] < 0.01) {
            grass[kk] = Math.max(grass[kk], clamp(1.05 - Math.abs(dO - 5.2) / 2.6, 0, 0.9));
            soilWater[kk] = Math.max(soilWater[kk], 3.6);
            soilAmt[kk] = Math.max(soilAmt[kk], 0.8);
            grassTimer[kk] = GRASS_GROW_SECONDS;
          }
        }
      }
      for (let i = 0; i < 14; i++) { // palmeras en anillo del oasis
        const a = (i / 14) * Math.PI * 2 + Math.random() * 0.3;
        spawnPlant("palm", -4.5 + Math.cos(a) * (5.6 + Math.random() * 1.2), 3.5 + Math.sin(a) * (5.0 + Math.random() * 1.2), 0.95);
      }
      scatterPlants("cactus", 16, 2.0, 2.0, 22.0, 0.92);
      scatterPlants("flower", 8, -7.5, 5.5, 5.0, 0.9);
      spawnCreature("horse", -9.5, 3.0);
      spawnCreature("rabbit", 1.5, 9.5);
      spawnCreature("rabbit", -1.0, -4.0);
      spawnCreature("fox", 6.0, 6.0);
      spawnCreature("bird", -4.5, 0.0);
      spawnCreature("fish", -4.6, 3.4);
    } else if (preset === "selva") {
      const v = createVillage(6.8, 7.8); // aldea junto a la poza de la cascada
      spawnStructure("house", 6.1, 8.1, v.id);
      spawnStructure("house", 8.0, 6.9, v.id);
      spawnStructure("campfire", 6.9, 7.3, v.id);
      spawnStructure("cave", 10.2, 2.2, v.id);
      for (let i = 0; i < 6; i++) {
        const hu = spawnCreature("human", 6.8 + (Math.random() - 0.5) * 3.8, 7.8 + (Math.random() - 0.5) * 3.2);
        if (hu) hu.villageId = v.id;
      }
      spawnCanoe(2.6, 9.2, v.id);
      spawnAnthill(-7.5, 6.5);
      scatterPlants("oak", 22, 0.0, 2.0, 24.0, 0.98);
      scatterPlants("palm", 12, 2.0, 8.0, 16.0, 0.95);
      scatterPlants("flower", 20, 0.0, 5.0, 20.0, 0.95);
      spawnCreature("cow", 8.5, 10.5);
      spawnCreature("sheep", -6.5, 9.0);
      spawnCreature("rabbit", -4.0, 6.0);
      spawnCreature("fox", 9.0, -2.0);
      spawnCreature("bird", -2.0, -4.0);
      spawnCreature("bird", 4.0, 4.0);
      spawnCreature("bird", 0.0, 10.0);
      spawnCreature("fish", 2.4, 9.6);
      spawnCreature("fish", -1.2, 2.0);
    } else {
      const v = createVillage(-1.5, 9.2);
      spawnStructure("house", -2.2, 9.5, v.id);
      spawnStructure("cave", -5.2, 5.5, v.id);
      spawnStructure("campfire", -0.8, 9.2, v.id);
      for (let i = 0; i < 4; i++) spawnCreature("human", -1.5 + (Math.random() - 0.5) * 3, 9.2 + (Math.random() - 0.5) * 2.5);
      for (let i = 0; i < 16; i++) spawnPlant("pine", -11 + Math.random() * 22, -4 + Math.random() * 14, 0.92);
      // Lago del valle congelado: hielo sobre el agua inicial
      for (let gz = 0; gz < GRID; gz++) for (let gx = 0; gx < GRID; gx++) {
        const kk = idx(gx, gz);
        if (water[kk] > 0.05 && Math.hypot(gridToWorldX(gx) + 1.5, gridToWorldZ(gz) - 8.5) < 5.5) ice[kk] = 0.85;
      }
      spawnCreature("wolf", 4.5, 4.5);
      spawnCreature("sheep", -3.8, 7.8);
      spawnCreature("horse", 1.8, 8.2);
      spawnCreature("bird", 0, -4);
    }
    applyWorldOpts(opts);
  }

  // v1.6: seleccion con la mano (no pone ni borra nada, solo dice que hay ahi)
  function pickThing(wx, wz, maxDist = 2.6) {
    let best = null, bestD = maxDist;
    const consider = (label, x, z) => {
      const d = Math.hypot(x - wx, z - wz);
      if (d < bestD) { bestD = d; best = { label, x, z }; }
    };
    for (const c of creatures) {
      if (c.kind === "human") {
        ensureHumanIdentity(c);
        const v = villages.find(vv => vv.id === c.villageId);
        consider("🧑 " + c.name + " · " + roleDef(c.role).name + " · " + (c.activity || "Trabajando") +
          (v ? " · " + v.name + " (" + ERA_NAMES[v.era || 0] + ")" : " · sin pueblo"), c.x, c.z);
      } else consider(SPECIES_INFO[c.kind]?.name || "Criatura", c.x, c.z);
    }
    for (const s of structures) {
      if (s.type === "creation") {
        const v = villages.find(vv => vv.id === s.villageId);
        consider("🏗️ " + s.name + " · " + ERA_NAMES[s.stage || 0] + ((s.progress ?? 1) < 1 ? " · construyendo " + Math.round((s.progress || 0) * 100) + "%" : " · funcionando") + (v ? " · " + v.name : ""), s.x, s.z);
      } else if (s.type === "house") {
        const v = villages.find(vv => vv.id === s.villageId);
        consider("🏠 Casita " + ERA_NAMES[s.era || 0] + (v ? " · " + v.name : ""), s.x, s.z);
      } else consider(s.type === "cave" ? "Cueva" : "Fogata", s.x, s.z);
    }
    for (const p of plants) consider(p.type === "flower" ? "Flor" : p.type === "cactus" ? "Cactus" : "Arbol", p.x, p.z);
    for (const c of canoes) consider("Canoa", c.x, c.z);
    for (const a of anthills) consider("Hormiguero", a.x, a.z);
    for (const v of volcanoes) consider("Volcan", v.x, v.z);
    for (const v of villages) consider("🚩 Capital " + v.name + " · " + ERA_NAMES[v.era || 0] + " · Bandera " + Math.max(0, Math.round(v.flagHp ?? 100)) + "% · Equipo: " + GEAR_NAMES[v.gear || 0] + " · Creaciones " + villageCreations(v, true).length + "/120 · 🍖" + Math.floor(v.food) + " 🪵" + Math.floor(v.wood) + " 🪨" + Math.floor(v.stone || 0), v.flagX ?? v.x, v.flagZ ?? v.z);
    return best;
  }

  // ==================== USER TOOLS & GOD POWERS ====================

  // ===== v2.6 Terremotos con grietas + meteoritos que salpican + olas =====
  function vibratePhone(pattern) {
    try { if (typeof navigator !== "undefined" && navigator.vibrate) navigator.vibrate(pattern); } catch (e) {}
  }
  function addWaveEvent(x, z, amp, radius) {
    waveEvents.push({ x, z, t: 0, amp: amp || 1, radius: radius || 42 });
    if (waveEvents.length > 14) waveEvents.shift();
    if (global.SandboxWaterV18?.addRipple) global.SandboxWaterV18.addRipple(x, z, Math.min(1.6, 0.7 + (amp || 1) * 0.5));
  }
  // Ola viajera: perturba la profundidad con la derivada de una onda
  // amortiguada (oscila, no crea agua de la nada) + espuma en la cresta.
  function stepWaveEvents(dt) {
    for (let i = waveEvents.length - 1; i >= 0; i--) {
      const w = waveEvents[i]; w.t += dt;
      const speed = 9.0, front = speed * w.t;
      if (front > w.radius + 8) { waveEvents.splice(i, 1); continue; }
      const cx = worldToGridX(w.x), cz = worldToGridZ(w.z);
      const rCells = Math.ceil((front + 7) / CELL);
      const gx0 = Math.max(0, Math.floor(cx - rCells)), gx1 = Math.min(GRID - 1, Math.ceil(cx + rCells));
      const gz0 = Math.max(0, Math.floor(cz - rCells)), gz1 = Math.min(GRID - 1, Math.ceil(cz + rCells));
      for (let gz = gz0; gz <= gz1; gz++) for (let gx = gx0; gx <= gx1; gx++) {
        const k = gz * GRID + gx;
        if (water[k] < 0.04) continue;
        const d = Math.hypot(gridToWorldX(gx) - w.x, gridToWorldZ(gz) - w.z);
        const phase = (d - front) * 0.85;
        if (phase < -7 || phase > 2.5) continue;
        const env = Math.exp(-Math.pow((d - front) / 4.2, 2)) * Math.exp(-w.t * 0.55) * w.amp;
        const delta = Math.cos(phase) * env * dt * 2.6;
        water[k] = clamp(water[k] + delta, 0, WATER_MAX);
        if (delta > 0.004) foam[k] = Math.min(1, foam[k] + env * dt * 1.8);
      }
    }
  }
  function carveCrackPoint(wx, wz, depth, widthCells) {
    const cx = Math.round(worldToGridX(wx)), cz = Math.round(worldToGridZ(wz));
    for (let dz = -widthCells; dz <= widthCells; dz++) for (let dx = -widthCells; dx <= widthCells; dx++) {
      const gx = cx + dx, gz = cz + dz;
      if (!inGrid(gx, gz)) continue;
      const d = Math.hypot(dx, dz) / (widthCells + 0.6);
      if (d >= 1) continue;
      const k = idx(gx, gz);
      if (wallMask[k] > 0.4) continue; // muros del usuario aguantan
      h[k] = clamp(h[k] - depth * (1 - d * d), H_MIN, H_MAX);
      scorch[k] = Math.max(scorch[k], 0.92 * (1 - d * 0.5)); // grieta oscura visible
      rockAmt[k] = Math.min(1, rockAmt[k] + 0.55);
      grass[k] = 0; snow[k] *= 0.3;
      if (water[k] > 0.05) foam[k] = Math.min(1, foam[k] + 0.5);
    }
  }
  function startQuake(wx, wz, powerScale = 1) {
    const angle = Math.random() * Math.PI;
    activeQuakes.push({ x: wx, z: wz, timer: 0, duration: 5.2 * powerScale, angle, seed: Math.random() * 100, carved: 0, power: powerScale });
    state.quakeTimer = 5.2 * powerScale; state.quakeIntensity = Math.min(1.15, powerScale);
    vibratePhone([90, 60, 140, 60, 220, 80, 320]);
    addWaveEvent(wx, wz, 1.15, 52);
    global.SandboxAudio?.fx("quake");
    // Todo vibra: criaturas huyen del epicentro, estructuras se danan cerca
    for (const cr of creatures) {
      const d = Math.hypot(cr.x - wx, cr.z - wz);
      if (d < 26 && d > 0.1) { cr.tx = clamp(cr.x + (cr.x - wx) / d * 9, -HALF + 1, HALF - 1); cr.tz = clamp(cr.z + (cr.z - wz) / d * 9, -HALF + 1, HALF - 1); cr.thinkTimer = 1.6; }
    }
    for (const st of structures) {
      const d = Math.hypot(st.x - wx, st.z - wz);
      if (d < 26) st.hp -= (26 - d) * 3.0 * powerScale;
    }
    // Cadena: el temblor despierta volcanes cercanos y manda oleaje.
    for (const vo of volcanoes) if (Math.hypot(vo.x - wx, vo.z - wz) < 70) vo.eruptTimer = Math.min(vo.eruptTimer ?? 9, 1.2);
    if (powerScale >= 1) state.pendingDisaster = { type: "wave", t: 2.2, x: wx, z: wz };
  }
  function stepQuakes(dt) {
    for (let i = activeQuakes.length - 1; i >= 0; i--) {
      const q = activeQuakes[i]; q.timer += dt;
      const prog = Math.min(1, q.timer / q.duration);
      state.quakeTimer = Math.max(state.quakeTimer, q.duration - q.timer);
      state.quakeIntensity = Math.max(state.quakeIntensity, 0.95 * (1 - prog * 0.55));
      // La falla principal se abre progresivamente en ambas direcciones,
      // con quiebres (jagged) y ramales; cada tramo se talla una sola vez.
      const totalLen = 78 * prog; // v2.8 grietas MUY largas por lado
      const stepLen = 0.85;
      while (q.carved < totalLen) {
        q.carved += stepLen;
        for (const dir of [1, -1]) {
          const t = q.carved;
          const jag = Math.sin(t * 0.55 + q.seed) * 1.5 + Math.sin(t * 1.7 + q.seed * 2) * 0.55;
          const px = q.x + Math.cos(q.angle) * t * dir - Math.sin(q.angle) * jag;
          const pz = q.z + Math.sin(q.angle) * t * dir + Math.cos(q.angle) * jag;
          carveCrackPoint(px, pz, 3.4 * Math.max(0.25, 1 - t / 95), 2); // profunda y amplia
          if ((Math.floor(t / stepLen) % 6) === 0) { // ramal
            const ba = q.angle + dir * (0.7 + hash2(Math.floor(t), Math.floor(q.seed)) * 0.6);
            for (let b = 1; b <= 14; b++) carveCrackPoint(px + Math.cos(ba) * b * 0.85, pz + Math.sin(ba) * b * 0.85, 1.7 * (1 - b / 17), 2);
          }
          if (Math.random() < 0.5) spawnParticle("dust", px, sampleHeight(px, pz) + 0.35, pz,
            (Math.random() - 0.5) * 2.4, 1.6 + Math.random() * 1.6, (Math.random() - 0.5) * 2.4, 0.6, 1.2, 0.76, 0.66, 0.5);
        }
      }
      // Oleaje de terremoto: el agua se mece (sloshing) mientras tiembla
      // v2.8 el agua vibra con todo el mapa mientras tiembla
      if (Math.random() < dt * 7.0) addWaveEvent(q.x + (Math.random() - 0.5) * 70, q.z + (Math.random() - 0.5) * 70, 0.85, 64);
      for (const v of [...villages]) { const fd = Math.hypot((v.flagX ?? v.x) - q.x, (v.flagZ ?? v.z) - q.z); if (fd < 30) damageFlag(v, dt * (30 - fd) * 1.15); }
      if (q.timer >= q.duration) activeQuakes.splice(i, 1);
    }
  }
  function flingEntity(e, ix, iz, power) {
    const dx = e.x - ix, dz = e.z - iz, d = Math.max(0.4, Math.hypot(dx, dz));
    const f = power / (1 + d * 0.32);
    e.flingVx = (e.flingVx || 0) + dx / d * f;
    e.flingVz = (e.flingVz || 0) + dz / d * f;
    e.flingVy = Math.max(e.flingVy || 0, f * 0.85);
    e.flingH = e.flingH || 0;
  }

  function applyTool(tool, wx, wz, brushRadius, isFirstTap = false, amount = 1) {
    amount = Math.max(0.05, Math.min(5, amount || 1));
    if (tool === "hand") return false; // la mano solo mueve/selecciona, nunca pone bloques
    if (Math.abs(wx) > HALF || Math.abs(wz) > HALF) return false;
    if (tool === "water" || tool === "rain" || tool === "flood") {
      global.SandboxWaterV18?.addRipple(wx, wz, tool === "flood" ? 1.5 : 0.9);
    }
    if (tool === "seedPlant") {
      // Semilla: toque planta una; arrastrar siembra con probabilidad (como bosque/flores)
      if (isFirstTap || Math.random() < 0.25 * amount) {
        return !!global.SandboxExtras2D?.applySeedPlant(global.SandboxSim, wx, wz);
      }
      return false;
    }
    const cx = worldToGridX(wx), cz = worldToGridZ(wz);
    const radCells = Math.max(1.8, brushRadius / CELL);
    const rInt = Math.ceil(radCells);
    let touched = false;

    // Single-tap entity / structure / god-power tools
    if (isFirstTap) {
      if (tool === "human" || tool === "horse" || tool === "cow" || tool === "sheep" ||
          tool === "rabbit" || tool === "fox" || tool === "wolf" || tool === "bird" || tool === "fish") {
        const cr = spawnCreature(tool, wx, wz);
        if (cr) { global.SandboxAudio?.fx("spawn"); return true; }
        return false;
      }
      if (tool === "house" || tool === "cave" || tool === "campfire") {
        const st = spawnStructure(tool, wx, wz);
        if (st) { global.SandboxAudio?.fx("build"); return true; }
        return false;
      }
      if (tool === "canoe") {
        const cn = spawnCanoe(wx, wz);
        if (cn) { global.SandboxAudio?.fx("build"); return true; }
        return false;
      }
      if (tool === "anthill") {
        const ah = spawnAnthill(wx, wz);
        if (ah) { global.SandboxAudio?.fx("build"); return true; }
        return false;
      }
      if (tool === "bomb") {
        global.SandboxBombV14?.placeBomb(global.SandboxSim, wx, wz);
        return true;
      }
      if (tool === "geyser") {
        return !!global.SandboxExtras2D?.placeGeyser(global.SandboxSim, wx, wz);
      }
      if (tool === "volcano") {
        // Sculpt a dramatic smooth volcano cone with crater & register active eruptor
        const vr = Math.max(16, Math.round(radCells * 2.2));
        for (let dz = -vr; dz <= vr; dz++) for (let dx = -vr; dx <= vr; dx++) {
          const gx = Math.round(cx + dx), gz = Math.round(cz + dz);
          if (!inGrid(gx, gz)) continue;
          const d = Math.hypot(dx, dz) / vr;
          if (d < 1.0) {
            const k = idx(gx, gz);
            const ang = Math.atan2(dz, dx);
            const gully = Math.pow(Math.max(0, Math.sin(ang * 7.0 + 0.8)), 3.0);
            const cone = Math.pow(1 - d, 1.3) * 7.5;
            const crat = d < 0.24 ? (1 - d / 0.24) * 2.1 : 0;
            const rim = Math.exp(-Math.pow((d - 0.27) / 0.07, 2.0)) * 0.85; // borde del cráter
            h[k] = clamp(h[k] + cone - crat + rim - gully * (1 - d) * 1.25, H_MIN, H_MAX);
            rockAmt[k] = Math.max(rockAmt[k], clamp(1 - d * 1.05, 0, 1));
            scorch[k] = Math.max(scorch[k], clamp(0.85 - d, 0, 0.8)); // delantal de ceniza
            grass[k] *= d;
            snow[k] *= d;
            water[k] *= d;
            if (d < 0.20) lava[k] = Math.max(lava[k], 1.15); // lago de lava
          }
        }
        volcanoes.push({ x: wx, z: wz, power: 1.45, timer: 0.1, eruptTimer: 2.5, erupting: 0 });
        for (let i = 0; i < 22; i++) {
          spawnParticle(i % 3 ? "ember" : "vapor", wx + (Math.random() - 0.5) * 1.6, sampleHeight(wx, wz) + 0.8,
            wz + (Math.random() - 0.5) * 1.6, (Math.random() - 0.5) * 2.2, 3.2 + Math.random() * 2.6, (Math.random() - 0.5) * 2.2,
            0.4, 1.4, 1.0, 0.55, 0.15);
        }
        if (volcanoes.length > 6) volcanoes.shift();
        state.quakeTimer = 1.2;
        state.quakeIntensity = 0.28;
        global.SandboxAudio?.fx("volcano");
        return true;
      }
      if (tool === "quake") {
        startQuake(wx, wz); // v2.6 grietas + vibracion + oleaje, solo al toque
        return true;
      }
      if (tool === "meteor" || tool === "meteor_small" || tool === "meteor_big") {
        // v2.9 escala CLARA: chico 0.38, mediano 1.0, grande 2.6; caen
        // desde MUCHO mas alto (92/103/132) acelerando, con silbido.
        const size = tool === "meteor_small" ? 0.38 : tool === "meteor_big" ? 2.6 : 1.0;
        const height = 85 + size * 18;
        const fallT = 1.65 + size * 0.45;
        const ang = Math.random() * Math.PI * 2;
        const ox = Math.cos(ang) * (24 + size * 8), oz = Math.sin(ang) * (24 + size * 8);
        const gy = sampleHeight(wx, wz) + sampleWater(wx, wz) * 0.4;
        meteors.push({
          x: wx - ox, y: gy + height, z: wz - oz,
          sx: wx - ox, sy: gy + height, sz: wz - oz,
          vx: ox / fallT, vy: -height / fallT, vz: oz / fallT,
          tx: wx, ty: gy, tz: wz, size, age: 0, fallT, startHeight: height
        });
        global.SandboxAudio?.fx("meteorFall", { size, duration: fallT });
        return true;
      }
      if (tool === "tornado" || tool === "lightning") return false; // v2.8 eliminados
      if (tool === "flood") {
        // v2.8 la inundacion NACE en el punto tocado: brote concentrado
        // ahi y el agua corre cuesta abajo segun el terreno (Rust).
        const fr = Math.max(10, Math.round(radCells * 1.6));
        for (let dz = -fr; dz <= fr; dz++) for (let dx = -fr; dx <= fr; dx++) {
          const gx = Math.round(cx + dx), gz = Math.round(cz + dz);
          if (!inGrid(gx, gz)) continue;
          const d = Math.hypot(dx, dz) / fr;
          if (d >= 1) continue;
          const k = idx(gx, gz);
          water[k] = Math.min(WATER_MAX, water[k] + Math.cos(d * Math.PI * 0.5) ** 2 * 3.2 * amount);
          foam[k] = Math.min(1, foam[k] + 0.6);
        }
        addWaveEvent(wx, wz, 1.2, 46);
        for (const v of [...villages]) { const fd = Math.hypot((v.flagX ?? v.x) - wx, (v.flagZ ?? v.z) - wz); if (fd < 14) damageFlag(v, (14 - fd) * 2.4); } // la crecida tumba la capital
        for (let p = 0; p < 36; p++) spawnParticle("wake", wx + (Math.random() - 0.5) * 3, sampleHeight(wx, wz) + 0.6, wz + (Math.random() - 0.5) * 3,
          (Math.random() - 0.5) * 3.4, 2.6 + Math.random() * 2.6, (Math.random() - 0.5) * 3.4, 0.5, 1.1, 0.62, 0.84, 0.98);
        global.SandboxAudio?.brush("flood");
        return true;
      }
    }

    // Continuous brush tools
    const targetFlatH = sampleHeight(wx, wz);
    for (let dz = -rInt; dz <= rInt; dz++) {
      for (let dx = -rInt; dx <= rInt; dx++) {
        const gx = Math.round(cx + dx), gz = Math.round(cz + dz);
        if (!inGrid(gx, gz)) continue;
        const dist = Math.hypot(dx, dz) / radCells;
        if (dist >= 1.0) continue;
        const falloff = Math.cos(dist * Math.PI * 0.5);
        const f2 = falloff * falloff * amount; // v3.0 cantidad
        const k = idx(gx, gz);
        touched = true;

        if (tool === "raise") {
          h[k] = clamp(h[k] + f2 * 0.50, H_MIN, H_MAX);
          if (h[k] > 5.0) rockAmt[k] = Math.min(1, rockAmt[k] + f2 * 0.08);
          if (Math.random() < 0.004) spawnParticle("dust", gridToWorldX(gx), h[k] + 0.2, gridToWorldZ(gz), (Math.random() - 0.5) * 0.5, 0.8, (Math.random() - 0.5) * 0.5, 0.32, 0.65, 0.85, 0.74, 0.54);
        } else if (tool === "lower") {
          h[k] = clamp(h[k] - f2 * 0.50, H_MIN, H_MAX);
          wallMask[k] = Math.max(0, wallMask[k] - f2 * 0.5);
        } else if (tool === "flatten") {
          h[k] = h[k] + (targetFlatH - h[k]) * Math.min(1, f2 * 0.35);
        } else if (tool === "sand") {
          soilAmt[k] = Math.max(0, soilAmt[k] - f2 * 0.65);
          rockAmt[k] = Math.max(0, rockAmt[k] - f2 * 0.5);
          grass[k] = Math.max(0, grass[k] - f2 * 0.6);
          snow[k] = Math.max(0, snow[k] - f2 * 0.6);
          h[k] = clamp(h[k] + f2 * 0.09, H_MIN, H_MAX);
        } else if (tool === "earth") {
          soilAmt[k] = Math.min(1, soilAmt[k] + f2 * 0.75);
          rockAmt[k] = Math.max(0, rockAmt[k] - f2 * 0.5);
          snow[k] = Math.max(0, snow[k] - f2 * 0.4);
          h[k] = clamp(h[k] + f2 * 0.07, H_MIN, H_MAX);
        } else if (tool === "rock") {
          rockAmt[k] = Math.min(1, rockAmt[k] + f2 * 0.8);
          soilAmt[k] = Math.max(0, soilAmt[k] - f2 * 0.4);
          grass[k] = Math.max(0, grass[k] - f2 * 0.7);
          h[k] = clamp(h[k] + f2 * 0.18, H_MIN, H_MAX);
        } else if (tool === "snow") {
          snow[k] = Math.min(1.5, snow[k] + f2 * 0.45);
          temp[k] = Math.min(temp[k], -4);
          fire[k] = 0;
        } else if (tool === "wall") {
          wallMask[k] = Math.min(1, wallMask[k] + f2 * 0.9);
          rockAmt[k] = Math.min(1, rockAmt[k] + f2 * 0.8);
          h[k] = clamp(Math.max(h[k], 5.5) + f2 * 0.18, H_MIN, 22.0);
          grass[k] = 0;
        } else if (tool === "water") {
          water[k] = Math.min(WATER_MAX, water[k] + f2 * 0.48);
          if (f2 > 0.22 && (rockAmt[k] > 0.42 || scorch[k] > 0.30)) water[k] = Math.max(water[k], 0.09); // poquita agua visible sobre fondo cafe
          if (fire[k] > 0.05) {
            fire[k] = 0;
            state.stats.fireExtinguished++;
            if (Math.random() < 0.25) spawnParticle("vapor", gridToWorldX(gx), h[k] + 0.3, gridToWorldZ(gz), 0, 1.5, 0, 0.45, 1.3, 0.90, 0.94, 0.98);
          }
        } else if (tool === "rain") {
          state.rainIntensity = 1;
          if (h[k] > 12.8 && temp[k] < 2) snow[k] = Math.min(1.2, snow[k] + f2 * 0.10); // solo puntitas altas/frias
          else {
            water[k] = Math.min(WATER_MAX, water[k] + f2 * 0.14);
            if (f2 > 0.35 && (rockAmt[k] > 0.42 || scorch[k] > 0.30)) water[k] = Math.max(water[k], 0.055);
          }
          if (fire[k] > 0.05) {
            fire[k] = Math.max(0, fire[k] - f2 * 0.95);
            if (fire[k] < 0.05) {
              fire[k] = 0;
              state.stats.fireExtinguished++;
              if (Math.random() < 0.25) spawnParticle("vapor", gridToWorldX(gx), h[k] + 0.3, gridToWorldZ(gz), 0, 1.5, 0, 0.45, 1.3, 0.90, 0.94, 0.98);
            }
          }
          if (Math.random() < 0.03 * f2) {
            spawnParticle("rain", gridToWorldX(gx), h[k] + 4.8 + Math.random() * 1.5, gridToWorldZ(gz),
              0.25, -7.8, 0.08, 0.14, 0.65, 0.65, 0.86, 1.0);
          }
        } else if (tool === "ice") {
          ice[k] = Math.min(1.0, ice[k] + f2 * 0.75);
          temp[k] = -10;
          fire[k] = 0;
          if (water[k] < 0.08) water[k] = 0.15;
        } else if (tool === "lava") {
          lava[k] = Math.min(3.5, lava[k] + f2 * 0.42);
          temp[k] = 950;
          snow[k] = 0;
          ice[k] = 0;
          grass[k] = Math.max(0, grass[k] - f2 * 0.8);
        } else if (tool === "fire") {
          if (water[k] < 0.06) {
            fire[k] = Math.min(1.0, fire[k] + f2 * 0.85);
            temp[k] = Math.max(temp[k], 420);
            snow[k] = Math.max(0, snow[k] - f2 * 0.5);
          }
        } else if (tool === "grass") {
          soilAmt[k] = Math.max(soilAmt[k], 0.85);
          soilWater[k] = Math.max(soilWater[k], 2.5);
          grassTimer[k] = GRASS_GROW_SECONDS;
          grass[k] = Math.min(1.0, grass[k] + f2 * 0.75);
          scorch[k] = Math.max(0, scorch[k] - f2 * 0.8);
        } else if (tool === "bless") {
          scorch[k] = Math.max(0, scorch[k] - f2);
          fire[k] = 0;
          if (soilAmt[k] > 0.25 && water[k] < 0.1) {
            soilWater[k] = Math.min(SOIL_WATER_CAP, soilWater[k] + f2 * 1.2);
            grassTimer[k] = GRASS_GROW_SECONDS;
            grass[k] = Math.min(1.0, grass[k] + f2 * 0.65);
          }
        } else if (tool === "erase") {
          water[k] = Math.max(0, water[k] - f2 * 1.6);
          lava[k] = Math.max(0, lava[k] - f2 * 1.6);
          fire[k] = 0;
          snow[k] = Math.max(0, snow[k] - f2 * 1.2);
          ice[k] = Math.max(0, ice[k] - f2 * 1.2);
          wallMask[k] = Math.max(0, wallMask[k] - f2 * 1.4);
          if (wallMask[k] < 0.05 && rockAmt[k] > 0.5) rockAmt[k] = Math.max(0, rockAmt[k] - f2 * 0.5);
          grass[k] = Math.max(0, grass[k] - f2 * 0.9);
          scorch[k] = Math.max(0, scorch[k] - f2);
        }
      }
    }

    // Plant brushes (forest, flowers, cactus)
    if (tool === "forest" && Math.random() < 0.35 * amount) {
      const px = wx + (Math.random() - 0.5) * brushRadius * 1.5;
      const pz = wz + (Math.random() - 0.5) * brushRadius * 1.5;
      const eh = sampleHeight(px, pz);
      const t = eh > 4.2 ? "pine" : (sampleField(soilAmt, px, pz) < 0.35 && eh < 2.6) ? "palm" : "oak";
      spawnPlant(t, px, pz, 0.55);
    } else if (tool === "flower" && Math.random() < 0.45 * amount) {
      spawnPlant("flower", wx + (Math.random() - 0.5) * brushRadius * 1.4, wz + (Math.random() - 0.5) * brushRadius * 1.4, 0.8);
    } else if (tool === "cactus" && Math.random() < 0.35 * amount) {
      spawnPlant("cactus", wx + (Math.random() - 0.5) * brushRadius * 1.4, wz + (Math.random() - 0.5) * brushRadius * 1.4, 0.75);
    } else if (tool === "rain" && isFirstTap) {
      state.rainIntensity = 1; // v2.4 lluvia directa, sin nube 2D
    } else if (tool === "bless") {
      // Heal creatures, boost villages & grow lush plants
      for (let i = 0; i < creatures.length; i++) {
        const cr = creatures[i];
        if (Math.hypot(cr.x - wx, cr.z - wz) < brushRadius * 1.8) {
          cr.hp = cr.maxHp;
          cr.blessTimer = 5.0;
        }
      }
      for (let i = 0; i < villages.length; i++) {
        const v = villages[i];
        if (Math.hypot(v.x - wx, v.z - wz) < brushRadius * 2.5) {
          v.xp += 18;
          v.food += 10;
          v.wood += 8;
          ensureVillageFields(v); v.stone += 5; // la etapa avanza en el ciclo del pueblo
        }
      }
      if (Math.random() < 0.25) {
        const px = wx + (Math.random() - 0.5) * brushRadius * 1.5;
        const pz = wz + (Math.random() - 0.5) * brushRadius * 1.5;
        spawnPlant(Math.random() < 0.5 ? "oak" : "flower", px, pz, 0.75);
      }
      for (let i = 0; i < 4; i++) {
        spawnParticle("bless", wx + (Math.random() - 0.5) * brushRadius * 1.4, sampleHeight(wx, wz) + 0.6 + Math.random() * 1.4,
          wz + (Math.random() - 0.5) * brushRadius * 1.4, (Math.random() - 0.5) * 0.4, 1.3 + Math.random() * 0.8, (Math.random() - 0.5) * 0.4,
          0.26, 1.1, 1.0, 0.90, 0.42);
      }
      if (isFirstTap) global.SandboxAudio?.fx("bless");
    } else if (tool === "erase") {
      // Remove entities within brush radius
      const er = brushRadius * 1.15;
      plants = plants.filter(p => Math.hypot(p.x - wx, p.z - wz) > er);
      structures = structures.filter(s => Math.hypot(s.x - wx, s.z - wz) > er);
      canoes = canoes.filter(c => Math.hypot(c.x - wx, c.z - wz) > er);
      anthills = anthills.filter(a => Math.hypot(a.x - wx, a.z - wz) > er);
      creatures = creatures.filter(c => Math.hypot(c.x - wx, c.z - wz) > er);
      volcanoes = volcanoes.filter(v => Math.hypot(v.x - wx, v.z - wz) > er * 1.3);
      clouds = clouds.filter(c => Math.hypot(c.x - wx, c.z - wz) > er * 1.6);
      tornados = tornados.filter(t => Math.hypot(t.x - wx, t.z - wz) > er * 1.3);
      meteors = meteors.filter(m => Math.hypot(m.x - wx, m.z - wz) > er * 1.3);
      for (const v of [...villages]) if (Math.hypot((v.flagX ?? v.x) - wx, (v.flagZ ?? v.z) - wz) <= er) fallCapital(v, null); // borrar la banderita = pueblo se acaba
      if (global.SandboxBombV14?.bombs) {
        const bs = global.SandboxBombV14.bombs;
        for (let i = bs.length - 1; i >= 0; i--) if (Math.hypot(bs[i].x - wx, bs[i].z - wz) <= er) bs.splice(i, 1);
      }
      if (global.SandboxExtras2D?.geysers) {
        const gs = global.SandboxExtras2D.geysers;
        for (let i = gs.length - 1; i >= 0; i--) if (Math.hypot(gs[i].x - wx, gs[i].z - wz) <= er) gs.splice(i, 1);
      }
    }

    if (touched) global.SandboxAudio?.brush(tool);
    return touched;
  }

  // ==================== SIMULATION STEP (60 Hz fixed or dt-clamped) ====================
  function step(dt = 1 / 60) {
    if (state.paused) return;
    dt = clamp(dt, 0.002, 0.05);
    state.simTime += dt;

    // 1. Day/Night Cycle (strictly 1 sun + 1 moon)
    if (state.dayNightCycle) {
      state.timeOfDay = (state.timeOfDay + dt / 150.0) % 1.0; // 2.5 min full cycle
    }
    const sunElev = getSunElevation();
    const night = isNight();
    // v2.9 estaciones suaves: ciclo completo ~4 min, temperatura y color.
    state.seasonT = (state.seasonT + dt / 240) % 1;
    state.season = Math.floor(state.seasonT * 4) % 4;
    state.seasonName = ["Primavera", "Verano", "Otono", "Invierno"][state.season];
    state.ambientTemp = 22 + [1, 6, -1, -7][state.season] + Math.sin(state.seasonT * Math.PI * 8) * 1.5;
    if (state.lightningFlash > 0) state.lightningFlash = Math.max(0, state.lightningFlash - dt * 3.2);
    if (state.meteorFlash) { state.meteorFlash.t += dt; if (state.meteorFlash.t > 0.55) state.meteorFlash = null; }
    // Desastre natural encadenado: tormenta con lluvia -> rayo natural raro
    // (sin boton Rayo) que puede encender pasto seco.
    if ((state.rainIntensity || 0) > 0.45 && Math.random() < dt * 0.055) {
      const lx = (Math.random() - 0.5) * 150, lz = (Math.random() - 0.5) * 150;
      const lk = idx(clamp(Math.round(worldToGridX(lx)), 0, GRID - 1), clamp(Math.round(worldToGridZ(lz)), 0, GRID - 1));
      state.lightningFlash = 1;
      if (water[lk] < 0.05 && grass[lk] > 0.25) fire[lk] = Math.max(fire[lk], 0.8);
      for (let pp = 0; pp < 14; pp++) spawnParticle("ember", lx, sampleHeight(lx, lz) + 2 + pp * 0.55, lz, 0, -3, 0, 0.42, 0.5, 0.85, 0.92, 1);
      global.SandboxAudio?.fx("thunder");
    }
    if (state.pendingDisaster) {
      state.pendingDisaster.t -= dt;
      if (state.pendingDisaster.t <= 0) {
        const pd = state.pendingDisaster; state.pendingDisaster = null;
        if (pd.type === "wave") addWaveEvent(pd.x, pd.z, 1.5, 58);
      }
    }
    state.windAngle += Math.sin(state.simTime * 0.021) * dt * 0.05;
    state.windSpeed = 0.45 + 0.35 * (0.5 + 0.5 * Math.sin(state.simTime * 0.11));

    // 2. Earthquake camera & subtle terrain ripple
    if (state.quakeTimer > 0) {
      state.quakeTimer = Math.max(0, state.quakeTimer - dt);
      if (state.quakeTimer <= 0) state.quakeIntensity = 0;
    }

    stepQuakes(dt);      // v2.6 grietas que se abren + vibracion
    stepWaveEvents(dt);  // v2.6 olas viajeras (terremoto/meteorito)

    // 3. Agua volumétrica 3D v1.7: shallow-water MAC (Rust/WASM o respaldo JS).
    // Corre cuesta abajo según el terreno, llena huecos, se nivela y arrastra.
    if (global.SandboxWaterV18) global.SandboxWaterV18.stepCurrentAndDrag(global.SandboxSim, dt);

    // Absorción del suelo (tope exacto 5) + pasto 10s + reacciones térmicas
    const evapRate = Math.max(0, sunElev) * 0.0014 * dt;
    for (let gz = 0; gz < GRID; gz++) {
      const row = gz * GRID;
      for (let gx = 0; gx < GRID; gx++) {
        const k = row + gx;
        let wk = water[k];
        if (wk < 0.0001) wk = 0;

        // Evaporation feeds clouds
        if (wk > 0.05 && evapRate > 0 && ice[k] < 0.4) {
          const ev = Math.min(wk * 0.05, evapRate);
          wk -= ev;
          state.evapPool += ev;
        }

        // v2.9 fondo cafe de crater/roca/quemado = suelo solido
        // IMPERMEABLE: el agua colisiona y se acumula encima, absorcion 0.
        const impermeable = rockAmt[k] > 0.42 || scorch[k] > 0.30 || wallMask[k] > 0.40;
        // EXACT v5.4 RULE: Earth/soil absorbs up to EXACTLY 5.0 units of water!
        if (!impermeable && wk > 0.0005 && soilAmt[k] >= 0.35 && soilWater[k] < SOIL_WATER_CAP) {
          const room = SOIL_WATER_CAP - soilWater[k];
          const take = Math.min(wk, room, dt * (0.004 + 0.05 / (1.0 + wk * 6.0))); // v1.7: la pelicula fina se empapa, el lago/hueco no se lo traga
          soilWater[k] += take;
          wk -= take;
        }
        // Subtle lateral soil moisture seepage
        if (soilWater[k] > 1.2 && gx < GRID - 1 && soilAmt[k + 1] >= 0.35 && soilWater[k + 1] < soilWater[k] - 0.5) {
          const seep = dt * 0.08;
          soilWater[k] -= seep;
          soilWater[k + 1] = Math.min(SOIL_WATER_CAP, soilWater[k + 1] + seep);
        }

        // v1.8 suelo profundo (Rust v2): percolacion lenta superficie->subsuelo
        // (tope 8) y liberacion capilar si la superficie se seca. El tope
        // superficial exacto de 5 no cambia.
        if (!impermeable && soilAmt[k] >= 0.35) {
          if (soilWater[k] > 3.5 && deepWater[k] < 8.0) {
            const perc = Math.min(dt * 0.15, 8.0 - deepWater[k], soilWater[k]);
            soilWater[k] -= perc; deepWater[k] += perc;
          } else if (soilWater[k] < 1.0 && deepWater[k] > 0.1) {
            const rise = Math.min(dt * 0.08, deepWater[k], SOIL_WATER_CAP - soilWater[k]);
            deepWater[k] -= rise; soilWater[k] += rise;
          }
        }
        water[k] = wk;

        // Local temperature from elevation lapse rate + sun/night + lava/fire/ice
        const targetTemp = state.ambientTemp + sunElev * 7.0 - h[k] * 5.0 + (lava[k] > 0.02 ? 620 : 0) + (fire[k] > 0.05 ? 320 : 0) - ice[k] * 14.0 - snow[k] * 6.0;
        temp[k] += (targetTemp - temp[k]) * Math.min(1, dt * 3.0);

        // Ice & Snow thermal reactions
        if (temp[k] < -0.5 && wk > 0.03 && lava[k] < 0.01) {
          ice[k] = Math.min(1.0, ice[k] + dt * 0.14);
        } else if (temp[k] > 4.0 && ice[k] > 0) {
          const melt = Math.min(ice[k], dt * (0.04 + Math.max(0, temp[k] - 4) * 0.012));
          ice[k] -= melt;
          water[k] = Math.min(WATER_MAX, water[k] + melt * 0.15);
        }
        if (snow[k] > 0 && temp[k] > 5.0) {
          const smelt = Math.min(snow[k], dt * (0.015 + (temp[k] - 5) * 0.008));
          snow[k] -= smelt;
          water[k] = Math.min(WATER_MAX, water[k] + smelt * 0.18);
        }

        // EXACT v5.4 RULE: Hydrated exposed earth takes EXACTLY 10.0 seconds to grow grass!
        if (soilAmt[k] >= 0.35 && soilWater[k] >= 0.8 && water[k] < 0.08 &&
            lava[k] < 0.01 && fire[k] < 0.05 && snow[k] < 0.18 && rockAmt[k] < 0.65 && temp[k] > 2.0) {
          if (grassTimer[k] < GRASS_GROW_SECONDS) {
            grassTimer[k] += dt;
          } else {
            if (grass[k] === 0) state.stats.grassSprouted++;
            grass[k] = Math.min(1.0, grass[k] + dt * 0.45);
          }
        } else if (water[k] > 0.25 || lava[k] > 0.02 || fire[k] > 0.1) {
          if (grass[k] > 0) grass[k] = Math.max(0, grass[k] - dt * 0.4);
          if (lava[k] > 0.02 || fire[k] > 0.1) grassTimer[k] = 0;
        }

        // Scorch heals gently over time
        if (scorch[k] > 0) scorch[k] = Math.max(0, scorch[k] - dt * 0.015);
      }
    }

    // 4. Lava viscous downhill flow, Lava+Water -> Steam + Rock, Fire spread & extinguishing
    lavaNext.set(lava);
    fireNext.set(fire);
    const lavaStep = dt * 1.45;
    for (let gz = 1; gz < GRID - 1; gz++) {
      const row = gz * GRID;
      for (let gx = 1; gx < GRID - 1; gx++) {
        const k = row + gx;
        const lv = lava[k];
        if (lv > 0.008) {
          // Lava + Water reaction -> volcanic rock + soft rising steam!
          if (water[k] > 0.02 || water[k - 1] > 0.06 || water[k + 1] > 0.06 || water[k - GRID] > 0.06 || water[k + GRID] > 0.06) {
            const react = Math.min(lv, 0.35 + dt * 2.5);
            lavaNext[k] = Math.max(0, lavaNext[k] - react);
            water[k] = Math.max(0, water[k] - react * 0.8);
            rockAmt[k] = Math.min(1.0, rockAmt[k] + 0.65);
            h[k] = Math.min(24.0, h[k] + react * 0.22);
            grass[k] = 0;
            state.stats.lavaWaterReactions++;
            if (Math.random() < 0.35) {
              spawnParticle("vapor", gridToWorldX(gx), h[k] + 0.35, gridToWorldZ(gz),
                (Math.random() - 0.5) * 0.6, 1.8 + Math.random() * 1.2, (Math.random() - 0.5) * 0.6,
                0.62, 1.8, 0.92, 0.95, 0.98);
              if (Math.random() < 0.08) global.SandboxAudio?.fx("steam");
            }
            continue;
          }
          // Viscous downhill flow
          const surf = h[k] + lv;
          const nbs = [k - 1, k + 1, k - GRID, k + GRID];
          for (let n = 0; n < 4; n++) {
            const nk = nbs[n];
            const dh = surf - (h[nk] + lava[nk]);
            if (dh > 0.04) {
              const flow = Math.min(lv * 0.18, dh * lavaStep * 0.22);
              lavaNext[k] -= flow;
              lavaNext[nk] += flow;
            }
          }
          // Natural cooling into dark volcanic basalt
          const cool = dt * 0.018;
          if (lavaNext[k] > cool) {
            lavaNext[k] -= cool;
            rockAmt[k] = Math.min(1, rockAmt[k] + cool * 0.6);
            h[k] = Math.min(24.0, h[k] + cool * 0.12);
          } else {
            lavaNext[k] = 0;
          }
          // Ignite adjacent dry grass
          if (grass[k] > 0.1) { fireNext[k] = Math.max(fireNext[k], 0.8); grass[k] = 0; }
          if (Math.random() < 0.004 * lv) {
            spawnParticle("ember", gridToWorldX(gx), h[k] + lv + 0.15, gridToWorldZ(gz),
              (Math.random() - 0.5) * 0.5, 1.6 + Math.random(), (Math.random() - 0.5) * 0.5,
              0.22, 0.85, 1.0, 0.55, 0.12);
          }
        }

        // Fire physics & moisture-aware spread
        const fi = fire[k];
        if (fi > 0.02) {
          if (water[k] > 0.04 || snow[k] > 0.15) {
            fireNext[k] = 0;
            state.stats.fireExtinguished++;
            if (Math.random() < 0.35) {
              spawnParticle("vapor", gridToWorldX(gx), h[k] + 0.3, gridToWorldZ(gz),
                (Math.random() - 0.5) * 0.4, 1.5, (Math.random() - 0.5) * 0.4, 0.48, 1.4, 0.88, 0.91, 0.94);
            }
          } else {
            const dryness = 1.0 - (soilWater[k] / SOIL_WATER_CAP) * 0.72;
            const fuel = grass[k] * 0.9;
            fireNext[k] = Math.max(0, fireNext[k] - dt * (0.28 - fuel * 0.14));
            grass[k] = Math.max(0, grass[k] - dt * 0.45);
            scorch[k] = Math.min(1.0, scorch[k] + dt * 0.4);
            soilWater[k] = Math.max(0, soilWater[k] - dt * 0.35);
            // Spread to dry grassy neighbors
            if (Math.random() < dt * 2.2 * dryness) {
              const nk = [k - 1, k + 1, k - GRID, k + GRID][(Math.random() * 4) | 0];
              if (water[nk] < 0.04 && grass[nk] > 0.18 && fire[nk] < 0.3) {
                fireNext[nk] = Math.max(fireNext[nk], 0.75);
              }
            }
            if (Math.random() < 0.06 * fi) {
              spawnParticle("flame", gridToWorldX(gx), h[k] + 0.25, gridToWorldZ(gz),
                (Math.random() - 0.5) * 0.35, 1.5 + Math.random() * 0.8, (Math.random() - 0.5) * 0.35,
                0.35, 0.55, 1.0, 0.52, 0.12);
            }
            if (Math.random() < 0.025 * fi) {
              spawnParticle("vapor", gridToWorldX(gx), h[k] + 0.55, gridToWorldZ(gz),
                0.2, 1.3, 0.1, 0.45, 1.5, 0.65, 0.67, 0.70);
            }
          }
        }
      }
    }
    lava.set(lavaNext);
    fire.set(fireNext);

    // 5. Volcanes vivos v2.1: respiran lava y cada tanto ERUPCIONAN fuerte
    // (fuente de lava, bombas incandescentes, temblor y oleada por barrancas).
    for (let i = 0; i < volcanoes.length; i++) {
      const vo = volcanoes[i];
      if (vo.eruptTimer === undefined) { vo.eruptTimer = 10 + Math.random() * 18; vo.erupting = 0; }
      const ventY = sampleHeight(vo.x, vo.z);
      if (vo.erupting > 0) {
        vo.erupting -= dt;
        const gx = Math.round(worldToGridX(vo.x)), gz = Math.round(worldToGridZ(vo.z));
        for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) {
          if (dx * dx + dz * dz <= 5 && inGrid(gx + dx, gz + dz)) {
            const kk = idx(gx + dx, gz + dz);
            lava[kk] = Math.min(3.2, lava[kk] + dt * 1.5 * vo.power);
            water[kk] = 0; snow[kk] = 0; grass[kk] = 0;
          }
        }
        if (Math.random() < dt * 26) { // fuente y bombas de lava
          const a = Math.random() * Math.PI * 2, sp = Math.random() * 2.6;
          spawnParticle(Math.random() < 0.72 ? "ember" : "flame", vo.x, ventY + 0.7, vo.z,
            Math.cos(a) * sp, 5.2 + Math.random() * 3.6, Math.sin(a) * sp,
            0.34 + Math.random() * 0.3, 1.5, 1.0, 0.52, 0.12);
        }
        if (Math.random() < dt * 7) { // columna de ceniza/vapor
          spawnParticle("vapor", vo.x + (Math.random() - 0.5) * 1.4, ventY + 1.6, vo.z + (Math.random() - 0.5) * 1.4,
            0.5, 3.4 + Math.random() * 1.4, (Math.random() - 0.5) * 0.5, 1.25, 3.4, 0.55, 0.54, 0.56);
        }
        if (vo.erupting <= 0) vo.eruptTimer = (16 + Math.random() * 26) / Math.max(0.6, vo.power);
      } else {
        vo.eruptTimer -= dt;
        if (vo.eruptTimer <= 0) {
          vo.erupting = 2.6 + Math.random() * 1.8;
          state.quakeTimer = Math.max(state.quakeTimer, 1.6);
          state.quakeIntensity = Math.max(state.quakeIntensity, 0.34);
          global.SandboxAudio?.fx("volcano");
          for (let p = 0; p < 26; p++) {
            const a = (p / 26) * Math.PI * 2;
            spawnParticle("ember", vo.x, ventY + 0.7, vo.z,
              Math.cos(a) * (1.2 + Math.random() * 2.0), 4.6 + Math.random() * 3.0, Math.sin(a) * (1.2 + Math.random() * 2.0),
              0.42, 1.6, 1.0, 0.55, 0.14);
          }
        }
      }
      vo.timer -= dt;
      if (vo.timer <= 0) {
        vo.timer = 1.1 + Math.random() * 1.4;
        const gx = Math.round(worldToGridX(vo.x)), gz = Math.round(worldToGridZ(vo.z));
        for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) {
          if (dx * dx + dz * dz <= 4 && inGrid(gx + dx, gz + dz)) {
            lava[idx(gx + dx, gz + dz)] = Math.min(2.8, lava[idx(gx + dx, gz + dz)] + 0.26 * vo.power);
          }
        }
        spawnParticle("vapor", vo.x + (Math.random() - 0.5) * 0.7, ventY + 0.8, vo.z + (Math.random() - 0.5) * 0.7,
          0.35, 1.9, (Math.random() - 0.5) * 0.3, 0.85, 2.6, 0.82, 0.84, 0.88);
      }
    }

    // 6. Meteors & Tornados
    for (let i = meteors.length - 1; i >= 0; i--) {
      const m = meteors[i];
      const mSize = m.size || 1.0;
      m.age = (m.age || 0) + dt;
      if (m.fallT && m.sx !== undefined) {
        const t = Math.min(1, m.age / m.fallT);
        const px = m.x, py = m.y, pz = m.z;
        m.x = m.sx + (m.tx - m.sx) * t;
        m.z = m.sz + (m.tz - m.sz) * t;
        m.y = m.sy + ((m.ty ?? sampleHeight(m.tx, m.tz)) - m.sy) * t * t; // acelera al caer
        if (dt > 0) { m.vx = (m.x - px) / dt; m.vy = (m.y - py) / dt; m.vz = (m.z - pz) / dt; }
      } else { m.x += m.vx * dt; m.y += m.vy * dt; m.z += m.vz * dt; }
      // Estela de fuego/humo proporcional al tamaño (se ve caer desde el cielo)
      const trailN = mSize > 1.6 ? 16 : mSize < 0.7 ? 5 : 9;
      for (let tp = 0; tp < trailN; tp++) {
        const back = Math.random() * 0.16, kind = tp % 4;
        spawnParticle(kind === 0 ? "vapor" : kind === 1 ? "ember" : "flame",
          m.x - m.vx * back + (Math.random() - 0.5) * mSize * 1.3,
          m.y - m.vy * back + (Math.random() - 0.5) * mSize * 1.3,
          m.z - m.vz * back + (Math.random() - 0.5) * mSize * 1.3,
          -m.vx * 0.04 + (Math.random() - 0.5) * 1.6, 0.7, -m.vz * 0.04 + (Math.random() - 0.5) * 1.6,
          0.42 + mSize * 0.62, 0.95, kind === 0 ? 0.24 : 1.0, kind === 0 ? 0.22 : kind === 1 ? 0.82 : 0.50, kind === 0 ? 0.22 : 0.12);
      }
      const gh = sampleHeight(m.x, m.z);
      if ((m.fallT && m.age >= m.fallT) || m.y <= gh + 0.2) { m.x = m.tx ?? m.x; m.z = m.tz ?? m.z;
        // v2.6 Impacto: hueco/crater con borde, salpica agua y avienta todo
        const cx = worldToGridX(m.x), cz = worldToGridZ(m.z);
        const rad = Math.round(7 + mSize * 8.5); // chico ~10, mediano ~16, grande ~29 celdas
        const waterHere = sampleWater(m.x, m.z);
        let displaced = 0;
        for (let dz = -rad; dz <= rad; dz++) for (let dx = -rad; dx <= rad; dx++) {
          const gx = Math.round(cx + dx), gz = Math.round(cz + dz);
          if (!inGrid(gx, gz)) continue;
          const d = Math.hypot(dx, dz) / rad;
          if (d < 1.0) {
            const k = idx(gx, gz);
            if (wallMask[k] <= 0.4) {
              if (d < 0.62) h[k] = clamp(h[k] - Math.cos((d / 0.62) * Math.PI * 0.5) * (1.5 + mSize * 2.9), H_MIN, H_MAX); // crater segun tamano
              else h[k] = clamp(h[k] + Math.sin(((d - 0.62) / 0.38) * Math.PI) * (0.5 + mSize * 0.8), H_MIN, H_MAX);
            }
            scorch[k] = Math.max(scorch[k], 1.0 - d * 0.55);
            rockAmt[k] = Math.min(1, rockAmt[k] + 0.6);
            if (d < 0.72) { soilAmt[k] = Math.min(soilAmt[k], 0.15); soilWater[k] = SOIL_WATER_CAP; } // fondo solido impermeable
            grass[k] = 0; snow[k] = 0;
            if (d < 0.85 && water[k] > 0) { displaced += water[k] * 0.95; water[k] *= 0.05; foam[k] = 1; }
            if (waterHere < 0.25) { // en tierra seca: lava/fuego; en agua: vapor
              if (d < 0.34) lava[k] = Math.min(3.0, lava[k] + 0.9);
              else if (d < 0.7) fire[k] = Math.max(fire[k], 0.85);
            }
          }
        }
        // v2.9 el agua NO se elimina: se avienta a los lados en un anillo
        // ancho (onda) conservando el volumen aprox. del centro.
        if (displaced > 0.01) {
          const ring = [];
          const rOut = Math.round(rad * 1.45);
          for (let dz = -rOut; dz <= rOut; dz++) for (let dx = -rOut; dx <= rOut; dx++) {
            const gx = Math.round(cx + dx), gz = Math.round(cz + dz);
            if (!inGrid(gx, gz)) continue;
            const d = Math.hypot(dx, dz) / rad;
            if (d >= 0.88 && d <= 1.45) ring.push({ k: idx(gx, gz), w: Math.exp(-Math.pow((d - 1.08) / 0.17, 2)) + 0.12 });
          }
          let remaining = displaced;
          for (let pass = 0; pass < 3 && remaining > 0.001 && ring.length; pass++) {
            const totalW = ring.reduce((a, r) => a + r.w, 0);
            let used = 0;
            for (const r of ring) {
              const add = Math.min(remaining * r.w / totalW, Math.max(0, WATER_MAX - water[r.k]));
              water[r.k] += add; foam[r.k] = 1; used += add;
            }
            remaining -= used;
            if (used <= 0.001) break;
          }
          m.displacedWater = displaced;
          m.displacedRemaining = remaining;
        }
        addWaveEvent(m.x, m.z, (waterHere > 0.1 ? 2.7 : 1.0) * mSize, 40 + mSize * 36);
        global.SandboxWaterV18?.addRadialImpulse?.(global.SandboxSim, m.x, m.z, 5.5 + mSize * 4.5, (rad * 1.5) * CELL);
        state.meteorFlash = { x: m.x, y: gh + 1.0, z: m.z, t: 0, size: mSize };
        // ONDA DE CHOQUE: anillo que avienta y sacude todo a su paso
        shockwaves.push({ x: m.x, z: m.z, t: 0, size: mSize });
        // Salpicadura / escombros que vuelan
        for (let p = 0; p < Math.round(80 + mSize * 100); p++) {
          const a = Math.random() * Math.PI * 2, sp = (3.5 + Math.random() * 7.5) * (0.55 + mSize * 0.45);
          const wet = waterHere > 0.12 && p % 5 !== 0;
          spawnParticle(wet ? "wake" : (p % 3 ? "dust" : "ember"), m.x, gh + 0.6, m.z,
            Math.cos(a) * sp, (4.5 + Math.random() * 6.5) * (0.6 + mSize * 0.4), Math.sin(a) * sp,
            wet ? 0.62 : 0.72, 1.45, wet ? 0.68 : 0.85, wet ? 0.88 : 0.60, wet ? 1.0 : 0.38);
        }
        for (let p = 0; p < Math.round(26 + mSize * 34); p++) {
          const a = Math.random() * Math.PI * 2, rr = Math.random() * (1.2 + mSize * 1.6), dark = p % 3 !== 0;
          spawnParticle(dark ? "vapor" : "flame", m.x + Math.cos(a) * rr, gh + 0.8 + Math.random() * 1.6, m.z + Math.sin(a) * rr,
            Math.cos(a) * 1.1, 3.8 + Math.random() * 3.6, Math.sin(a) * 1.1,
            1.05 + mSize * 0.45, 2.7, dark ? 0.30 : 1.0, dark ? 0.27 : 0.52, dark ? 0.26 : 0.12);
        }
        if (waterHere > 0.12) for (let p = 0; p < 16; p++)
          spawnParticle("vapor", m.x + (Math.random() - 0.5) * 3, gh + 1.0, m.z + (Math.random() - 0.5) * 3,
            (Math.random() - 0.5) * 2, 2.6 + Math.random() * 2, (Math.random() - 0.5) * 2, 0.9, 1.8, 0.9, 0.94, 0.98);
        // Avienta criaturas, canoas y dana estructuras; plantas cercanas caen
        const blastR = 9 + mSize * 10;
        for (const cr of creatures) { const d = Math.hypot(cr.x - m.x, cr.z - m.z); if (d < blastR) { flingEntity(cr, m.x, m.z, 8 + mSize * 8); cr.hp -= Math.max(0, (14 + mSize * 20) - d * 1.6); } }
        for (const cn of canoes) if (Math.hypot(cn.x - m.x, cn.z - m.z) < blastR + 2) flingEntity(cn, m.x, m.z, 7 + mSize * 7);
        for (const st of structures) { const d = Math.hypot(st.x - m.x, st.z - m.z); if (d < blastR) st.hp -= (blastR - d) * (3 + mSize * 3); }
        for (const v of [...villages]) { const fd = Math.hypot((v.flagX ?? v.x) - m.x, (v.flagZ ?? v.z) - m.z); if (fd < blastR) damageFlag(v, (blastR - fd) * (4 + mSize * 5)); }
        plants = plants.filter(pl => Math.hypot(pl.x - m.x, pl.z - m.z) > 2.6 + mSize * 3.2);
        vibratePhone([120, 40, 180]);
        global.SandboxAudio?.fx("explosion", { size: mSize });
        meteors.splice(i, 1);
      }
    }

    if (tornados.length) tornados = []; // v2.8 sin tornados, ni de guardados viejos
    // v2.8 ONDA DE CHOQUE del meteorito: anillo expansivo visible que
    // avienta criaturas/canoas, levanta espuma y sacude el agua al pasar.
    for (let i = shockwaves.length - 1; i >= 0; i--) {
      const sw = shockwaves[i]; sw.t += dt;
      const front = sw.t * (22 + sw.size * 8);
      const maxR = 20 + sw.size * 26;
      if (front > maxR) { shockwaves.splice(i, 1); continue; }
      for (let a = 0; a < 36; a++) {
        const ang = a / 36 * Math.PI * 2;
        const px = sw.x + Math.cos(ang) * front, pz = sw.z + Math.sin(ang) * front;
        if (Math.abs(px) > HALF || Math.abs(pz) > HALF) continue;
        if (Math.random() < 0.55) spawnParticle("dust", px, sampleHeight(px, pz) + 0.45, pz,
          Math.cos(ang) * 3.2, 1.5, Math.sin(ang) * 3.2, 0.65, 0.55, 0.86, 0.78, 0.62);
      }
      for (const cr of creatures) { const d = Math.hypot(cr.x - sw.x, cr.z - sw.z); if (Math.abs(d - front) < 1.6 && !cr._swHit) { cr._swHit = sw; flingEntity(cr, sw.x, sw.z, 3 + sw.size * 3.5); } }
      for (const cn of canoes) { const d = Math.hypot(cn.x - sw.x, cn.z - sw.z); if (Math.abs(d - front) < 1.8 && !cn._swHit) { cn._swHit = sw; flingEntity(cn, sw.x, sw.z, 3 + sw.size * 3); } }
    }

    // 7. Clima v2.4 SIN NUBES (eran billboards 2D, no volumen real):
    // la evaporacion se disipa y la lluvia es directa con la herramienta.
    state.evapPool = Math.max(0, state.evapPool - dt * 1.5);
    for (let ti = 0; ti < 900; ti++) { const tk = (Math.random() * N) | 0; trail[tk] *= (1 - dt * 0.012); } // senderos se borran muy lento
    state.rainIntensity = Math.max(0, (state.rainIntensity || 0) - dt * 0.35);
    if (clouds.length) clouds = []; // guardados viejos: fuera nubes

    // 8. Plants growth, natural biome spreading & fire reaction
    for (let i = plants.length - 1; i >= 0; i--) {
      const p = plants[i];
      p.age += dt;
      const gx = clamp(Math.round(worldToGridX(p.x)), 0, GRID - 1);
      const gz = clamp(Math.round(worldToGridZ(p.z)), 0, GRID - 1);
      const k = idx(gx, gz);
      if (water[k] > 0.35 || lava[k] > 0.03) {
        p.hp -= dt * 45;
      } else if (fire[k] > 0.08) {
        p.hp -= dt * 32;
        fire[k] = Math.min(1.0, fire[k] + dt * 0.5);
      } else {
        const growRate = (soilWater[k] > 0.8 ? 0.14 : 0.04) * (p.type === "cactus" ? 0.8 : 1.0);
        if (p.scale < 1.0) p.scale = Math.min(1.0, p.scale + dt * growRate);
        // Occasional natural seeding nearby
        if (p.scale > 0.85 && plants.length < 240 && Math.random() < dt * 0.018) {
          const sx = p.x + (Math.random() - 0.5) * 4.5;
          const sz = p.z + (Math.random() - 0.5) * 4.5;
          const sgx = clamp(Math.round(worldToGridX(sx)), 0, GRID - 1);
          const sgz = clamp(Math.round(worldToGridZ(sz)), 0, GRID - 1);
          const sk = idx(sgx, sgz);
          if (p.type === "cactus") {
            if (soilAmt[sk] < 0.45 && soilWater[sk] < 1.0 && water[sk] < 0.05 && h[sk] > 1.8 && h[sk] < 4.2) {
              spawnPlant("cactus", sx, sz, 0.35);
            }
          } else if (grass[sk] > 0.35 && water[sk] < 0.08) {
            spawnPlant(p.type, sx, sz, 0.3);
          }
        }
      }
      if (p.hp <= 0) plants.splice(i, 1);
    }

    // 9. Structures & Villages (WorldBox-inspired living expansion & eras)
    for (let i = structures.length - 1; i >= 0; i--) {
      const st = structures[i];
      st.occupants = 0;
      const gx = clamp(Math.round(worldToGridX(st.x)), 0, GRID - 1);
      const gz = clamp(Math.round(worldToGridZ(st.z)), 0, GRID - 1);
      const k = idx(gx, gz);
      if (st.type === "campfire") {
        if (water[k] > 0.08) { structures.splice(i, 1); continue; }
        if (Math.random() < dt * 7.0) {
          spawnParticle("flame", st.x + (Math.random() - 0.5) * 0.25, h[k] + 0.28, st.z + (Math.random() - 0.5) * 0.25,
            (Math.random() - 0.5) * 0.2, 1.2 + Math.random() * 0.5, (Math.random() - 0.5) * 0.2, 0.24, 0.45, 1.0, 0.56, 0.14);
        }
        if (Math.random() < dt * 3.2) { // chispas llevadas por el viento
          spawnParticle("ember", st.x, h[k] + 0.55, st.z,
            Math.cos(state.windAngle) * state.windSpeed * 1.7 + (Math.random() - 0.5) * 0.5, 1.5 + Math.random(), Math.sin(state.windAngle) * state.windSpeed * 1.7,
            0.16, 0.9, 1.0, 0.62, 0.18);
        }
        if (Math.random() < dt * 1.7) { // humo que se lo lleva el viento
          spawnParticle("vapor", st.x, h[k] + 0.75, st.z,
            Math.cos(state.windAngle) * state.windSpeed * 1.25, 0.72, Math.sin(state.windAngle) * state.windSpeed * 1.25,
            0.34, 2.4, 0.62, 0.64, 0.68);
        }
      } else {
        if (lava[k] > 0.05) st.hp -= dt * 40;
        else if (fire[k] > 0.1 && st.type === "house") st.hp -= dt * 14;
        if (st.type === "house" && Math.random() < dt * 1.4 && (night || Math.random() < 0.3)) {
          spawnParticle("vapor", st.x + 0.22, h[k] + 1.35, st.z - 0.1, Math.cos(state.windAngle) * state.windSpeed, 0.85, Math.sin(state.windAngle) * state.windSpeed, 0.30, 1.9, 0.78, 0.80, 0.84);
        }
        if (st.type === "creation" && (st.progress ?? 1) >= 1 && (st.arch === "forge" || st.arch === "fire") && Math.random() < dt * 2.4) {
          spawnParticle("vapor", st.x, h[k] + 1.25, st.z,
            Math.cos(state.windAngle) * state.windSpeed * 1.35, 0.9, Math.sin(state.windAngle) * state.windSpeed * 1.35,
            0.38, 2.6, 0.58, 0.60, 0.64);
        }
        if (st.hp <= 0) structures.splice(i, 1);
      }
    }

    for (let i = villages.length - 1; i >= 0; i--) {
      const v = villages[i];
      const pop = creatures.filter(c => c.kind === "human" && c.villageId === v.id).length;
      const houses = structures.filter(s => s.type === "house" && s.villageId === v.id);
      // v2.8: sin gente el pueblo se acaba (aunque queden casas);
      // con 1 sola persona no sobrevive: cuenta regresiva de abandono.
      if (pop === 0) { fallCapital(v, null); continue; }
      if (pop <= 1) { v.declineTimer = (v.declineTimer || 0) + dt; if (v.declineTimer > 25) { fallCapital(v, null); continue; } }
      else v.declineTimer = 0;
      // v2.8 la banderita sufre con agua/lava/fuego (inundacion, volcan...)
      {
        const fk = idx(clamp(Math.round(worldToGridX(v.flagX ?? v.x)), 0, GRID - 1), clamp(Math.round(worldToGridZ(v.flagZ ?? v.z)), 0, GRID - 1));
        if (lava[fk] > 0.03) damageFlag(v, dt * 26);
        else if (fire[fk] > 0.15) damageFlag(v, dt * 16);
        else if (water[fk] > 0.25) damageFlag(v, dt * 15);
        if (!villages.includes(v)) continue;
        // Enemigos junto a la bandera la atacan; si cae con ellos ahi,
        // la capturan y el pueblo cambia de bando.
        let captor = null, attackers = 0;
        for (const c of creatures) {
          if (c.kind !== "human" || !c.villageId || c.villageId === v.id) continue;
          if (Math.hypot(c.x - (v.flagX ?? v.x), c.z - (v.flagZ ?? v.z)) < 2.4) {
            const ov = villages.find(vv => vv.id === c.villageId);
            if (ov && relationOf(v, ov) < -20) { attackers++; captor = ov; }
          }
        }
        if (attackers > 0) { damageFlag(v, dt * attackers * 7.5, captor); if (!villages.includes(v)) continue; }
        else if ((v.flagHp ?? 100) < 100) v.flagHp = Math.min(100, v.flagHp + dt * 1.6); // la reparan en paz
      }

      ensureTribeCamp(v);
      ensureVillageFields(v);
      v.age += dt;
      applyCreationEffects(v, dt);
      advanceVillageStage(v, pop, houses.length);
      // v2.9 construccion continua de las 30 creaciones de la etapa.
      v.creationTimer -= dt;
      if (v.creationTimer <= 0) {
        v.creationTimer = 3.2 + Math.random() * 2.2;
        if (pop >= 3 && !v._warTarget) startNextCreation(v);
      }
      // v2.7 equipo: mejora con era + recursos (palos->piedra->madera->hierro)
      const gearTarget = clamp(v.era + (((v.wood > 26 && v.food > 26) || v.craftProgress > 18) ? 1 : 0), 0, 3);
      if (gearTarget > (v.gear || 0) && v.wood >= 8) { v.gear = gearTarget; v.wood -= 8; v.xp += 6; }
      for (const c of creatures) if (c.kind === "human" && c.villageId === v.id) c.gear = v.gear || 0;
      // v2.7 territorio: crece con poblacion/casas/era, se ve como anillo de color
      const terrTarget = 8 + pop * 0.85 + houses.length * 1.5 + v.era * 3.2 + villageCreations(v, true).length * 0.22;
      v.territory = (v.territory || 9) + (terrTarget - (v.territory || 9)) * Math.min(1, dt * 0.05);
      // v2.7 diplomacia: amistad (comercio) o guerra segun cercania/recursos/caracter
      v.diplomacyTimer = (v.diplomacyTimer ?? 3) - dt;
      if (v.diplomacyTimer <= 0) {
        v.diplomacyTimer = 2.4 + Math.random() * 2.4;
        for (const o of villages) {
          if (o === v || o.id < v.id) continue;
          const d = Math.hypot(o.x - v.x, o.z - v.z);
          if (d > 175) continue;
          let rel = relationOf(v, o);
          const overlap = d < (v.territory + o.territory) * 0.92;
          const hungry = (v.food < 9 || o.food < 9);
          const rich = (v.food > 24 && o.food > 24);
          let drift = (0.5 - (v.personality + o.personality) / 2) * 3.2;
          if (overlap) drift -= 2.6;                 // territorios que se pisan: tension
          if (hungry) drift -= 1.8;                  // escasez: pelean por comida
          if (rich && !overlap) drift += 2.4;        // abundancia: amistad
          if (Math.abs(v.era - o.era) >= 2) drift -= 0.8;
          rel = setRelation(v, o, rel + drift);
          if (rel > 45) { // AMISTAD: comercio de comida/madera
            const give = Math.min(3, Math.max(0, v.food - 14));
            if (give > 0) { v.food -= give; o.food += give; o.wood += 1; v.xp += 1.5; o.xp += 1.5; }
          }
        }
      }
      v.xp += dt * (0.07 + pop * 0.025); // el XP real viene de oficios/creaciones
              // v2.7 guerra activa y conquista de territorio/casas
      v._warTarget = null;
      for (const o of villages) {
        if (o === v) continue;
        if (relationOf(v, o) < -45 && Math.hypot(o.x - v.x, o.z - v.z) < 175) { v._warTarget = o.id; break; }
      }
      if (v._warTarget) {
        const foe = villages.find(vv => vv.id === v._warTarget);
        const foePop = creatures.filter(c => c.kind === "human" && c.villageId === foe.id).length;
        const foeHouses = structures.filter(st => st.type === "house" && st.villageId === foe.id);
        const attackersNear = creatures.filter(c => c.kind === "human" && c.villageId === v.id && Math.hypot(c.x - foe.x, c.z - foe.z) < 7).length;
        if (attackersNear >= 2 && (foePop <= 2 || foeHouses.length <= 1)) {
          // v2.8 CONQUISTA = capturar la banderita capital: el pueblo
          // cambia de bando entero (gente, casas, fogata, territorio).
          fallCapital(foe, v);
          v._warTarget = null;
          for (let pp = 0; pp < 18; pp++) spawnParticle("bless", foe.x + (Math.random() - 0.5) * 4, sampleHeight(foe.x, foe.z) + 1.2, foe.z + (Math.random() - 0.5) * 4, 0, 1.4, 0, 0.4, 1.3, v.color[0], v.color[1], v.color[2]);
        }
      }
      advanceVillageStage(v, pop, houses.length);

      v.buildTimer -= dt;
      if (v.buildTimer <= 0 && pop > 0) {
        v.buildTimer = 11.0 + Math.random() * 6.0;
        // Expand village: build new house if pop > houses*2, or launch canoe if near water
        if (houses.length < [4,6,9,12][v.era || 0] && pop >= houses.length * 2 && v.wood >= 6 && !v._warTarget) {
          for (let tries = 0; tries < 8; tries++) {
            const a = Math.random() * Math.PI * 2;
            const r = 2.6 + Math.random() * (4.2 + (v.era || 0) * 2.4);
            const bx = v.x + Math.cos(a) * r, bz = v.z + Math.sin(a) * r;
            if (sampleWater(bx, bz) < 0.08 && sampleLava(bx, bz) < 0.02) {
              if (spawnStructure("house", bx, bz, v.id)) {
                v.wood -= 6;
                v.xp += 10;
                break;
              }
            }
          }
        }
        // Spawn new villager if village has food & housing room
        if (pop < houses.length * 3 + 2 + villageCreations(v, true).filter(st => st.effect === "pop").length && v.food >= 10 && creatures.length < 220) {
          const base = houses[0] || v;
          const nh = spawnCreature("human", base.x + (Math.random() - 0.5) * 1.4, base.z + (Math.random() - 0.5) * 1.4);
          if (nh) { nh.villageId = v.id; ensureHumanIdentity(nh); rebalanceRoles(v); v.food -= 8; }
        }
        // Build a canoe if water is close and village has fewer than 2 canoes
        const vc = canoes.filter(c => c.villageId === v.id).length;
        if (vc < 2 && v.wood >= 5) {
          for (let a = 0; a < 12; a++) {
            const ang = (a / 12) * Math.PI * 2;
            for (let r = 2.0; r <= 7.5; r += 1.5) {
              const wx = v.x + Math.cos(ang) * r, wz = v.z + Math.sin(ang) * r;
              if (sampleWater(wx, wz) > 0.22) {
                if (spawnCanoe(wx, wz, v.id)) { v.wood -= 5; a = 99; break; }
              }
            }
          }
        }
      }
    }

    // 10. Canoes floating & navigating water smoothly (ZERO bubbles, only flat wake shimmer)
    for (let i = canoes.length - 1; i >= 0; i--) {
      const cn = canoes[i];
      if (cn.flingVx || cn.flingVz) { // v2.6 aventada por la ola/impacto
        cn.x = clamp(cn.x + cn.flingVx * dt, -HALF + 1, HALF - 1);
        cn.z = clamp(cn.z + cn.flingVz * dt, -HALF + 1, HALF - 1);
        cn.yaw += dt * 2.4; cn.flingVx *= (1 - dt * 1.6); cn.flingVz *= (1 - dt * 1.6);
        if (Math.hypot(cn.flingVx, cn.flingVz) < 0.3) { cn.flingVx = 0; cn.flingVz = 0; }
      }
      const wd = sampleWater(cn.x, cn.z);
      if (wd > 0.08) {
        const speed = 1.05;
        const nx = cn.x + Math.cos(cn.yaw) * speed * dt;
        const nz = cn.z + Math.sin(cn.yaw) * speed * dt;
        if (Math.abs(nx) < HALF - 1.2 && Math.abs(nz) < HALF - 1.2 && sampleWater(nx, nz) > 0.10) {
          cn.x = nx; cn.z = nz;
          cn.yaw += Math.sin(state.simTime * 0.7 + cn.id) * 0.35 * dt;
          if (Math.random() < dt * 3.5) {
            spawnParticle("wake", cn.x - Math.cos(cn.yaw) * 0.5, sampleHeight(cn.x, cn.z) + wd + 0.03,
              cn.z - Math.sin(cn.yaw) * 0.5, 0, 0.02, 0, 0.30, 0.65, 0.85, 0.96, 1.0);
          }
        } else {
          cn.yaw += 1.35 + Math.random() * 0.8;
        }
      }
    }

    // 11. Anthills maintaining active ant colonies
    for (let i = anthills.length - 1; i >= 0; i--) {
      const ah = anthills[i];
      if (sampleWater(ah.x, ah.z) > 0.22 || sampleLava(ah.x, ah.z) > 0.04) {
        anthills.splice(i, 1);
        continue;
      }
      ah.spawnTimer -= dt;
      if (ah.spawnTimer <= 0) {
        ah.spawnTimer = 3.5;
        const myAnts = creatures.filter(c => c.kind === "ant" && c.homeId === ah.id).length;
        if (myAnts < 9) {
          const ant = spawnCreature("ant", ah.x + (Math.random() - 0.5) * 0.6, ah.z + (Math.random() - 0.5) * 0.6);
          if (ant) ant.homeId = ah.id;
        }
      }
    }

    // 12. Creatures AI & 3D proportional movement
    for (let i = creatures.length - 1; i >= 0; i--) {
      const cr = creatures[i];
      const spec = SPECIES_INFO[cr.kind];
      cr.age += dt;
      cr.anim += dt * (4.5 + spec.speed * 2.2);
      if (cr.blessTimer > 0) cr.blessTimer = Math.max(0, cr.blessTimer - dt);
      cr.hunger = Math.min(1, cr.hunger + dt * 0.012);
      cr.thirst = Math.min(1, cr.thirst + dt * 0.015);
      cr.sheltered = false;

      const curH = sampleHeight(cr.x, cr.z);
      const curW = sampleWater(cr.x, cr.z);
      const curL = sampleLava(cr.x, cr.z);
      const curF = sampleFire(cr.x, cr.z);

      // Environmental hazard check
      if (curL > 0.03) cr.hp -= dt * 55;
      if (curF > 0.12 && !spec.fly) cr.hp -= dt * 28;
      if (spec.aquatic && curW < 0.05) cr.hp -= dt * 15;

      // Danger flee: fire or lava nearby!
      let fleeing = false;
      if (!spec.fly && (curF > 0.05 || curL > 0.02)) {
        fleeing = true;
        cr.state = "flee";
        cr.tx = clamp(cr.x + (Math.random() - 0.5) * 7, -HALF + 1, HALF - 1);
        cr.tz = clamp(cr.z + (Math.random() - 0.5) * 7, -HALF + 1, HALF - 1);
      }

      // v2.9 temporizador de trabajo/comida por frame + sendero pisado.
      if (cr.kind === "human") {
        ensureHumanIdentity(cr);
        if (cr.taskPhase === "work" && !fleeing) {
          cr.taskTimer = (cr.taskTimer || 0) - dt;
          if (Math.random() < dt * 2.2) spawnParticle(cr.role === "pescador" || cr.role === "aguador" ? "wake" : "dust",
            cr.x + (Math.random() - 0.5) * 0.7, cr.y + 0.45, cr.z + (Math.random() - 0.5) * 0.7,
            (Math.random() - 0.5) * 0.7, 0.8, (Math.random() - 0.5) * 0.7, 0.28, 0.65, 0.86, 0.78, 0.62);
          if (cr.taskTimer <= 0) {
            const vv = villages.find(v2 => v2.id === cr.villageId);
            if (cr.eating) {
              cr.eating = false; cr.hunger = 0.08;
              if (vv) vv.food = Math.max(0, vv.food - 1.2);
              cr.taskPhase = "go"; cr.taskTarget = null;
            } else if (vv) finishWork(cr, vv);
            else { cr.taskPhase = "go"; cr.taskTarget = null; }
            cr.thinkTimer = 0;
          }
        }
        if (!cr.sheltered && curW < 0.08) {
          const tg = idx(clamp(Math.round(worldToGridX(cr.x)), 0, GRID - 1), clamp(Math.round(worldToGridZ(cr.z)), 0, GRID - 1));
          trail[tg] = Math.min(1, trail[tg] + dt * 0.20);
          grass[tg] *= (1 - dt * 0.10);
        }
      }
      cr.thinkTimer -= dt;
      if (cr.thinkTimer <= 0 && !fleeing) {
        cr.thinkTimer = cr.kind === "human" ? 0.34 + Math.random() * 0.28 : 1.2 + Math.random() * 1.8;

        if (cr.kind === "ant") {
          const home = anthills.find(a => a.id === cr.homeId) || anthills[0];
          if (home) {
            cr.homeId = home.id;
            if (cr.carrying) {
              cr.tx = home.x; cr.tz = home.z;
              if (Math.hypot(cr.x - home.x, cr.z - home.z) < 0.65) {
                cr.carrying = false;
                home.food += 1;
              }
            } else {
              const ang = Math.random() * Math.PI * 2;
              const rad = 1.4 + Math.random() * 3.0;
              cr.tx = clamp(home.x + Math.cos(ang) * rad, -HALF + 1, HALF - 1);
              cr.tz = clamp(home.z + Math.sin(ang) * rad, -HALF + 1, HALF - 1);
              if (Math.hypot(cr.x - home.x, cr.z - home.z) > 1.5) cr.carrying = true;
            }
          } else {
            cr.tx = clamp(cr.x + (Math.random() - 0.5) * 4, -HALF + 1, HALF - 1);
            cr.tz = clamp(cr.z + (Math.random() - 0.5) * 4, -HALF + 1, HALF - 1);
          }
        } else if (cr.kind === "human") {
          const v = villages.find(vv => vv.id === cr.villageId) || findNearestVillage(cr.x, cr.z, 12.0);
          if (v) cr.villageId = v.id;

          // 1) Firefighter: extinguish fire within 4.5 world units!
          let foundFire = false;
          const cgx = Math.round(worldToGridX(cr.x)), cgz = Math.round(worldToGridZ(cr.z));
          for (let dz = -10; dz <= 10 && !foundFire; dz += 2) {
            for (let dx = -10; dx <= 10 && !foundFire; dx += 2) {
              if (inGrid(cgx + dx, cgz + dz) && fire[idx(cgx + dx, cgz + dz)] > 0.12) {
                foundFire = true;
                cr.state = "firefight";
                cr.tx = gridToWorldX(cgx + dx);
                cr.tz = gridToWorldZ(cgz + dz);
                if (Math.hypot(cr.tx - cr.x, cr.tz - cr.z) < 2.2) {
                  for (let fz = -2; fz <= 2; fz++) for (let fx = -2; fx <= 2; fx++) {
                    if (inGrid(cgx + dx + fx, cgz + dz + fz)) {
                      const fk = idx(cgx + dx + fx, cgz + dz + fz);
                      if (fire[fk] > 0) {
                        fire[fk] = 0;
                        water[fk] = Math.min(2.0, water[fk] + 0.12);
                        state.stats.fireExtinguished++;
                      }
                    }
                  }
                  spawnParticle("vapor", cr.tx, sampleHeight(cr.tx, cr.tz) + 0.4, cr.tz, 0, 1.6, 0, 0.5, 1.2, 0.86, 0.92, 0.98);
                }
              }
            }
          }

          // 2) v2.9 OFICIOS: cada humano hace lo suyo todo el dia; de
          // noche duerme en su casita salvo guardia/cuidador. En guerra
          // solo marchan guardia/cazador/explorador; los demas siguen
          // alimentando y cuidando el pueblo.
          if (!foundFire) {
            if (cr.thirst > 0.88 && cr.taskPhase !== "work" && cr.taskPhase !== "return") {
              const sp = shorePoint(cr.x, cr.z, 18);
              if (sp) { cr.state = "drink"; cr.activity = "Yendo a tomar agua"; cr.tx = sp.x; cr.tz = sp.z; cr.taskPhase = "go"; cr.taskTarget = null; }
              else if (v) planHumanTask(cr, v, night);
            } else          if (v && v._warTarget && (cr.role === "guardia" || cr.role === "cazador" || cr.role === "explorador")) {
              // v2.7 GUERRA: guerreros marchan al campamento enemigo y pelean
              const foe = villages.find(vv => vv.id === v._warTarget);
              if (foe) {
                cr.state = "war"; cr.activity = "En guerra por " + v.name; cr.taskPhase = "war";
                const enemy = creatures.find(o => o.kind === "human" && o.villageId === foe.id && Math.hypot(o.x - cr.x, o.z - cr.z) < 9);
                let goal = enemy;
                if (!goal) { // sin enemigos cerca: a quemar/capturar las casitas
                  let bd = 14;
                  for (const st of structures) if (st.villageId === foe.id && st.type === "house") {
                    const dd = Math.hypot(st.x - cr.x, st.z - cr.z);
                    if (dd < bd) { bd = dd; goal = st; }
                  }
                  if (!goal) goal = foe;
                }
                cr.tx = goal.x + (Math.random() - 0.5) * 1.6;
                cr.tz = goal.z + (Math.random() - 0.5) * 1.6;
                const dmg = 2.6 + (cr.gear || 0) * 2.2; // mejor equipo, mas dano
                if (enemy && Math.hypot(enemy.x - cr.x, enemy.z - cr.z) < 1.15) {
                  enemy.hp -= dmg * 2.4;
                  if (Math.random() < 0.6) spawnParticle("dust", enemy.x, enemy.y + 0.5, enemy.z, (Math.random() - 0.5), 1.2, (Math.random() - 0.5), 0.34, 0.55, 0.85, 0.45, 0.3);
                }
                for (const st of structures) {
                  if (st.villageId === foe.id && Math.hypot(st.x - cr.x, st.z - cr.z) < 1.7) st.hp -= dmg * 4.2;
                }
                // v2.8 los guerreros tambien tumban la banderita capital
                if (Math.hypot(cr.x - (foe.flagX ?? foe.x), cr.z - (foe.flagZ ?? foe.z)) < 3.2) damageFlag(foe, dmg * 2.6, v);
              }
            } else if (v) {
              planHumanTask(cr, v, night);
            } else {
              cr.state = "roam"; cr.activity = "Buscando un nuevo hogar";
              cr.tx = clamp(cr.x + (Math.random() - 0.5) * 7, -HALF + 1, HALF - 1);
              cr.tz = clamp(cr.z + (Math.random() - 0.5) * 7, -HALF + 1, HALF - 1);
            }
          }
        } else if (spec.aquatic) {
          // Fish stay in water
          for (let tries = 0; tries < 6; tries++) {
            const tx = clamp(cr.x + (Math.random() - 0.5) * 6, -HALF + 1, HALF - 1);
            const tz = clamp(cr.z + (Math.random() - 0.5) * 6, -HALF + 1, HALF - 1);
            if (sampleWater(tx, tz) > 0.14) { cr.tx = tx; cr.tz = tz; break; }
          }
        } else if (spec.fly) {
          if (night) { // duerme en un arbol cercano
            const tree = nearestOf(plants, cr.x, cr.z, 30, pl => pl.type !== "flower");
            cr.tx = tree ? tree.x : cr.x; cr.tz = tree ? tree.z : cr.z; cr.state = "roost";
          } else {
            cr.tx = clamp((Math.random() - 0.5) * (WORLD - 4), -HALF + 2, HALF - 2);
            cr.tz = clamp((Math.random() - 0.5) * (WORLD - 4), -HALF + 2, HALF - 2);
          }
        } else {
          // Predators chase rabbits; herbivores graze grass or drink
          if (cr.kind === "fox" || cr.kind === "wolf") {
            const prey = creatures.find(o => (o.kind === "rabbit" || (cr.kind === "wolf" && o.kind === "sheep")) && Math.hypot(o.x - cr.x, o.z - cr.z) < 7.0);
            if (prey) {
              cr.state = "hunt";
              cr.tx = prey.x; cr.tz = prey.z;
              if (Math.hypot(prey.x - cr.x, prey.z - cr.z) < 0.55) {
                prey.hp = 0;
                cr.hunger = 0;
              }
            } else {
              cr.state = "roam";
              cr.tx = clamp(cr.x + (Math.random() - 0.5) * 8, -HALF + 1, HALF - 1);
              cr.tz = clamp(cr.z + (Math.random() - 0.5) * 8, -HALF + 1, HALF - 1);
            }
          } else if (night && (cr.kind === "rabbit" || cr.kind === "sheep")) {
            // Fauna nocturna: se acerca al calor/luz de la fogata, sin entrar.
            const fireSt = nearestOf(structures, cr.x, cr.z, 34, st => st.type === "campfire");
            if (fireSt) {
              const a = Math.random() * Math.PI * 2, r = 3.2 + Math.random() * 2.2;
              cr.state = "graze"; cr.tx = fireSt.x + Math.cos(a) * r; cr.tz = fireSt.z + Math.sin(a) * r;
            } else {
              cr.state = "graze";
              cr.tx = clamp(cr.x + (Math.random() - 0.5) * 5, -HALF + 1, HALF - 1);
              cr.tz = clamp(cr.z + (Math.random() - 0.5) * 5, -HALF + 1, HALF - 1);
            }
          } else {
            cr.state = "graze";
            cr.tx = clamp(cr.x + (Math.random() - 0.5) * 6.5, -HALF + 1, HALF - 1);
            cr.tz = clamp(cr.z + (Math.random() - 0.5) * 6.5, -HALF + 1, HALF - 1);
          }
        }
      }

      // Check active shelter occupancy
      if (cr.kind === "human" && cr.state === "shelter" && night) {
        const sh = structures.find(s => (s.type === "house" || s.type === "cave") && Math.hypot(s.x - cr.x, s.z - cr.z) < 0.85);
        if (sh) {
          cr.sheltered = true;
          sh.occupants++;
          cr.hp = Math.min(cr.maxHp, cr.hp + dt * 4);
        }
      }

      // Drink if touching water
      if (curW > 0.04) cr.thirst = Math.max(0, cr.thirst - dt * 0.8);

      // v2.6 aventado por meteorito/terremoto: vuela y cae con gravedad
      if (cr.flingVx || cr.flingVz || cr.flingH > 0) {
        cr.x = clamp(cr.x + (cr.flingVx || 0) * dt, -HALF + 0.7, HALF - 0.7);
        cr.z = clamp(cr.z + (cr.flingVz || 0) * dt, -HALF + 0.7, HALF - 0.7);
        cr.flingVy = (cr.flingVy || 0) - 17 * dt;
        cr.flingH = Math.max(0, (cr.flingH || 0) + cr.flingVy * dt);
        if (cr.flingH <= 0) { cr.flingVx *= 0.45; cr.flingVz *= 0.45; cr.flingVy = 0; if (Math.hypot(cr.flingVx, cr.flingVz) < 0.4) { cr.flingVx = 0; cr.flingVz = 0; } }
      }
      // Move smoothly toward target
      if (!cr.sheltered && !cr.flingH) {
        const dx = cr.tx - cr.x, dz = cr.tz - cr.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.12) {
          const onBridge = cr.kind === "human" && structures.some(st => st.type === "creation" && st.arch === "bridge" && (st.progress ?? 1) >= 1 && Math.hypot(st.x - cr.x, st.z - cr.z) < 3.0);
          const spd = spec.speed * (fleeing ? 1.55 : cr.state === "war" ? 1.38 : 1.0) * (cr.kind === "human" ? 1 + (cr.gear || 0) * 0.05 : 1.0) * (curW > 0.18 && !spec.aquatic && !spec.fly && !onBridge ? 0.55 : 1.0) * (onBridge ? 1.18 : 1.0);
          const nx = clamp(cr.x + (dx / dist) * spd * dt, -HALF + 0.7, HALF - 0.7);
          const nz = clamp(cr.z + (dz / dist) * spd * dt, -HALF + 0.7, HALF - 0.7);
          const nW = sampleWater(nx, nz);
          const nL = sampleLava(nx, nz);
          const okAquatic = !spec.aquatic || nW > 0.08;
          const okLand = spec.aquatic || spec.fly || (nL < 0.02 && (spec.swim || nW < 0.22));
          if (okAquatic && okLand) {
            cr.x = nx; cr.z = nz;
            const targetYaw = Math.atan2(dz, dx);
            let diff = targetYaw - cr.yaw;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            cr.yaw += diff * Math.min(1, dt * 8.0);
          } else {
            cr.thinkTimer = 0;
          }
        }
      }

      // Update 3D vertical coordinate cleanly above ground/water
      const gh = sampleHeight(cr.x, cr.z);
      const gw = sampleWater(cr.x, cr.z);
      if (spec.fly) {
        const targetY = Math.max(gh + gw + 2.2, 4.8 + Math.sin(cr.age * 1.4 + cr.id) * 0.65);
        cr.y += (targetY - cr.y) * Math.min(1, dt * 3.0);
      } else if (spec.aquatic) {
        cr.y = gh + Math.max(0.06, gw * 0.55);
      } else {
        const hop = (cr.kind === "rabbit" && !cr.sheltered) ? Math.abs(Math.sin(cr.anim * 0.9)) * 0.22 : 0;
        cr.y = gh + Math.min(gw, 0.22) + hop + (cr.flingH || 0);
      }

      if (cr.hp <= 0) creatures.splice(i, 1);
    }

    // 13. Update volumetric soft particles
    for (let i = particles.length - 1; i >= 0; i--) {
      const pt = particles[i];
      pt.life -= dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.z += pt.vz * dt;
      if (pt.type === "vapor") { pt.size += dt * 0.32; pt.vx *= 0.98; }
      else if (pt.type === "rain" && pt.y <= sampleHeight(pt.x, pt.z)) pt.life = 0;
      else if (pt.type === "snow" && pt.y <= sampleHeight(pt.x, pt.z)) pt.life = 0;
      if (pt.life <= 0) particles.splice(i, 1);
    }
    if (global.SandboxBombV14)  global.SandboxBombV14.stepBombs(global.SandboxSim, dt);
    if (global.SandboxExtras2D) global.SandboxExtras2D.stepExtras2D(global.SandboxSim, dt);
  }

  // ==================== SAVE / LOAD WORLDS (localStorage) ====================
  const SAVE_KEY = "sandboxCaja3D_worlds_v1";

  function encodeFloatQuant(arr, scale, offset = 0) {
    const u8 = new Uint8Array(arr.length);
    for (let i = 0; i < arr.length; i++) u8[i] = clamp(Math.round((arr[i] + offset) * scale), 0, 255);
    let bin = "";
    for (let i = 0; i < u8.length; i += 8192) {
      bin += String.fromCharCode.apply(null, u8.subarray(i, i + 8192));
    }
    return btoa(bin);
  }

  function decodeFloatQuant(b64, arr, scale, offset = 0) {
    const bin = atob(b64);
    const inv = 1 / scale;
    // Mundos de versiones anteriores (160/320): se estiran a la rejilla nueva.
    const src = Math.round(Math.sqrt(bin.length));
    if (src * src === bin.length && src !== GRID) {
      for (let gz = 0; gz < GRID; gz++) {
        const sz = Math.min(src - 1, Math.floor(gz / GRID * src));
        for (let gx = 0; gx < GRID; gx++) {
          const sx = Math.min(src - 1, Math.floor(gx / GRID * src));
          arr[gz * GRID + gx] = bin.charCodeAt(sz * src + sx) * inv - offset;
        }
      }
      return;
    }
    const len = Math.min(arr.length, bin.length);
    for (let i = 0; i < len; i++) arr[i] = bin.charCodeAt(i) * inv - offset;
  }

  function listSavedWorlds() {
    try { return JSON.parse(localStorage.getItem(SAVE_KEY) || "[]"); }
    catch { return []; }
  }

  function saveCurrentWorld(name, thumb) {
    const cleanName = (name || state.worldName || "Mi Caja 3D").trim().slice(0, 32);
    state.worldName = cleanName;
    const payload = {
      name: cleanName,
      date: Date.now(),
      thumb: thumb || null,
      seed: state.seed ?? null,
      pop: creatures.filter(c => c.kind === "human").length,
      era: villages.reduce((m, v) => Math.max(m, v.era || 0), 0),
      walls: state.walls,
      contours: state.contours,
      timeOfDay: state.timeOfDay,
      grid: GRID,
      version: 20,
      h: encodeFloatQuant(h, 255.0 / 44.0, 12.0), // altura -12..32 en un byte
      soilAmt: encodeFloatQuant(soilAmt, 255.0),
      rockAmt: encodeFloatQuant(rockAmt, 255.0),
      soilWater: encodeFloatQuant(soilWater, 50.0),
      grass: encodeFloatQuant(grass, 255.0),
      snow: encodeFloatQuant(snow, 150.0),
      ice: encodeFloatQuant(ice, 255.0),
      water: encodeFloatQuant(water, 6.0), // v3.0 0..42
      deepWater: encodeFloatQuant(deepWater, 31.0), // 0..8
      lava: encodeFloatQuant(lava, 60.0),
      wallMask: encodeFloatQuant(wallMask, 255.0),
      plants, structures, canoes, anthills, villages, creatures, clouds, volcanoes
    };
    const list = listSavedWorlds().filter(w => w.name !== cleanName);
    list.unshift(payload);
    while (list.length > 2) list.pop(); // mapa enorme: max 2 mundos en localStorage
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(list));
      return true;
    } catch {
      try { list.pop(); localStorage.setItem(SAVE_KEY, JSON.stringify(list)); return true; }
      catch { return false; }
    }
  }

  function loadSavedWorld(name) {
    const w = listSavedWorlds().find(item => item.name === name);
    if (!w) return false;
    clearAllFields();
    state.worldName = w.name;
    state.walls = w.walls !== false;
    state.contours = w.contours !== false;
    state.timeOfDay = w.timeOfDay ?? 0.36;
    if ((w.version || 0) >= 18) decodeFloatQuant(w.h, h, 255.0 / 44.0, 12.0);
    else if (w.grid === 320) decodeFloatQuant(w.h, h, 10.0, 4.0); // v1.6/v1.7 -4..20
    else decodeFloatQuant(w.h, h, 25.0, 0); // formato viejo v1.5
    decodeFloatQuant(w.soilAmt, soilAmt, 255.0);
    decodeFloatQuant(w.rockAmt, rockAmt, 255.0);
    decodeFloatQuant(w.soilWater, soilWater, 50.0);
    decodeFloatQuant(w.grass, grass, 255.0);
    decodeFloatQuant(w.snow, snow, 150.0);
    decodeFloatQuant(w.ice, ice, 255.0);
    decodeFloatQuant(w.water, water, (w.version || 0) >= 20 ? 6.0 : (w.version || 0) >= 18 ? 21.0 : 42.0);
    if (w.deepWater) decodeFloatQuant(w.deepWater, deepWater, 31.0);
    decodeFloatQuant(w.lava, lava, 60.0);
    if (w.wallMask) decodeFloatQuant(w.wallMask, wallMask, 255.0);
    for (let i = 0; i < N; i++) {
      grassTimer[i] = grass[i] > 0.1 ? GRASS_GROW_SECONDS : 0;
      temp[i] = state.ambientTemp - h[i] * 4.0;
    }
    plants = (w.plants || []).map(o => ({ ...o }));
    structures = (w.structures || []).map(o => ({ ...o }));
    canoes = (w.canoes || []).map(o => ({ ...o }));
    anthills = (w.anthills || []).map(o => ({ ...o }));
    villages = (w.villages || []).map(o => ({ ...o }));
    creatures = (w.creatures || []).map(o => ({ ...o }));
    clouds = []; // v2.4 sin nubes, ni de guardados viejos
    volcanoes = (w.volcanoes || []).map(o => ({ ...o }));
    for (const v of villages) { ensureVillageFields(v); rebalanceRoles(v); }
    for (const c of creatures) if (c.kind === "human") ensureHumanIdentity(c);
    return true;
  }

  function deleteSavedWorld(name) {
    const list = listSavedWorlds().filter(w => w.name !== name);
    localStorage.setItem(SAVE_KEY, JSON.stringify(list));
  }

  // Expose clean API
  global.SANDBOX_CONST = {
    GRID, N, WORLD, HALF, CELL, H_MIN, H_MAX,
    SOIL_WATER_CAP, GRASS_GROW_SECONDS, MOON_COUNT, WATER_BUBBLES,
    FORBIDDEN_MATERIALS, SPECIES_INFO, ERA_NAMES, CREATION_CATALOG, ROLE_DEFS
  };

  global.SandboxSim = {
    state,
    fields: { h, soilAmt, rockAmt, soilWater, grassTimer, grass, snow, ice, water, lava, fire, temp, scorch, wallMask, deepWater, foam, trail },
    get plants() { return plants; },
    get structures() { return structures; },
    get canoes() { return canoes; },
    get anthills() { return anthills; },
    get villages() { return villages; },
    get creatures() { return creatures; },
    get clouds() { return clouds; },
    get volcanoes() { return volcanoes; },
    get meteors() { return meteors; },
    get tornados() { return tornados; },
    get shockwaves() { return shockwaves; },
    get particles() { return particles; },
    HALF_LIMIT: HALF - 4,
    idx, inGrid, worldToGridX, worldToGridZ, gridToWorldX, gridToWorldZ,
    sampleField, sampleHeight, sampleWater, sampleLava, sampleFire,
    isNight, getSunElevation,
    clearAllFields, buildWorld, applyTool, pickThing, step,
    spawnPlant, spawnStructure, spawnCanoe, spawnAnthill, spawnCreature, spawnCloud,
    listSavedWorlds, saveCurrentWorld, loadSavedWorld, deleteSavedWorld
  };
})(window);
