// Sandbox Caja de Arena 3D — WebGL2 Organic 3D Terrain, Water, Shadow & Entity Renderer
// Zero external dependencies; designed for silky 60 FPS on Samsung Galaxy S25 Ultra.
(function (global) {
  const { GRID, N, WORLD, HALF, SOIL_WATER_CAP, SPECIES_INFO } = global.SANDBOX_CONST;

  // Minimal high-speed Mat4 / Vec3 math helpers
  function mat4Perspective(fovy, aspect, near, far) {
    const f = 1.0 / Math.tan(fovy * 0.5);
    const nf = 1.0 / (near - far);
    return new Float32Array([
      f / aspect, 0, 0, 0,
      0, f, 0, 0,
      0, 0, (far + near) * nf, -1,
      0, 0, 2 * far * near * nf, 0
    ]);
  }

  function mat4LookAt(eye, target, up) {
    let zx = eye[0] - target[0], zy = eye[1] - target[1], zz = eye[2] - target[2];
    let len = Math.hypot(zx, zy, zz) || 1;
    zx /= len; zy /= len; zz /= len;
    let xx = up[1] * zz - up[2] * zy;
    let xy = up[2] * zx - up[0] * zz;
    let xz = up[0] * zy - up[1] * zx;
    len = Math.hypot(xx, xy, xz) || 1;
    xx /= len; xy /= len; xz /= len;
    const yx = zy * xz - zz * xy;
    const yy = zz * xx - zx * xz;
    const yz = zx * xy - zy * xx;
    return new Float32Array([
      xx, yx, zx, 0,
      xy, yy, zy, 0,
      xz, yz, zz, 0,
      -(xx * eye[0] + xy * eye[1] + xz * eye[2]),
      -(yx * eye[0] + yy * eye[1] + yz * eye[2]),
      -(zx * eye[0] + zy * eye[1] + zz * eye[2]),
      1
    ]);
  }

  function mat4Mul(a, b) {
    const out = new Float32Array(16);
    for (let c = 0; c < 4; c++) {
      for (let r = 0; r < 4; r++) {
        out[c * 4 + r] =
          a[0 * 4 + r] * b[c * 4 + 0] +
          a[1 * 4 + r] * b[c * 4 + 1] +
          a[2 * 4 + r] * b[c * 4 + 2] +
          a[3 * 4 + r] * b[c * 4 + 3];
      }
    }
    return out;
  }

  function mat4Invert(m) {
    const inv = new Float32Array(16);
    inv[0] = m[5]*m[10]*m[15] - m[5]*m[11]*m[14] - m[9]*m[6]*m[15] + m[9]*m[7]*m[14] + m[13]*m[6]*m[11] - m[13]*m[7]*m[10];
    inv[4] = -m[4]*m[10]*m[15] + m[4]*m[11]*m[14] + m[8]*m[6]*m[15] - m[8]*m[7]*m[14] - m[12]*m[6]*m[11] + m[12]*m[7]*m[10];
    inv[8] = m[4]*m[9]*m[15] - m[4]*m[11]*m[13] - m[8]*m[5]*m[15] + m[8]*m[7]*m[13] + m[12]*m[5]*m[11] - m[12]*m[7]*m[9];
    inv[12] = -m[4]*m[9]*m[14] + m[4]*m[10]*m[13] + m[8]*m[5]*m[14] - m[8]*m[6]*m[13] - m[12]*m[5]*m[10] + m[12]*m[6]*m[9];
    inv[1] = -m[1]*m[10]*m[15] + m[1]*m[11]*m[14] + m[9]*m[2]*m[15] - m[9]*m[3]*m[14] - m[13]*m[2]*m[11] + m[13]*m[3]*m[10];
    inv[5] = m[0]*m[10]*m[15] - m[0]*m[11]*m[14] - m[8]*m[2]*m[15] + m[8]*m[3]*m[14] + m[12]*m[2]*m[11] - m[12]*m[3]*m[10];
    inv[9] = -m[0]*m[9]*m[15] + m[0]*m[11]*m[13] + m[8]*m[1]*m[15] - m[8]*m[3]*m[13] - m[12]*m[1]*m[11] + m[12]*m[3]*m[9];
    inv[13] = m[0]*m[9]*m[14] - m[0]*m[10]*m[13] - m[8]*m[1]*m[14] + m[8]*m[2]*m[13] + m[12]*m[1]*m[10] - m[12]*m[2]*m[9];
    inv[2] = m[1]*m[6]*m[15] - m[1]*m[7]*m[14] - m[5]*m[2]*m[15] + m[5]*m[3]*m[14] + m[13]*m[2]*m[7] - m[13]*m[3]*m[6];
    inv[6] = -m[0]*m[6]*m[15] + m[0]*m[7]*m[14] + m[4]*m[2]*m[15] - m[4]*m[3]*m[14] - m[12]*m[2]*m[7] + m[12]*m[3]*m[6];
    inv[10] = m[0]*m[5]*m[15] - m[0]*m[7]*m[13] - m[4]*m[1]*m[15] + m[4]*m[3]*m[13] + m[12]*m[1]*m[7] - m[12]*m[3]*m[5];
    inv[14] = -m[0]*m[5]*m[14] + m[0]*m[6]*m[13] + m[4]*m[1]*m[14] - m[4]*m[2]*m[13] - m[12]*m[1]*m[6] + m[12]*m[2]*m[5];
    inv[3] = -m[1]*m[6]*m[11] + m[1]*m[7]*m[10] + m[5]*m[2]*m[11] - m[5]*m[3]*m[10] - m[9]*m[2]*m[7] + m[9]*m[3]*m[6];
    inv[7] = m[0]*m[6]*m[11] - m[0]*m[7]*m[10] - m[4]*m[2]*m[11] + m[4]*m[3]*m[10] + m[8]*m[2]*m[7] - m[8]*m[3]*m[6];
    inv[11] = -m[0]*m[5]*m[11] + m[0]*m[7]*m[9] + m[4]*m[1]*m[11] - m[4]*m[3]*m[9] - m[8]*m[1]*m[7] + m[8]*m[3]*m[5];
    inv[15] = m[0]*m[5]*m[10] - m[0]*m[6]*m[9] - m[4]*m[1]*m[10] + m[4]*m[2]*m[9] + m[8]*m[1]*m[6] - m[8]*m[2]*m[5];
    let det = m[0]*inv[0] + m[1]*inv[4] + m[2]*inv[8] + m[3]*inv[12];
    if (Math.abs(det) < 1e-8) return null;
    det = 1.0 / det;
    for (let i = 0; i < 16; i++) inv[i] *= det;
    return inv;
  }

  function compileShader(gl, type, src) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      throw new Error("Shader error: " + gl.getShaderInfoLog(sh));
    }
    return sh;
  }

  function createProgram(gl, vsSrc, fsSrc) {
    const p = gl.createProgram();
    gl.attachShader(p, compileShader(gl, gl.VERTEX_SHADER, vsSrc));
    gl.attachShader(p, compileShader(gl, gl.FRAGMENT_SHADER, fsSrc));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      throw new Error("Program link error: " + gl.getProgramInfoLog(p));
    }
    return p;
  }

  // ==================== GLSL ES 3.00 SHADERS ====================

  // 1. Sky Dome + Twinkling Stars (v2.2: sin sol ni luna de fondo, pedido del autor)
  const SKY_VS = `#version 300 es
  layout(location=0) in vec2 aPos;
  out vec2 vUv;
  void main() {
    vUv = aPos * 0.5 + 0.5;
    gl_Position = vec4(aPos, 0.9999, 1.0);
  }`;

  const SKY_FS = `#version 300 es
  precision highp float;
  in vec2 vUv;
  out vec4 fragColor;
  uniform float uTimeOfDay;
  uniform float uSimTime;
  uniform float uAspect;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  void main() {
    float sunEl = sin((uTimeOfDay - 0.25) * 6.2831853);
    float dayF = smoothstep(-0.18, 0.28, sunEl);
    float duskF = exp(-pow(sunEl * 4.2, 2.0));
    float nightF = 1.0 - dayF;

    vec3 dayTop = vec3(0.22, 0.50, 0.84);
    vec3 dayBot = vec3(0.72, 0.87, 0.96);
    vec3 duskTop = vec3(0.18, 0.24, 0.44);
    vec3 duskBot = vec3(0.95, 0.56, 0.34);
    vec3 nightTop = vec3(0.03, 0.06, 0.14);
    vec3 nightBot = vec3(0.08, 0.13, 0.24);

    vec3 topC = mix(nightTop, dayTop, dayF);
    vec3 botC = mix(nightBot, dayBot, dayF);
    topC = mix(topC, duskTop, duskF * 0.65);
    botC = mix(botC, duskBot, duskF * 0.72);

    vec3 col = mix(botC, topC, pow(clamp(vUv.y, 0.0, 1.0), 0.75));

    // Twinkling stars at night
    if (nightF > 0.05 && vUv.y > 0.32) {
      vec2 sg = floor(vUv * vec2(120.0 * uAspect, 120.0));
      float h = hash(sg);
      if (h > 0.992) {
        vec2 lc = fract(vUv * vec2(120.0 * uAspect, 120.0)) - 0.5;
        float star = smoothstep(0.26, 0.0, length(lc));
        float tw = 0.65 + 0.35 * sin(uSimTime * 2.5 + h * 90.0);
        col += vec3(0.85, 0.92, 1.0) * star * tw * nightF * smoothstep(0.32, 0.6, vUv.y);
      }
    }

    // v2.2: sin disco de sol ni de luna; solo gradiente, atardecer y estrellas.

    fragColor = vec4(col, 1.0);
  }`;

  // 2. 384x384 Sculpted 3D Terrain Mesh + PBR-Style Organic Textures + AR Contours + Raymarched Soft Shadows
  const TERRAIN_VS = `#version 300 es
  layout(location=0) in vec2 aUv;
  layout(location=1) in float aSkirt;
  uniform sampler2D uTexA;
  uniform mat4 uViewProj;
  uniform float uWorld;
  out vec2 vUv;
  out vec3 vWorldPos;
  out float vSkirt;

  void main() {
    vUv = aUv;
    vSkirt = aSkirt;
    float hC = texture(uTexA, aUv).r * 44.0 - 12.0;
    float e = 1.0 / 383.0;
    float hAvg = 0.25 * (texture(uTexA, aUv - vec2(e,0.0)).r + texture(uTexA, aUv + vec2(e,0.0)).r
                        + texture(uTexA, aUv - vec2(0.0,e)).r + texture(uTexA, aUv + vec2(0.0,e)).r) * 44.0 - 12.0;
    float h = mix(hC, hAvg, 0.42); // v2.3 cumbres redondeadas, sin picos de celda
    float y = aSkirt > 0.5 ? -12.6 : h;
    vec3 wp = vec3((aUv.x - 0.5) * uWorld, y, (aUv.y - 0.5) * uWorld);
    vWorldPos = wp;
    gl_Position = uViewProj * vec4(wp, 1.0);
  }`;

  const TERRAIN_FS = `#version 300 es
  precision highp float;
  in vec2 vUv;
  in vec3 vWorldPos;
  in float vSkirt;
  out vec4 fragColor;

  uniform sampler2D uTexA; // [(h+4)/24, soilAmt, soilWater/5, grass]
  uniform sampler2D uTexB; // [water/12, lava/4, snow/1.5, fire]
  uniform sampler2D uTexC; // [ice, rockAmt, scorch, wallMask]
  uniform vec3 uSunDir;
  uniform vec3 uLightCol;
  uniform vec3 uAmbCol;
  uniform vec3 uCamPos;
  uniform float uContours;
  uniform float uNight;
  uniform float uSimTime;
  uniform vec3 uBrush; // [wx, wz, radius] (radius <= 0 hides brush)
  uniform vec4 uLights[16]; // xyz pos, w intensity (casas, fogatas, creaciones, lava, meteorito)
  uniform sampler2D uTexE; // senderos pisados
  uniform float uSeason; // 0 primavera 1 verano 2 otono 3 invierno
  uniform float uFlash; // rayo natural / resplandor

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }
  float vnoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
               mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  float fbm3(vec2 p) {
    return 0.55 * vnoise(p) + 0.30 * vnoise(p * 2.13) + 0.15 * vnoise(p * 4.41);
  }

  void main() {
    vec4 A = texture(uTexA, vUv);
    vec4 B = texture(uTexB, vUv);
    vec4 C = texture(uTexC, vUv);

    if (vSkirt > 0.5) {
      // Cross-section sandy/earthen soil edge inside wooden sandbox
      vec3 crossCol = mix(vec3(0.42, 0.31, 0.20), vec3(0.58, 0.46, 0.31), clamp((vWorldPos.y + 12.6) / 18.0, 0.0, 1.0));
      fragColor = vec4(crossCol * (uAmbCol + 0.35), 1.0);
      return;
    }

    float h = A.r * 44.0 - 12.0;
    float soil = A.g;
    float moist = A.b; // 0..1 (soilWater / 5)
    float grass = A.a;
    float waterD = B.r * B.r * 40.0;
    float lavaD = B.g * 4.0;
    float snowD = B.b * 1.5;
    float fireD = B.a;
    float rock = C.g;
    float scorch = C.b;
    float wallM = C.a;

    // Smooth normal from finite differences on heightmap
    float e = 3.5 / 383.0; // v2.3 normal mas ancha, sin facetas
    float hL = texture(uTexA, vUv - vec2(e, 0.0)).r * 44.0 - 12.0;
    float hR = texture(uTexA, vUv + vec2(e, 0.0)).r * 44.0 - 12.0;
    float hD = texture(uTexA, vUv - vec2(0.0, e)).r * 44.0 - 12.0;
    float hU = texture(uTexA, vUv + vec2(0.0, e)).r * 44.0 - 12.0;
    float cellStep = 431.11 / 383.0;
    vec3 N = normalize(vec3((hL - hR) * 0.72, 2.0 * cellStep, (hD - hU) * 0.72));
    float slope = 1.0 - N.y;

    // Organic procedural micro-textures (ZERO pixel/voxel grid!)
    vec2 wp = vWorldPos.xz;
    float grain = fbm3(wp * 2.2);
    float fine = vnoise(wp * 8.5);
    // v2.0 biomas: variacion a gran escala (humedad/temperatura aparentes)
    float macroMoist = fbm3(wp * 0.011 + vec2(31.7, 17.3));
    float macroPatch = fbm3(wp * 0.055 + vec2(91.0, 77.0));
    float forestPatch = smoothstep(0.38, 0.85, fbm3(wp * 0.020 + vec2(13.0, 47.0))); // bosque continuo, sin manchas
    float ripple = sin(wp.x * 4.5 + grain * 4.0) * 0.5 + 0.5;

    // 1) Warm sand (rippled dry beach vs wet darkened shoreline)
    vec3 sandDry = mix(vec3(0.78, 0.69, 0.52), vec3(0.85, 0.77, 0.60), grain * 0.7 + ripple * 0.3);
    vec3 sandWet = vec3(0.50, 0.42, 0.30) * (0.9 + 0.2 * fine);
    float wetSandF = clamp(smoothstep(0.02, 0.35, waterD) * 0.85 + moist * 0.30, 0.0, 1.0); // v2.4 mojado solo si hay agua cerca
    vec3 sandCol = mix(sandDry, sandWet, wetSandF * 0.55);

    // 2) Fertile earth/soil (darkens richly as soilWater goes 0 -> 5!)
    vec3 earthDry = mix(vec3(0.50, 0.38, 0.26), vec3(0.58, 0.45, 0.31), grain);
    vec3 earthWet = mix(vec3(0.28, 0.19, 0.11), vec3(0.36, 0.25, 0.15), fine);
    vec3 earthCol = mix(earthDry, earthWet, moist * 0.92);

    vec3 baseCol = mix(sandCol, earthCol, smoothstep(0.2, 0.75, soil));

    // 3) Lush organic meadow grass
    vec3 dryGrass = mix(vec3(0.55, 0.55, 0.30), vec3(0.62, 0.60, 0.34), grain);
    vec3 meadow   = mix(vec3(0.30, 0.50, 0.24), vec3(0.42, 0.60, 0.29), grain * 0.65 + fine * 0.35);
    vec3 forest   = mix(vec3(0.16, 0.34, 0.19), vec3(0.23, 0.42, 0.23), macroPatch);
    float lush = clamp(macroMoist * 0.75 + moist * 0.55, 0.0, 1.0);
    vec3 grassCol = mix(dryGrass, meadow, smoothstep(0.25, 0.72, lush));
    grassCol = mix(grassCol, forest, forestPatch * smoothstep(0.35, 0.75, lush) * 0.75);
    grassCol *= 0.92 + macroPatch * 0.16;
    // Tundra/pastizal alto: se apaga y amarillea con la altura.
    grassCol = mix(grassCol, vec3(0.52, 0.52, 0.38), smoothstep(5.5, 8.5, h) * 0.55);
    baseCol = mix(baseCol, grassCol, smoothstep(0.06, 0.55, grass));

    // v2.2 MAPAMUNDI: bioma por latitud + orillas de arena de mar/lagos.
    float absLat = clamp(abs(wp.y) / 215.55, 0.0, 1.0);
    // Subtropicos secos amarillentos, ecuador verde profundo, polos palidos
    float subtrop = exp(-pow((absLat - 0.34) / 0.15, 2.0));
    baseCol = mix(baseCol, vec3(0.62, 0.56, 0.36), subtrop * smoothstep(0.08, 0.5, grass) * 0.38 * (1.0 - smoothstep(4.0, 7.0, h)));
    baseCol = mix(baseCol, baseCol * vec3(0.82, 1.06, 0.84), (1.0 - smoothstep(0.0, 0.30, absLat)) * smoothstep(0.1, 0.6, grass) * 0.55);
    baseCol = mix(baseCol, vec3(0.72, 0.74, 0.70), smoothstep(0.74, 0.95, absLat) * 0.42 * (1.0 - smoothstep(5.0, 9.0, h)));
    // Banda de arena en la orilla (nivel del mar ~1.92, borde roto por ruido)
    float shoreJ = (fbm3(wp * 0.05 + vec2(5.0, 9.0)) - 0.5) * 0.55;
    float shoreD = h - 1.92 + shoreJ;
    float waterNearT = max(max(texture(uTexB, vUv - vec2(2.0/383.0, 0.0)).r,
                              texture(uTexB, vUv + vec2(2.0/383.0, 0.0)).r),
                          max(texture(uTexB, vUv - vec2(0.0, 2.0/383.0)).r,
                              texture(uTexB, vUv + vec2(0.0, 2.0/383.0)).r));
    float waterNear = waterNearT * waterNearT * 40.0;
    // v2.4: arena solo donde de verdad hay agua al lado (antes cualquier
    // terreno a altura ~1.92 se pintaba arena aunque estuviera seco).
    float sandBand = (1.0 - smoothstep(0.22, 0.95, abs(shoreD - 0.02)))
                   * (1.0 - smoothstep(0.45, 0.80, slope))
                   * max(smoothstep(0.01, 0.18, waterNear), 1.0 - smoothstep(1.80, 1.95, h));
    baseCol = mix(baseCol, sandCol, sandBand * 0.65);
    // Fondo marino: arena turquesa somera -> fango azul oscuro profundo
    if (waterD > 0.03) {
      float deepF = clamp(waterD / 4.5, 0.0, 1.0);
      vec3 seabed = mix(vec3(0.55, 0.58, 0.45), vec3(0.13, 0.20, 0.24), deepF);
      baseCol = mix(baseCol, seabed, clamp(0.25 + waterD * 0.55, 0.0, 0.88)); // sin verde raro bajo el agua
    }

    // 4) Steep cliff & alpine rock striations
    float rockMask = clamp(rock * 0.70 + smoothstep(0.52, 0.78, slope) * 0.75 + smoothstep(8.0, 12.0, h) * 0.45, 0.0, 1.0) * (1.0 - clamp(waterD * 2.2, 0.0, 0.85));
    // Roca por ruido orgánico, sin estratos en anillos por altura.
    float strata = fbm3(wp * 0.32 + vec2(7.0, 3.0));
    vec3 rockCol = mix(vec3(0.44, 0.42, 0.39), vec3(0.58, 0.55, 0.50), strata * 0.45 + fine * 0.25 + macroPatch * 0.1);
    baseCol = mix(baseCol, rockCol, rockMask * (1.0 - grass * 0.45));

    // 5) User stone containment wall
    if (wallM > 0.08) {
      vec3 wCol = mix(vec3(0.46, 0.45, 0.44), vec3(0.62, 0.60, 0.58), fine);
      baseCol = mix(baseCol, wCol, smoothstep(0.1, 0.6, wallM));
    }

    // 6) Scorch / burnt ground
    baseCol = mix(baseCol, vec3(0.14, 0.12, 0.11), scorch * 0.75);

    // 7) Sparkling alpine snow on high peaks or snow-painted zones
    float snowMask = smoothstep(0.25, 0.80, snowD + (macroPatch - 0.5) * 0.08) * (1.0 - smoothstep(0.30, 0.55, slope)) * (1.0 - smoothstep(0.03, 0.30, waterD)); // puntitas, sin sangrado
    vec3 snowCol = mix(vec3(0.82, 0.87, 0.95), vec3(0.95, 0.97, 1.0), fine * 0.6 + macroPatch * 0.4);
    baseCol = mix(baseCol, snowCol, snowMask);

    // 8) Subtle AR-Kinect Projected Topographic Contour Lines (matching design sheet!)
    if (uContours > 0.5 && waterD < 0.06) {
      float band = fract(h * 0.55);
      float line = smoothstep(0.035, 0.008, min(band, 1.0 - band));
      vec3 arCol = h < 2.3 ? vec3(0.25, 0.92, 0.95)
                 : h < 3.6 ? vec3(0.48, 0.96, 0.42)
                 : h < 5.0 ? vec3(1.0, 0.74, 0.25)
                 : vec3(0.88, 0.94, 1.0);
      baseCol = mix(baseCol, arCol, line * (0.055 + uNight * 0.10)); // apenas insinuadas
    }

    // 9) Real Raymarched Heightfield Soft Self-Shadows!
    vec3 L = normalize(uSunDir);
    float shadow = 1.0;
    if (L.y > 0.06) {
      vec2 stepUv = (L.xz / max(L.y, 0.22)) * (0.55 / 431.11);
      float rayH = h + 0.12;
      float occ = 0.0;
      for (int s = 1; s <= 10; s++) {
        vec2 su = vUv + stepUv * float(s);
        if (su.x < 0.0 || su.x > 1.0 || su.y < 0.0 || su.y > 1.0) break;
        float sh = texture(uTexA, su).r * 44.0 - 12.0;
        float diff = sh - (rayH + float(s) * 0.55 * L.y / max(L.y, 0.22) * 0.35);
        occ = max(occ, clamp((sh - (h + float(s) * 0.55)) * 0.55, 0.0, 1.0));
      }
      shadow = 1.0 - occ * 0.22; // v2.3 sombra mas suave
    }

    float ndl = max(dot(N, L), 0.0);
    // Soft ambient occlusion in concave valleys
    float avgH = 0.25 * (hL + hR + hD + hU);
    float ao = clamp(1.0 - max(0.0, avgH - h) * 0.26, 0.80, 1.0);

    // Estaciones suaves: otono dorado, invierno palido/nevado en alto.
    if (uSeason > 1.5 && uSeason < 2.5) baseCol = mix(baseCol, baseCol * vec3(1.14, 0.82, 0.52), smoothstep(0.08, 0.55, grass) * 0.55);
    if (uSeason > 2.5) baseCol = mix(baseCol, vec3(0.84, 0.88, 0.94), smoothstep(2.6, 6.5, h) * 0.42 + smoothstep(0.1, 0.6, grass) * 0.16);
    // Senderos pisados: tierra clara donde camina la gente.
    float trailF = texture(uTexE, vUv).r;
    if (trailF > 0.03 && waterD < 0.05) baseCol = mix(baseCol, vec3(0.72, 0.60, 0.42), clamp(trailF, 0.0, 1.0) * 0.72);
    vec3 lit = baseCol * (uAmbCol * ao + uLightCol * ndl * shadow + uFlash * vec3(0.55, 0.62, 0.85));

    // 10) Organic subtle shallow-water caustics (no periodic grid spots!)
    if (waterD > 0.02 && waterD < 1.35) {
      float warp = fbm3(wp * 0.9 + vec2(uSimTime * 0.22, -uSimTime * 0.17));
      float caust = smoothstep(0.58, 0.82, fbm3(wp * 1.9 + vec2(warp * 2.2, -warp * 1.8)));
      float depthFade = pow(1.0 - waterD / 1.35, 2.0);
      lit += vec3(0.24, 0.56, 0.64) * caust * depthFade * 0.13 * (1.0 - uNight * 0.65);
    }

    // 11) Warm cozy dynamic point lights (campfires, nighttime houses, active volcano)
    for (int i = 0; i < 16; i++) {
      float inten = uLights[i].w;
      if (inten <= 0.01) continue;
      float d = length(vWorldPos - uLights[i].xyz);
      // v2.9 luz calida que SI llega al suelo alrededor de casitas/fogatas.
      float att = inten / (1.0 + d * d * 0.085);
      lit += vec3(1.0, 0.58, 0.22) * att * (baseCol * 0.85 + vec3(0.16, 0.10, 0.04)) * (0.45 + uNight * 1.25);
    }

    // Direct lava & fire emissive glow on terrain
    if (lavaD > 0.02) {
      lit += vec3(1.0, 0.36, 0.06) * clamp(lavaD * 1.2, 0.0, 1.0) * (1.0 + uNight * 1.55); // resplandor lava de noche
    }
    if (fireD > 0.05) {
      float fl = 0.8 + 0.2 * sin(uSimTime * 18.0 + wp.x * 7.0);
      lit += vec3(1.0, 0.48, 0.10) * fireD * fl * 0.85;
    }

    // Interactive tactile brush indicator ring projected directly on 3D terrain
    if (uBrush.z > 0.05) {
      float bd = length(wp - uBrush.xy);
      float ring = smoothstep(0.16, 0.02, abs(bd - uBrush.z));
      float fill = smoothstep(uBrush.z, 0.0, bd) * 0.10;
      lit = mix(lit, vec3(1.0, 0.90, 0.56), ring * 0.85 + fill);
    }

    fragColor = vec4(lit, 1.0);
  }`;

  // 3. Crystalline Water & Ice Surface Shader (ZERO bubbles! Pure depth tint, Fresnel & soft shoreline foam)
  const WATER_VS = `#version 300 es
  layout(location=0) in vec2 aUv;
  uniform sampler2D uTexA;
  uniform sampler2D uTexB;
  uniform mat4 uViewProj;
  uniform float uWorld;
  uniform float uSimTime;
  out vec2 vUv;
  out vec3 vWorldPos;
  out float vWater;

  void main() {
    vUv = aUv;
    float h = texture(uTexA, aUv).r * 44.0 - 12.0;
    float w = pow(texture(uTexB, aUv).r, 2.0) * 40.0;
    vWater = w;
    vec2 xz = (aUv - 0.5) * uWorld;
    float wave = w > 0.03 ? (sin(xz.x * 2.2 + uSimTime * 2.4) * cos(xz.y * 2.0 - uSimTime * 1.9)) * 0.025 * min(1.0, w * 2.0) : 0.0;
    vec3 wp = vec3(xz.x, h + max(w, 0.045) + wave, xz.y);
    vWorldPos = wp;
    gl_Position = uViewProj * vec4(wp, 1.0);
  }`;

  const WATER_FS = `#version 300 es
  precision highp float;
  in vec2 vUv;
  in vec3 vWorldPos;
  in float vWater;
  out vec4 fragColor;

  uniform sampler2D uTexA;
  uniform sampler2D uTexB;
  uniform sampler2D uTexC;
  uniform vec3 uSunDir;
  uniform vec3 uLightCol;
  uniform vec3 uCamPos;
  uniform float uSimTime;
  uniform float uNight;

  void main() {
    if (vWater < 0.004) discard;
    float ice = texture(uTexC, vUv).r;

    // Animated organic wave normals (NO bubbles!)
    vec2 p = vWorldPos.xz;
    float wx = cos(p.x * 3.1 + uSimTime * 2.4) * 0.06 + sin((p.x + p.y) * 2.4 - uSimTime * 1.8) * 0.04;
    float wz = sin(p.y * 3.3 - uSimTime * 2.1) * 0.06 + cos((p.x - p.y) * 2.6 + uSimTime * 1.6) * 0.04;
    vec3 N = normalize(vec3(wx * (1.0 - ice * 0.8), 1.0, wz * (1.0 - ice * 0.8)));

    vec3 V = normalize(uCamPos - vWorldPos);
    vec3 L = normalize(uSunDir);
    vec3 H = normalize(V + L);

    // Beer-Lambert crystal depth color
    float depthF = clamp(vWater / 1.85, 0.0, 1.0);
    vec3 shallowCol = mix(vec3(0.30, 0.62, 0.66), vec3(0.10, 0.30, 0.42), uNight);
    vec3 deepCol    = mix(vec3(0.08, 0.32, 0.50), vec3(0.03, 0.11, 0.24), uNight);
    vec3 col = mix(shallowCol, deepCol, depthF);

    // Fresnel sky reflection & sun/single-moon specular glint
    float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.0);
    vec3 skyRefl = mix(vec3(0.68, 0.88, 0.98), vec3(0.14, 0.24, 0.42), uNight);
    col = mix(col, skyRefl, fresnel * 0.28);

    float spec = pow(max(dot(N, H), 0.0), 72.0);
    col += uLightCol * spec * (0.34 - ice * 0.1);

    // Gentle organic shoreline foam (NO circular bubbles)
    float shore = smoothstep(0.16, 0.02, vWater);
    float foamWave = 0.65 + 0.35 * sin(p.x * 0.9 + p.y * 0.8 + uSimTime * 1.1);
    col = mix(col, vec3(0.90, 0.95, 0.97), shore * foamWave * 0.30 * (1.0 - uNight * 0.45));

    // Frozen crystal ice sheet overlay
    if (ice > 0.05) {
      vec3 iceCol = mix(vec3(0.76, 0.91, 0.98), vec3(0.45, 0.62, 0.78), uNight);
      col = mix(col, iceCol + vec3(0.14) * spec, smoothstep(0.05, 0.6, ice));
    }

    float alpha = clamp(0.62 + depthF * 0.30 + shore * 0.10 + ice * 0.25, 0.0, 0.94);
    fragColor = vec4(col, alpha);
  }`;

  // 4. Molten Glowing Lava Surface Shader
  const LAVA_VS = `#version 300 es
  layout(location=0) in vec2 aUv;
  uniform sampler2D uTexA;
  uniform sampler2D uTexB;
  uniform mat4 uViewProj;
  uniform float uWorld;
  out vec2 vUv;
  out vec3 vWorldPos;
  out float vLava;

  void main() {
    vUv = aUv;
    float h = texture(uTexA, aUv).r * 44.0 - 12.0;
    float lv = texture(uTexB, aUv).g * 4.0;
    vLava = lv;
    vec3 wp = vec3((aUv.x - 0.5) * uWorld, h + lv + 0.03, (aUv.y - 0.5) * uWorld);
    vWorldPos = wp;
    gl_Position = uViewProj * vec4(wp, 1.0);
  }`;

  const LAVA_FS = `#version 300 es
  precision highp float;
  in vec2 vUv;
  in vec3 vWorldPos;
  in float vLava;
  out vec4 fragColor;
  uniform float uSimTime;

  void main() {
    if (vLava < 0.018) discard;
    vec2 p = vWorldPos.xz;
    float vein = sin(p.x * 0.55 + uSimTime * 0.55) * cos(p.y * 0.48 - uSimTime * 0.45) * 0.5 + 0.5;
    float hot = clamp(vLava * 1.4 + vein * 0.45, 0.0, 1.0);
    vec3 crust = vec3(0.24, 0.06, 0.03);
    vec3 orange = vec3(0.92, 0.36, 0.08);
    vec3 core = vec3(0.98, 0.78, 0.38);
    vec3 col = hot < 0.5 ? mix(crust, orange, hot * 2.0) : mix(orange, core, (hot - 0.5) * 2.0);
    fragColor = vec4(col, smoothstep(0.018, 0.08, vLava));
  }`;

  // 5. Smooth 3D Organic Entities & Wooden Sandbox Frame Shader
  const MESH_VS = `#version 300 es
  layout(location=0) in vec3 aPos;
  layout(location=1) in vec3 aNorm;
  uniform mat4 uViewProj;
  uniform vec3 uOffset;
  uniform vec3 uScale;
  uniform float uYaw;
  out vec3 vNorm;
  out vec3 vWorldPos;

  void main() {
    float c = cos(uYaw), s = sin(uYaw);
    vec3 sp = aPos * uScale;
    vec3 rp = vec3(sp.x * c - sp.z * s, sp.y, sp.x * s + sp.z * c);
    vec3 wp = rp + uOffset;
    vec3 rn = vec3(aNorm.x * c - aNorm.z * s, aNorm.y, aNorm.x * s + aNorm.z * c);
    vNorm = normalize(rn);
    vWorldPos = wp;
    gl_Position = uViewProj * vec4(wp, 1.0);
  }`;

  const MESH_FS = `#version 300 es
  precision highp float;
  in vec3 vNorm;
  in vec3 vWorldPos;
  out vec4 fragColor;
  uniform vec4 uColor;       // rgb base color, a alpha
  uniform vec3 uEmissive;    // night window glow / bless glow
  uniform float uWoodGrain;  // >0 enables oak wood grain on sandbox box frame
  uniform vec3 uSunDir;
  uniform vec3 uLightCol;
  uniform vec3 uAmbCol;

  void main() {
    vec3 base = uColor.rgb;
    if (uWoodGrain > 0.5) {
      float g = sin(vWorldPos.x * 1.9 + sin(vWorldPos.z * 0.7) * 2.0) * 0.5 + 0.5;
      float g2 = sin(vWorldPos.z * 2.3 + sin(vWorldPos.x * 0.6) * 2.0) * 0.5 + 0.5;
      float grain = mix(g, g2, 0.5);
      base *= (0.84 + 0.24 * grain);
    }
    vec3 N = normalize(vNorm);
    vec3 L = normalize(uSunDir);
    float ndl = max(dot(N, L), 0.0);
    float hemi = 0.55 + 0.45 * N.y;
    vec3 col = base * (uAmbCol * hemi + uLightCol * (0.22 + 0.78 * ndl)) + uEmissive;
    fragColor = vec4(col, uColor.a);
  }`;

  // 6. Soft Contact Shadows projected on Terrain
  const SHADOW_VS = `#version 300 es
  layout(location=0) in vec2 aQuad;
  uniform mat4 uViewProj;
  uniform vec3 uCenter;
  uniform vec2 uRadius;
  out vec2 vUv;
  void main() {
    vUv = aQuad;
    vec3 wp = vec3(uCenter.x + aQuad.x * uRadius.x, uCenter.y + 0.035, uCenter.z + aQuad.y * uRadius.y);
    gl_Position = uViewProj * vec4(wp, 1.0);
  }`;

  const SHADOW_FS = `#version 300 es
  precision highp float;
  in vec2 vUv;
  out vec4 fragColor;
  uniform float uAlpha;
  void main() {
    float d = length(vUv);
    if (d > 1.0) discard;
    float a = pow(1.0 - d, 1.8) * uAlpha;
    fragColor = vec4(0.03, 0.06, 0.11, a);
  }`;

  // 7. Volumetric Soft Gaussian Splat Particles (rain, snow, vapor, fire, embers, bless, wake, dust)
  const PART_VS = `#version 300 es
  layout(location=0) in vec3 aPos;
  layout(location=1) in vec4 aCol;
  layout(location=2) in float aSize;
  uniform mat4 uViewProj;
  uniform float uPixScale;
  out vec4 vCol;
  void main() {
    vCol = aCol;
    vec4 clip = uViewProj * vec4(aPos, 1.0);
    gl_Position = clip;
    gl_PointSize = clamp((aSize * uPixScale) / max(clip.w, 1.0), 2.0, 72.0);
  }`;

  const PART_FS = `#version 300 es
  precision highp float;
  in vec4 vCol;
  out vec4 fragColor;
  void main() {
    vec2 c = gl_PointCoord * 2.0 - 1.0;
    float r2 = dot(c, c);
    if (r2 > 1.0) discard;
    float soft = exp(-r2 * 2.8) * (1.0 - r2);
    fragColor = vec4(vCol.rgb, vCol.a * soft);
  }`;


  // ==================== PROCEDURAL SMOOTH 3D PRIMITIVE BUILDERS ====================
  function makeMesh(gl, posArr, normArr, idxArr) {
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const vboP = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vboP);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(posArr), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);

    const vboN = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vboN);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(normArr), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 0, 0);

    const ebo = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ebo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idxArr), gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    return { vao, count: idxArr.length };
  }

  function buildSphere(gl, segs = 12, rings = 9) {
    const pos = [], norm = [], ind = [];
    for (let y = 0; y <= rings; y++) {
      const v = y / rings, phi = v * Math.PI;
      for (let x = 0; x <= segs; x++) {
        const u = x / segs, th = u * Math.PI * 2;
        const nx = Math.sin(phi) * Math.cos(th);
        const ny = Math.cos(phi);
        const nz = Math.sin(phi) * Math.sin(th);
        pos.push(nx, ny, nz);
        norm.push(nx, ny, nz);
      }
    }
    for (let y = 0; y < rings; y++) {
      for (let x = 0; x < segs; x++) {
        const a = y * (segs + 1) + x, b = a + segs + 1;
        ind.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
    return makeMesh(gl, pos, norm, ind);
  }

  function buildCylinder(gl, segs = 12, topR = 0.72, botR = 1.0) {
    const pos = [], norm = [], ind = [];
    for (let y = 0; y <= 1; y++) {
      const r = y === 0 ? botR : topR;
      const py = y;
      for (let i = 0; i <= segs; i++) {
        const a = (i / segs) * Math.PI * 2;
        const cx = Math.cos(a), cz = Math.sin(a);
        pos.push(cx * r, py, cz * r);
        norm.push(cx, 0.2, cz);
      }
    }
    for (let i = 0; i < segs; i++) {
      const a = i, b = i + segs + 1;
      ind.push(a, b, a + 1, b, b + 1, a + 1);
    }
    // Top cap
    const tc = pos.length / 3;
    pos.push(0, 1, 0); norm.push(0, 1, 0);
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      pos.push(Math.cos(a) * topR, 1, Math.sin(a) * topR);
      norm.push(0, 1, 0);
    }
    for (let i = 0; i < segs; i++) ind.push(tc, tc + 1 + i + 1, tc + 1 + i);
    return makeMesh(gl, pos, norm, ind);
  }

  function buildCone(gl, segs = 14) {
    const pos = [], norm = [], ind = [];
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const cx = Math.cos(a), cz = Math.sin(a);
      pos.push(cx, 0, cz); norm.push(cx * 0.85, 0.52, cz * 0.85);
    }
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const cx = Math.cos(a), cz = Math.sin(a);
      pos.push(0, 1, 0); norm.push(cx * 0.85, 0.52, cz * 0.85);
    }
    for (let i = 0; i < segs; i++) {
      ind.push(i, i + segs + 1, i + 1);
    }
    return makeMesh(gl, pos, norm, ind);
  }

  function buildBox(gl) {
    // Smooth-shaded wooden plank / gable wall box (used strictly for wooden sandbox rim & timber house walls, NOT voxel terrain)
    const faces = [
      [[ -0.5, 0,  0.5], [ 0.5, 0,  0.5], [ 0.5, 1,  0.5], [-0.5, 1,  0.5], [0, 0, 1]],
      [[  0.5, 0, -0.5], [-0.5, 0, -0.5], [-0.5, 1, -0.5], [ 0.5, 1, -0.5], [0, 0,-1]],
      [[ -0.5, 0, -0.5], [-0.5, 0,  0.5], [-0.5, 1,  0.5], [-0.5, 1, -0.5], [-1,0, 0]],
      [[  0.5, 0,  0.5], [ 0.5, 0, -0.5], [ 0.5, 1, -0.5], [ 0.5, 1,  0.5], [1, 0, 0]],
      [[ -0.5, 1,  0.5], [ 0.5, 1,  0.5], [ 0.5, 1, -0.5], [-0.5, 1, -0.5], [0, 1, 0]],
      [[ -0.5, 0, -0.5], [ 0.5, 0, -0.5], [ 0.5, 0,  0.5], [-0.5, 0,  0.5], [0,-1, 0]]
    ];
    const pos = [], norm = [], ind = [];
    let base = 0;
    for (const f of faces) {
      for (let i = 0; i < 4; i++) {
        pos.push(...f[i]);
        norm.push(...f[4]);
      }
      ind.push(base, base + 1, base + 2, base, base + 2, base + 3);
      base += 4;
    }
    return makeMesh(gl, pos, norm, ind);
  }

  function buildRoof(gl) {
    // Classic warm cottage pitched prism roof
    const pos = [], norm = [], ind = [];
    const addTri = (a, b, c) => {
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
      const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const l = Math.hypot(nx, ny, nz) || 1;
      nx /= l; ny /= l; nz /= l;
      const base = pos.length / 3;
      pos.push(...a, ...b, ...c);
      norm.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
      ind.push(base, base + 1, base + 2);
    };
    const w = 0.62, d = 0.62, h = 0.65;
    const fl = [-w, 0, d], fr = [w, 0, d], bl = [-w, 0, -d], br = [w, 0, -d];
    const tf = [0, h, d], tb = [0, h, -d];
    addTri(fl, fr, tf); addTri(br, bl, tb);
    addTri(fl, tf, bl); addTri(bl, tf, tb);
    addTri(fr, br, tf); addTri(br, tb, tf);
    return makeMesh(gl, pos, norm, ind);
  }

  function buildGridMesh(gl, withSkirt, res) {
    const R = res || GRID; // v2.3 malla de render mas fina que la simulacion
    const verts = []; // [u, v, skirtFlag]
    const inds = [];
    for (let gz = 0; gz < R; gz++) {
      for (let gx = 0; gx < R; gx++) {
        verts.push(gx / (R - 1), gz / (R - 1), 0);
      }
    }
    for (let gz = 0; gz < R - 1; gz++) {
      for (let gx = 0; gx < R - 1; gx++) {
        const a = gz * R + gx, b = a + 1, c = a + R, d = c + 1;
        inds.push(a, c, b, b, c, d);
      }
    }
    if (withSkirt) {
      // 4 outer skirt strips so the terrain connects seamlessly into the wooden sandbox table
      const addStrip = (edgeIndices) => {
        const base = verts.length / 3;
        for (let i = 0; i < edgeIndices.length; i++) {
          const ei = edgeIndices[i];
          const u = verts[ei * 3], v = verts[ei * 3 + 1];
          verts.push(u, v, 1);
        }
        for (let i = 0; i < edgeIndices.length - 1; i++) {
          const t0 = edgeIndices[i], t1 = edgeIndices[i + 1];
          const b0 = base + i, b1 = base + i + 1;
          inds.push(t0, b0, t1, t1, b0, b1);
        }
      };
      const top = [], bot = [], left = [], right = [];
      for (let i = 0; i < R; i++) {
        top.push(i);
        bot.push((R - 1) * R + (R - 1 - i));
        left.push((R - 1 - i) * R);
        right.push(i * R + (R - 1));
      }
      addStrip(top); addStrip(bot); addStrip(left); addStrip(right);
    }

    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const vbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 12, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 1, gl.FLOAT, false, 12, 8);

    const ebo = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ebo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(inds), gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    return { vao, count: inds.length };
  }

  // ==================== MAIN RENDERER CLASS ====================
  function createRenderer(canvas) {
    const gl = canvas.getContext("webgl2", { antialias: true, alpha: false, powerPreference: "default", preserveDrawingBuffer: false });
    // v3.0 cache de uniform locations: cero busquedas repetidas por frame
    const _uniCache = new Map();
    const _getUni = gl.getUniformLocation.bind(gl);
    gl.getUniformLocation = (prog, name) => {
      let m = _uniCache.get(prog); if (!m) { m = new Map(); _uniCache.set(prog, m); }
      if (!m.has(name)) m.set(name, _getUni(prog, name));
      return m.get(name);
    };
    if (!gl) throw new Error("WebGL2 no disponible en este dispositivo.");

    const skyProg     = createProgram(gl, SKY_VS, SKY_FS);
    const terrainProg = createProgram(gl, TERRAIN_VS, TERRAIN_FS);
    const waterMod    = global.SandboxWaterV18 || global.SandboxWaterV14 || global.SandboxWaterV12;
    const waterProg   = createProgram(gl, (waterMod && (waterMod.WATER_VS_V18 || waterMod.WATER_VS_V12)) || WATER_VS, (waterMod && (waterMod.WATER_FS_V18 || waterMod.WATER_FS_V12)) || WATER_FS);
    const waterSideProg = (waterMod && waterMod.WATER_SIDE_VS) ? createProgram(gl, waterMod.WATER_SIDE_VS, waterMod.WATER_SIDE_FS) : null;
    const lavaProg    = createProgram(gl, LAVA_VS, LAVA_FS);
    const meshProg    = createProgram(gl, MESH_VS, MESH_FS);
    const shadowProg  = createProgram(gl, SHADOW_VS, SHADOW_FS);
    const partProg    = createProgram(gl, PART_VS, PART_FS);

    // Fullscreen quad & shadow quad
    const quadVao = gl.createVertexArray();
    gl.bindVertexArray(quadVao);
    const qBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, qBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);

    const terrainMesh = buildGridMesh(gl, true, 640);  // v2.3 ~2.8x poligonos (S25 OK)
    const waterMesh   = buildGridMesh(gl, false, 640);

    // Organic 3D primitive library
    const prims = {
      sphere: buildSphere(gl, 12, 9),
      cyl:    buildCylinder(gl, 10, 0.72, 1.0),
      cone:   buildCone(gl, 14),
      box:    buildBox(gl),
      roof:   buildRoof(gl)
    };

    // Dynamic particle buffer (max 900 particles)
    const MAX_P = 900;
    const partData = new Float32Array(MAX_P * 8); // x,y,z, r,g,b,a, size
    const partVao = gl.createVertexArray();
    gl.bindVertexArray(partVao);
    const partVbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, partVbo);
    gl.bufferData(gl.ARRAY_BUFFER, partData.byteLength, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 32, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 32, 12);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 1, gl.FLOAT, false, 32, 28);
    gl.bindVertexArray(null);

    // Paredes laterales del volumen de agua v1.7 (quads dinamicos en orillas)
    const MAX_SIDE_QUADS = 20000;
    const sideData = new Float32Array(MAX_SIDE_QUADS * 6 * 6); // pos3 + [profundidad, rapidez, arriba]
    const sideVao = gl.createVertexArray();
    gl.bindVertexArray(sideVao);
    const sideVbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, sideVbo);
    gl.bufferData(gl.ARRAY_BUFFER, sideData.byteLength, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
    gl.bindVertexArray(null);
    let sideVertCount = 0;
    function buildWaterSides() {
      sideVertCount = 0;
      if (!waterSideProg) return;
      const sim = global.SandboxSim;
      const f = sim.fields;
      const vel = global.SandboxWaterV18 && global.SandboxWaterV18.getVelocityFields
        ? global.SandboxWaterV18.getVelocityFields() : null;
      const cell = WORLD / (GRID - 1);
      let o = 0;
      const pushVert = (x, y, z, depth, spd, top) => {
        sideData[o++] = x; sideData[o++] = y; sideData[o++] = z;
        sideData[o++] = depth; sideData[o++] = spd; sideData[o++] = top;
      };
      const sideStep = camera.dist > 140 ? 2 : 1; // v2.3 LOD: lejos no se dibujan dientes
      for (let gz = 0; gz < GRID; gz += sideStep) {
        const row = gz * GRID;
        const cz = (gz / (GRID - 1) - 0.5) * WORLD;
        for (let gx = 0; gx < GRID; gx += sideStep) {
          const k = row + gx;
          const d = f.water[k];
          if (d < 0.07) continue;
          const eta = f.h[k] + d;
          const cx = (gx / (GRID - 1) - 0.5) * WORLD;
          const spd = vel ? vel.speed[k] : 0;
          // 4 vecinos: cara lateral donde la superficie cae (orilla o cascada)
          for (let dir = 0; dir < 4; dir++) {
            let nk = -1, ex = cx, ez = cz, tx = 0, tz = 0;
            if (dir === 0) { if (gx < GRID - 1) nk = k + 1; ex = cx + cell * 0.5; tz = cell * 0.5; }
            else if (dir === 1) { if (gx > 0) nk = k - 1; ex = cx - cell * 0.5; tz = cell * 0.5; }
            else if (dir === 2) { if (gz < GRID - 1) nk = k + GRID; ez = cz + cell * 0.5; tx = cell * 0.5; }
            else { if (gz > 0) nk = k - GRID; ez = cz - cell * 0.5; tx = cell * 0.5; }
            const etaN = nk >= 0 ? f.h[nk] + f.water[nk] : f.h[k];
            if (eta - etaN < 0.60) continue; // v2.3 solo cascadas de verdad; orillas sin franja de picos
            if (sideVertCount + 6 > MAX_SIDE_QUADS * 6) return;
            const yTop = eta - Math.min(0.18, (eta - etaN) * 0.22); // borde superior suavizado
            const yBot = etaN < f.h[k] ? etaN : f.h[k] - 0.02;
            if (yTop - yBot < 0.35) continue;
            pushVert(ex - tx, yTop, ez - tz, d, spd, 1);
            pushVert(ex + tx, yTop, ez + tz, d, spd, 1);
            pushVert(ex - tx, yBot, ez - tz, d, spd, 0);
            pushVert(ex + tx, yTop, ez + tz, d, spd, 1);
            pushVert(ex + tx, yBot, ez + tz, d, spd, 0);
            pushVert(ex - tx, yBot, ez - tz, d, spd, 0);
            sideVertCount += 6;
          }
        }
      }
    }

    // 4 RGBA8 simulation textures (384x384) with hardware LINEAR interpolation
    function makeDataTex() {
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, GRID, GRID, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(N * 4));
      return t;
    }
    const texA = makeDataTex(), texB = makeDataTex(), texC = makeDataTex(), texD = makeDataTex(), texE = makeDataTex();
    const bufA = new Uint8Array(N * 4), bufB = new Uint8Array(N * 4), bufC = new Uint8Array(N * 4), bufD = new Uint8Array(N * 4), bufE = new Uint8Array(N * 4);

    // Camera state: slightly tilted top-down AR sandbox diorama angle (~52°)
    const camera = {
      yaw: 0.0,
      pitch: 0.90, // ~51.5 deg elevation above table
      dist: 34.0,
      tx: 0.0,
      tz: 1.0,
      eye: [0, 26, 22],
      viewProj: new Float32Array(16),
      invViewProj: null
    };

    const brushCursor = { x: 0, z: 0, r: 0 };

    function resetCamera() {
      const aspect = canvas.width / Math.max(1, canvas.height);
      camera.yaw = 0.0;
      camera.pitch = 0.85;
      // Fit the entire wooden sandbox table cleanly in both portrait & landscape on Galaxy S25 Ultra
      camera.dist = aspect < 0.85 ? 74.0 : 50.0; // v1.8 vista local del mundo enorme
      camera.tx = 0.0;
      camera.tz = aspect < 0.85 ? 1.8 : 1.3;
    }

    let cameraReady = false;
    let dprCap = 2.0; // solo baja temporal en extremo (ver ui.js)
    function setDprCap(v) { if (v !== dprCap) { dprCap = v; canvas.width = 0; resize(); } }
    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, dprCap);
      const w = Math.max(1, Math.floor(canvas.clientWidth * dpr));
      const h = Math.max(1, Math.floor(canvas.clientHeight * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
        gl.viewport(0, 0, w, h);
        // v2.4: NO resetear la camara al cambiar el tamano (barra del
        // navegador/orientacion): eso hacia brincar el mapa al soltar el
        // pinch. Solo la primera vez se encuadra.
        if (!cameraReady) { resetCamera(); cameraReady = true; }
      }
    }

    function updateCameraMatrices() {
      const sim = global.SandboxSim;
      const aspect = canvas.width / Math.max(1, canvas.height);
      let shakeX = 0, shakeY = 0;
      if (sim.state.quakeTimer > 0) {
        const q = sim.state.quakeIntensity * Math.min(1, sim.state.quakeTimer);
        // v2.6 todo vibra: sacudida fuerte multi-eje con ruido
        shakeX = (Math.sin(sim.state.simTime * 47) + Math.sin(sim.state.simTime * 83) * 0.55) * q * 0.55;
        shakeY = (Math.cos(sim.state.simTime * 41) + Math.sin(sim.state.simTime * 71) * 0.5) * q * 0.42;
      }
      const cp = Math.cos(camera.pitch), sp = Math.sin(camera.pitch);
      const sy = Math.sin(camera.yaw), cy = Math.cos(camera.yaw);
      camera.eye = [
        camera.tx + Math.sin(camera.yaw) * cp * camera.dist + shakeX,
        sp * camera.dist + 2.0 + shakeY,
        camera.tz + cy * cp * camera.dist
      ];
      const proj = mat4Perspective(42 * Math.PI / 180, aspect, 0.5, 1800.0);
      const view = mat4LookAt(camera.eye, [camera.tx, 1.8, camera.tz], [0, 1, 0]);
      camera.viewProj = mat4Mul(proj, view);
      camera.invViewProj = mat4Invert(camera.viewProj);
    }

    // Accurate ray-heightfield intersection from touch/mouse screen coords -> 3D world (wx, wz)
    function screenToWorld(clientX, clientY) {
      updateCameraMatrices(); // v2.4 matrices frescas: ancla del pinch exacta
      const rect = canvas.getBoundingClientRect();
      const ndcX = ((clientX - rect.left) / rect.width) * 2 - 1;
      const ndcY = 1 - ((clientY - rect.top) / rect.height) * 2;

      const unproj = (z) => {
        const m = camera.invViewProj;
        const x = m[0]*ndcX + m[4]*ndcY + m[8]*z + m[12];
        const y = m[1]*ndcX + m[5]*ndcY + m[9]*z + m[13];
        const w = m[3]*ndcX + m[7]*ndcY + m[11]*z + m[15];
        const zz = m[2]*ndcX + m[6]*ndcY + m[10]*z + m[14];
        return [x / w, y / w, zz / w];
      };
      const p0 = unproj(-1), p1 = unproj(1);
      let dx = p1[0] - p0[0], dy = p1[1] - p0[1], dz = p1[2] - p0[2];
      const len = Math.hypot(dx, dy, dz) || 1;
      dx /= len; dy /= len; dz /= len;

      const sim = global.SandboxSim;
      // March along ray to intersect exact sculpted terrain height
      let prevT = 0;
      const marchStep = Math.max(0.7, camera.dist / 220.0);
      for (let t = 4.0; t <= 1500.0; t += marchStep) {
        const rx = p0[0] + dx * t, ry = p0[1] + dy * t, rz = p0[2] + dz * t;
        if (Math.abs(rx) <= HALF + 0.5 && Math.abs(rz) <= HALF + 0.5) {
          const th = sim.sampleHeight(rx, rz);
          if (ry <= th) {
            // Binary refine
            let a = prevT, b = t;
            for (let k = 0; k < 5; k++) {
              const mid = 0.5 * (a + b);
              const mx = p0[0] + dx * mid, my = p0[1] + dy * mid, mz = p0[2] + dz * mid;
              if (my <= sim.sampleHeight(mx, mz)) b = mid; else a = mid;
            }
            const ft = 0.5 * (a + b);
            return { x: p0[0] + dx * ft, z: p0[2] + dz * ft };
          }
        }
        prevT = t;
      }
      // Fallback plane intersection y = 2.0
      if (Math.abs(dy) > 0.001) {
        const t = (2.0 - p0[1]) / dy;
        if (t > 0) return { x: p0[0] + dx * t, z: p0[2] + dz * t };
      }
      return null;
    }

    function uploadSimTextures() {
      const f = global.SandboxSim.fields;
      const clamp255 = (v) => v <= 0 ? 0 : v >= 255 ? 255 : v | 0;
      const fH=f.h,fSoil=f.soilAmt,fSW=f.soilWater,fGrass=f.grass,fWater=f.water,fLava=f.lava,
            fSnow=f.snow,fFire=f.fire,fIce=f.ice,fRock=f.rockAmt,fScorch=f.scorch,fWall=f.wallMask,fTrail=f.trail || f.foam;
      const velF = global.SandboxWaterV18 && global.SandboxWaterV18.getVelocityFields
        ? global.SandboxWaterV18.getVelocityFields() : null;
      for (let i = 0, j = 0; i < N; i++, j += 4) {
        // Dither de altura: rompe las terrazas/anillos de la cuantización 8-bit.
        const dith = ((i * 2654435761) >>> 24) / 255.0 - 0.5;
        bufA[j]     = clamp255((fH[i] + 12.0) * (255.0 / 44.0) + dith);
        bufA[j + 1] = clamp255(fSoil[i] * 255);
        bufA[j + 2] = clamp255(fSW[i] * 51);            // soilWater/5*255
        bufA[j + 3] = clamp255(fGrass[i] * 255);
        bufB[j]     = clamp255(Math.sqrt(Math.max(0, Math.min(40, fWater[i])) / 40.0) * 255);
        bufB[j + 1] = clamp255(fLava[i] * 63.75);       // lava/4*255
        bufB[j + 2] = clamp255(fSnow[i] * 170);         // snow/1.5*255
        bufB[j + 3] = clamp255(fFire[i] * 255);
        bufC[j]     = clamp255(fIce[i] * 255);
        bufC[j + 1] = clamp255(fRock[i] * 255);
        bufC[j + 2] = clamp255(fScorch[i] * 255);
        bufC[j + 3] = clamp255(fWall[i] * 255);
        if (velF) {
          bufD[j]     = clamp255((velF.velX[i] / 12.0 * 0.5 + 0.5) * 255);
          bufD[j + 1] = clamp255((velF.velZ[i] / 12.0 * 0.5 + 0.5) * 255);
          bufD[j + 2] = clamp255(velF.speed[i] / 12.0 * 255);
          bufD[j + 3] = clamp255((f.foam ? f.foam[i] : 0) * 255); // espuma Rust v2
        } else { bufD[j] = 128; bufD[j + 1] = 128; bufD[j + 2] = 0; bufD[j + 3] = 0; }
        bufE[j] = clamp255(fTrail[i] * 255); bufE[j + 1] = 0; bufE[j + 2] = 0; bufE[j + 3] = 255;
      }
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, texA);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, GRID, GRID, gl.RGBA, gl.UNSIGNED_BYTE, bufA);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, texB);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, GRID, GRID, gl.RGBA, gl.UNSIGNED_BYTE, bufB);
      gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, texC);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, GRID, GRID, gl.RGBA, gl.UNSIGNED_BYTE, bufC);
      gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, texD);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, GRID, GRID, gl.RGBA, gl.UNSIGNED_BYTE, bufD);
      gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, texE);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, GRID, GRID, gl.RGBA, gl.UNSIGNED_BYTE, bufE);
    }

    // Cache uniform locations cleanly
    const uMesh = {
      vp: gl.getUniformLocation(meshProg, "uViewProj"),
      off: gl.getUniformLocation(meshProg, "uOffset"),
      scl: gl.getUniformLocation(meshProg, "uScale"),
      yaw: gl.getUniformLocation(meshProg, "uYaw"),
      col: gl.getUniformLocation(meshProg, "uColor"),
      em:  gl.getUniformLocation(meshProg, "uEmissive"),
      wg:  gl.getUniformLocation(meshProg, "uWoodGrain"),
      sun: gl.getUniformLocation(meshProg, "uSunDir"),
      lc:  gl.getUniformLocation(meshProg, "uLightCol"),
      ac:  gl.getUniformLocation(meshProg, "uAmbCol")
    };
    const uShad = {
      vp: gl.getUniformLocation(shadowProg, "uViewProj"),
      c:  gl.getUniformLocation(shadowProg, "uCenter"),
      r:  gl.getUniformLocation(shadowProg, "uRadius"),
      a:  gl.getUniformLocation(shadowProg, "uAlpha")
    };

    function drawPrim(prim, ox, oy, oz, sx, sy, sz, yaw, r, g, b, a = 1.0, er = 0, eg = 0, eb = 0, wood = 0) {
      gl.uniform3f(uMesh.off, ox, oy, oz);
      gl.uniform3f(uMesh.scl, sx, sy, sz);
      gl.uniform1f(uMesh.yaw, yaw);
      gl.uniform4f(uMesh.col, r, g, b, a);
      gl.uniform3f(uMesh.em, er, eg, eb);
      gl.uniform1f(uMesh.wg, wood);
      gl.bindVertexArray(prim.vao);
      gl.drawElements(gl.TRIANGLES, prim.count, gl.UNSIGNED_SHORT, 0);
    }

    function drawShadow(x, y, z, rx, rz, alpha) {
      gl.uniform3f(uShad.c, x, y, z);
      gl.uniform2f(uShad.r, rx, rz);
      gl.uniform1f(uShad.a, alpha);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }

    let renderCount = 0, lightCacheArr = new Float32Array(64);
    function render() {
      resize();
      updateCameraMatrices();
      renderCount++;
      // Texturas del sim a 30 Hz (render 60): invisible, mitad de subida
      if (renderCount % 2 === 1) uploadSimTextures();

      const sim = global.SandboxSim;
      const st = sim.state;
      const sunEl = sim.getSunElevation();
      const dayF = Math.max(0, Math.min(1, (sunEl + 0.18) / 0.46));
      const nightF = 1.0 - dayF;
      const duskF = Math.exp(-Math.pow(sunEl * 4.2, 2));

      // Directional sun (day) or single moon (night) light vector
      const ang = (st.timeOfDay - 0.25) * Math.PI * 2;
      const sunDir = nightF > 0.55
        ? [-0.35, 0.72, -0.45] // crisp single moonlight angle
        : [Math.cos(ang) * 0.78, Math.max(0.28, Math.sin(ang)), -0.48];
      const lightCol = [
        (0.22 + 0.85 * dayF + 0.25 * duskF),
        (0.28 + 0.76 * dayF + 0.05 * duskF),
        (0.46 + 0.56 * dayF - 0.14 * duskF)
      ];
      const ambCol = [
        0.14 + 0.34 * dayF + 0.08 * duskF,
        0.18 + 0.34 * dayF + 0.03 * duskF,
        0.28 + 0.30 * dayF
      ];


      // v2.5 FIX URGENTE: al quitar las nubes en v2.4 se borro tambien este
      // bloque (luces dinamicas + clear). Sin el, render() tronaba con
      // ReferenceError (lightArr) tras dibujar el marco de madera: pantalla
      // cafe con patron y nada mas. Restaurado sin nubes.
      const lightArr = lightCacheArr;
      if (renderCount % 4 !== 1) { /* luces cacheadas */ }
      const lightCands = renderCount % 4 === 1 ? [] : null;
      if (lightCands) {
      for (const s of sim.structures) {
        if (s.type === "campfire") {
          const fl = 0.85 + 0.15 * Math.sin(st.simTime * 15 + s.id);
          lightCands.push([s.x, sim.sampleHeight(s.x, s.z) + 0.65, s.z, (0.85 + nightF * 0.85) * fl]);
        } else if (s.type === "house" && nightF > 0.12) {
          lightCands.push([s.x, sim.sampleHeight(s.x, s.z) + 0.85, s.z, 1.25 * nightF]);
        } else if (s.type === "creation" && (s.progress ?? 1) >= 1 && nightF > 0.12 &&
                   ["house","workshop","forge","fire","light","market","tower","lighthouse","castle","temple","library","clock","plaza"].includes(s.arch)) {
          lightCands.push([s.x, sim.sampleHeight(s.x, s.z) + 1.0, s.z, (s.arch === "lighthouse" ? 1.8 : 1.0) * nightF]);
        }
      }
      for (const vo of sim.volcanoes) lightCands.push([vo.x, sim.sampleHeight(vo.x, vo.z) + 1.4, vo.z, 1.5 + nightF * 1.1]);
      for (const m of (sim.meteors || [])) lightCands.push([m.x, Math.min(m.y, sim.sampleHeight(m.tx ?? m.x, m.tz ?? m.z) + 9), m.z, 0.7 + (m.size || 1) * (0.75 + nightF * 0.8)]);
      lightCands.sort((a,b) => Math.hypot(a[0]-camera.tx,a[2]-camera.tz) - Math.hypot(b[0]-camera.tx,b[2]-camera.tz));
      let lCount = 0;
      lightArr.fill(0);
      for (const lc of lightCands) {
        if (lCount >= 16) break;
        lightArr.set(lc, lCount * 4); lCount++;
      }
      }
      gl.clearColor(0.05, 0.08, 0.15, 1.0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

      // ===== PASS 1: SKY DOME + STARS (sin sol/luna de fondo v2.2) =====
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.BLEND);
      gl.useProgram(skyProg);
      gl.uniform1f(gl.getUniformLocation(skyProg, "uTimeOfDay"), st.timeOfDay);
      gl.uniform1f(gl.getUniformLocation(skyProg, "uSimTime"), st.simTime);
      gl.uniform1f(gl.getUniformLocation(skyProg, "uAspect"), canvas.width / Math.max(1, canvas.height));
      gl.bindVertexArray(quadVao);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

      // ===== PASS 2: 3D WOODEN SANDBOX TABLE FRAME =====
      gl.enable(gl.DEPTH_TEST);
      gl.depthMask(true);
      gl.useProgram(meshProg);
      gl.uniformMatrix4fv(uMesh.vp, false, camera.viewProj);
      gl.uniform3fv(uMesh.sun, sunDir);
      gl.uniform3fv(uMesh.lc, lightCol);
      gl.uniform3fv(uMesh.ac, ambCol);

      const frameY = -10.5, frameH = 17.0, thick = 6.0, span = WORLD + thick * 2; // caja profunda v1.8
      // Warm beveled walnut-oak sandbox frame
      drawPrim(prims.box, 0, frameY, -HALF - thick * 0.5, span, frameH, thick, 0, 0.54, 0.37, 0.22, 1, 0, 0, 0, 1);
      drawPrim(prims.box, 0, frameY,  HALF + thick * 0.5, span, frameH, thick, 0, 0.52, 0.35, 0.20, 1, 0, 0, 0, 1);
      drawPrim(prims.box, -HALF - thick * 0.5, frameY, 0, thick, frameH, WORLD, 0, 0.56, 0.38, 0.23, 1, 0, 0, 0, 1);
      drawPrim(prims.box,  HALF + thick * 0.5, frameY, 0, thick, frameH, WORLD, 0, 0.50, 0.34, 0.19, 1, 0, 0, 0, 1);
      // Table apron underneath
      drawPrim(prims.box, 0, frameY - 1.4, 0, span - 0.6, 1.4, span - 0.6, 0, 0.34, 0.22, 0.13, 1, 0, 0, 0, 1);

      // ===== PASS 3: 384x384 SCULPTED 3D TERRAIN =====
      gl.useProgram(terrainProg);
      gl.uniformMatrix4fv(gl.getUniformLocation(terrainProg, "uViewProj"), false, camera.viewProj);
      gl.uniform1f(gl.getUniformLocation(terrainProg, "uWorld"), WORLD);
      gl.uniform1i(gl.getUniformLocation(terrainProg, "uTexA"), 0);
      gl.uniform1i(gl.getUniformLocation(terrainProg, "uTexB"), 1);
      gl.uniform1i(gl.getUniformLocation(terrainProg, "uTexC"), 2);
      gl.uniform3fv(gl.getUniformLocation(terrainProg, "uSunDir"), sunDir);
      gl.uniform3fv(gl.getUniformLocation(terrainProg, "uLightCol"), lightCol);
      gl.uniform3fv(gl.getUniformLocation(terrainProg, "uAmbCol"), ambCol);
      gl.uniform3fv(gl.getUniformLocation(terrainProg, "uCamPos"), camera.eye);
      gl.uniform1f(gl.getUniformLocation(terrainProg, "uContours"), st.contours ? 1.0 : 0.0);
      gl.uniform1f(gl.getUniformLocation(terrainProg, "uNight"), nightF);
      gl.uniform1f(gl.getUniformLocation(terrainProg, "uSimTime"), st.simTime);
      gl.uniform3f(gl.getUniformLocation(terrainProg, "uBrush"), brushCursor.x, brushCursor.z, brushCursor.r);
      gl.uniform4fv(gl.getUniformLocation(terrainProg, "uLights"), lightArr);
      gl.uniform1i(gl.getUniformLocation(terrainProg, "uTexE"), 4);
      gl.uniform1f(gl.getUniformLocation(terrainProg, "uSeason"), st.season || 0);
      gl.uniform1f(gl.getUniformLocation(terrainProg, "uFlash"), st.lightningFlash || 0);
      gl.bindVertexArray(terrainMesh.vao);
      gl.drawElements(gl.TRIANGLES, terrainMesh.count, gl.UNSIGNED_INT, 0);

      // ===== PASS 4: MOLTEN LAVA SURFACE =====
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.useProgram(lavaProg);
      gl.uniformMatrix4fv(gl.getUniformLocation(lavaProg, "uViewProj"), false, camera.viewProj);
      gl.uniform1f(gl.getUniformLocation(lavaProg, "uWorld"), WORLD);
      gl.uniform1i(gl.getUniformLocation(lavaProg, "uTexA"), 0);
      gl.uniform1i(gl.getUniformLocation(lavaProg, "uTexB"), 1);
      gl.uniform1f(gl.getUniformLocation(lavaProg, "uSimTime"), st.simTime);
      gl.bindVertexArray(waterMesh.vao);
      gl.drawElements(gl.TRIANGLES, waterMesh.count, gl.UNSIGNED_INT, 0);

      // ===== PASS 5: SOFT CONTACT SHADOWS UNDER ALL ENTITIES =====
      gl.depthMask(false);
      gl.useProgram(shadowProg);
      gl.uniformMatrix4fv(uShad.vp, false, camera.viewProj);
      gl.bindVertexArray(quadVao);
      const sOffX = -sunDir[0] * 0.25, sOffZ = -sunDir[2] * 0.25;
      const shAlpha = 0.38 * (1.0 - nightF * 0.35);
      const viewR = camera.dist * 1.45 + 34; // culling invisible fuera de vista

      for (const p of sim.plants) {
        if (Math.hypot(p.x - camera.tx, p.z - camera.tz) > viewR) continue;
        const py = sim.sampleHeight(p.x, p.z);
        const rad = p.type === "flower" ? 0.30 : p.type === "cactus" ? 0.40 : 0.95 * p.scale;
        drawShadow(p.x + sOffX, py, p.z + sOffZ, rad, rad * 0.9, shAlpha);
      }
      for (const s of sim.structures) {
        if (Math.hypot(s.x - camera.tx, s.z - camera.tz) > viewR) continue;
        const sy = sim.sampleHeight(s.x, s.z);
        const rad = s.type === "campfire" ? 0.55 : s.type === "cave" ? 1.55 : s.type === "creation" ? 1.35 : 1.25;
        drawShadow(s.x + sOffX, sy, s.z + sOffZ, rad, rad * 0.92, shAlpha * 1.15);
      }
      for (const ah of sim.anthills) {
        drawShadow(ah.x + sOffX * 0.5, sim.sampleHeight(ah.x, ah.z), ah.z + sOffZ * 0.5, 0.95, 0.9, shAlpha * 0.85);
      }
      for (const cr of sim.creatures) {
        if (cr.sheltered) continue;
        if (Math.hypot(cr.x - camera.tx, cr.z - camera.tz) > viewR) continue;
        const spec = SPECIES_INFO[cr.kind];
        const gy = sim.sampleHeight(cr.x, cr.z) + (spec.aquatic ? 0.02 : Math.min(sim.sampleWater(cr.x, cr.z), 0.2));
        const rad = spec.scale * (spec.fly ? 0.72 : 0.55);
        drawShadow(cr.x + sOffX * 0.4, gy, cr.z + sOffZ * 0.4, rad, rad * 0.82, shAlpha * (spec.fly ? 0.65 : 1.0));
      }
      // ===== PASS 6: ORGANIC 3D ENTITIES (FLORA, STRUCTURES, CANOES, ANTHILLS, CREATURES) =====
      gl.depthMask(true);
      gl.disable(gl.BLEND);
      gl.useProgram(meshProg);
      gl.uniformMatrix4fv(uMesh.vp, false, camera.viewProj);
      gl.uniform3fv(uMesh.sun, sunDir);
      gl.uniform3fv(uMesh.lc, lightCol);
      gl.uniform3fv(uMesh.ac, ambCol);

      // 6a. Plants (Oak, Pine, Palm, Cactus, Flowers)
      for (const p of sim.plants) {
        if (Math.hypot(p.x - camera.tx, p.z - camera.tz) > viewR) continue;
        const py = sim.sampleHeight(p.x, p.z);
        const s = p.scale;
        if (p.type === "oak") {
          drawPrim(prims.cyl, p.x, py, p.z, 0.16 * s, 0.95 * s, 0.16 * s, 0, 0.42, 0.28, 0.16);
          drawPrim(prims.sphere, p.x, py + 1.25 * s, p.z, 0.68 * s, 0.62 * s, 0.68 * s, 0, 0.24, 0.58, 0.20);
          drawPrim(prims.sphere, p.x + 0.34 * s, py + 1.08 * s, p.z + 0.18 * s, 0.46 * s, 0.42 * s, 0.46 * s, 0, 0.30, 0.66, 0.23);
          drawPrim(prims.sphere, p.x - 0.30 * s, py + 1.12 * s, p.z - 0.22 * s, 0.48 * s, 0.44 * s, 0.48 * s, 0, 0.20, 0.52, 0.18);
        } else if (p.type === "pine") {
          drawPrim(prims.cyl, p.x, py, p.z, 0.13 * s, 0.65 * s, 0.13 * s, 0, 0.38, 0.25, 0.15);
          drawPrim(prims.cone, p.x, py + 0.45 * s, p.z, 0.62 * s, 0.95 * s, 0.62 * s, 0, 0.14, 0.42, 0.22);
          drawPrim(prims.cone, p.x, py + 1.00 * s, p.z, 0.48 * s, 0.85 * s, 0.48 * s, 0, 0.18, 0.48, 0.25);
          const snowy = py > 4.6;
          drawPrim(prims.cone, p.x, py + 1.48 * s, p.z, 0.32 * s, 0.65 * s, 0.32 * s, 0, snowy ? 0.90 : 0.22, snowy ? 0.94 : 0.54, snowy ? 0.98 : 0.28);
        } else if (p.type === "palm") {
          drawPrim(prims.cyl, p.x, py, p.z, 0.12 * s, 0.85 * s, 0.12 * s, 0, 0.55, 0.38, 0.22);
          drawPrim(prims.cyl, p.x + 0.14 * s, py + 0.78 * s, p.z + 0.08 * s, 0.10 * s, 0.85 * s, 0.10 * s, 0, 0.58, 0.41, 0.24);
          const tx = p.x + 0.22 * s, ty = py + 1.58 * s, tz = p.z + 0.12 * s;
          for (let f = 0; f < 5; f++) {
            const a = f * 1.256 + p.hue * 6.28;
            drawPrim(prims.sphere, tx + Math.cos(a) * 0.44 * s, ty - 0.04 * s, tz + Math.sin(a) * 0.44 * s, 0.48 * s, 0.12 * s, 0.20 * s, a, 0.24, 0.68, 0.26);
          }
        } else if (p.type === "cactus") {
          drawPrim(prims.cyl, p.x, py, p.z, 0.16 * s, 1.05 * s, 0.16 * s, 0, 0.22, 0.58, 0.26);
          drawPrim(prims.sphere, p.x, py + 1.05 * s, p.z, 0.15 * s, 0.15 * s, 0.15 * s, 0, 0.22, 0.58, 0.26);
          drawPrim(prims.cyl, p.x + 0.24 * s, py + 0.48 * s, p.z, 0.10 * s, 0.42 * s, 0.10 * s, 0, 0.24, 0.62, 0.28);
          drawPrim(prims.cyl, p.x - 0.22 * s, py + 0.36 * s, p.z, 0.10 * s, 0.38 * s, 0.10 * s, 0, 0.24, 0.62, 0.28);
          drawPrim(prims.sphere, p.x, py + 1.18 * s, p.z, 0.09 * s, 0.09 * s, 0.09 * s, 0, 0.96, 0.42, 0.58);
        } else {
          // Flower cluster
          const fc = p.hue < 0.33 ? [0.98, 0.82, 0.22] : p.hue < 0.66 ? [0.95, 0.38, 0.52] : [0.68, 0.52, 0.98];
          drawPrim(prims.sphere, p.x, py + 0.12, p.z, 0.20, 0.12, 0.20, 0, 0.24, 0.62, 0.22);
          drawPrim(prims.sphere, p.x + 0.08, py + 0.22, p.z, 0.10, 0.09, 0.10, 0, fc[0], fc[1], fc[2]);
          drawPrim(prims.sphere, p.x - 0.08, py + 0.20, p.z + 0.07, 0.09, 0.08, 0.09, 0, 0.98, 0.95, 0.86);
        }
      }

      // 6b0. v2.7 TRIBUS: anillo de territorio dominado + bandera de color en la fogata
      for (const v of sim.villages) {
        const c = v.color || [0.9, 0.3, 0.3];
        const terr = v.territory || 9;
        const marks = Math.max(14, Math.min(44, Math.round(terr * 1.7)));
        for (let i = 0; i < marks; i++) {
          const a2 = (i / marks) * Math.PI * 2;
          const mx = v.x + Math.cos(a2) * terr, mz = v.z + Math.sin(a2) * terr;
          if (Math.abs(mx) > 212 || Math.abs(mz) > 212) continue;
          if (sim.sampleWater(mx, mz) > 0.25) continue;
          const my = sim.sampleHeight(mx, mz);
          drawPrim(prims.sphere, mx, my + 0.10, mz, 0.30, 0.20, 0.30, 0, c[0], c[1], c[2], 1, c[0] * 0.22, c[1] * 0.22, c[2] * 0.22);
          if (i % 4 === 0) { // banderitas de frontera del territorio
            drawPrim(prims.cyl, mx, my, mz, 0.045, 1.05, 0.045, 0, 0.44, 0.32, 0.20);
            const wv = Math.sin(st.simTime * 5 + i) * 0.08;
            drawPrim(prims.box, mx + 0.24, my + 0.82 + wv, mz, 0.48, 0.30, 0.04, wv, c[0], c[1], c[2], 1, c[0] * 0.28, c[1] * 0.28, c[2] * 0.28);
          }
        }
        // v2.8 BANDERITA CAPITAL: mas alta y grande; si esta danada se
        // inclina, se achica y humea; al caer, el pueblo se acaba.
        const fx2 = v.flagX ?? (v.x + 0.9), fz2 = v.flagZ ?? v.z;
        const fy = sim.sampleHeight(fx2, fz2);
        const fHp = Math.max(0, Math.min(1, (v.flagHp ?? 100) / 100));
        const tilt = (1 - fHp) * 0.55;
        drawPrim(prims.sphere, fx2, fy + 0.10, fz2, 0.42, 0.22, 0.42, 0, 0.46, 0.44, 0.42); // base de piedras
        drawPrim(prims.cyl, fx2 + tilt * 0.8, fy, fz2, 0.06, 2.5 * (0.55 + fHp * 0.45), 0.06, tilt, 0.42, 0.30, 0.18);
        const wave = Math.sin(st.simTime * 5 + v.id) * 0.10;
        drawPrim(prims.box, fx2 + 0.48 + tilt * 1.4, fy + (1.95 + wave * 0.3) * (0.55 + fHp * 0.45), fz2,
          0.95 * (0.5 + fHp * 0.5), 0.55 * (0.5 + fHp * 0.5), 0.05, wave + tilt,
          c[0] * (0.45 + fHp * 0.55), c[1] * (0.45 + fHp * 0.55), c[2] * (0.45 + fHp * 0.55),
          1, c[0] * 0.30, c[1] * 0.30, c[2] * 0.30);
      }

      // 6b0b. v2.8 METEORITOS visibles cayendo desde el cielo (roca
      // incandescente con nucleo brillante, tamaño segun tipo) + sombra
      // que marca donde va a caer.
      for (const m of (sim.meteors || [])) {
        const ms = m.size || 1.0, mr = 0.34 + ms * 0.92;
        const vl = Math.max(0.001, Math.hypot(m.vx || 0, m.vy || 0, m.vz || 0));
        const ux = (m.vx || 0) / vl, uy = (m.vy || 0) / vl, uz = (m.vz || 0) / vl;
        for (let ti = 7; ti >= 1; ti--) {
          const back = ti * mr * 1.05, tr = mr * (1.02 - ti * 0.085), heat = 1 - ti / 8;
          drawPrim(prims.sphere, m.x - ux * back, m.y - uy * back, m.z - uz * back, tr, tr * 0.9, tr, 0,
            0.22 + heat * 0.78, 0.16 + heat * 0.34, 0.14 + heat * 0.02, 1, heat * 0.95, heat * 0.34, heat * 0.04);
        }
        drawPrim(prims.sphere, m.x, m.y, m.z, mr, mr * 0.94, mr, (m.age || 0) * 3.1, 1.0, 0.50, 0.10, 1, 1.25, 0.52, 0.07);
        drawPrim(prims.sphere, m.x + ux * mr * 0.38, m.y + mr * 0.30, m.z + uz * mr * 0.38,
          mr * 0.62, mr * 0.56, mr * 0.62, 0, 1.0, 0.88, 0.45, 1, 1.45, 1.15, 0.45);
        for (let si = 0; si < 5; si++) {
          const sa = (m.age || 0) * 2.4 + si * 1.256;
          drawPrim(prims.sphere, m.x + Math.cos(sa) * mr * 0.82, m.y + Math.sin(sa * 1.7) * mr * 0.45, m.z + Math.sin(sa) * mr * 0.82,
            mr * 0.30, mr * 0.24, mr * 0.30, 0, 0.34, 0.18, 0.10, 1, 0.55, 0.16, 0.02);
        }
        const gy2 = sim.sampleHeight(m.tx ?? m.x, m.tz ?? m.z);
        const prox = Math.max(0.10, 1 - Math.max(0, m.y - gy2) / 135);
        drawPrim(prims.sphere, m.tx ?? m.x, gy2 + 0.07, m.tz ?? m.z,
          (0.5 + ms * 1.7) * prox + 0.22, 0.06, (0.5 + ms * 1.7) * prox + 0.22, 0, 0.08, 0.06, 0.06, 0.75 * prox + 0.20);
      }
      if (st.meteorFlash) {
        const fl = st.meteorFlash, ft = Math.min(1, fl.t / 0.55);
        const fr = (1.6 + fl.size * 2.6) * (0.55 + ft * 1.5);
        drawPrim(prims.sphere, fl.x, fl.y + fr * 0.35, fl.z, fr, fr * 0.72, fr, 0,
          1.0, 0.86, 0.48, 1, 1.6 * (1 - ft), 1.15 * (1 - ft), 0.4 * (1 - ft));
        for (let ri = 0; ri < 28; ri++) {
          const ra = ri / 28 * Math.PI * 2, rr = fr * 1.65;
          drawPrim(prims.sphere, fl.x + Math.cos(ra) * rr, fl.y + 0.25, fl.z + Math.sin(ra) * rr,
            0.42 + fl.size * 0.22, 0.30, 0.42 + fl.size * 0.22, 0, 0.92, 0.78, 0.58, 1, 0.55 * (1 - ft), 0.30 * (1 - ft), 0.08);
        }
      }
      // ===== v2.9 MODELOS 3D PROCEDURALES DE CREACIONES (120) =====
      // Low-poly real con primitivas 3D (caja/techo/cono/cilindro/esfera),
      // proporcionales y distinguibles por arquetipo + variante + etapa.
      function drawCreation(s, sy) {
        const prog = Math.max(0.08, Math.min(1, s.progress ?? 1));
        const stage = s.stage || 0;
        const seed = s.seed || 0.5;
        const yaw = s.yaw || 0, cy = Math.cos(yaw), syaw = Math.sin(yaw);
        const L = (lx, lz) => [s.x + lx * cy - lz * syaw, s.z + lx * syaw + lz * cy];
        const mats = [
          [[0.58,0.42,0.26],[0.78,0.62,0.36],[0.45,0.34,0.22]],
          [[0.72,0.55,0.38],[0.82,0.64,0.34],[0.52,0.40,0.28]],
          [[0.70,0.64,0.55],[0.62,0.36,0.24],[0.48,0.42,0.36]],
          [[0.78,0.72,0.64],[0.68,0.26,0.22],[0.55,0.50,0.46]]
        ][stage];
        const wall = mats[0], roof = mats[1], stone = mats[2];
        const win = nightF > 0.2 ? 0.95 * nightF : 0.10;
        const B = (lx, y, lz, sx, yy, sz, c, e) => { const [x,z]=L(lx,lz); drawPrim(prims.box,x,sy+y*prog,z,sx,yy*prog,sz,yaw,c[0],c[1],c[2],1,e?e[0]:0,e?e[1]:0,e?e[2]:0); };
        const R = (lx, y, lz, sx, yy, sz, c) => { const [x,z]=L(lx,lz); drawPrim(prims.roof,x,sy+y*prog,z,sx,yy*prog,sz,yaw,c[0],c[1],c[2]); };
        const C = (lx, y, lz, r, yy, c, e) => { const [x,z]=L(lx,lz); drawPrim(prims.cyl,x,sy+y*prog,z,r,yy*prog,r,0,c[0],c[1],c[2],1,e?e[0]:0,e?e[1]:0,e?e[2]:0); };
        const S = (lx, y, lz, sx, yy, sz, c, e) => { const [x,z]=L(lx,lz); drawPrim(prims.sphere,x,sy+y*prog,z,sx,yy*prog,sz,yaw,c[0],c[1],c[2],1,e?e[0]:0,e?e[1]:0,e?e[2]:0); };
        const K = (lx, y, lz, r, yy, c) => { const [x,z]=L(lx,lz); drawPrim(prims.cone,x,sy+y*prog,z,r,yy*prog,r,yaw,c[0],c[1],c[2]); };
        const winBox = (lx,y,lz) => B(lx,y,lz,0.20,0.24,0.07,[0.35+win*0.65,0.55+win*0.35,0.75-win*0.45],[win*0.95,win*0.68,win*0.18]);
        const door = (lx,lz) => B(lx,0.02,lz,0.30,0.52,0.08,[0.30,0.19,0.11]);
        const flame = (lx,y,lz,sc) => { const fl=0.85+0.15*Math.sin(st.simTime*16+s.id); S(lx,y,lz,0.24*sc*fl,0.34*sc*fl,0.24*sc*fl,[1,0.55,0.12],[0.95*fl,0.42*fl,0.05]); };
        // Andamio mientras se construye.
        if (prog < 1) {
          for (const [lx,lz] of [[-0.8,-0.7],[0.8,-0.7],[-0.8,0.7],[0.8,0.7]]) C(lx,0,lz,0.05,1.5,[0.50,0.36,0.20]);
          B(0,1.45,0,1.8,0.08,1.55,[0.62,0.46,0.28]);
        }
        switch (s.arch) {
          case "shelter": case "tent":
            if (s.arch === "tent") { K(0,0,0,0.85,1.05,[0.72,0.58,0.42]); door(0,0.72); }
            else { for (const lx of [-0.65,0.65]) C(lx,0,0.45,0.06,0.85,wall); R(0,0.72,0,1.55,0.75,1.25,roof); B(0,0,-0.48,1.35,0.72,0.10,wall); }
            break;
          case "house": case "library": case "bath": case "theatre": {
            const w = s.arch === "theatre" ? 2.0 : 1.45 + stage * 0.18, hh = 0.95 + stage * 0.28;
            B(0,0,0,w,hh,w*0.82,wall); R(0,hh-0.05,0,w*1.08,0.78,w*0.9,roof);
            door(0,w*0.43); winBox(-w*0.30,hh*0.48,w*0.43); winBox(w*0.30,hh*0.48,w*0.43);
            if (stage >= 2) { winBox(0,hh*0.78,w*0.43); C(w*0.34,hh+0.25,-0.2,0.11,0.55,stone); }
            if (s.arch === "library") for (let i=-1;i<=1;i++) C(i*0.48,0,w*0.52,0.09,hh,[0.88,0.84,0.76]);
            if (s.arch === "bath") { S(0,0.18,w*0.62,0.75,0.16,0.42,[0.35,0.72,0.85]); }
            if (s.arch === "theatre") { B(0,0.12,w*0.58,1.7,0.18,0.55,[0.62,0.48,0.34]); K(-0.8,0,w*0.55,0.34,1.15,roof); K(0.8,0,w*0.55,0.34,1.15,roof); }
            break;
          }
          case "castle": case "temple": {
            B(0,0,0,2.15,1.55,1.75,wall);
            for (const [lx,lz] of [[-1,-0.8],[1,-0.8],[-1,0.8],[1,0.8]]) { C(lx,0,lz,0.34,2.15,stone); K(lx,2.1,lz,0.44,0.75,roof); }
            if (s.arch === "temple") { R(0,1.5,0,2.35,0.85,1.95,roof); for (let i=-2;i<=2;i++) C(i*0.42,0,1.02,0.09,1.45,[0.90,0.86,0.78]); S(0,2.15,0,0.24,0.24,0.24,[0.98,0.82,0.30],[win*0.5,win*0.35,0]); }
            else { B(0,1.55,0,1.25,0.95,1.05,wall); R(0,2.45,0,1.4,0.8,1.2,roof); }
            door(0,0.92); winBox(-0.55,0.95,0.92); winBox(0.55,0.95,0.92);
            break;
          }
          case "workshop": case "forge": {
            B(0,0,0,1.65,0.95,1.30,wall); R(0,0.9,0,1.8,0.72,1.45,roof); door(-0.35,0.68); winBox(0.42,0.5,0.68);
            C(0.58,1.15,-0.3,0.13,0.85,stone);
            if (s.arch === "forge") { flame(0.72,0.28,0.55,1.15); B(-0.72,0.05,0.62,0.55,0.28,0.35,stone); }
            else { B(0.72,0.08,0.62,0.75,0.14,0.42,[0.55,0.40,0.24]); S(0.55,0.30,0.62,0.16,0.14,0.16,[0.85,0.55,0.30]); S(0.9,0.30,0.62,0.14,0.14,0.14,[0.45,0.65,0.80]); }
            break;
          }
          case "fire": case "light":
            for (let i=0;i<7;i++){const a=i/7*6.283; S(Math.cos(a)*0.48,0.05,Math.sin(a)*0.48,0.17,0.13,0.17,stone);}
            if (s.arch === "light") { C(0,0,0,0.07,1.15,wall); flame(0,1.12,0,0.9); }
            else { flame(0,0.22,0,1.25); B(0,0.55,0,0.95,0.07,0.12,wall); }
            break;
          case "rack": case "tool": case "trap":
            for (const lx of [-0.7,0.7]) C(lx,0,0,0.06,1.0,wall);
            B(0,0.92,0,1.55,0.09,0.12,wall);
            for (let i=-1;i<=1;i++) {
              if (s.arch === "rack") S(i*0.45,0.62,0.05,0.24,0.34,0.12,[0.72,0.38,0.28]);
              else if (s.arch === "tool") { B(i*0.42,0.12,0.08,0.07,0.82,0.07,[0.55,0.40,0.24]); K(i*0.42,0.92,0.08,0.11,0.28,stone); }
              else { B(i*0.45,0.03,0.25,0.55,0.08,0.45,[0.62,0.48,0.30]); }
            }
            break;
          case "basket": case "storage": case "silo":
            if (s.arch === "silo") { C(0,0,0,0.62,1.65,wall); K(0,1.6,0,0.72,0.65,roof); }
            else { B(0,0,0,1.25,0.78,0.95,wall); R(0,0.75,0,1.38,0.48,1.05,roof); door(0,0.52); }
            S(-0.42,0.16,0.62,0.24,0.20,0.24,[0.78,0.58,0.34]); S(0.42,0.16,0.62,0.22,0.20,0.22,[0.62,0.72,0.34]);
            break;
          case "farm": case "garden": case "greenhouse": {
            B(0,0.01,0,1.9,0.10,1.45,[0.42,0.30,0.19]);
            for (let r=-1;r<=1;r++) {
              B(0,0.10,r*0.42,1.75,0.10,0.20,[0.50,0.36,0.22]);
              for (let i=-2;i<=2;i++) {
                const sway = Math.sin(st.simTime*2+s.id+i)*0.03;
                S(i*0.36+sway,0.30,r*0.42,0.17,0.24,0.17, s.arch==="garden" ? [0.35,0.72,0.34] : [0.55,0.72,0.28]);
                if (s.arch === "garden" && (i+r)%2===0) S(i*0.36,0.48,r*0.42,0.09,0.09,0.09,[0.95,0.45,0.62]);
              }
            }
            if (s.arch === "greenhouse") { for (const lx of [-0.9,0.9]) C(lx,0,0,0.05,1.15,[0.75,0.85,0.82]); R(0,1.05,0,2.0,0.55,1.55,[0.62,0.82,0.78]); }
            break;
          }
          case "canal": case "path": case "bridge": {
            const isWater = s.arch === "canal";
            B(0,0.03,0,2.5,0.10,0.78, isWater ? [0.28,0.62,0.78] : stage>=2 ? stone : [0.66,0.55,0.40]);
            if (s.arch === "bridge") {
              for (let i=-2;i<=2;i++) B(i*0.48,0.16,0,0.42,0.10,0.95,wall);
              for (const lz of [-0.48,0.48]) { B(0,0.62,lz,2.45,0.08,0.08,wall); for (const lx of [-1.1,0,1.1]) C(lx,0,lz,0.05,0.68,wall); }
              if (stage>=3) { K(-1.25,0,0,0.32,1.0,roof); K(1.25,0,0,0.32,1.0,roof); }
            } else if (isWater) {
              for (const lz of [-0.48,0.48]) B(0,0.10,lz,2.5,0.16,0.16,stone);
            } else {
              for (let i=-2;i<=2;i++) S(i*0.48,0.06,(i%2?0.18:-0.18),0.20,0.08,0.16,stone);
            }
            break;
          }
          case "fence": case "wall": case "gate": {
            const hh = s.arch === "wall" ? 1.05 + stage*0.25 : 0.62;
            if (s.arch === "gate") {
              for (const lx of [-0.85,0.85]) { B(lx,0,0,0.48,1.65,0.55,wall); K(lx,1.6,0,0.42,0.62,roof); }
              B(0,1.42,0,1.85,0.28,0.45,wall); B(0,0.02,0,0.95,1.05,0.10,[0.34,0.23,0.14]);
            } else {
              B(0,0,0,2.35,hh,0.28, s.arch==="wall" ? stone : wall);
              for (let i=-2;i<=2;i++) B(i*0.48,hh,0,0.30,0.28,0.34, s.arch==="wall" ? stone : wall);
            }
            break;
          }
          case "tower": case "lighthouse": case "clock": {
            const hh = s.arch === "lighthouse" ? 2.5 : 1.95;
            C(0,0,0,0.52,hh, s.arch==="lighthouse" ? [0.90,0.86,0.80] : stone);
            if (s.arch === "lighthouse") { C(0,hh*0.42,0,0.54,0.42,[0.82,0.28,0.24]); flame(0,hh+0.18,0,1.15); K(0,hh+0.42,0,0.42,0.5,roof); }
            else if (s.arch === "clock") { B(0,hh,0,0.85,0.85,0.85,wall); S(0,hh+0.42,0.46,0.30,0.30,0.07,[0.95,0.92,0.82],[win*0.4,win*0.32,0.1]); K(0,hh+0.82,0,0.58,0.65,roof); }
            else { C(0,hh,0,0.68,0.28,wall); K(0,hh+0.25,0,0.78,0.72,roof); winBox(0,hh*0.62,0.52); }
            break;
          }
          case "well": case "fountain": {
            C(0,0,0,0.62,0.52,stone); S(0,0.48,0,0.48,0.10,0.48,[0.32,0.68,0.85]);
            if (s.arch === "well") { for (const lx of [-0.58,0.58]) C(lx,0,0,0.06,1.15,wall); R(0,1.08,0,1.45,0.5,0.9,roof); }
            else { C(0,0.45,0,0.14,0.85,stone); S(0,1.32,0,0.28,0.22,0.28,[0.55,0.82,0.95]); }
            break;
          }
          case "market": case "plaza": {
            B(0,0.02,0,2.1,0.10,1.65,stone);
            for (const lx of [-0.62,0.62]) {
              B(lx,0.12,0.25,0.85,0.42,0.55,wall); K(lx,0.85,0.25,0.62,0.55, lx<0 ? [0.82,0.42,0.30] : [0.30,0.62,0.78]);
              S(lx-0.2,0.62,0.48,0.16,0.14,0.16,[0.92,0.62,0.25]); S(lx+0.2,0.62,0.48,0.15,0.14,0.15,[0.55,0.78,0.34]);
            }
            if (s.arch === "plaza") { C(0,0,-0.55,0.09,1.35,wall); flame(0,1.38,-0.55,0.8); }
            break;
          }
          case "mill": {
            B(0,0,0,1.35,1.15,1.15,wall); R(0,1.1,0,1.5,0.68,1.3,roof); door(0,0.62);
            const a0 = st.simTime * 0.9 + s.id;
            for (let i=0;i<4;i++){const a=a0+i*Math.PI/2; B(Math.cos(a)*0.62,1.45+Math.sin(a)*0.62,0.68,0.72,0.16,0.07,[0.86,0.78,0.62]);}
            S(0,1.45,0.72,0.16,0.16,0.12,stone);
            break;
          }
          case "boat": case "dock": {
            if (s.arch === "dock") { B(0,0.28,0,2.3,0.16,0.85,wall); for (const lx of [-1,-0.35,0.35,1]) C(lx,-0.25,0.32,0.07,0.65,wall); }
            S(0,0.22,0.15,0.95,0.24,0.34,[0.52,0.34,0.20]); S(0,0.36,0.15,0.72,0.16,0.24,[0.34,0.22,0.14]);
            C(0,0.3,0.15,0.05,1.25,wall); B(0.28,0.75,0.15,0.55,0.72,0.06,[0.92,0.88,0.78]);
            break;
          }
          case "mine": {
            S(-0.55,0.35,0,0.85,0.72,0.72,stone); S(0.55,0.30,0,0.72,0.62,0.65,stone); S(0,0.32,0.42,0.42,0.48,0.30,[0.08,0.07,0.07]);
            B(0,0.04,0.95,0.55,0.10,0.85,wall); S(-0.75,0.14,0.75,0.22,0.18,0.22,[0.55,0.52,0.50]);
            break;
          }
          case "cart": {
            B(0,0.42,0,1.25,0.42,0.78,wall);
            for (const lx of [-0.48,0.48]) S(lx,0.28,0.48,0.30,0.30,0.10,[0.36,0.26,0.18]);
            B(0.95,0.42,0,0.75,0.09,0.12,wall); S(-0.25,0.72,0,0.30,0.22,0.30,[0.82,0.66,0.34]);
            break;
          }
          case "altar": case "art": case "music": case "bed": {
            if (s.arch === "bed") { B(0,0.08,0,1.25,0.28,0.72,[0.55,0.68,0.34]); B(-0.42,0.34,0,0.38,0.16,0.55,[0.90,0.86,0.76]); }
            else if (s.arch === "art") { B(0,0,0,1.15,1.25,0.28,stone); S(-0.25,0.72,0.18,0.28,0.20,0.06,[0.78,0.42,0.28]); S(0.28,0.48,0.18,0.22,0.16,0.06,[0.35,0.55,0.72]); }
            else if (s.arch === "music") { C(-0.35,0,0,0.42,0.62,[0.62,0.42,0.26]); S(-0.35,0.62,0,0.40,0.10,0.40,[0.90,0.82,0.68]); B(0.48,0.35,0,0.10,0.85,0.10,[0.78,0.68,0.50]); }
            else { for (let i=-1;i<=1;i++) B(i*0.48,0,0,0.34,0.72+((i+1)%2)*0.25,0.34,stone); flame(0,0.92,0,0.75); }
            break;
          }
          default:
            B(0,0,0,1.25,0.85,1.0,wall); R(0,0.82,0,1.4,0.62,1.12,roof); door(0,0.54); winBox(0.36,0.45,0.54);
        }
        // Farolito nocturno en creaciones habitadas/de trabajo: luz al suelo
        // la aporta el shader de terreno (uLights), esto marca la fuente.
        if (nightF > 0.25 && prog >= 1 && ["house","workshop","forge","market","tower","lighthouse","castle","temple","library","clock"].includes(s.arch)) {
          S(0.78,0.92,0.62,0.13,0.16,0.13,[1,0.72,0.32],[0.95*nightF,0.62*nightF,0.16*nightF]);
        }
      }

      // 6b. Structures (Houses with era upgrades & night glow, Hillside Caves, Campfires)
      for (const s of sim.structures) {
        if (Math.hypot(s.x - camera.tx, s.z - camera.tz) > viewR) continue;
        const sy = sim.sampleHeight(s.x, s.z);
        if (s.type === "creation") {
          drawCreation(s, sy);
        } else if (s.type === "house") {
          // v2.9 casita cambia de verdad por etapa social:
          // 0 choza de ramas/paja, 1 adobe+teja vegetal, 2 piedra/madera
          // de dos pisos, 3 casa de ciudad con balcon, farol y estandarte.
          const era = s.era || 0;
          const winGlow = nightF > 0.18 ? 0.98 * nightF : 0.08;
          const cosY = Math.cos(s.yaw), sinY = Math.sin(s.yaw);
          const L = (lx, lz) => [s.x + lx * cosY - lz * sinY, s.z + lx * sinY + lz * cosY];
          const win = (lx, y, lz) => { const [x,z]=L(lx,lz); drawPrim(prims.box,x,sy+y,z,0.24,0.28,0.08,s.yaw,0.35+winGlow*0.65,0.55+winGlow*0.35,0.75-winGlow*0.45,1,winGlow*1.05,winGlow*0.72,winGlow*0.20); };
          const door = (lx,lz,h) => { const [x,z]=L(lx,lz); drawPrim(prims.box,x,sy+0.02,z,0.30,h||0.52,0.09,s.yaw,0.30,0.19,0.11); };
          if (era === 0) {
            drawPrim(prims.cyl, s.x, sy, s.z, 0.72, 0.62, 0.66, s.yaw, 0.62, 0.48, 0.32);
            drawPrim(prims.cone, s.x, sy + 0.52, s.z, 0.95, 0.92, 0.88, s.yaw, 0.80, 0.64, 0.34);
            for (let i=0;i<5;i++){const a=i/5*6.283+s.yaw; drawPrim(prims.cyl,s.x+Math.cos(a)*0.68,sy,s.z+Math.sin(a)*0.62,0.05,0.78,0.05,0,0.48,0.34,0.20);}
            door(0,0.68,0.48); win(0.48,0.34,0.52);
          } else if (era === 1) {
            drawPrim(prims.box, s.x, sy, s.z, 1.18, 0.82, 1.02, s.yaw, 0.74, 0.57, 0.40);
            drawPrim(prims.roof, s.x, sy + 0.78, s.z, 1.30, 0.82, 1.12, s.yaw, 0.82, 0.62, 0.32);
            door(0,0.54); win(-0.38,0.42,0.54); win(0.38,0.42,0.54);
            const [px,pz]=L(0.72,0.55); drawPrim(prims.sphere,px,sy+0.16,pz,0.24,0.20,0.24,0,0.38,0.66,0.30);
            const [cx2,cz2]=L(-0.42,-0.25); drawPrim(prims.cyl,cx2,sy+1.08,cz2,0.10,0.42,0.10,0,0.55,0.44,0.36);
          } else if (era === 2) {
            drawPrim(prims.box, s.x, sy, s.z, 1.28, 1.28, 1.08, s.yaw, 0.72, 0.66, 0.57);
            drawPrim(prims.box, s.x, sy + 0.62, s.z, 1.34, 0.12, 1.14, s.yaw, 0.50, 0.36, 0.24);
            drawPrim(prims.roof, s.x, sy + 1.24, s.z, 1.42, 0.92, 1.20, s.yaw, 0.66, 0.38, 0.26);
            door(0,0.57,0.62); win(-0.40,0.48,0.57); win(0.40,0.48,0.57); win(-0.36,1.02,0.57); win(0.36,1.02,0.57);
            const [cx2,cz2]=L(0.42,-0.28); drawPrim(prims.cyl,cx2,sy+1.55,cz2,0.12,0.58,0.12,0,0.50,0.44,0.40);
          } else {
            drawPrim(prims.box, s.x, sy, s.z, 1.42, 1.72, 1.18, s.yaw, 0.80, 0.74, 0.66);
            drawPrim(prims.box, s.x, sy + 0.84, s.z, 1.50, 0.14, 1.26, s.yaw, 0.62, 0.54, 0.46);
            drawPrim(prims.roof, s.x, sy + 1.68, s.z, 1.56, 0.98, 1.32, s.yaw, 0.70, 0.26, 0.22);
            door(0,0.62,0.70); win(-0.45,0.55,0.62); win(0.45,0.55,0.62); win(-0.45,1.28,0.62); win(0.45,1.28,0.62); win(0,1.32,0.62);
            const [bx,bz]=L(0,0.78); drawPrim(prims.box,bx,sy+0.98,bz,1.05,0.10,0.34,s.yaw,0.55,0.44,0.34);
            const v = sim.villages.find(vv => vv.id === s.villageId);
            const c = v ? v.color : [0.8,0.3,0.25];
            const [fx,fz]=L(0.62,0.66); drawPrim(prims.box,fx,sy+1.05,fz,0.34,0.62,0.05,s.yaw,c[0],c[1],c[2],1,c[0]*0.25,c[1]*0.25,c[2]*0.25);
            const [cx2,cz2]=L(-0.48,-0.30); drawPrim(prims.cyl,cx2,sy+1.95,cz2,0.13,0.62,0.13,0,0.52,0.46,0.42);
          }
          // Farol junto a la puerta: marca la luz calida que cae al suelo.
          if (nightF > 0.18) {
            const [lx2,lz2]=L(0.42,0.72);
            drawPrim(prims.sphere,lx2,sy+0.72,lz2,0.13,0.17,0.13,0,1,0.72,0.32,1,1.05*nightF,0.66*nightF,0.18*nightF);
          }
        } else if (s.type === "cave") {
          // Organic clustered boulder hillside cavern with dark recessed interior
          drawPrim(prims.sphere, s.x, sy + 0.45, s.z - 0.12, 1.32, 0.95, 1.15, s.yaw, 0.46, 0.44, 0.42);
          drawPrim(prims.sphere, s.x - 0.72, sy + 0.32, s.z + 0.18, 0.68, 0.62, 0.66, 0, 0.40, 0.38, 0.37);
          drawPrim(prims.sphere, s.x + 0.72, sy + 0.32, s.z + 0.18, 0.68, 0.62, 0.66, 0, 0.50, 0.47, 0.44);
          // Mossy cap on cave roof
          drawPrim(prims.sphere, s.x, sy + 1.05, s.z - 0.15, 0.85, 0.28, 0.72, s.yaw, 0.28, 0.58, 0.22);
          // Dark arched cave mouth
          drawPrim(prims.sphere, s.x, sy + 0.34, s.z + 0.68, 0.48, 0.54, 0.42, s.yaw, 0.05, 0.05, 0.07);
        } else if (s.type === "campfire") {
          for (let k = 0; k < 6; k++) {
            const a = k * 1.047;
            drawPrim(prims.sphere, s.x + Math.cos(a) * 0.36, sy + 0.08, s.z + Math.sin(a) * 0.36, 0.14, 0.10, 0.14, 0, 0.46, 0.44, 0.42);
          }
          const fl = 0.85 + 0.15 * Math.sin(st.simTime * 18 + s.id);
          drawPrim(prims.sphere, s.x, sy + 0.18, s.z, 0.22 * fl, 0.26 * fl, 0.22 * fl, 0, 1.0, 0.55, 0.12, 1, 0.95 * fl, 0.42 * fl, 0.05);
        }
      }

      // 6c. Anthills (smooth sandy mound + dark entrance crater)
      for (const ah of sim.anthills) {
        const ay = sim.sampleHeight(ah.x, ah.z);
        drawPrim(prims.cone, ah.x, ay - 0.05, ah.z, 0.78, 0.72, 0.78, 0, 0.72, 0.52, 0.31);
        drawPrim(prims.sphere, ah.x, ay + 0.64, ah.z, 0.20, 0.08, 0.20, 0, 0.14, 0.09, 0.06);
      }

      // 6d. Canoes (smooth curved wooden hull riding on water surface)
      for (const cn of sim.canoes) {
        if (Math.hypot(cn.x - camera.tx, cn.z - camera.tz) > viewR) continue;
        const cy = sim.sampleHeight(cn.x, cn.z) + sim.sampleWater(cn.x, cn.z);
        const bob = Math.sin(st.simTime * 3.2 + cn.id) * 0.03;
        drawPrim(prims.sphere, cn.x, cy + 0.06 + bob, cn.z, 0.62, 0.17, 0.26, -cn.yaw, 0.52, 0.31, 0.16);
        drawPrim(prims.sphere, cn.x, cy + 0.12 + bob, cn.z, 0.45, 0.08, 0.16, -cn.yaw, 0.30, 0.18, 0.10);
      }

      // 6e. All 10 Proportional Animated Creatures
      for (const cr of sim.creatures) {
        if (cr.sheltered) continue;
        if (Math.hypot(cr.x - camera.tx, cr.z - camera.tz) > viewR) continue;
        const spec = SPECIES_INFO[cr.kind];
        if (global.SandboxModelsV11) {
          const v = sim.villages.find(vv => vv.id === cr.villageId);
          cr.villageColor = v ? v.color : null;
          global.SandboxModelsV11.drawCreatureV11({ drawPrim, prims, nightF, simTime: st.simTime }, cr, spec);
          if (cr.kind === "human") {
            const fx = cr.x + Math.cos(cr.yaw) * 0.34, fz = cr.z + Math.sin(cr.yaw) * 0.34;
            const bob2 = Math.abs(Math.sin(cr.anim)) * 0.05;
            if (cr.carryType === "wood") drawPrim(prims.cyl, fx, cr.y + 0.42 + bob2, fz, 0.13, 0.42, 0.13, 0, 0.52, 0.36, 0.20);
            else if (cr.carryType === "food") drawPrim(prims.sphere, fx, cr.y + 0.40 + bob2, fz, 0.24, 0.20, 0.24, 0, 0.78, 0.58, 0.32);
            else if (cr.carryType === "water") drawPrim(prims.cyl, fx, cr.y + 0.34 + bob2, fz, 0.17, 0.30, 0.17, 0, 0.42, 0.62, 0.78);
            else if (cr.carryType === "stone") drawPrim(prims.sphere, fx, cr.y + 0.40 + bob2, fz, 0.24, 0.20, 0.22, 0, 0.56, 0.54, 0.50);
            else if (cr.carryType) drawPrim(prims.box, fx, cr.y + 0.36 + bob2, fz, 0.30, 0.24, 0.24, -cr.yaw, 0.82, 0.64, 0.36);
            else if (cr.role === "pescador") drawPrim(prims.cyl, fx, cr.y + 0.30, fz, 0.035, 0.95, 0.035, -cr.yaw, 0.55, 0.42, 0.26);
            else if (cr.role === "constructor" || cr.role === "herrero" || cr.role === "artesano") drawPrim(prims.box, fx, cr.y + 0.42 + bob2, fz, 0.30, 0.12, 0.12, -cr.yaw, 0.48, 0.46, 0.44);
            else if (cr.role === "agricultor" || cr.role === "recolector") drawPrim(prims.sphere, fx, cr.y + 0.34 + bob2, fz, 0.22, 0.18, 0.22, 0, 0.72, 0.56, 0.34);
            if (nightF > 0.25 && (cr.role === "guardia" || cr.role === "cuidador")) {
              drawPrim(prims.sphere, fx, cr.y + 0.62, fz, 0.13, 0.16, 0.13, 0, 1, 0.72, 0.32, 1, 0.95 * nightF, 0.60 * nightF, 0.16 * nightF);
            }
          }
          continue;
        }
        const s = spec.scale;
        const bob = Math.abs(Math.sin(cr.anim)) * 0.06 * s;
        const y = cr.y + bob;
        const yaw = -cr.yaw;
        const bl = cr.blessTimer > 0 ? 0.38 : 0;

        if (cr.kind === "human") {
          const v = sim.villages.find(vv => vv.id === cr.villageId);
          const tc = v ? v.color : [0.28, 0.56, 0.88];
          const stride = Math.sin(cr.anim) * 0.14 * s;
          // Legs
          drawPrim(prims.cyl, cr.x + Math.sin(yaw) * stride, y, cr.z + Math.cos(yaw) * stride, 0.10 * s, 0.38 * s, 0.10 * s, yaw, 0.26, 0.22, 0.20, 1, bl, bl * 0.8, 0);
          // Torso tunic
          drawPrim(prims.cyl, cr.x, y + 0.32 * s, cr.z, 0.22 * s, 0.42 * s, 0.18 * s, yaw, tc[0], tc[1], tc[2], 1, bl, bl * 0.8, 0);
          // Head
          drawPrim(prims.sphere, cr.x, y + 0.88 * s, cr.z, 0.22 * s, 0.22 * s, 0.22 * s, yaw, 0.94, 0.76, 0.62, 1, bl, bl * 0.8, 0);
          // Hair cap
          drawPrim(prims.sphere, cr.x, y + 0.96 * s, cr.z, 0.21 * s, 0.13 * s, 0.21 * s, yaw, 0.28, 0.18, 0.11);
        } else if (cr.kind === "horse" || cr.kind === "cow") {
          const isCow = cr.kind === "cow";
          const bc = isCow ? [0.94, 0.93, 0.90] : [0.56, 0.34, 0.18];
          const hx = cr.x + Math.cos(cr.yaw) * 0.46 * s, hz = cr.z + Math.sin(cr.yaw) * 0.46 * s;
          drawPrim(prims.sphere, cr.x, y + 0.46 * s, cr.z, 0.56 * s, 0.30 * s, 0.28 * s, yaw, bc[0], bc[1], bc[2], 1, bl, bl * 0.8, 0);
          if (isCow) drawPrim(prims.sphere, cr.x + 0.08 * s, y + 0.50 * s, cr.z + 0.05 * s, 0.24 * s, 0.24 * s, 0.29 * s, yaw, 0.16, 0.15, 0.16);
          drawPrim(prims.sphere, hx, y + (isCow ? 0.55 : 0.72) * s, hz, 0.24 * s, 0.22 * s, 0.20 * s, yaw, isCow ? 0.92 : 0.48, isCow ? 0.88 : 0.28, isCow ? 0.86 : 0.14);
          // 4 animated legs
          const sw = Math.sin(cr.anim) * 0.08 * s;
          drawPrim(prims.cyl, cr.x + Math.cos(cr.yaw) * 0.25 * s, y, cr.z + Math.sin(cr.yaw) * 0.25 * s + sw, 0.08 * s, 0.36 * s, 0.08 * s, 0, 0.24, 0.18, 0.14);
          drawPrim(prims.cyl, cr.x - Math.cos(cr.yaw) * 0.25 * s, y, cr.z - Math.sin(cr.yaw) * 0.25 * s - sw, 0.08 * s, 0.36 * s, 0.08 * s, 0, 0.24, 0.18, 0.14);
        } else if (cr.kind === "sheep") {
          drawPrim(prims.sphere, cr.x, y + 0.38 * s, cr.z, 0.46 * s, 0.36 * s, 0.38 * s, yaw, 0.95, 0.94, 0.88, 1, bl, bl * 0.8, 0);
          drawPrim(prims.sphere, cr.x + Math.cos(cr.yaw) * 0.38 * s, y + 0.44 * s, cr.z + Math.sin(cr.yaw) * 0.38 * s, 0.20 * s, 0.20 * s, 0.20 * s, yaw, 0.22, 0.20, 0.19);
        } else if (cr.kind === "fox" || cr.kind === "wolf") {
          const isFox = cr.kind === "fox";
          const fc = isFox ? [0.88, 0.42, 0.14] : [0.54, 0.57, 0.62];
          drawPrim(prims.sphere, cr.x, y + 0.32 * s, cr.z, 0.50 * s, 0.24 * s, 0.24 * s, yaw, fc[0], fc[1], fc[2]);
          drawPrim(prims.sphere, cr.x + Math.cos(cr.yaw) * 0.42 * s, y + 0.42 * s, cr.z + Math.sin(cr.yaw) * 0.42 * s, 0.24 * s, 0.20 * s, 0.18 * s, yaw, fc[0], fc[1], fc[2]);
          // Bushy tail
          drawPrim(prims.sphere, cr.x - Math.cos(cr.yaw) * 0.48 * s, y + 0.34 * s, cr.z - Math.sin(cr.yaw) * 0.48 * s, 0.30 * s, 0.14 * s, 0.14 * s, yaw, isFox ? 0.96 : 0.40, isFox ? 0.92 : 0.42, isFox ? 0.86 : 0.46);
        } else if (cr.kind === "rabbit") {
          drawPrim(prims.sphere, cr.x, y + 0.32 * s, cr.z, 0.38 * s, 0.34 * s, 0.32 * s, yaw, 0.88, 0.84, 0.78);
          drawPrim(prims.cyl, cr.x + Math.cos(cr.yaw) * 0.18 * s, y + 0.52 * s, cr.z + Math.sin(cr.yaw) * 0.18 * s, 0.08 * s, 0.36 * s, 0.08 * s, yaw, 0.92, 0.82, 0.80);
        } else if (cr.kind === "bird") {
          const flap = Math.sin(cr.anim * 2.2) * 0.28 * s;
          drawPrim(prims.sphere, cr.x, y, cr.z, 0.42 * s, 0.22 * s, 0.24 * s, yaw, 0.24, 0.56, 0.88);
          const wx = -Math.sin(cr.yaw) * 0.42 * s, wz = Math.cos(cr.yaw) * 0.42 * s;
          drawPrim(prims.sphere, cr.x + wx, y + flap, cr.z + wz, 0.26 * s, 0.08 * s, 0.44 * s, yaw, 0.32, 0.68, 0.96);
          drawPrim(prims.sphere, cr.x - wx, y + flap, cr.z - wz, 0.26 * s, 0.08 * s, 0.44 * s, yaw, 0.32, 0.68, 0.96);
        } else if (cr.kind === "fish") {
          drawPrim(prims.sphere, cr.x, y, cr.z, 0.48 * s, 0.22 * s, 0.18 * s, yaw, 0.95, 0.48, 0.22);
          drawPrim(prims.cone, cr.x - Math.cos(cr.yaw) * 0.45 * s, y, cr.z - Math.sin(cr.yaw) * 0.45 * s, 0.20 * s, 0.28 * s, 0.12 * s, yaw, 0.98, 0.62, 0.26);
        } else if (cr.kind === "ant") {
          drawPrim(prims.sphere, cr.x, y + 0.16 * s, cr.z, 0.45 * s, 0.26 * s, 0.26 * s, yaw, 0.20, 0.11, 0.07);
          if (cr.carrying) drawPrim(prims.sphere, cr.x + Math.cos(cr.yaw) * 0.36 * s, y + 0.26 * s, cr.z + Math.sin(cr.yaw) * 0.36 * s, 0.22 * s, 0.20 * s, 0.20 * s, 0, 0.96, 0.82, 0.28);
        }
      }

      // ===== PASS 7: AGUA VOLUMÉTRICA 3D v1.8 (paredes laterales + superficie) =====
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      if (waterSideProg) {
        buildWaterSides();
        if (sideVertCount > 0) {
          gl.useProgram(waterSideProg);
          gl.uniformMatrix4fv(gl.getUniformLocation(waterSideProg, "uViewProj"), false, camera.viewProj);
          gl.uniform3fv(gl.getUniformLocation(waterSideProg, "uCamPos"), camera.eye);
          gl.uniform1f(gl.getUniformLocation(waterSideProg, "uSimTime"), st.simTime);
          gl.uniform1f(gl.getUniformLocation(waterSideProg, "uNight"), nightF);
          gl.bindVertexArray(sideVao);
          gl.bindBuffer(gl.ARRAY_BUFFER, sideVbo);
          gl.bufferSubData(gl.ARRAY_BUFFER, 0, sideData.subarray(0, sideVertCount * 6));
          gl.drawArrays(gl.TRIANGLES, 0, sideVertCount);
        }
      }
      gl.enable(gl.POLYGON_OFFSET_FILL);
      gl.polygonOffset(-2.0, -2.0); // agua encima del fondo, sin parpadeo
      gl.useProgram(waterProg);
      gl.uniformMatrix4fv(gl.getUniformLocation(waterProg, "uViewProj"), false, camera.viewProj);
      gl.uniform1f(gl.getUniformLocation(waterProg, "uWorld"), WORLD);
      gl.uniform1i(gl.getUniformLocation(waterProg, "uTexA"), 0);
      gl.uniform1i(gl.getUniformLocation(waterProg, "uTexB"), 1);
      gl.uniform1i(gl.getUniformLocation(waterProg, "uTexC"), 2);
      gl.uniform1i(gl.getUniformLocation(waterProg, "uTexD"), 3);
      gl.uniform3fv(gl.getUniformLocation(waterProg, "uSunDir"), sunDir);
      gl.uniform3fv(gl.getUniformLocation(waterProg, "uLightCol"), lightCol);
      gl.uniform3fv(gl.getUniformLocation(waterProg, "uCamPos"), camera.eye);
      gl.uniform1f(gl.getUniformLocation(waterProg, "uSimTime"), st.simTime);
      gl.uniform1f(gl.getUniformLocation(waterProg, "uNight"), nightF);
      if (waterMod) gl.uniform4fv(gl.getUniformLocation(waterProg, "uRipples"), waterMod.getRippleUniformArray(performance.now() * 0.001));
      gl.bindVertexArray(waterMesh.vao);
      gl.drawElements(gl.TRIANGLES, waterMesh.count, gl.UNSIGNED_INT, 0);
      gl.disable(gl.POLYGON_OFFSET_FILL);

      // ===== PASS 9: VOLUMETRIC SOFT SPLAT PARTICLES (RAIN, SNOW, VAPOR, FIRE, BLESS, WAKE) =====
      const pCount = Math.min(MAX_P, sim.particles.length);
      if (pCount > 0) {
        for (let i = 0; i < pCount; i++) {
          const pt = sim.particles[i];
          const j = i * 8;
          const fade = Math.max(0, Math.min(1, pt.life / pt.maxLife));
          partData[j] = pt.x; partData[j + 1] = pt.y; partData[j + 2] = pt.z;
          partData[j + 3] = pt.r; partData[j + 4] = pt.g; partData[j + 5] = pt.b;
          partData[j + 6] = fade * (pt.type === "vapor" ? 0.52 : pt.type === "rain" ? 0.72 : 0.88);
          partData[j + 7] = pt.size;
        }
        gl.depthMask(false);
        gl.useProgram(partProg);
        gl.uniformMatrix4fv(gl.getUniformLocation(partProg, "uViewProj"), false, camera.viewProj);
        gl.uniform1f(gl.getUniformLocation(partProg, "uPixScale"), canvas.height * 1.15);
        gl.bindVertexArray(partVao);
        gl.bindBuffer(gl.ARRAY_BUFFER, partVbo);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, partData.subarray(0, pCount * 8));
        gl.drawArrays(gl.POINTS, 0, pCount);
        gl.depthMask(true);
      }
    }

    resize();
    resetCamera();

    return {
      gl, camera, brushCursor,
      resize, resetCamera, screenToWorld, updateCameraMatrices, render, setDprCap
    };
  }

  global.SandboxRenderer = { createRenderer };
})(window);
