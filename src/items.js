// Harvest species: abalone (전복), conch (소라), sea urchin (성게) — adult and juvenile.
import * as THREE from 'three';
import { mulberry32, clamp } from './util.js';
import { injectCaustics } from './water.js';
import { KINDS, ITEMS_PER_DIVE, JUVENILE_CHANCE, JUVENILE_PENALTY } from './config.js';

// ---- tiny geometry helpers ------------------------------------------------
function mergeGeometries(list) {
  let total = 0;
  const parts = list.map((g) => {
    const ng = g.index ? g.toNonIndexed() : g;
    ng.computeVertexNormals();
    total += ng.attributes.position.count;
    return ng;
  });
  const pos = new Float32Array(total * 3);
  const nor = new Float32Array(total * 3);
  let off = 0;
  for (const g of parts) {
    pos.set(g.attributes.position.array, off * 3);
    nor.set(g.attributes.normal.array, off * 3);
    off += g.attributes.position.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  return out;
}

// ---- procedural shell textures (canvas → CanvasTexture) --------------------
function abaloneTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#3c4a26');
  grad.addColorStop(0.55, '#55632f');
  grad.addColorStop(1, '#2c3619');
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 46; i++) {
    g.strokeStyle = i % 2 ? 'rgba(140,150,86,0.35)' : 'rgba(30,40,18,0.45)';
    g.lineWidth = 1 + (i % 3);
    g.beginPath();
    g.ellipse(128, 128, 20 + i * 2.5, 14 + i * 1.9, 0.5, 0, Math.PI * 2);
    g.stroke();
  }
  // respiratory holes near the lip
  g.fillStyle = 'rgba(20,24,12,0.9)';
  for (let i = 0; i < 6; i++) {
    g.beginPath();
    g.arc(60 + i * 22, 108 - i * 4, 4.2, 0, Math.PI * 2);
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function conchTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#c9a36c';
  g.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 16) {
    g.fillStyle = 'rgba(92,62,34,0.55)';
    g.fillRect(0, y, 128, 5);
    for (let x = 0; x < 128; x += 14) {
      g.fillStyle = 'rgba(70,44,22,0.8)';
      g.beginPath();
      g.arc(x + ((y / 16) % 2) * 7, y + 10, 3.2, 0, Math.PI * 2);
      g.fill();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function urchinSpineGeometry() {
  // 64 spines on a Fibonacci sphere around the body.
  const parts = [];
  const N = 64;
  for (let i = 0; i < N; i++) {
    const y = 1 - (i / (N - 1)) * 2;
    const r = Math.sqrt(1 - y * y);
    const th = i * 2.399963229728653;
    const dir = new THREE.Vector3(Math.cos(th) * r, y, Math.sin(th) * r).normalize();
    const cone = new THREE.ConeGeometry(0.014, 0.24, 4);
    cone.translate(0, 0.12, 0);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    cone.applyQuaternion(q);
    cone.translate(dir.x * 0.13, dir.y * 0.13, dir.z * 0.13);
    parts.push(cone);
  }
  return mergeGeometries(parts);
}

export function createItems(scene, world) {
  const root = new THREE.Group();
  root.name = 'items';
  scene.add(root);

  // ---- shared geometries / materials -------------------------------------
  const abaloneGeo = new THREE.SphereGeometry(0.28, 22, 14);
  abaloneGeo.scale(1, 0.36, 0.80);
  const abaloneMat = injectCaustics(new THREE.MeshStandardMaterial({
    map: abaloneTexture(), roughness: 0.40, metalness: 0.42, color: 0xffffff,
  }));
  const rimGeo = new THREE.TorusGeometry(0.268, 0.034, 8, 30);
  rimGeo.rotateX(Math.PI / 2);
  rimGeo.scale(1, 1, 0.80);
  const rimMat = injectCaustics(new THREE.MeshStandardMaterial({ color: 0x4a3f28, roughness: 0.55, metalness: 0.25 }));
  const ringGeo = new THREE.TorusGeometry(0.275, 0.016, 6, 30);
  ringGeo.rotateX(Math.PI / 2);
  ringGeo.scale(1, 1, 0.80);
  const ringMat = new THREE.MeshStandardMaterial({ color: 0xf6eed4, roughness: 0.6, emissive: 0x6a6448, emissiveIntensity: 0.5 });

  const conchPts = [
    [0.19, 0.0], [0.225, 0.05], [0.19, 0.11], [0.16, 0.17], [0.13, 0.22],
    [0.105, 0.28], [0.08, 0.33], [0.05, 0.38], [0.022, 0.43], [0.0, 0.46],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  const conchGeo = new THREE.LatheGeometry(conchPts, 18);
  conchGeo.translate(0, -0.1, 0);
  conchGeo.rotateX(0.55);
  const conchMat = injectCaustics(new THREE.MeshStandardMaterial({
    map: conchTexture(), roughness: 0.55, metalness: 0.08,
  }));

  const urchinBodyGeo = new THREE.SphereGeometry(0.17, 12, 9);
  const urchinSpineGeo = urchinSpineGeometry();
  const urchinMat = injectCaustics(new THREE.MeshStandardMaterial({ color: 0x2d1c40, roughness: 0.65, metalness: 0.05 }));
  const spineMat = injectCaustics(new THREE.MeshStandardMaterial({ color: 0x1d1229, roughness: 0.55, metalness: 0.1 }));

  const geos = { abalone: abaloneGeo, conch: conchGeo, urchin: urchinBodyGeo };
  const mats = { abalone: abaloneMat, conch: conchMat, urchin: urchinMat };

  let items = [];
  let nextId = 1;

  function buildMesh(item) {
    const grp = new THREE.Group();
    const k = item.kind;
    const body = new THREE.Mesh(geos[k], mats[k]);
    if (k === 'urchin') {
      const sp = new THREE.Mesh(urchinSpineGeo, spineMat);
      body.add(sp);
    }
    grp.add(body);
    if (k === 'abalone') {
      const rim = new THREE.Mesh(rimGeo, rimMat);
      rim.position.y = 0.015;
      grp.add(rim);
      body.rotation.x = -0.18;
      if (item.juvenile) {
        const ring = new THREE.Mesh(ringGeo, ringMat);
        ring.position.y = 0.03;
        ring.rotation.x = -0.18;
        grp.add(ring);
      }
    }
    if (item.juvenile) grp.scale.setScalar(0.55);
    grp.position.copy(item.pos);
    grp.rotation.y = item.seedRot;
    if (k === 'urchin') grp.position.y += 0.17;
    if (k === 'conch') grp.position.y += 0.06;
    return grp;
  }

  function clear() {
    for (const it of items) root.remove(it.mesh);
    items = [];
  }

  // Spawn one dive's catch. Anchors are chosen by depth band:
  //   deep (≥ 12 m): sea urchins      mid (5–12 m): abalone + conch      shallow (< 5 m): conch + abalone
  function spawnDive(dive) {
    clear();
    const rng = mulberry32(7001 + dive * 7919);
    const pool = [...world.anchors, ...world.floorAnchors]
      .filter((p) => p.y < -1.6 && p.y > -26.5 && p.z < 25)
      .map((p) => ({ p, depth: -p.y }))
      .sort(() => rng() - 0.5);

    const used = new Set();
    const take = (filterFn, n) => {
      const out = [];
      for (const a of pool) {
        if (out.length >= n) break;
        if (used.has(a)) continue;
        if (filterFn(a)) { used.add(a); out.push(a); }
      }
      return out;
    };
    const deep = take((a) => a.depth >= 12, 8);
    const mid = take((a) => a.depth >= 5 && a.depth < 12, 12);
    const shallow = take((a) => a.depth < 5, 8);

    const plan = [];
    deep.forEach((a) => plan.push([a, 'urchin']));
    mid.forEach((a, i) => plan.push([a, i < 8 ? 'abalone' : 'conch']));
    shallow.forEach((a, i) => plan.push([a, i < 4 ? 'conch' : 'abalone']));

    for (const [a, kind] of plan.slice(0, ITEMS_PER_DIVE)) {
      const juvenile = rng() < JUVENILE_CHANCE;
      const pos = a.p.clone().add(new THREE.Vector3((rng() - 0.5) * 0.3, 0.0, (rng() - 0.5) * 0.3));
      const item = {
        id: nextId++,
        kind,
        juvenile,
        value: KINDS[kind].value,
        pry: KINDS[kind].pry * (juvenile ? 0.7 : 1),
        pos,
        depth: a.depth,
        alive: true,
        seedRot: rng() * Math.PI * 2,
      };
      item.mesh = buildMesh(item);
      root.add(item.mesh);
      items.push(item);
    }
    return items;
  }

  // Nearest valid target within reach and inside the aim cone.
  const _v = new THREE.Vector3();
  function findAim(camPos, camDir, preferred) {
    let best = null, bestScore = -1;
    // finish a pry that is already under way instead of flickering between neighbours
    if (preferred && preferred.alive) {
      _v.copy(preferred.pos).sub(camPos);
      const dd = _v.length();
      if (dd <= 2.8 && dd > 0.05 && _v.dot(camDir) / dd >= Math.cos(13 * Math.PI / 180)) return preferred;
    }
    for (const it of items) {
      if (!it.alive) continue;
      _v.copy(it.pos).sub(camPos);
      const d = _v.length();
      if (d > 2.8 || d < 0.05) continue;
      const c = _v.dot(camDir) / d;
      if (c < Math.cos(13 * Math.PI / 180)) continue;
      const score = c - d * 0.03;
      if (score > bestScore) { bestScore = score; best = it; }
    }
    return best;
  }

  function collect(it) {
    if (!it.alive) return null;
    it.alive = false;
    root.remove(it.mesh);
    const points = it.juvenile ? JUVENILE_PENALTY : it.value;
    return { id: it.id, kind: it.kind, juvenile: it.juvenile, points };
  }

  // Camera pose to stand in front of an item and look at it (debug / tests).
  function aimPose(it) {
    const dir = new THREE.Vector3(0.45, 0.55, 0.7).normalize();
    const pos = it.pos.clone().addScaledVector(dir, 1.75);
    pos.y = Math.max(pos.y, world.floorY(pos.x, pos.z) + 0.65);
    return { pos, target: it.pos.clone() };
  }

  function list() {
    return items.map((it) => ({
      id: it.id, kind: it.kind, juvenile: it.juvenile, value: it.value,
      alive: it.alive, pos: [it.pos.x, it.pos.y, it.pos.z], depth: it.depth,
    }));
  }

  function counts() {
    const c = { abalone: 0, conch: 0, urchin: 0, juvenile: 0, alive: 0 };
    for (const it of items) if (it.alive) { c[it.kind]++; if (it.juvenile) c.juvenile++; c.alive++; }
    return c;
  }

  return { spawnDive, clear, findAim, collect, aimPose, list, counts, get items() { return items; } };
}
