// The Jeju cove: terrain, reef boulders, kelp forest, basalt shore, bulteok fire and the tewak.
import * as THREE from 'three';
import { mulberry32, fbm, clamp, smoothstep, TAU } from './util.js';
import { shared, injectCaustics } from './water.js';
import { TEWAK } from './config.js';

// CC0 assets (Poly Haven) — esbuild inlines these as data URLs at build time.
import skyUrl from '../assets/sky_1024.jpg';
import sandDiffUrl from '../assets/coast_sand_01_diff_512.jpg';
import sandNorUrl from '../assets/coast_sand_01_nor_gl_512.jpg';
import rockDiffUrl from '../assets/seaside_rock_diff_512.jpg';
import rockNorUrl from '../assets/seaside_rock_nor_gl_512.jpg';
import darkDiffUrl from '../assets/dark_rock_diff_512.jpg';
import darkNorUrl from '../assets/dark_rock_nor_gl_512.jpg';

export const WORLD_SEED = 20261229;

// Height of the sea floor at (x, z); y = 0 is mean sea level.
export function floorHeight(x, z) {
  let base;
  if (z > 32) base = Math.min(8.5, (z - 32) * 0.5);            // basalt headland
  else if (z > 10) base = (z - 32) * 0.23;                      // sand shelf: 0 → −5.06
  else base = Math.max(-28.5, -5.06 + (z - 10) * 0.33);         // reef slope → −28 m
  base -= 1.1 * Math.exp(-(x * x) / 300);                       // gentle sandy channel
  const n = fbm(x * 0.05 + 3.1, z * 0.05 - 1.7) - 0.5;
  const amp = 0.5 + 2.4 * clamp(-base / 14, 0, 1);
  const detail = (fbm(x * 0.19, z * 0.19) - 0.5) * 0.5;
  return base + (n + detail) * amp * 1.5;
}

function loadTex(url, { srgb = false, repeat = 1, aniso = 4 } = {}) {
  const tex = new THREE.TextureLoader().load(url);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.anisotropy = aniso;
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createWorld(scene, renderer) {
  const rng = mulberry32(WORLD_SEED);
  const aniso = Math.min(4, renderer.capabilities.getMaxAnisotropy());

  // ---- sky + environment (CC0 Poly Haven sky) -----------------------------
  const skyTex = loadTex(skyUrl, { srgb: true, aniso: 1 });
  skyTex.mapping = THREE.EquirectangularReflectionMapping;
  skyTex.wrapS = THREE.ClampToEdgeWrapping;
  skyTex.wrapT = THREE.ClampToEdgeWrapping;
  scene.background = skyTex;
  scene.environment = skyTex;
  scene.environmentIntensity = 0.55;

  // ---- lights -------------------------------------------------------------
  const hemi = new THREE.HemisphereLight(0xd3ecff, 0x17383a, 0.5);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffe0b3, 2.1);
  sun.position.copy(shared.uSunDir.value).multiplyScalar(120);
  scene.add(sun);
  const fireLight = new THREE.PointLight(0xff8a3c, 22, 26, 2);
  fireLight.position.set(-6, floorHeight(-6, 38) + 1.2, 38);
  scene.add(fireLight);

  // ---- textures -----------------------------------------------------------
  const sandMap = loadTex(sandDiffUrl, { srgb: true, repeat: 22, aniso });
  const sandNor = loadTex(sandNorUrl, { repeat: 22, aniso });
  const rockMap = loadTex(rockDiffUrl, { srgb: true, repeat: 1, aniso });
  const rockNor = loadTex(rockNorUrl, { repeat: 1, aniso });
  const darkMap = loadTex(darkDiffUrl, { srgb: true, repeat: 1, aniso });
  const darkNor = loadTex(darkNorUrl, { repeat: 1, aniso });

  // ---- terrain ------------------------------------------------------------
  const SIZE = 156, SEG = 132;
  const floorGeo = new THREE.PlaneGeometry(SIZE, SIZE, SEG, SEG).rotateX(-Math.PI / 2);
  const pos = floorGeo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const cSand = new THREE.Color(0xd9c496);
  const cWet = new THREE.Color(0xa99f7e);
  const cRubble = new THREE.Color(0x4f6357);
  const cDeep = new THREE.Color(0x27424a);
  const cRock = new THREE.Color(0x4a4338);
  const tmp = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const y = floorHeight(x, z);
    pos.setY(i, y);
    if (y > 0.4) {
      tmp.copy(cRock).multiplyScalar(0.8 + 0.35 * fbm(x * 0.3, z * 0.3));
    } else if (y > -1.5) {
      tmp.copy(cWet).lerp(cSand, smoothstep(-1.5, 0.4, y) * 0.5);
    } else {
      const d = clamp((-y - 1.5) / 16, 0, 1);
      tmp.copy(cSand).lerp(cRubble, smoothstep(0, 0.45, d)).lerp(cDeep, smoothstep(0.4, 1, d));
      tmp.multiplyScalar(0.86 + 0.28 * fbm(x * 0.22, z * 0.22));
    }
    colors[i * 3] = tmp.r; colors[i * 3 + 1] = tmp.g; colors[i * 3 + 2] = tmp.b;
  }
  floorGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  floorGeo.computeVertexNormals();
  const floorMat = injectCaustics(new THREE.MeshStandardMaterial({
    map: sandMap, normalMap: sandNor, normalScale: new THREE.Vector2(0.7, 0.7),
    vertexColors: true, roughness: 0.94, metalness: 0.0,
  }));
  const floorMesh = new THREE.Mesh(floorGeo, floorMat);
  floorMesh.name = 'terrain';
  scene.add(floorMesh);

  // ---- reef boulders (instanced) + item anchors ---------------------------
  const rockMat = injectCaustics(new THREE.MeshStandardMaterial({
    map: rockMap, normalMap: rockNor, normalScale: new THREE.Vector2(0.8, 0.8),
    roughness: 0.88, metalness: 0.02,
  }));
  const darkMat = injectCaustics(new THREE.MeshStandardMaterial({
    map: darkMap, normalMap: darkNor, normalScale: new THREE.Vector2(0.9, 0.9),
    roughness: 0.82, metalness: 0.03,
  }));
  const anchors = [];
  const dummy = new THREE.Object3D();
  const tileCount = 44;
  for (let g = 0; g < 3; g++) {
    const geo = new THREE.IcosahedronGeometry(1, 2);
    const a = geo.attributes.position;
    for (let i = 0; i < a.count; i++) {
      const x = a.getX(i), y = a.getY(i), z = a.getZ(i);
      const s = 0.86 + 0.26 * fbm(x * 1.9 + g * 7.3, z * 1.9 + y * 1.4);
      a.setXYZ(i, x * s, y * s, z * s);
    }
    geo.computeVertexNormals();
    const mesh = new THREE.InstancedMesh(geo, rockMat, tileCount);
    mesh.name = 'boulders' + g;
    for (let i = 0; i < tileCount; i++) {
      const x = (rng() - 0.5) * 88;
      const z = -58 + rng() * 80;                       // z ∈ [−58, 22]
      const r = 0.7 + Math.pow(rng(), 1.6) * 2.3;
      const y = floorHeight(x, z) + r * 0.10;
      dummy.position.set(x, y, z);
      dummy.rotation.set((rng() - 0.5) * 0.5, rng() * TAU, (rng() - 0.5) * 0.5);
      dummy.scale.set(r * (0.85 + rng() * 0.3), r * 0.62, r * (0.8 + rng() * 0.25));
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      const shade = 0.62 + rng() * 0.45;
      mesh.setColorAt(i, tmp.setRGB(shade, shade * 0.98, shade * 0.92));
      if (i % 3 === 0) {
        // top surface point of this boulder → registered anchor
        anchors.push(new THREE.Vector3(x, y + r * 0.62 * 0.94, z));
      }
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    scene.add(mesh);
  }
  // Floor anchors on the sand shelf (shallow/mid)
  const floorAnchors = [];
  for (let i = 0; i < 26; i++) {
    const x = (rng() - 0.5) * 62;
    const z = -34 + rng() * 46;                          // z ∈ [−34, 12]
    floorAnchors.push(new THREE.Vector3(x, floorHeight(x, z) + 0.08, z));
  }

  // ---- kelp forest (one merged, vertex-shader swayed mesh) ----------------
  const kelp = buildKelp(rng, 118);
  scene.add(kelp);

  // ---- shore: basalt columns ----------------------------------------------
  const colGeo = new THREE.CylinderGeometry(1, 1.06, 1, 6, 1);
  const cols = new THREE.InstancedMesh(colGeo, darkMat, 86);
  const clusters = [[-22, 38], [17, 40], [-3, 45], [30, 42], [-36, 42]];
  let ci = 0;
  for (let c = 0; c < clusters.length; c++) {
    const [cx, cz] = clusters[c];
    const n = 15 + Math.floor(rng() * 5);
    for (let i = 0; i < n && ci < 86; i++) {
      const ang = rng() * TAU, rad = Math.pow(rng(), 0.7) * 5.5;
      const x = cx + Math.cos(ang) * rad, z = cz + Math.sin(ang) * rad * 0.7;
      const base = Math.max(0.0, floorHeight(x, z));
      const h = 2.4 + rng() * 6.2 * clamp(1 - rad / 9, 0.35, 1);
      const r = 0.65 + rng() * 0.6;
      dummy.position.set(x, base + h * 0.5 - 0.2, z);
      dummy.rotation.set(0, rng() * TAU, 0);
      dummy.scale.set(r, h, r);
      dummy.updateMatrix();
      cols.setMatrixAt(ci, dummy.matrix);
      const shade = 0.55 + rng() * 0.4;
      cols.setColorAt(ci, tmp.setRGB(shade, shade * 0.95, shade * 0.9));
      ci++;
    }
  }
  cols.count = ci;
  cols.instanceMatrix.needsUpdate = true;
  if (cols.instanceColor) cols.instanceColor.needsUpdate = true;
  scene.add(cols);

  // ---- bulteok: dry-stone shelter with a small fire -----------------------
  const bulteok = new THREE.Group();
  const bx = -6, bz = 38, by = floorHeight(bx, bz);
  const stoneGeo = new THREE.IcosahedronGeometry(0.5, 1);
  for (let i = 0; i < 18; i++) {
    const ang = -Math.PI * 0.15 + (i / 17) * Math.PI * 1.3;   // crescent, open to the sea
    const r = 3.1;
    const sx = bx + Math.cos(ang) * r, sz = bz - Math.abs(Math.sin(ang)) * r * 0.9;
    for (let layer = 0; layer < 2; layer++) {
      const m = new THREE.Mesh(stoneGeo, darkMat);
      m.position.set(sx, floorHeight(sx, sz) + 0.35 + layer * 0.55, sz + (rng() - 0.5) * 0.3);
      m.scale.setScalar(0.8 + rng() * 0.5);
      m.rotation.set(rng() * TAU, rng() * TAU, 0);
      bulteok.add(m);
    }
  }
  // fire: additive cone + embers
  const flameMat = new THREE.MeshBasicMaterial({ color: 0xff8a2a, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false });
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.8, 8), flameMat);
  flame.position.set(bx, by + 0.55, bz);
  bulteok.add(flame);
  const flame2 = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.55, 8), new THREE.MeshBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
  flame2.position.set(bx, by + 0.5, bz);
  bulteok.add(flame2);
  const emberCount = 18;
  const emberGeo = new THREE.BufferGeometry();
  const emberPos = new Float32Array(emberCount * 3);
  const emberSeed = [];
  for (let i = 0; i < emberCount; i++) emberSeed.push({ p: rng(), x: (rng() - 0.5) * 0.3, z: (rng() - 0.5) * 0.3 });
  emberGeo.setAttribute('position', new THREE.BufferAttribute(emberPos, 3));
  const embers = new THREE.Points(emberGeo, new THREE.PointsMaterial({ color: 0xffa040, size: 0.12, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
  embers.frustumCulled = false;
  bulteok.add(embers);
  scene.add(bulteok);

  // ---- tewak (orange buoy + rope + mangsari net) --------------------------
  const tewak = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.SphereGeometry(0.6, 24, 16),
    new THREE.MeshStandardMaterial({ color: 0xff8c24, roughness: 0.48, metalness: 0.04, emissive: 0x3a1a00, emissiveIntensity: 0.25 })
  );
  body.scale.set(1.0, 0.8, 1.0);
  tewak.add(body);
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.61, 0.035, 8, 26), new THREE.MeshStandardMaterial({ color: 0x2a2a2a, roughness: 0.85 }));
  band.rotation.x = Math.PI / 2; band.position.y = 0.02;
  tewak.add(band);
  const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.6, 6), new THREE.MeshStandardMaterial({ color: 0xcdbf9a, roughness: 0.9 }));
  rope.position.y = -1.15;
  tewak.add(rope);
  const net = new THREE.Mesh(
    new THREE.SphereGeometry(0.42, 10, 8),
    new THREE.MeshBasicMaterial({ color: 0x1d2a2a, wireframe: true, transparent: true, opacity: 0.75 })
  );
  net.scale.set(1, 0.9, 1); net.position.y = -2.2;
  tewak.add(net);
  tewak.position.set(TEWAK.x, 0, TEWAK.z);
  scene.add(tewak);

  function update(dt, time, seaLevel) {
    tewak.position.y = seaLevel + Math.sin(time * 1.3) * 0.06 - 0.05;
    tewak.rotation.z = Math.sin(time * 0.9) * 0.06;
    net.rotation.y = time * 0.25;
    // fire flicker
    fireLight.intensity = 18 + Math.sin(time * 11.0) * 3 + Math.sin(time * 23.7) * 2;
    flame.scale.set(1 + 0.15 * Math.sin(time * 13), 1 + 0.22 * Math.sin(time * 17.0), 1);
    flame2.scale.set(1 + 0.2 * Math.sin(time * 19 + 1), 1 + 0.3 * Math.sin(time * 15 + 2), 1);
    const ep = emberGeo.attributes.position;
    for (let i = 0; i < emberCount; i++) {
      const s = emberSeed[i];
      const life = (time * 0.28 + s.p) % 1;
      ep.setXYZ(i, bx + s.x + Math.sin(time * 2 + i) * 0.12, by + 0.55 + life * 2.4, bz + s.z + Math.cos(time * 1.7 + i) * 0.1);
    }
    ep.needsUpdate = true;
  }

  return { anchors, floorAnchors, tewak, update, sun, hemi, fireLight, skyTex, floorY: floorHeight };
}

// ---------------------------------------------------------------------------
// Kelp: ribbons merged into one BufferGeometry, swayed in the vertex shader.
// ---------------------------------------------------------------------------
function buildKelp(rng, plants) {
  const SEGS = 7;
  const positions = [], phase = [], hNorm = [], indices = [];
  let v = 0;
  for (let p = 0; p < plants; p++) {
    let x = (rng() - 0.5) * 86;
    let z = -52 + rng() * 64;
    // kelp prefers the reef slope (deeper than 3 m)
    if (floorHeight(x, z) > -3.2) z = -8 - rng() * 44;
    const baseY = floorHeight(x, z) - 0.1;
    // keep every kelp tip below the lowest tide line so nothing pokes through the surface
    const H = Math.max(2.2, Math.min(4 + rng() * 7.5, -1.0 - baseY));
    const W = 0.26 + rng() * 0.18;
    const ph = rng() * TAU;
    const curve = (rng() - 0.5) * 0.9;
    for (let s = 0; s <= SEGS; s++) {
      const h = s / SEGS;
      const y = baseY + h * H;
      const cx = x + Math.sin(h * 2.2 + ph) * 0.35 + curve * h * h;
      const cz = z + Math.cos(h * 1.9 + ph) * 0.3;
      const w = W * (1 - h * 0.55) * (0.65 + 0.35 * Math.sin(h * 9 + ph));
      positions.push(cx - w, y, cz, cx + w, y, cz);
      phase.push(ph, ph);
      hNorm.push(h, h);
      if (s < SEGS) {
        const a = v + s * 2;
        indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
    v += (SEGS + 1) * 2;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('aPhase', new THREE.Float32BufferAttribute(phase, 1));
  geo.setAttribute('aH', new THREE.Float32BufferAttribute(hNorm, 1));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: shared.uTime,
      uFogDeep: shared.uFogDeep,
      uFogAir: shared.uFogAir,
      uUnderwater: shared.uUnderwater,
      uCaustic: shared.uCaustic,
    },
    vertexShader: /* glsl */`
      attribute float aPhase;
      attribute float aH;
      uniform float uTime;
      varying float vH;
      varying vec3 vW;
      void main() {
        vec3 p = position;
        float bend = aH * aH;
        p.x += sin(uTime * 0.9 + aPhase + position.y * 0.35) * 0.75 * bend;
        p.z += cos(uTime * 0.7 + aPhase * 1.3 + position.y * 0.30) * 0.45 * bend;
        vec4 wp = modelMatrix * vec4(p, 1.0);
        vW = wp.xyz;
        vH = aH;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */`
      uniform float uTime;
      uniform vec3 uFogDeep;
      uniform vec3 uFogAir;
      uniform float uUnderwater;
      uniform float uCaustic;
      varying float vH;
      varying vec3 vW;
      void main() {
        vec3 dark = vec3(0.030, 0.075, 0.040);
        vec3 lit  = vec3(0.20, 0.26, 0.085);
        float n = 0.5 + 0.5 * sin(vW.x * 1.3 + uTime * 0.6 + vH * 9.0);
        vec3 col = mix(dark, lit, clamp(vH * 0.85 + n * 0.15, 0.0, 1.0));
        float ca = abs(sin(vW.x * 1.4 + uTime) + cos(vW.z * 1.7 - uTime * 0.8));
        col += vec3(0.20, 0.34, 0.18) * pow(max(0.0, 1.0 - ca * 0.5), 6.0) * uCaustic * vH * 0.7;
        float d = length(cameraPosition - vW);
        float f = 1.0 - exp(-d * d * 0.00028 * mix(0.08, 1.0, uUnderwater));
        vec3 fogCol = mix(uFogAir, uFogDeep, uUnderwater);
        col = mix(col, fogCol, clamp(f * mix(0.25, 1.0, uUnderwater), 0.0, 1.0));
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'kelp';
  mesh.frustumCulled = false;
  return mesh;
}
