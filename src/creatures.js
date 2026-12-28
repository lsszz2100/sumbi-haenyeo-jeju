// Fish schools (instanced), drifting marine snow and rising bubbles.
import * as THREE from 'three';
import { mulberry32, TAU, clamp } from './util.js';

export function createCreatures(scene) {
  const rng = mulberry32(424242);

  // ---- fish schools ---------------------------------------------------------
  const schools = [
    { cx: -12, cy: -6.5,  cz: -10, ax: 13, az: 9,  r: 3.4, n: 34, col: 0x9fb6c4, ph: 0.2 },
    { cx:  14, cy: -12.5, cz: -24, ax: 15, az: 11, r: 4.2, n: 34, col: 0xb4c79f, ph: 1.7 },
    { cx:  -4, cy: -18.5, cz: -38, ax: 17, az: 10, r: 5.0, n: 34, col: 0x8ea8cc, ph: 3.1 },
  ];
  const bodyGeo = new THREE.SphereGeometry(1, 6, 5);
  bodyGeo.scale(0.055, 0.075, 0.2);
  const tailGeo = new THREE.ConeGeometry(0.06, 0.16, 4);
  tailGeo.rotateX(Math.PI / 2);
  tailGeo.translate(0, 0, -0.24);

  const fishMat = new THREE.MeshStandardMaterial({ roughness: 0.45, metalness: 0.35 });
  const tailMat = new THREE.MeshStandardMaterial({ roughness: 0.5, metalness: 0.2 });
  const dummy = new THREE.Object3D();
  const perSchool = [];
  for (const s of schools) {
    const body = new THREE.InstancedMesh(bodyGeo, fishMat, s.n);
    const tail = new THREE.InstancedMesh(tailGeo, tailMat, s.n);
    body.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    tail.instanceMatrix = body.instanceMatrix; // Identical transforms share one GPU buffer.
    body.frustumCulled = tail.frustumCulled = false;
    const params = [];
    for (let i = 0; i < s.n; i++) {
      params.push({
        ox: (rng() - 0.5) * 2, oy: (rng() - 0.5) * 2, oz: (rng() - 0.5) * 2,
        sp: 0.5 + rng() * 0.5, ph: rng() * TAU,
      });
      body.setColorAt(i, new THREE.Color(s.col).multiplyScalar(0.75 + rng() * 0.5));
    }
    if (body.instanceColor) body.instanceColor.needsUpdate = true;
    scene.add(body, tail);
    perSchool.push({ ...s, body, tail, params });
  }

  const _p = new THREE.Vector3();
  const _q = new THREE.Vector3();
  const _d = new THREE.Vector3();
  const _zAxis = new THREE.Vector3(0, 0, 1);

  const center = new THREE.Vector3();
  const nextCenter = new THREE.Vector3();

  function schoolCenter(s, t, out) {
    out.set(
      s.cx + Math.sin(t * 0.07 + s.ph) * s.ax,
      s.cy + Math.sin(t * 0.11 + s.ph) * 1.4,
      s.cz + Math.cos(t * 0.055 + s.ph * 1.3) * s.az
    );
  }

  function fishPos(s, prm, i, t, player, out, origin) {
    const a = t * 0.45 * prm.sp + prm.ph + i * 0.17;
    out.set(
      origin.x + Math.cos(a) * s.r * (0.65 + 0.35 * prm.ox) + prm.ox * 0.8,
      origin.y + Math.sin(t * 0.8 + prm.ph) * 0.5 + prm.oy * 0.7,
      origin.z + Math.sin(a * 1.07) * s.r * (0.65 + 0.35 * prm.oz) + prm.oz * 0.8
    );
    if (player) {
      const dx = out.x - player.x, dy = out.y - player.y, dz = out.z - player.z;
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (d < 8) {
        const k = ((8 - d) / 8) * 2.2;
        out.x += (dx / (d + 0.01)) * k;
        out.y += (dy / (d + 0.01)) * k * 0.5;
        out.z += (dz / (d + 0.01)) * k;
      }
    }
    return out;
  }

  function updateFish(t, player) {
    for (const s of perSchool) {
      schoolCenter(s, t, center);
      schoolCenter(s, t + 0.05, nextCenter);
      for (let i = 0; i < s.n; i++) {
        const prm = s.params[i];
        fishPos(s, prm, i, t, player, _p, center);
        fishPos(s, prm, i, t + 0.05, player, _q, nextCenter);
        _d.copy(_q).sub(_p);
        if (_d.lengthSq() < 1e-8) _d.set(0, 0, 1);
        _d.normalize();
        dummy.position.copy(_p);
        dummy.quaternion.setFromUnitVectors(_zAxis, _d);
        const w = 0.8 + 0.4 * Math.sin(t * 9 + prm.ph);
        dummy.scale.set(w, w, 1);
        dummy.updateMatrix();
        s.body.setMatrixAt(i, dummy.matrix);
      }
      s.body.instanceMatrix.needsUpdate = true;
    }
  }

  // ---- marine snow (Points) --------------------------------------------------
  const SNOW = 420;
  const snowPos = new Float32Array(SNOW * 3);
  for (let i = 0; i < SNOW; i++) {
    snowPos[i * 3] = (rng() - 0.5) * 110;
    snowPos[i * 3 + 1] = -28 + rng() * 30;
    snowPos[i * 3 + 2] = -55 + rng() * 90;
  }
  const snowGeo = new THREE.BufferGeometry();
  snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
  const snow = new THREE.Points(snowGeo, new THREE.PointsMaterial({
    color: 0xcdeff5, size: 0.085, sizeAttenuation: true, transparent: true, opacity: 0.55,
    depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  snow.frustumCulled = false;
  scene.add(snow);

  function updateSnow(dt, t) {
    const a = snowGeo.attributes.position;
    for (let i = 0; i < SNOW; i++) {
      let y = a.getY(i) - dt * 0.12;
      if (y < -29) y = 2;
      a.setY(i, y);
      a.setX(i, a.getX(i) + Math.sin(t * 0.4 + i) * dt * 0.08);
    }
    a.needsUpdate = true;
  }

  // ---- bubbles (Points with round sprite shader) -----------------------------
  const MAXB = 260;
  const bPos = new Float32Array(MAXB * 3);
  const bSize = new Float32Array(MAXB);
  const bAlpha = new Float32Array(MAXB);
  const bVel = new Float32Array(MAXB * 3);
  const bLife = new Float32Array(MAXB);
  const bMax = new Float32Array(MAXB);
  let bCursor = 0;
  for (let i = 0; i < MAXB; i++) { bPos[i * 3 + 1] = -999; bLife[i] = 0; }
  const bGeo = new THREE.BufferGeometry();
  bGeo.setAttribute('position', new THREE.BufferAttribute(bPos, 3));
  bGeo.setAttribute('aSize', new THREE.BufferAttribute(bSize, 1));
  bGeo.setAttribute('aAlpha', new THREE.BufferAttribute(bAlpha, 1));
  const bMat = new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(0xd8f4ff) } },
    vertexShader: /* glsl */`
      attribute float aSize; attribute float aAlpha; varying float vA;
      void main() {
        vA = aAlpha;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = aSize * (340.0 / max(0.5, -mv.z));
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */`
      uniform vec3 uColor; varying float vA;
      void main() {
        vec2 d = gl_PointCoord - 0.5;
        float r = length(d);
        float ring = (1.0 - smoothstep(0.38, 0.5, r)) * (0.35 + 0.65 * smoothstep(0.16, 0.34, r));
        float a = ring * vA;
        if (a < 0.01) discard;
        gl_FragColor = vec4(uColor, a);
      }
    `,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const bubbles = new THREE.Points(bGeo, bMat);
  bubbles.frustumCulled = false;
  scene.add(bubbles);

  function spawnBubbles(origin, n, spread = 0.12, up = 0.8) {
    bubbles.visible = true;
    bGeo.attributes.aSize.needsUpdate = true;
    for (let k = 0; k < n; k++) {
      const i = bCursor = (bCursor + 1) % MAXB;
      bPos[i * 3] = origin.x + (rng() - 0.5) * spread;
      bPos[i * 3 + 1] = origin.y + (rng() - 0.5) * spread;
      bPos[i * 3 + 2] = origin.z + (rng() - 0.5) * spread;
      bVel[i * 3] = (rng() - 0.5) * 0.15;
      bVel[i * 3 + 1] = up * (0.6 + rng() * 0.9);
      bVel[i * 3 + 2] = (rng() - 0.5) * 0.15;
      bMax[i] = 2.0 + rng() * 2.5;
      bLife[i] = bMax[i];
      bSize[i] = 0.035 + rng() * 0.075;
    }
  }

  function updateBubbles(dt, t, seaLevel) {
    if (!bubbles.visible) return;
    let active = false;
    for (let i = 0; i < MAXB; i++) {
      if (bLife[i] <= 0) { bAlpha[i] = 0; continue; }
      active = true;
      bLife[i] -= dt;
      bPos[i * 3] += (bVel[i * 3] + Math.sin(t * 6 + i) * 0.09) * dt;
      bPos[i * 3 + 1] += bVel[i * 3 + 1] * dt;
      bPos[i * 3 + 2] += (bVel[i * 3 + 2] + Math.cos(t * 5 + i * 1.3) * 0.09) * dt;
      const k = bLife[i] / bMax[i];
      bAlpha[i] = clamp(k * 4, 0, 1) * 0.75;
      if (bPos[i * 3 + 1] > seaLevel + 0.05) { bLife[i] = 0; bAlpha[i] = 0; }
    }
    bGeo.attributes.position.needsUpdate = true;
    bGeo.attributes.aAlpha.needsUpdate = true;
    bubbles.visible = active;
  }

  function update(dt, t, player, seaLevel) {
    updateFish(t, player);
    updateSnow(dt, t);
    updateBubbles(dt, t, seaLevel);
  }

  return { update, spawnBubbles, schools: perSchool, snow, bubbles };
}
