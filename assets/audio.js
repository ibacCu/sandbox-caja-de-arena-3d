// Sandbox Caja de Arena 3D — motor de sonido v2.1
// Sin sonido ambiente raro ni bucles de animales: solo agua/lluvia/viento
// cuando de verdad aplican y pajaritos lejanos ocasionales, sin bucle.
// Al salir de la app o pasar a segundo plano TODO se pausa (loops, efectos y
// el AudioContext); al volver, se reanuda solo si ya estaba desbloqueado.
(function (global) {
  "use strict";
  const LOOP_NAMES = ["water", "rain", "wind"];
  const XFADE = 3.0; // segundos de fundido cruzado entre pistas
  let ctx = null;
  let muted = false;
  let unlocked = false;
  let suspended = false; // true mientras la app está en segundo plano / fuera
  let noiseBuf = null;
  let lastBrushAt = 0;
  let env = { water: 0.18, rain: 0, wind: 0.05, birds: 1.0 };
  const loops = {}; // nombre -> {els:[a,b], active, target, gain, fading, fadeStart}
  const oneShots = new Set();
  let tickTimer = null;

  function isHidden() {
    return suspended || (typeof document !== "undefined" && document.hidden);
  }

  function makeLoop(name) {
    if (loops[name]) return loops[name];
    const els = [0, 1].map(() => {
      const el = new Audio("sfx/" + name + "-loop.ogg");
      el.loop = false; // el bucle lo hace el crossfade, no el corte seco
      el.preload = "auto";
      el.volume = 0;
      return el;
    });
    loops[name] = { els, active: 0, target: 0, gain: 0, fading: false, fadeStart: 0 };
    return loops[name];
  }

  function playEl(el) {
    try { const p = el.play(); if (p && p.catch) p.catch(() => {}); } catch (e) {}
  }

  // Fundido cruzado: arranca la otra pista XFADE segundos antes del final y
  // cruza volúmenes con curva de igual potencia (sin bache ni corte).
  let nextBirdAt = 0;
  function distantBirds(now) {
    // Pajaritos lejanos ocasionales: 2-5 gorjeos suaves, paneo aleatorio y
    // silencios largos entre visitas. Nada de bucle notable.
    if (!nextBirdAt) nextBirdAt = now + 3500 + Math.random() * 5000;
    if (now < nextBirdAt) return;
    const activity = Math.max(0, Math.min(1, env.birds ?? 1));
    nextBirdAt = now + (7000 + Math.random() * 17000) / Math.max(0.12, activity);
    if (activity < 0.05) return;
    const chirps = 2 + (Math.random() * 4 | 0);
    const base = 2300 + Math.random() * 1100;
    const pan = Math.random() * 1.4 - 0.7;
    const vol = (0.010 + Math.random() * 0.014) * activity; // lejano y bajito
    for (let i = 0; i < chirps; i++) {
      setTimeout(() => {
        if (isHidden() || muted) return;
        const f = base * (0.94 + Math.random() * 0.12);
        tone(f, f * (1.12 + Math.random() * 0.10), 0.09 + Math.random() * 0.05, "sine", vol, pan);
      }, i * (170 + Math.random() * 160));
    }
  }

  function tick() {
    if (isHidden() || muted || !unlocked) return;
    const now = performance.now();
    distantBirds(now);
    for (const name of LOOP_NAMES) {
      const L = makeLoop(name);
      L.target = Math.max(0, Math.min(0.85, env[name] || 0));
      // Ganancia ambiental suave hacia el objetivo (sin saltos de mezcla).
      L.gain += (L.target - L.gain) * 0.08;
      if (Math.abs(L.target - L.gain) < 0.004) L.gain = L.target;
      const cur = L.els[L.active];
      const nxt = L.els[1 - L.active];
      if (L.gain > 0.008 && cur.paused && !L.fading) playEl(cur);
      if (!L.fading && !cur.paused && isFinite(cur.duration) && cur.duration > XFADE + 1 &&
          cur.currentTime >= cur.duration - XFADE) {
        L.fading = true;
        L.fadeStart = now;
        try { nxt.currentTime = 0; } catch (e) {}
        nxt.volume = 0;
        playEl(nxt);
      }
      if (L.fading) {
        const t = Math.min(1, (now - L.fadeStart) / (XFADE * 1000));
        const a = t * Math.PI * 0.5;
        cur.volume = Math.max(0, Math.min(1, L.gain * Math.cos(a)));
        nxt.volume = Math.max(0, Math.min(1, L.gain * Math.sin(a)));
        if (t >= 1) {
          cur.pause();
          try { cur.currentTime = 0; } catch (e) {}
          cur.volume = 0;
          L.active = 1 - L.active;
          L.fading = false;
        }
      } else {
        cur.volume = Math.max(0, Math.min(1, L.gain));
        if (L.gain <= 0.008 && !cur.paused) cur.pause();
      }
    }
  }

  function startTicking() {
    if (tickTimer) return;
    tickTimer = setInterval(tick, 120);
    tick();
  }

  function pauseEverything() {
    for (const name of LOOP_NAMES) {
      const L = loops[name];
      if (!L) continue;
      L.fading = false;
      for (const el of L.els) { try { el.pause(); } catch (e) {} }
    }
    for (const el of Array.from(oneShots)) { try { el.pause(); } catch (e) {} }
    oneShots.clear();
    if (ctx && ctx.state === "running") ctx.suspend().catch(() => {});
  }

  function suspendApp() {
    if (suspended) return;
    suspended = true;
    pauseEverything();
  }

  function resumeApp() {
    if (!suspended) return;
    suspended = false;
    if (!unlocked || muted) return;
    if (ctx && ctx.state === "suspended") ctx.resume().catch(() => {});
    startTicking(); // tick() rearranca los loops que tengan volumen objetivo
  }

  // Salir de la app / segundo plano / pantalla apagada / cambio de pestaña.
  if (typeof document !== "undefined") {
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) suspendApp(); else resumeApp();
    });
    document.addEventListener("pause", suspendApp, false);   // WebView/Cordova
    document.addEventListener("resume", resumeApp, false);
    document.addEventListener("freeze", suspendApp, false);  // Page Lifecycle
  }
  if (typeof global.addEventListener === "function") {
    global.addEventListener("pagehide", suspendApp);
    global.addEventListener("pageshow", resumeApp);
  }

  function ensure() {
    if (muted || isHidden()) return null;
    if (!ctx) {
      const AC = global.AudioContext || global.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      const len = ctx.sampleRate * 0.4;
      noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < len; i++) { // ruido rosado suave, menos áspero
        const white = Math.random() * 2 - 1;
        last = last * 0.72 + white * 0.28;
        d[i] = last * 1.9;
      }
    }
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
    return ctx;
  }

  function noiseBurst(dur, freq, type, vol, q = 1.2) {
    if (isHidden()) return;
    const c = ensure();
    if (!c || !noiseBuf) return;
    const now = c.currentTime;
    const src = c.createBufferSource();
    src.buffer = noiseBuf;
    src.loop = true;
    const flt = c.createBiquadFilter();
    flt.type = type;
    flt.frequency.setValueAtTime(freq, now);
    flt.Q.value = q;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(vol, now + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    src.connect(flt).connect(g).connect(c.destination);
    src.start(now);
    src.stop(now + dur + 0.02);
  }

  function tone(f0, f1, dur, wave, vol, pan = 0) {
    if (isHidden()) return;
    const c = ensure();
    if (!c) return;
    const now = c.currentTime;
    const o = c.createOscillator();
    o.type = wave;
    o.frequency.setValueAtTime(f0, now);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), now + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(vol, now + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    if (pan && c.createStereoPanner) {
      const p = c.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan));
      o.connect(g).connect(p).connect(c.destination);
    } else o.connect(g).connect(c.destination);
    o.start(now);
    o.stop(now + dur + 0.02);
  }

  global.SandboxAudio = {
    unlock() {
      unlocked = true;
      if (isHidden()) return;
      ensure();
      startTicking();
    },
    setMuted(v) {
      muted = !!v;
      if (muted) pauseEverything();
      else if (unlocked && !isHidden()) { ensure(); startTicking(); }
    },
    setEnvironment(next) {
      env = Object.assign({}, env, next || {});
      if (unlocked && !isHidden()) startTicking();
    },
    isMuted() { return muted; },
    isSuspended() { return isHidden(); },
    suspend: suspendApp,
    resume: resumeApp,
    brush(kind) {
      if (muted || isHidden()) return;
      const now = performance.now();
      if (now - lastBrushAt < 75) return;
      lastBrushAt = now;
      if (kind === "raise" || kind === "lower" || kind === "flatten" || kind === "sand" || kind === "earth" || kind === "rock") {
        noiseBurst(0.08, 1400 + Math.random() * 400, "bandpass", 0.07, 1.2);
      } else if (kind === "water" || kind === "rain" || kind === "flood") {
        noiseBurst(0.10, 800 + Math.random() * 300, "bandpass", 0.06, 1.8);
        tone(480 + Math.random() * 120, 680, 0.07, "sine", 0.022);
      } else if (kind === "lava" || kind === "fire") {
        noiseBurst(0.12, 380 + Math.random() * 150, "lowpass", 0.09, 0.9);
      } else if (kind === "ice" || kind === "snow") {
        tone(1100 + Math.random() * 350, 1500, 0.06, "triangle", 0.03);
      } else if (kind === "bless") {
        tone(660, 990, 0.14, "sine", 0.04);
      } else if (kind === "erase") {
        noiseBurst(0.06, 650, "highpass", 0.045, 1.0);
      }
    },
    fx(name, opt) {
      if (muted || isHidden()) return;
      if (name === "explosion") {
        const el = new Audio("sfx/explosion.ogg");
        el.volume = Math.min(1, 0.45 + (opt?.size || 1) * 0.28);
        oneShots.add(el);
        el.addEventListener("ended", () => oneShots.delete(el));
        playEl(el);
        noiseBurst(0.5, 160, "lowpass", 0.20, 0.7); tone(85, 32, 0.5, "triangle", 0.13);
      }
      else if (name === "steam") noiseBurst(0.22, 2600, "highpass", 0.09, 0.8);
      else if (name === "quake" || name === "volcano") {
        noiseBurst(0.45, 120, "lowpass", 0.18, 0.7);
        tone(70, 34, 0.42, "triangle", 0.12);
      } else if (name === "meteorFall") {
        // Silbido de caida creciente: tono y ruido suben de frecuencia y
        // volumen hasta el impacto; mas grave y fuerte si es grande.
        const c = ensure(); if (!c) return;
        const dur = Math.max(0.7, opt?.duration || 2);
        const size = opt?.size || 1;
        const now = c.currentTime;
        const o = c.createOscillator(); o.type = "sine";
        o.frequency.setValueAtTime(size > 1.6 ? 240 : 520, now);
        o.frequency.exponentialRampToValueAtTime(size > 1.6 ? 720 : 1750, now + dur);
        const g = c.createGain();
        g.gain.setValueAtTime(0.0001, now);
        g.gain.exponentialRampToValueAtTime(Math.min(0.085, 0.025 + size * 0.026), now + dur * 0.92);
        g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
        o.connect(g).connect(c.destination); o.start(now); o.stop(now + dur + 0.03);
        if (noiseBuf) {
          const src = c.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
          const flt = c.createBiquadFilter(); flt.type = "bandpass"; flt.Q.value = 2.2;
          flt.frequency.setValueAtTime(500, now);
          flt.frequency.exponentialRampToValueAtTime(2600, now + dur);
          const ng = c.createGain();
          ng.gain.setValueAtTime(0.0001, now);
          ng.gain.exponentialRampToValueAtTime(Math.min(0.07, 0.018 + size * 0.022), now + dur * 0.92);
          ng.gain.exponentialRampToValueAtTime(0.0001, now + dur);
          src.connect(flt).connect(ng).connect(c.destination); src.start(now); src.stop(now + dur + 0.03);
        }
      } else if (name === "thunder") {
        noiseBurst(0.85, 95, "lowpass", 0.20, 0.6); tone(58, 30, 0.8, "triangle", 0.10);
      } else if (name === "meteor") {
        noiseBurst(0.42, 220, "lowpass", 0.19, 0.8);
        tone(150, 40, 0.35, "sawtooth", 0.08);
      } else if (name === "bless") {
        tone(523.25, 784, 0.22, "sine", 0.06);
        setTimeout(() => { if (!isHidden()) tone(659.25, 1046.5, 0.24, "sine", 0.05); }, 70);
      } else if (name === "build") {
        tone(280, 390, 0.08, "triangle", 0.055);
      } else if (name === "spawn") {
        tone(440, 620, 0.09, "sine", 0.045);
      }
    }
  };
})(window);
