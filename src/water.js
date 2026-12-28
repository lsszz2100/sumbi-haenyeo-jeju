// Sea surface, procedural caustics, god rays and underwater atmosphere.
import * as THREE from 'three';

// Uniforms shared by the water shader, caustic materials and god rays.
export const shared = {
  uTime: { value: 0 },
  uSeaLevel: { value: 0 },
  uUnderwater: { value: 0 },              // 0 = air, 1 = below the surface (smoothed)
  uCaustic: { value: 0 },                 // caustic strength
  uSunDir: { value: new THREE.Vector3(0.28, 0.52, -0.81).normalize() },
  uSkyTop: { value: new THREE.Color(0x2c76bd) },
  uSkyHorizon: { value: new THREE.Color(0xffd9ae) },
  uSurfaceDeep: { value: new THREE.Color(0x0c4a5c) },
  uSurfaceShallow: { value: new THREE.Color(0x2a9aa6) },
  uFogAir: { value: new THREE.Color(0xcfe4ee) },
  uFogDeep: { value: new THREE.Color(0x0a4e63) },
};

const WAVE_GLSL = /* glsl */`
  uniform float uTime;
  uniform float uSeaLevel;
  varying vec3 vWorld;
  varying vec3 vNormalW;
  varying float vCrest;

  void gerstner(inout vec3 p, inout vec3 n, inout float crest, vec2 dir, float amp, float len) {
    dir = normalize(dir);
    float k = 6.2831853 / len;
    float c = sqrt(9.8 / k);
    float f = k * (dot(dir, p.xz) - c * uTime);
    p.y += amp * sin(f);
    p.xz += dir * (amp * 0.55) * cos(f);
    n.xz -= dir * (amp * k) * cos(f);
    crest += sin(f) * amp;
  }
`;

const WATER_VERT = /* glsl */`
  ${WAVE_GLSL}
  void main() {
    vec3 p = position;
    vec3 n = vec3(0.0, 1.0, 0.0);
    float crest = 0.0;
    gerstner(p, n, crest, vec2( 1.0,  0.35), 0.26, 26.0);
    gerstner(p, n, crest, vec2(-0.4,  1.0 ), 0.13, 13.0);
    gerstner(p, n, crest, vec2( 0.8, -0.6 ), 0.055, 6.5);
    gerstner(p, n, crest, vec2(-0.6, -0.8 ), 0.028, 3.1);
    p.y += uSeaLevel;
    vec4 wp = modelMatrix * vec4(p, 1.0);
    vWorld = wp.xyz;
    vNormalW = normalize(mat3(modelMatrix) * n);
    vCrest = crest + crest * 0.0;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const WATER_FRAG = /* glsl */`
  uniform float uTime;
  uniform float uUnderwater;
  uniform vec3 uSunDir;
  uniform vec3 uSkyTop;
  uniform vec3 uSkyHorizon;
  uniform vec3 uSurfaceDeep;
  uniform vec3 uSurfaceShallow;
  uniform vec3 uFogAir;
  uniform vec3 uFogDeep;
  varying vec3 vWorld;
  varying vec3 vNormalW;
  varying float vCrest;

  vec3 skyGradient(vec3 d) {
    float h = clamp(d.y, 0.0, 1.0);
    return mix(uSkyHorizon, uSkyTop, smoothstep(0.0, 0.65, h));
  }

  void main() {
    vec3 V = normalize(cameraPosition - vWorld);          // surface → camera
    vec3 N = normalize(vNormalW);
    // fine ripple detail
    N.xz += 0.045 * vec2(sin(vWorld.x * 2.3 + uTime * 1.4), cos(vWorld.z * 2.7 - uTime * 1.1));
    N.xz += 0.025 * vec2(sin(vWorld.x * 6.1 - uTime * 2.1), sin(vWorld.z * 5.3 + uTime * 1.9));
    N = normalize(N);
    float hd = length(cameraPosition - vWorld);

    // ---- viewed from above -------------------------------------------------
    vec3 R = reflect(-V, N);
    R.y = abs(R.y);
    float ndv = max(dot(N, V), 0.0);
    float fres = clamp(0.03 + 0.80 * pow(1.0 - ndv, 4.5), 0.0, 0.60);
    vec3 reflSky = mix(vec3(0.13, 0.26, 0.40), uSkyTop * 1.5, smoothstep(0.0, 0.55, R.y));
    vec3 deepBody = mix(uSurfaceShallow, uSurfaceDeep, clamp(1.0 - V.y * 0.85, 0.0, 1.0));
    vec3 above = mix(deepBody, reflSky, fres);
    vec3 H = normalize(V + uSunDir);
    float spec = pow(max(dot(N, H), 0.0), 420.0) * 6.0 + pow(max(dot(N, H), 0.0), 90.0) * 0.16;
    above += vec3(1.0, 0.93, 0.78) * spec;
    float breakup = 0.5 + 0.5 * sin(vWorld.x * 1.9 + uTime * 1.1) * sin(vWorld.z * 2.3 - uTime * 0.8);
    float foam = smoothstep(0.40, 0.47, vCrest + 0.04 * sin(vWorld.x * 0.8 + vWorld.z * 0.9 + uTime * 1.2)) * smoothstep(0.35, 0.75, breakup);
    above = mix(above, vec3(0.72, 0.82, 0.86), foam * 0.42);
    above = mix(above, uFogAir, (1.0 - exp(-hd * 0.006)) * 0.28);

    // ---- viewed from below: Snell's window + total internal reflection ----
    vec3 I = -V;                                           // camera → surface
    float cosI = clamp(dot(I, N), 0.0, 1.0);               // incidence cosine (ray hits surface from below)
    vec3 T = refract(I, -N, 1.333);
    bool tir = dot(T, T) < 0.0001;
    // TIR: mirror of the deep water below
    vec3 Rd2 = reflect(I, -N);
    float h2 = clamp(-Rd2.y, 0.0, 1.0);
    vec3 tirCol = mix(vec3(0.010, 0.085, 0.115), vec3(0.0025, 0.020, 0.036), h2);
    float rip = sin(vWorld.x * 3.1 + uTime * 1.9 + sin(vWorld.z * 1.7 + uTime)) * sin(vWorld.z * 2.7 - uTime * 2.2 + sin(vWorld.x * 1.3));
    tirCol += vec3(0.012, 0.048, 0.058) * smoothstep(0.55, 1.0, rip) * 0.9;
    // Snell's window: the bright sky seen through the refracted ray
    vec3 Tn2 = tir ? vec3(0.0, 1.0, 0.0) : normalize(T);
    vec3 winCol = mix(vec3(0.55, 0.78, 0.98), uSkyTop * 2.4, smoothstep(0.20, 0.95, Tn2.y));
    float sd2 = max(dot(Tn2, uSunDir), 0.0);
    winCol += vec3(1.4, 1.2, 0.9) * (pow(sd2, 600.0) * 14.0 + pow(sd2, 18.0) * 1.1);
    // edge = critical angle (cos 48.6° = 0.661): soft window rim
    float edge = smoothstep(0.645, 0.70, cosI);
    vec3 below = mix(tirCol, winCol, edge);
    below += vec3(0.22, 0.46, 0.54) * smoothstep(0.0, 0.6, edge * (1.0 - edge)) * 0.55;
    below = mix(below, uFogDeep, 1.0 - exp(-hd * 0.022));

    vec3 col = mix(above, below, smoothstep(0.35, 0.65, uUnderwater));
    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createWater(scene) {
  const geo = new THREE.PlaneGeometry(260, 260, 140, 140).rotateX(-Math.PI / 2);
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: shared.uTime,
      uSeaLevel: shared.uSeaLevel,
      uUnderwater: shared.uUnderwater,
      uSunDir: shared.uSunDir,
      uSkyTop: shared.uSkyTop,
      uSkyHorizon: shared.uSkyHorizon,
      uSurfaceDeep: shared.uSurfaceDeep,
      uSurfaceShallow: shared.uSurfaceShallow,
      uFogAir: shared.uFogAir,
      uFogDeep: shared.uFogDeep,
    },
    vertexShader: WATER_VERT,
    fragmentShader: WATER_FRAG,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;
  mesh.name = 'sea';
  scene.add(mesh);
  return mesh;
}

// Inject animated procedural caustics into any MeshStandardMaterial-based material.
export function injectCaustics(material) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = shared.uTime;
    shader.uniforms.uCaustic = shared.uCaustic;
    shader.uniforms.uSeaLevel = shared.uSeaLevel;
    shader.vertexShader =
      'varying vec3 vCstW;\nvarying vec3 vCstN;\n' +
      shader.vertexShader
        .replace('#include <beginnormal_vertex>', /* glsl */`
          #include <beginnormal_vertex>
          vec3 cstN = objectNormal;
          #ifdef USE_INSTANCING
            cstN = mat3(instanceMatrix) * cstN;
          #endif
          vCstN = normalize(mat3(modelMatrix) * cstN);
        `)
        .replace('#include <begin_vertex>', /* glsl */`
          #include <begin_vertex>
          vec4 cstP = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            cstP = instanceMatrix * cstP;
          #endif
          vCstW = (modelMatrix * cstP).xyz;
        `);
    shader.fragmentShader =
      'varying vec3 vCstW;\nvarying vec3 vCstN;\nuniform float uTime;\nuniform float uCaustic;\nuniform float uSeaLevel;\n' +
      shader.fragmentShader.replace('#include <opaque_fragment>', /* glsl */`
        {
          vec2 cp = vCstW.xz * 0.85;
          cp += vec2(sin(cp.y * 1.7 + uTime * 0.8), cos(cp.x * 1.5 - uTime * 0.6)) * 0.6;
          float ca = sin(cp.x * 2.1 + uTime * 0.9) + sin(cp.y * 2.4 - uTime * 0.7) + sin((cp.x + cp.y) * 1.6 + uTime * 0.5);
          float cst = pow(1.0 - abs(ca) * 0.3333, 5.0);
          float under = clamp((uSeaLevel - 0.15 - vCstW.y) * 1.2, 0.0, 1.0);
          float depthFade = exp(min(vCstW.y - uSeaLevel, 0.0) * 0.085);
          outgoingLight += vec3(0.50, 0.92, 0.82) * cst * uCaustic * smoothstep(0.10, 0.72, vCstN.y) * depthFade * under * 0.95;
        }
        #include <opaque_fragment>
      `);
  };
  material.customProgramCacheKey = () => 'sumbi-caustic';
  return material;
}

// ---------------------------------------------------------------------------
// God rays: soft additive shafts slanting down from the surface.
// ---------------------------------------------------------------------------
const RAY_VERT = /* glsl */`
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
const RAY_FRAG = /* glsl */`
  uniform float uTime;
  uniform float uOpacity;
  varying vec2 vUv;
  void main() {
    float vert = pow(vUv.y, 1.7);
    float side = smoothstep(0.0, 0.32, vUv.x) * smoothstep(1.0, 0.68, vUv.x);
    float flick = 0.62 + 0.38 * sin(uTime * 0.55 + vUv.x * 9.0 + vUv.y * 4.0);
    float streak = 0.75 + 0.25 * sin(vUv.x * 23.0 + uTime * 0.3);
    float a = vert * side * flick * streak * uOpacity;
    gl_FragColor = vec4(vec3(0.78, 0.95, 1.0) * a, a);
  }
`;

export function createGodRays(scene, rng) {
  const group = new THREE.Group();
  group.name = 'godrays';
  const geo = new THREE.PlaneGeometry(3.4, 46, 1, 1);
  geo.translate(0, -23, 0); // pivot at the top (surface)
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: shared.uTime, uOpacity: { value: 0 } },
    vertexShader: RAY_VERT,
    fragmentShader: RAY_FRAG,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const shafts = [];
  for (let i = 0; i < 12; i++) {
    const m = new THREE.Mesh(geo, mat);
    const x = (rng() - 0.5) * 70;
    const z = -46 + rng() * 58;
    m.position.set(x, 0.5, z);
    m.rotation.y = rng() * Math.PI;
    m.rotation.z = (rng() - 0.5) * 0.35;
    m.rotation.x = (rng() - 0.5) * 0.22;
    const s = 0.6 + rng() * 1.4;
    m.scale.set(s, 0.8 + rng() * 0.5, 1);
    m.renderOrder = 5;
    group.add(m);
    shafts.push(m);
  }
  scene.add(group);
  return { group, mat, shafts };
}
