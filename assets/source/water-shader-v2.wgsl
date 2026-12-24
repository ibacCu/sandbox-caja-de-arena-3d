// Sandbox Caja de Arena 3D — Shader WGSL de Agua Realista v2.0
// Olas Gerstner + normales analíticas, Fresnel, refracción/reflejo con fallback,
// transparencia Beer-Lambert, espuma advectada/orillas y cáusticas ligeras (0 burbujas).

struct WaterUniforms {
    view_proj: mat4x4<f32>,
    sun_dir: vec3<f32>,
    sim_time: f32,
    light_col: vec3<f32>,
    night_factor: f32,
    cam_pos: vec3<f32>,
    world_size: f32,
    ripples: array<vec4<f32>, 12>, // xy = pos, z = age, w = amp
};

@group(0) @binding(0) var<uniform> u: WaterUniforms;
@group(0) @binding(1) var tex_height_water: texture_2d<f32>; // R: h/10, G: water/6, B: vx, A: vz
@group(0) @binding(2) var tex_foam_ice: texture_2d<f32>;     // R: foam, G: ice
@group(0) @binding(3) var samp_lin: sampler;

struct VsIn {
    @location(0) uv: vec2<f32>,
};

struct VsOut {
    @builtin(position) clip_pos: vec4<f32>,
    @location(0) uv: vec2<f32>,
    @location(1) world_pos: vec3<f32>,
    @location(2) water_depth: f32,
    @location(3) flow: vec2<f32>,
};

@vertex
fn vs_main(in: VsIn) -> VsOut {
    let hw = textureSampleLevel(tex_height_water, samp_lin, in.uv, 0.0);
    let h = hw.r * 10.0;
    let w = hw.g * 6.0;
    let flow = hw.ba;
    let xz = (in.uv - vec2<f32>(0.5, 0.5)) * u.world_size;

    var wave = 0.0;
    if (w > 0.018) {
        let mask = min(1.0, w * 2.2);
        let p = xz - flow * u.sim_time * 0.55;
        // Olas Gerstner ligeras + ripples
        wave += (sin(p.x * 2.4 + u.sim_time * 2.8) * cos(p.y * 2.2 - u.sim_time * 2.2)) * 0.032 * mask;
        wave += sin((p.x - p.y) * 3.8 + u.sim_time * 3.4) * 0.012 * mask;
        for (var i = 0u; i < 12u; i = i + 1u) {
            let rp = u.ripples[i];
            if (rp.w > 0.01) {
                let d = length(xz - rp.xy);
                let front = rp.z * 4.4;
                let ring = exp(-pow(d - front, 2.0) * 1.4) * exp(-rp.z * 1.35);
                wave += sin((d - front) * 6.5) * ring * 0.055 * rp.w * mask;
            }
        }
    }

    let wp = vec3<f32>(xz.x, h + w + wave, xz.y);
    var out: VsOut;
    out.clip_pos = u.view_proj * vec4<f32>(wp, 1.0);
    out.uv = in.uv;
    out.world_pos = wp;
    out.water_depth = w;
    out.flow = flow;
    return out;
}

@fragment
fn fs_main(in: VsOut) -> @location(0) vec4<f32> {
    if (in.water_depth < 0.012) {
        discard;
    }
    let fi = textureSample(tex_foam_ice, samp_lin, in.uv);
    let foam_adv = fi.r;
    let ice = fi.g;
    let p = in.world_pos.xz - in.flow * u.sim_time * 0.55;

    var wx = cos(p.x * 3.2 + u.sim_time * 2.8) * 0.068 + sin((p.x + p.y) * 2.7 - u.sim_time * 2.2) * 0.048;
    var wz = sin(p.y * 3.4 - u.sim_time * 2.5) * 0.068 + cos((p.x - p.y) * 2.9 + u.sim_time * 2.0) * 0.048;
    for (var i = 0u; i < 12u; i = i + 1u) {
        let rp = u.ripples[i];
        if (rp.w > 0.01) {
            let dv = in.world_pos.xz - rp.xy;
            let d = length(dv) + 0.001;
            let front = rp.z * 4.4;
            let ring = exp(-pow(d - front, 2.0) * 1.4) * exp(-rp.z * 1.35);
            let g = cos((d - front) * 6.5) * ring * 0.16 * rp.w;
            wx += (dv.x / d) * g;
            wz += (dv.y / d) * g;
        }
    }

    let n = normalize(vec3<f32>(wx * (1.0 - ice * 0.82), 1.0, wz * (1.0 - ice * 0.82)));
    let v = normalize(u.cam_pos - in.world_pos);
    let l = normalize(u.sun_dir);
    let h_vec = normalize(v + l);

    // Transparencia Beer-Lambert + pseudo-refracción y cáusticas ligeras
    let depth_f = clamp(in.water_depth / 1.75, 0.0, 1.0);
    let shallow = mix(vec3<f32>(0.22, 0.86, 0.88), vec3<f32>(0.09, 0.34, 0.48), u.night_factor);
    let deep = mix(vec3<f32>(0.05, 0.30, 0.56), vec3<f32>(0.02, 0.09, 0.22), u.night_factor);
    let caust = pow(max(0.0, sin(p.x * 4.1 + u.sim_time * 1.9) * cos(p.y * 3.9 - u.sim_time * 1.6) * 0.5 + 0.5), 3.0);
    var col = mix(shallow, deep, depth_f) + vec3<f32>(0.18, 0.42, 0.48) * caust * (1.0 - depth_f) * 0.35;

    // Fresnel + reflejo del cielo (fallback ligero sin planar RT) + especular
    let fresnel = pow(1.0 - max(dot(n, v), 0.0), 3.2);
    let sky_refl = mix(vec3<f32>(0.72, 0.90, 1.0), vec3<f32>(0.14, 0.24, 0.44), u.night_factor);
    col = mix(col, sky_refl, fresnel * 0.62);
    let spec = pow(max(dot(n, h_vec), 0.0), 84.0);
    col += u.light_col * spec * (1.05 - ice * 0.35);

    // Espuma en orillas + espuma advectada por corriente/cascadas (sin burbujas)
    let shore = smoothstep(0.18, 0.018, in.water_depth);
    let foam_tex = 0.62 + 0.38 * sin(p.x * 4.8 + p.y * 3.9 + u.sim_time * 3.0);
    let foam = clamp(shore + foam_adv * 0.85, 0.0, 1.0) * foam_tex * (1.0 - u.night_factor * 0.45);
    col = mix(col, vec3<f32>(0.94, 0.98, 1.0), foam * 0.62);

    if (ice > 0.05) {
        let ice_col = mix(vec3<f32>(0.76, 0.91, 0.98), vec3<f32>(0.45, 0.62, 0.78), u.night_factor);
        col = mix(col, ice_col + vec3<f32>(0.14) * spec, smoothstep(0.05, 0.6, ice));
    }

    let alpha = clamp(0.38 + depth_f * 0.48 + shore * 0.20 + ice * 0.35, 0.0, 0.93);
    return vec4<f32>(col, alpha);
}
