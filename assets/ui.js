// Sandbox Caja de Arena 3D — Categorized God-Sandbox Touch UI & Main Loop
(function (global) {
  const { ERA_NAMES, FORBIDDEN_MATERIALS } = global.SANDBOX_CONST;

  const CATEGORIES = [
    {
      id: "terreno", label: "Terreno", ico: "⛰️",
      tools: [
        { id: "hand",    label: "Mano",     ico: "✋" },
        { id: "raise",   label: "Subir",    ico: "⬆️" },
        { id: "lower",   label: "Bajar",    ico: "⬇️" },
        { id: "flatten", label: "Aplanar",  ico: "➖" },
        { id: "sand",    label: "Arena",    ico: "🏖️" },
        { id: "earth",   label: "Tierra",   ico: "🟤" },
        { id: "rock",    label: "Roca",     ico: "🪨" },
        { id: "snow",    label: "Nieve",    ico: "❄️" },
        { id: "wall",    label: "Pared",    ico: "🧱" },
        { id: "erase",   label: "Borrar",   ico: "🧽" }
      ]
    },
    {
      id: "clima", label: "Agua", ico: "💧",
      tools: [
        { id: "water", label: "Agua",   ico: "💧" },
        { id: "rain",  label: "Lluvia", ico: "🌧️" },
        { id: "ice",   label: "Hielo",  ico: "🧊" },
        { id: "lava",  label: "Lava",   ico: "🌋" },
        { id: "fire",  label: "Fuego",  ico: "🔥" }
      ]
    },
    {
      id: "flora", label: "Plantas", ico: "🌿",
      tools: [
        { id: "grass",  label: "Pasto",  ico: "🌱" },
        { id: "forest", label: "Bosque", ico: "🌳" },
        { id: "flower", label: "Flores", ico: "🌼" },
        { id: "cactus", label: "Cactus", ico: "🌵" },
        { id: "seedPlant", label: "Semilla", ico: "🌰" }
      ]
    },
    {
      id: "vida", label: "Vida", ico: "🐾",
      tools: [
        { id: "human",   label: "Humano",     ico: "🧑" },
        { id: "horse",   label: "Caballo",    ico: "🐎" },
        { id: "cow",     label: "Vaca",       ico: "🐄" },
        { id: "sheep",   label: "Oveja",      ico: "🐑" },
        { id: "rabbit",  label: "Conejo",     ico: "🐇" },
        { id: "fox",     label: "Zorro",      ico: "🦊" },
        { id: "wolf",    label: "Lobo",       ico: "🐺" },
        { id: "bird",    label: "Pájaro",     ico: "🐦" },
        { id: "fish",    label: "Pez",        ico: "🐟" },
        { id: "anthill", label: "Hormiguero", ico: "🐜" }
      ]
    },
    {
      id: "aldea", label: "Aldea", ico: "🏠",
      tools: [
        { id: "house",    label: "Casa",   ico: "🏠" },
        { id: "cave",     label: "Cueva",  ico: "🕳️" },
        { id: "canoe",    label: "Canoa",  ico: "🛶" },
        { id: "campfire", label: "Fogata", ico: "🔥" }
      ]
    },
    {
      id: "poderes", label: "Poderes", ico: "✨",
      tools: [
        { id: "bless",   label: "Bendición",  ico: "✨" },
        { id: "volcano", label: "Volcán",     ico: "🌋" },
        { id: "quake",   label: "Terremoto",  ico: "〰️" },
        { id: "meteor_small", label: "Meteorito chico", ico: "☄️" },
        { id: "meteor",  label: "Meteorito",  ico: "☄️" },
        { id: "meteor_big", label: "Meteorito gigante", ico: "🌠" },
        { id: "flood",   label: "Inundación", ico: "🌊" },
        { id: "bomb",      label: "Bomba",   ico: "💣" },
        { id: "geyser",    label: "Géiser",  ico: "⛲" },
        { id: "erase",   label: "Borrar",     ico: "🧽" }
      ]
    }
  ];

  // Runtime safety check: ensure zero forbidden materials ever enter the UI palette
  for (const cat of CATEGORIES) {
    for (const t of cat.tools) {
      const low = t.label.toLowerCase();
      if (FORBIDDEN_MATERIALS.includes(low)) {
        throw new Error("Material prohibido en paleta: " + t.label);
      }
    }
  }

  // v2.9 dedo quieto presionado = sigue generando sin limite hasta soltar
  // (solo materiales/agua/plantas continuos; seres/poderes son de un toque).
  const CONTINUOUS_TOOLS = new Set(["raise","lower","flatten","sand","earth","rock","snow","wall","erase","water","rain","ice","lava","fire","grass","forest","flower","cactus","seedPlant","bless"]);
  global.SandboxTouchLogic = {
    CONTINUOUS_TOOLS,
    canPaint(tool, pointerCount, lockout) { return pointerCount === 1 && !lockout && tool !== "hand"; },
    isContinuous(tool) { return CONTINUOUS_TOOLS.has(tool); }
  };

  global.SandboxGestureLogic = {
    CONFIRM_MS: 140,
    create() { return { state:"idle",
      down(count){ if(count>=2){const was=this.state;this.state="lockout";return was==="painting"?"rollback":was==="pending"?"cancel":"lockout";}
        if(this.state==="idle"){this.state="pending";return "pending";} return "ignore"; },
      confirm(){ if(this.state==="pending"){this.state="painting";return "paint";} return "ignore"; },
      up(remaining){ if(remaining===0){const was=this.state;this.state="idle";return was==="pending"?"tap":was==="painting"?"end":"reset";}
        return this.state==="lockout"?"lockout":"ignore"; } }; }
  };
  // v3.0 camara tipo Google Earth: deslizar 2 dedos arriba/abajo inclina
  // (pitch); pellizcar = zoom; girar dedos = giro; deslizar con zoom = paneo.
  global.SandboxGestureLogic.classifyPinch = function (distRatio, dAng, midDx, midDy) {
    const zooming = Math.abs(distRatio - 1) > 0.08;
    const twisting = Math.abs(dAng) > 0.08;
    const verticalSlide = Math.abs(midDy) > 12 && Math.abs(midDy) > Math.abs(midDx) * 1.4;
    if (verticalSlide && !zooming && !twisting) return "tilt";
    if (zooming || twisting) return "zoom";
    return "pan";
  };
  global.SandboxGestureLogic.tiltPitch = function (startPitch, midDy) {
    return Math.max(0.22, Math.min(1.45, startPitch + midDy * 0.0042));
  };
  const BRUSH_SIZES = [
    { name: "Chico",  radius: 2.1, tag: "S" },
    { name: "Medio",  radius: 3.9, tag: "M" },
    { name: "Grande", radius: 6.4, tag: "L" }
  ];

  const uiState = {
    catId: "terreno",
    toolId: "hand",
    brushIdx: 1,
    amount: (() => { try { const v = parseFloat(localStorage.getItem("sandboxCantidad")); return v >= 0.1 && v <= 4 ? v : 1; } catch { return 1; } })(),
    cameraPreset: 0,
    followMode: 0,
    inMainMenu: true // v3.0 menu inicial antes de jugar
  };

  let toastTimer = null;
  function toast(msg) {
    const el = document.getElementById("toast");
    if (!el) return;
    el.textContent = msg;
    el.style.opacity = "1";
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.style.opacity = "0"; }, 2200);
  }

  function hideHint() {
    const h = document.getElementById("hintBanner");
    if (h) h.style.opacity = "0";
  }

  function initApp() {
    const canvas = document.getElementById("glCanvas");
    const sim = global.SandboxSim;
    sim.buildWorld("valle");

    const renderer = global.SandboxRenderer.createRenderer(canvas);
    global.SandboxApp = { sim, renderer, uiState, CATEGORIES, BRUSH_SIZES, toast };

    // Build category bar & tool tray
    const catBar = document.getElementById("catBar");
    const toolTray = document.getElementById("toolTray");

    function renderDock() {
      catBar.innerHTML = "";
      for (const cat of CATEGORIES) {
        const b = document.createElement("button");
        b.className = "catBtn" + (cat.id === uiState.catId ? " active" : "");
        b.dataset.cat = cat.id;
        b.innerHTML = `<span>${cat.ico}</span><span>${cat.label}</span>`;
        b.onclick = () => {
          global.SandboxAudio?.unlock();
          uiState.catId = cat.id;
          const exists = cat.tools.some(t => t.id === uiState.toolId);
          if (!exists) uiState.toolId = cat.tools[0].id;
          renderDock();
        };
        catBar.appendChild(b);
      }

      toolTray.innerHTML = "";
      const activeCat = CATEGORIES.find(c => c.id === uiState.catId) || CATEGORIES[0];
      for (const tool of activeCat.tools) {
        const b = document.createElement("button");
        b.className = "toolBtn" + (tool.id === uiState.toolId ? " active" : "");
        b.dataset.tool = tool.id;
        b.innerHTML = `<span class="ico">${tool.ico}</span><span class="lbl">${tool.label}</span>`;
        b.onclick = () => {
          global.SandboxAudio?.unlock();
          uiState.toolId = tool.id;
          renderDock();
          toast(tool.id === "hand" ? "✋ Mano: arrastra para mover el mapa, toca para seleccionar" : tool.label);
        };
        toolTray.appendChild(b);
      }
    }
    renderDock();

    // Top controls
    const btnPause = document.getElementById("btnPause");
    const btnBrush = document.getElementById("btnBrush");
    const btnCam = document.getElementById("btnCam");
    const btnRotate = document.getElementById("btnRotate");
    const btnFollow = document.getElementById("btnFollow");
    const btnMenu = document.getElementById("btnMenu");
    const statusPill = document.getElementById("statusPill");
    const menuBackdrop = document.getElementById("menuBackdrop");

    function syncTopButtons() {
      btnPause.textContent = sim.state.paused ? "▶" : "⏸";
      btnPause.classList.toggle("active", sim.state.paused);
      btnBrush.textContent = "● " + BRUSH_SIZES[uiState.brushIdx].tag;
      const night = sim.isNight();
      const pop = sim.creatures.filter(c => c.kind === "human").length;
      const maxEra = sim.villages.reduce((m, v) => Math.max(m, v.era), 0);
      statusPill.textContent = `${night ? "🌙 Noche" : "☀️ Día"} · ${["🌸","☀️","🍂","❄️"][sim.state.season || 0]} ${sim.state.seasonName || ""} · 🧑 ${pop} · ${ERA_NAMES[maxEra]}`;
    }

    btnPause.onclick = () => {
      global.SandboxAudio?.unlock();
      sim.state.paused = !sim.state.paused;
      syncTopButtons();
      toast(sim.state.paused ? "Simulación en pausa" : "Simulación activa");
    };

    btnBrush.onclick = () => {
      global.SandboxAudio?.unlock();
      uiState.brushIdx = (uiState.brushIdx + 1) % BRUSH_SIZES.length;
      syncTopButtons();
      toast("Punta: " + BRUSH_SIZES[uiState.brushIdx].name + " · Cantidad " + Math.round(uiState.amount*100) + "%");
    };
    const amountRange=document.getElementById("amountRange"), amountVal=document.getElementById("amountVal");
    function syncAmount(){ const pct=Math.round(uiState.amount*100); if(amountRange)amountRange.value=pct; if(amountVal)amountVal.textContent=pct+"%"; }
    if(amountRange){
      amountRange.addEventListener("input",()=>{ uiState.amount=Math.max(0.1,Math.min(4,parseFloat(amountRange.value)/100)); syncAmount(); try{localStorage.setItem("sandboxCantidad",String(uiState.amount));}catch{} });
      amountRange.addEventListener("change",()=>{ const pct=Math.round(uiState.amount*100); toast(pct<=40?"💧 Cantidad poca: "+pct+"%":pct>=220?"💧 Cantidad mucha: "+pct+"% (mas rapido)":"💧 Cantidad: "+pct+"%"); });
      amountRange.addEventListener("pointerdown",e=>e.stopPropagation());
    }
    syncAmount();

    // ===== v3.0 MENU INICIAL tipo Minecraft =====
    sim.state.paused = true;
    const mainMenu = document.getElementById("mainMenu");
    function mmShow(id) {
      for (const el of document.querySelectorAll(".mmScreen")) el.style.display = "none";
      document.getElementById(id).style.display = "flex";
      if (id === "mmLoad") renderWorldList();
      if (id === "mmHome") {
        const last = sim.listSavedWorlds()[0];
        document.getElementById("mmLastWorld").textContent = last ? "Último mundo guardado: " + last.name : "Aún no hay mundos guardados";
      }
    }
    function enterGame() {
      uiState.inMainMenu = false;
      mainMenu.classList.add("hidden");
      sim.state.paused = false;
      syncTopButtons();
    }
    function showMainMenu() {
      uiState.inMainMenu = true;
      sim.state.paused = true;
      mainMenu.classList.remove("hidden");
      mmShow("mmHome");
    }
    function captureThumb() {
      try {
        renderer.render();
        const c = document.createElement("canvas"); c.width = 320; c.height = 200;
        c.getContext("2d").drawImage(canvas, 0, 0, 320, 200);
        return c.toDataURL("image/jpeg", 0.72);
      } catch { return null; }
    }
    function renderWorldList() {
      const listEl = document.getElementById("mmWorldList");
      const list = sim.listSavedWorlds();
      if (!list.length) { listEl.innerHTML = '<p class="mmFoot">No hay mundos guardados todavía. Crea uno nuevo 🌍</p>'; return; }
      listEl.innerHTML = "";
      for (const w of list) {
        const row = document.createElement("div"); row.className = "mmWorld";
        const fecha = w.date ? new Date(w.date).toLocaleDateString("es-MX", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "";
        row.innerHTML = (w.thumb ? `<img src="${w.thumb}" alt=""/>` : '<div class="mmNoThumb">🌍</div>') +
          `<div class="mmWorldInfo"><b>${w.name}</b><span>${fecha}${w.pop !== undefined ? " · 🧑 " + w.pop : ""}${w.era !== undefined ? " · " + ERA_NAMES[w.era] : ""}</span></div>`;
        const btns = document.createElement("div"); btns.className = "mmWorldBtns";
        const play = document.createElement("button"); play.textContent = "▶ Jugar";
        play.onclick = () => { global.SandboxAudio?.unlock(); if (sim.loadSavedWorld(w.name)) { enterGame(); toast("🌍 " + w.name); } };
        const del = document.createElement("button"); del.className = "del"; del.textContent = "Borrar";
        del.onclick = () => { if (confirm("¿Borrar el mundo «" + w.name + "»? No se puede deshacer.")) { sim.deleteSavedWorld(w.name); renderWorldList(); } };
        btns.appendChild(play); btns.appendChild(del); row.appendChild(btns);
        listEl.appendChild(row);
      }
    }
    document.getElementById("btnPlay").onclick = () => { global.SandboxAudio?.unlock(); enterGame(); };
    document.getElementById("btnGoCreate").onclick = () => mmShow("mmCreate");
    document.getElementById("btnGoLoad").onclick = () => mmShow("mmLoad");
    for (const b of document.querySelectorAll("[data-mmback]")) b.onclick = () => mmShow("mmHome");
    document.getElementById("btnCreateWorld").onclick = () => {
      global.SandboxAudio?.unlock();
      const type = document.getElementById("cwType").value;
      const size = document.getElementById("cwSize").value;
      sim.buildWorld(type, {
        name: document.getElementById("cwName").value.trim() || undefined,
        seed: document.getElementById("cwSeed").value.trim() || undefined,
        size, time: document.getElementById("cwTime").value,
        life: document.getElementById("cwLife").value,
        villages: parseInt(document.getElementById("cwVillages").value, 10),
        mode: document.getElementById("cwMode").value
      });
      renderer.resetCamera();
      renderer.camera.dist = size === "pequeno" ? 46 : size === "enorme" ? 120 : 72;
      enterGame();
      toast("🌍 " + sim.state.worldName + " creado");
    };
    const btnHome = document.getElementById("btnHome");
    if (btnHome) btnHome.onclick = () => { menuBackdrop.classList.remove("open"); showMainMenu(); };
    mmShow("mmHome");

    btnCam.onclick = () => {
      global.SandboxAudio?.unlock();
      uiState.cameraPreset = (uiState.cameraPreset + 1) % 3;
      renderer.resetCamera();
      if (uiState.cameraPreset === 1) {
        renderer.camera.pitch = 1.24; // More top-down
        renderer.camera.dist = 850;   // v1.8: ver todo el mapa 5.5x por lado
        renderer.camera.tx = 0; renderer.camera.tz = 0;
        toast("Vista: Todo el mapa");
      } else if (uiState.cameraPreset === 2) {
        renderer.camera.pitch = 0.68; // Lower dramatic 3D relief
        renderer.camera.yaw = 0.32;
        toast("Vista: Relieve 3D");
      } else {
        toast("Vista: Caja AR clásica");
      }
    };

    if (btnFollow) btnFollow.onclick = () => {
      global.SandboxAudio?.unlock();
      uiState.followMode = (uiState.followMode + 1) % 4;
      btnFollow.classList.toggle("active", uiState.followMode !== 0);
      toast(["🎯 Camara libre", "🎯 Siguiendo la capital", "🎯 Siguiendo a un humano con su oficio", "🎯 Siguiendo canoa / meteorito"][uiState.followMode]);
      if (uiState.followMode !== 0 && renderer.camera.dist > 70) renderer.camera.dist = 42;
    };

    // v1.9: rotar el mundo 180° con botón (animado) o a cualquier ángulo
    // girando dos dedos (twist) / botón derecho del ratón. Solo cambia
    // camera.yaw: terreno, agua, entidades y guardado quedan intactos.
    let rotateAnim = null; // {from, to, start, dur}
    function normalizeYaw(y) {
      while (y > Math.PI) y -= Math.PI * 2;
      while (y <= -Math.PI) y += Math.PI * 2;
      return y;
    }
    function cancelRotateAnim() { rotateAnim = null; }
    function rotateWorld180() {
      const from = renderer.camera.yaw;
      // Si ya hay una animación, encadena otro medio giro desde su destino
      const base = rotateAnim ? rotateAnim.to : from;
      rotateAnim = { from, to: base + Math.PI, start: performance.now(), dur: 650 };
      const deg = Math.round(((base + Math.PI) * 180 / Math.PI) % 360 + 360) % 360;
      toast("🔄 Girando el mundo 180° → vista " + deg + "°");
      const stepAnim = (now) => {
        if (!rotateAnim) return;
        const t = Math.min(1, (now - rotateAnim.start) / rotateAnim.dur);
        const ease = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
        renderer.camera.yaw = rotateAnim.from + (rotateAnim.to - rotateAnim.from) * ease;
        if (t < 1) requestAnimationFrame(stepAnim);
        else { renderer.camera.yaw = normalizeYaw(rotateAnim.to); rotateAnim = null; }
      };
      requestAnimationFrame(stepAnim);
    }
    if (btnRotate) btnRotate.onclick = () => { global.SandboxAudio?.unlock(); hideHint(); rotateWorld180(); };
    global.SandboxApp.rotateWorld180 = rotateWorld180;

    statusPill.onclick = () => {
      global.SandboxAudio?.unlock();
      sim.state.timeOfDay = sim.isNight() ? 0.42 : 0.96;
      syncTopButtons();
      toast(sim.isNight() ? "🌙 Noche (1 luna)" : "☀️ Día soleado");
    };

    // Menu modal & saved worlds
    function syncMenuSwitches() {
      document.getElementById("togWalls").textContent = sim.state.walls ? "SÍ" : "NO";
      document.getElementById("togWalls").classList.toggle("primary", sim.state.walls);
      document.getElementById("togContours").textContent = sim.state.contours ? "SÍ" : "NO";
      document.getElementById("togContours").classList.toggle("primary", sim.state.contours);
      document.getElementById("togDayNight").textContent = sim.state.dayNightCycle ? "SÍ" : "NO";
      document.getElementById("togDayNight").classList.toggle("primary", sim.state.dayNightCycle);
      const muted = global.SandboxAudio?.isMuted();
      document.getElementById("togSound").textContent = muted ? "NO" : "SÍ";
      document.getElementById("togSound").classList.toggle("primary", !muted);

      const listEl = document.getElementById("savedWorldsList");
      const list = sim.listSavedWorlds();
      if (!list.length) {
        listEl.innerHTML = `<div class="savedItem" style="opacity:.65">Aún no hay mundos guardados</div>`;
      } else {
        listEl.innerHTML = "";
        for (const w of list) {
          const row = document.createElement("div");
          row.className = "savedItem";
          row.innerHTML = (w.thumb ? `<img src="${w.thumb}" style="width:64px;height:40px;object-fit:cover;border-radius:7px"/>` : "") +
            `<span>🌍 ${w.name}${w.pop !== undefined ? " · 🧑 " + w.pop : ""}</span>`;
          const btns = document.createElement("div");
          btns.style.display = "flex";
          btns.style.gap = "6px";
          const loadB = document.createElement("button");
          loadB.className = "mBtn primary";
          loadB.style.height = "30px"; loadB.style.padding = "0 10px";
          loadB.textContent = "Abrir";
          loadB.onclick = () => {
            sim.loadSavedWorld(w.name);
            menuBackdrop.classList.remove("open");
            syncTopButtons();
            toast("Mundo cargado: " + w.name);
          };
          const delB = document.createElement("button");
          delB.className = "mBtn danger";
          delB.style.height = "30px"; delB.style.padding = "0 8px";
          delB.textContent = "✕";
          delB.onclick = () => {
            if (confirm("¿Borrar el mundo «" + w.name + "»?")) { sim.deleteSavedWorld(w.name); syncMenuSwitches(); }
          };
          btns.appendChild(loadB);
          btns.appendChild(delB);
          row.appendChild(btns);
          listEl.appendChild(row);
        }
      }
    }

    btnMenu.onclick = () => {
      global.SandboxAudio?.unlock();
      document.getElementById("saveNameInput").value = sim.state.worldName;
      syncMenuSwitches();
      menuBackdrop.classList.add("open");
    };
    document.getElementById("btnMenuClose").onclick = () => menuBackdrop.classList.remove("open");
    menuBackdrop.onclick = (e) => { if (e.target === menuBackdrop) menuBackdrop.classList.remove("open"); };

    document.getElementById("togWalls").onclick = () => { sim.state.walls = !sim.state.walls; syncMenuSwitches(); toast(sim.state.walls ? "Borde contenedor activo" : "Borde abierto (agua sale)"); };
    document.getElementById("togContours").onclick = () => { sim.state.contours = !sim.state.contours; syncMenuSwitches(); toast(sim.state.contours ? "Curvas de nivel AR: SÍ" : "Curvas de nivel AR: NO"); };
    document.getElementById("togDayNight").onclick = () => { sim.state.dayNightCycle = !sim.state.dayNightCycle; syncMenuSwitches(); };
    document.getElementById("togSound").onclick = () => { global.SandboxAudio?.setMuted(!global.SandboxAudio.isMuted()); syncMenuSwitches(); };

    document.getElementById("btnPresetValle").onclick = () => { sim.buildWorld("valle"); menuBackdrop.classList.remove("open"); toast("Valle Vivo"); };
    document.getElementById("btnPresetArchi").onclick = () => { sim.buildWorld("archipielago"); menuBackdrop.classList.remove("open"); toast("Archipiélago Volcánico"); };
    document.getElementById("btnPresetCumbres").onclick = () => { sim.buildWorld("cumbres"); menuBackdrop.classList.remove("open"); toast("Cumbres Nevadas"); };
    document.getElementById("btnPresetVolcan").onclick = () => { sim.buildWorld("volcan"); menuBackdrop.classList.remove("open"); toast("🌋 Erupción Viva: el volcán grande erupciona en segundos"); };
    document.getElementById("btnPresetDesierto").onclick = () => { sim.buildWorld("desierto"); menuBackdrop.classList.remove("open"); toast("🏜️ Oasis Dorado"); };
    document.getElementById("btnPresetMapamundi").onclick = () => { sim.buildWorld("mapamundi"); menuBackdrop.classList.remove("open"); toast("🌍 Mapamundi: continentes y 20 biomas, semilla nueva cada vez"); };
    document.getElementById("btnPresetSelva").onclick = () => { sim.buildWorld("selva"); menuBackdrop.classList.remove("open"); toast("🌴 Selva y Cascadas"); };
    document.getElementById("btnClearSand").onclick = () => { sim.clearAllFields(); menuBackdrop.classList.remove("open"); toast("Caja de arena lisa lista para moldear"); };
    document.getElementById("btnSaveWorld").onclick = () => {
      const nm = document.getElementById("saveNameInput").value.trim() || "Mi Caja 3D";
      if (sim.saveCurrentWorld(nm, captureThumb())) { syncMenuSwitches(); toast("Guardado con foto: " + nm); }
      else toast("No se pudo guardar");
    };

    // ==================== MULTI-TOUCH & POINTER SCULPTING / CAMERA ====================
    const activePointers = new Map();
    let pinchStart = null;
    let isSculpting = false;
    let sculptPointerId = null;
    let sculptPoint = null; // ultimo punto tocado: hold quieto sigue pintando
    let paintLockout = false; // tras 2 dedos, no pintar hasta soltar TODOS
    let orbitDrag = false;
    let lastOrbit = null;
    let handDrag = null;
    const gesture = global.SandboxGestureLogic.create();
    let pendingTimer = null, gestureSnapshot = null;
    function takeGestureSnapshot(){
      const fields={}; for(const k of Object.keys(sim.fields)) fields[k]=sim.fields[k].slice();
      const lists={}; for(const k of ["creatures","plants","structures","canoes","anthills","volcanoes","meteors","clouds","tornados","shockwaves","particles"]) lists[k]=(sim[k]||[]).slice();
      return {fields,lists,villages:sim.villages.slice(),villagesClone:JSON.parse(JSON.stringify(sim.villages)),
        bombs:global.SandboxBombV14?.bombs?.slice(),geysers:global.SandboxExtras2D?.geysers?.slice()};
    }
    function rollbackGesture(){
      if(!gestureSnapshot)return; const snap=gestureSnapshot; gestureSnapshot=null;
      for(const k of Object.keys(snap.fields)) sim.fields[k].set(snap.fields[k]);
      for(const k of Object.keys(snap.lists)){const arr=sim[k];if(!arr)continue;arr.length=0;for(const o of snap.lists[k])arr.push(o);}
      sim.villages.length=0;
      snap.villages.forEach((v,i)=>{const c=snap.villagesClone[i]||{};for(const k of Object.keys(v))if(!(k in c))delete v[k];Object.assign(v,c);sim.villages.push(v);});
      if(snap.bombs&&global.SandboxBombV14?.bombs){const a=global.SandboxBombV14.bombs;a.length=0;a.push(...snap.bombs);}
      if(snap.geysers&&global.SandboxExtras2D?.geysers){const a=global.SandboxExtras2D.geysers;a.length=0;a.push(...snap.geysers);}
    }

    function getBrushRadius() { return BRUSH_SIZES[uiState.brushIdx].radius; }

    canvas.addEventListener("pointerdown", (e) => {
      global.SandboxAudio?.unlock();
      hideHint();
      if (activePointers.has(e.pointerId)) return;
      try { canvas.setPointerCapture(e.pointerId); } catch {}
      activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (e.button === 2) {
        cancelRotateAnim();
        orbitDrag = true;
        lastOrbit = { x: e.clientX, y: e.clientY };
        return;
      }

      if (activePointers.size >= 2) {
        cancelRotateAnim();
        const gAction = gesture.down(activePointers.size);
        clearTimeout(pendingTimer); pendingTimer = null;
        if (gAction === "rollback") rollbackGesture(); else gestureSnapshot = null;
        isSculpting = false; sculptPointerId = null; sculptPoint = null; paintLockout = true;
        handDrag = null; // v2.4 fuera arrastre viejo: era el brinco al soltar
        renderer.brushCursor.r = 0;
        const pts = Array.from(activePointers.values());
        pinchStart = {
          dist: Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y),
          mx: 0.5 * (pts[0].x + pts[1].x),
          my: 0.5 * (pts[0].y + pts[1].y),
          camDist: renderer.camera.dist,
          tx: renderer.camera.tx,
          tz: renderer.camera.tz,
          pitch: renderer.camera.pitch,
          angle: Math.atan2(pts[1].y - pts[0].y, pts[1].x - pts[0].x),
          yaw: renderer.camera.yaw,
          // v2.4 ancla: punto del mundo bajo el centro de los dedos.
          // El zoom/giro/paneo gira alrededor de ese punto, no del centro.
          anchor: renderer.screenToWorld(0.5 * (pts[0].x + pts[1].x), 0.5 * (pts[0].y + pts[1].y))
        };
        return;
      }

      if (activePointers.size === 1 && uiState.toolId === "hand") {
        const hit = renderer.screenToWorld(e.clientX, e.clientY);
        handDrag = { grabX: hit ? hit.x : renderer.camera.tx, grabZ: hit ? hit.z : renderer.camera.tz,
                     startX: e.clientX, startY: e.clientY, moved: 0, t: performance.now() };
        renderer.brushCursor.r = 0;
        return;
      }

      if (global.SandboxTouchLogic.canPaint(uiState.toolId, activePointers.size, paintLockout)) {
        if (gesture.down(1) !== "pending") return;
        sculptPointerId = e.pointerId;
        gestureSnapshot = takeGestureSnapshot();
        const hit = renderer.screenToWorld(e.clientX, e.clientY);
        if (hit) { sculptPoint = { x: hit.x, z: hit.z }; renderer.brushCursor.x = hit.x; renderer.brushCursor.z = hit.z; renderer.brushCursor.r = getBrushRadius(); }
        clearTimeout(pendingTimer);
        pendingTimer = setTimeout(() => { pendingTimer = null;
          if (gesture.confirm() === "paint" && activePointers.size === 1 && !paintLockout && sculptPoint) {
            isSculpting = true;
            sim.applyTool(uiState.toolId, sculptPoint.x, sculptPoint.z, getBrushRadius(), true, uiState.amount);
            global.SandboxAudio?.brush(uiState.toolId);
          } }, global.SandboxGestureLogic.CONFIRM_MS);
      }
    });

    canvas.addEventListener("pointermove", (e) => {
      if (activePointers.has(e.pointerId)) {
        activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      }
      if (orbitDrag && lastOrbit) {
        const dx = e.clientX - lastOrbit.x, dy = e.clientY - lastOrbit.y;
        renderer.camera.yaw -= dx * 0.007;
        renderer.camera.pitch = Math.max(0.48, Math.min(1.38, renderer.camera.pitch + dy * 0.006));
        lastOrbit = { x: e.clientX, y: e.clientY };
        return;
      }
      if (activePointers.size === 2 && pinchStart) {
        const pts = Array.from(activePointers.values());
        const d = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        const mx = 0.5 * (pts[0].x + pts[1].x);
        const my = 0.5 * (pts[0].y + pts[1].y);
        const scale = pinchStart.dist / Math.max(20, d);
        renderer.camera.dist = Math.max(10, Math.min(900, pinchStart.camDist * scale));
        // v1.9 twist: girar los dos dedos rota el mundo a cualquier ángulo
        let dAng = Math.atan2(pts[1].y - pts[0].y, pts[1].x - pts[0].x) - pinchStart.angle;
        while (dAng > Math.PI) dAng -= Math.PI * 2;
        while (dAng <= -Math.PI) dAng += Math.PI * 2;
        renderer.camera.yaw = normalizeYaw(pinchStart.yaw + dAng);
        const lim = sim.HALF_LIMIT || 35;
        const pinchMode = global.SandboxGestureLogic.classifyPinch(
          d / Math.max(20, pinchStart.dist), dAng, mx - pinchStart.mx, my - pinchStart.my);
        if (pinchMode === "tilt") {
          // Inclinacion Google Earth: arriba = horizonte/acostado,
          // abajo = desde arriba. Sin paneo y sin pintar (lockout activo).
          renderer.camera.pitch = global.SandboxGestureLogic.tiltPitch(pinchStart.pitch, my - pinchStart.my);
          renderer.camera.tx = pinchStart.tx; renderer.camera.tz = pinchStart.tz;
          return;
        }
        if (pinchStart.anchor) {
          // v2.4 ANCLA A LOS DEDOS: el punto del mundo que estaba bajo el
          // centro de los dedos se queda bajo el centro de los dedos.
          // Dos pasadas porque el terreno tiene relieve (no es un plano).
          for (let i = 0; i < 2; i++) {
            const hit = renderer.screenToWorld(mx, my);
            if (!hit) break;
            renderer.camera.tx = Math.max(-lim, Math.min(lim, renderer.camera.tx + (pinchStart.anchor.x - hit.x)));
            renderer.camera.tz = Math.max(-lim, Math.min(lim, renderer.camera.tz + (pinchStart.anchor.z - hit.z)));
          }
        } else {
          const panScale = renderer.camera.dist * 0.0014;
          const dx = (mx - pinchStart.mx) * panScale;
          const dy = (my - pinchStart.my) * panScale;
          const cy = Math.cos(renderer.camera.yaw), sy = Math.sin(renderer.camera.yaw);
          renderer.camera.tx = Math.max(-lim, Math.min(lim, pinchStart.tx - (dx * cy + dy * sy)));
          renderer.camera.tz = Math.max(-lim, Math.min(lim, pinchStart.tz - (-dx * sy + dy * cy)));
        }
        return;
      }
      if (handDrag && activePointers.size === 1) {
        handDrag.moved = Math.max(handDrag.moved, Math.hypot(e.clientX - handDrag.startX, e.clientY - handDrag.startY));
        const hit = renderer.screenToWorld(e.clientX, e.clientY);
        if (hit) {
          const lim = sim.HALF_LIMIT || 35;
          renderer.camera.tx = Math.max(-lim, Math.min(lim, renderer.camera.tx + (handDrag.grabX - hit.x)));
          renderer.camera.tz = Math.max(-lim, Math.min(lim, renderer.camera.tz + (handDrag.grabZ - hit.z)));
        }
        return;
      }
      if (e.pointerId === sculptPointerId && activePointers.size === 1 && !paintLockout && (isSculpting || gesture.state === "pending")) {
        const hit = renderer.screenToWorld(e.clientX, e.clientY);
        if (hit) {
          sculptPoint = { x: hit.x, z: hit.z };
          renderer.brushCursor.x = hit.x; renderer.brushCursor.z = hit.z; renderer.brushCursor.r = getBrushRadius();
          if (isSculpting) { sim.applyTool(uiState.toolId, hit.x, hit.z, getBrushRadius(), false, uiState.amount); global.SandboxAudio?.brush(uiState.toolId); }
        }
      }
    });

    function endPointer(e) {
      // v1.6 mano: toque corto sin arrastrar = seleccionar (solo informa, no pone nada)
      if (handDrag && activePointers.size === 1 && handDrag.moved < 12 && performance.now() - handDrag.t < 450) {
        const hit = renderer.screenToWorld(e.clientX, e.clientY);
        if (hit) {
          const sel = sim.pickThing(hit.x, hit.z);
          if (sel) {
            renderer.brushCursor.x = sel.x; renderer.brushCursor.z = sel.z; renderer.brushCursor.r = 1.1;
            toast("✋ " + sel.label);
            setTimeout(() => { if (uiState.toolId === "hand") renderer.brushCursor.r = 0; }, 1600);
          } else {
            renderer.brushCursor.x = hit.x; renderer.brushCursor.z = hit.z; renderer.brushCursor.r = 0.7;
            toast("✋ Nada seleccionado");
            setTimeout(() => { if (uiState.toolId === "hand") renderer.brushCursor.r = 0; }, 900);
          }
        }
      }
      if (e.type === "pointerup" && gesture.state === "pending" && e.pointerId === sculptPointerId && activePointers.size === 1 && sculptPoint) {
        clearTimeout(pendingTimer); pendingTimer = null;
        sim.applyTool(uiState.toolId, sculptPoint.x, sculptPoint.z, getBrushRadius(), true, uiState.amount);
        global.SandboxAudio?.brush(uiState.toolId);
      }
      if (gesture.state === "pending" && e.pointerId === sculptPointerId) { clearTimeout(pendingTimer); pendingTimer = null; }
      const wasPinch = !!pinchStart && activePointers.size === 2;
      if (activePointers.size <= 1) handDrag = null;
      activePointers.delete(e.pointerId);
      if (activePointers.size < 2) pinchStart = null;
      if (wasPinch && activePointers.size === 1) {
        // v2.4: el dedo que queda se re-ancla donde esta AHORA, con la
        // camara ya en su sitio final: el mapa se queda donde hizo zoom.
        isSculpting = false; sculptPointerId = null; sculptPoint = null; paintLockout = true;
        if (uiState.toolId === "hand") {
          const p = Array.from(activePointers.values())[0];
          const hit = renderer.screenToWorld(p.x, p.y);
          handDrag = { grabX: hit ? hit.x : renderer.camera.tx, grabZ: hit ? hit.z : renderer.camera.tz,
                       startX: p.x, startY: p.y, moved: 999, t: performance.now() };
        } else handDrag = null;
      }
      gesture.up(activePointers.size);
      if (activePointers.size === 0) {
        isSculpting = false; sculptPointerId = null; sculptPoint = null; gestureSnapshot = null;
        paintLockout = false; // recien con todos los dedos arriba hay nuevo toque
        orbitDrag = false;
        renderer.brushCursor.r = 0;
      }
    }
    canvas.addEventListener("pointerup", endPointer);
    canvas.addEventListener("pointercancel", endPointer);
    canvas.addEventListener("contextmenu", (e) => e.preventDefault());
    canvas.addEventListener("wheel", (e) => {
      e.preventDefault();
      const anchor = renderer.screenToWorld(e.clientX, e.clientY); // v2.4 zoom al cursor
      renderer.camera.dist = Math.max(10, Math.min(900, renderer.camera.dist * (e.deltaY > 0 ? 1.08 : 0.92)));
      if (anchor) {
        const lim = sim.HALF_LIMIT || 35;
        for (let i = 0; i < 2; i++) {
          const hit = renderer.screenToWorld(e.clientX, e.clientY);
          if (!hit) break;
          renderer.camera.tx = Math.max(-lim, Math.min(lim, renderer.camera.tx + (anchor.x - hit.x)));
          renderer.camera.tz = Math.max(-lim, Math.min(lim, renderer.camera.tz + (anchor.z - hit.z)));
        }
      }
    }, { passive: false });

    window.addEventListener("resize", () => renderer.resize());

    // Auto-fade gentle first-time hint after 6 seconds
    setTimeout(hideHint, 6000);

    // ==================== MAIN 60 FPS ANIMATION LOOP ====================
    let lastT = performance.now();
    let fpsFrames = 0, fpsTimer = 0, uiSyncTimer = 0;
    // v3.0 rendimiento/calor SIN bajar calidad visible: tope 60 fps
    // (la pantalla de 120 Hz duplicaba el trabajo), menu a 30 con
    // panorama lento y sim pausada; solo si el frame va muy lento de
    // forma sostenida baja a 45/30 y resolucion interna temporal.
    let frameEma = 16, slowTime = 0, fastTime = 0, targetFps = 60;
    function frame(now) {
      requestAnimationFrame(frame);
      if (document.hidden) { lastT = now; return; }
      const cap = uiState.inMainMenu ? 30 : targetFps;
      if (now - lastT < 1000 / cap - 1) return;
      const rawDt = (now - lastT) / 1000;
      const dt = Math.min(0.05, Math.max(0.001, rawDt));
      lastT = now;
      if (!uiState.inMainMenu) {
        frameEma = frameEma * 0.95 + Math.min(50, rawDt * 1000) * 0.05;
        if (frameEma > 27) { slowTime += dt; fastTime = 0; } else if (frameEma < 18) { fastTime += dt; slowTime = 0; }
        if (slowTime > 2.5 && targetFps > 30) {
          targetFps = targetFps > 45 ? 45 : 30; slowTime = 0;
          if (targetFps === 30 && renderer.setDprCap) renderer.setDprCap(1.5);
        } else if (fastTime > 4 && targetFps < 60) {
          targetFps = targetFps < 45 ? 45 : 60; fastTime = 0;
          if (targetFps === 60 && renderer.setDprCap) renderer.setDprCap(2.0);
        }
      } else {
        renderer.camera.yaw += dt * 0.045; // panorama del menu
      }

      // Fixed-step accumulator for stable shallow-water & 10s grass timer
      // Hold quieto: sin pointermove tambien genera, ilimitado hasta soltar.
      if (isSculpting && sculptPoint && activePointers.size === 1 && !paintLockout &&
          global.SandboxTouchLogic.isContinuous(uiState.toolId)) {
        sim.applyTool(uiState.toolId, sculptPoint.x, sculptPoint.z, getBrushRadius(), false, uiState.amount);
        global.SandboxAudio?.brush(uiState.toolId);
      }
      if (!sim.state.paused) {
        sim.step(Math.min(dt, 1 / 45));
      }
      // v2.9 seguir camara suave (capital / humano / canoa-meteorito).
      if (uiState.followMode !== 0) {
        let target = null;
        if (uiState.followMode === 1) target = sim.villages[0];
        else if (uiState.followMode === 2) target = sim.creatures.find(c => c.kind === "human" && !c.sheltered) || sim.creatures.find(c => c.kind === "human");
        else target = (sim.meteors && sim.meteors[0]) || sim.canoes[0] || sim.villages[0];
        if (target) {
          const k = Math.min(1, dt * 2.6);
          renderer.camera.tx += ((target.tx ?? target.x) - renderer.camera.tx) * k;
          renderer.camera.tz += ((target.tz ?? target.z) - renderer.camera.tz) * k;
        }
      }
      if (sim.state.lastStageEvent && sim.state.lastStageEventAt !== uiState._lastEventAt) {
        uiState._lastEventAt = sim.state.lastStageEventAt;
        toast(sim.state.lastStageEvent);
      }
      renderer.render();

      fpsFrames++;
      fpsTimer += dt;
      uiSyncTimer += dt;
      if (fpsTimer >= 0.5) {
        sim.state.stats.fps = Math.round(fpsFrames / fpsTimer);
        fpsFrames = 0;
        fpsTimer = 0;
      }
      if (uiSyncTimer >= 0.4) {
        syncTopButtons();
        // Mezcla ambiental v1.8: agua/lluvia/viento/animales segun el mundo.
        if (global.SandboxAudio?.setEnvironment) {
          const tx = renderer.camera.tx, tz = renderer.camera.tz;
          const depth = sim.sampleWater(tx, tz);
          const cur = global.SandboxWaterV18?.sampleCurrent ? global.SandboxWaterV18.sampleCurrent(sim, tx, tz) : { speed: 0 };
          const rain = sim.state.rainIntensity || 0; // v2.4 sin nubes: lluvia directa
          const alt = sim.sampleHeight(tx, tz);
          global.SandboxAudio.setEnvironment({
            water: Math.min(0.65, depth * 0.16 + cur.speed * 0.10),
            rain: rain * 0.55,
            wind: Math.max(0.03, Math.min(0.30, 0.03 + Math.max(0, alt - 3) * 0.028)),
            birds: sim.isNight() ? 0.10 : 1.0 // pajaritos lejanos de día, casi nada de noche
          });
        }
        uiSyncTimer = 0;
      }
    }

    syncTopButtons();
    requestAnimationFrame(frame);
  }

  window.addEventListener("DOMContentLoaded", initApp);
})(window);
