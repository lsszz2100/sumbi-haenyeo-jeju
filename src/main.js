// SUMBI — The Breath of Jeju: bootstrap, game loop and state machine.
import * as THREE from 'three';
import {
  DAY_DIVES, TIDES, KINDS, BREATH, TEWAK, PLAYER, RANKS, COLORS, BEST_KEY,
} from './config.js';
import { clamp, lerp, damp, mulberry32 } from './util.js';
import { shared, createWater, createGodRays } from './water.js';
import { createWorld } from './world.js';
import { createItems } from './items.js';
import { createCreatures } from './creatures.js';
import { createPlayer } from './player.js';
import { createAudio } from './audio.js';
import { createUI } from './ui.js';
import { getLang, toggleLang, t } from './i18n.js';

// ---------------------------------------------------------------------------
// Renderer / scene
// ---------------------------------------------------------------------------
const canvas = document.getElementById('scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(PLAYER.fovAir, window.innerWidth / window.innerHeight, 0.08, 420);
scene.fog = new THREE.FogExp2(COLORS.fogAir, 0.0032);

const quality = { value: 'auto' };
function applyQuality() {
  const dpr = window.devicePixelRatio || 1;
  const pr = quality.value === 'low' ? Math.min(1, dpr) : quality.value === 'high' ? Math.min(dpr, 2) : Math.min(dpr, 1.5);
  const width = Math.max(1, window.innerWidth);
  const height = Math.max(1, window.innerHeight);
  renderer.setDrawingBufferSize(width, height, pr);
  if (camera.aspect !== width / height) {
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }
}
applyQuality();
window.addEventListener('resize', applyQuality);

// ---------------------------------------------------------------------------
// World objects
// ---------------------------------------------------------------------------
const world = createWorld(scene, renderer);
createWater(scene);
const godrays = createGodRays(scene, mulberry32(99));
const items = createItems(scene, world);
const creatures = createCreatures(scene);
const player = createPlayer(camera);
const audio = createAudio();
const ui = createUI();

const fogAirColor = new THREE.Color(COLORS.fogAir);
const fogDeepColor = new THREE.Color(COLORS.fogDeep);
const bgDeepColor = new THREE.Color(0x063b4c);

// ---------------------------------------------------------------------------
// Game state
// ---------------------------------------------------------------------------
const G = {
  mode: 'title',          // title | diving | surfaced | blackout | paused | summary
  prevMode: null,
  dive: 0,
  breath: 100,
  total: 0,
  pending: { count: 0, points: 0 },
  rating: null,
  banked: false,
  surfacedThisDive: false,
  results: [],
  pry: { item: null, t: 0 },
  blackoutT: 0,
  restT: 0,
  time: 0,
  timeScale: 1,
  frozenBreath: false,
  seaLevel: TIDES[0].level,
  uUnder: 0,
  hbT: 0,
  bubbleT: 1.5,
  outT: 0,
  firstHarvest: false,
  fps: 60,
  best: 0,
  lockedAt: 0,
  wasLocked: false,
};

function loadBest() {
  try {
    const best = JSON.parse(localStorage.getItem(BEST_KEY));
    if (Number.isSafeInteger(best?.score) && best.score >= 0) return best;
  } catch { /* Private mode or malformed storage. */ }
  return { score: 0 };
}
function saveBest(score) {
  try { localStorage.setItem(BEST_KEY, JSON.stringify({ score, date: new Date().toISOString().slice(0, 10) })); } catch { /* private mode */ }
}

const _fwd = new THREE.Vector3();
const _tmp = new THREE.Vector3();

const currents = TIDES.map((tide, index) => {
  const c = tide.current * 0.75;
  const ang = 0.7 + index * 1.37;
  return { seaLevel: tide.level, curX: Math.cos(ang) * c, curZ: Math.sin(ang) * c };
});

function ratingFor(breath) {
  if (breath >= 40) return { key: 'leisurely', mult: 1.0, en: 'Leisurely', ko: '여유' };
  if (breath >= 20) return { key: 'golden', mult: 1.5, en: 'Golden Sumbi', ko: '황금 숨비' };
  return { key: 'edge', mult: 1.25, en: "Razor's Edge", ko: '아슬아슬' };
}
const ratingLabel = (r) => (getLang() === 'ko' ? r.ko : r.en);

// ---------------------------------------------------------------------------
// Flow
// ---------------------------------------------------------------------------
function setMode(mode) {
  G.mode = mode;
  ui.setMode(mode);
}

function showTitle() {
  clearInput();
  if (document.pointerLockElement === canvas) document.exitPointerLock();
  audio.setUnderwater(false);
  godrays.group.visible = false;
  world.hemi.intensity = 0.5;
  scene.environmentIntensity = 0.55;
  setMode('title');
  ui.showScreen('title');
  ui.setBadge(null);
  ui.refreshI18n();
  ui.setSettings({ quality: quality.value, lang: getLang(), sound: audio.isEnabled() });
  G.best = loadBest().score || 0;
  ui.setBest(G.best);
  G.dive = 0;
  G.seaLevel = TIDES[0].level;
  items.clear();
  G.breath = 100;
  G.uUnder = 0;
  shared.uSeaLevel.value = G.seaLevel;
}

function startDay() {
  audio.resume();
  G.dive = 0;
  G.total = 0;
  G.pending = { count: 0, points: 0 };
  G.rating = null;
  G.banked = false;
  G.surfacedThisDive = false;
  G.results = [];
  G.pry = { item: null, t: 0 };
  G.blackoutT = 0;
  G.restT = 0;
  G.lastCrossed = null;
  G.firstHarvest = false;
  G.uUnder = G.outT = 0;
  G.hbT = 0;
  G.bubbleT = 1.5;
  G.breath = 100;
  G.seaLevel = TIDES[0].level;
  shared.uSeaLevel.value = G.seaLevel;
  items.spawnDive(0);
  player.reset(G.seaLevel);
  clearInput();
  G.lockedAt = performance.now();
  ui.el.hints.classList.remove('dim');
  ui.showScreen(null);
  setMode('diving');
  ui.setBadge(null);
  audio.setUnderwater(false);
  audio.tide();
  ui.toast(t('toast.tide', { tide: TIDES[0].en, ko: TIDES[0].ko }), 2.6);
  document.body.classList.remove('blackout');
  requestPointerLock();
}

function advanceDive(fromBlackout = false) {
  if (G.dive + 1 >= DAY_DIVES) { showSummary(); return; }
  const oldLevel = G.seaLevel;
  G.dive += 1;
  G.lastCrossed = null;
  G.seaLevel = TIDES[G.dive].level;
  shared.uSeaLevel.value = G.seaLevel;
  items.spawnDive(G.dive);
  G.pending = { count: 0, points: 0 };
  G.rating = null;
  G.banked = false;
  G.surfacedThisDive = false;
  G.pry = { item: null, t: 0 };
  G.restT = 0;
  G.breath = 100;
  if (!fromBlackout && player.state.pos.y >= oldLevel + 0.06) {
    // A floating player follows the tide without triggering a new crossing.
    player.state.pos.y += G.seaLevel - oldLevel;
    player.state.prevY = camera.position.y = player.state.pos.y;
  }
  if (fromBlackout) {
    player.reset(G.seaLevel);
    document.body.classList.remove('blackout');
  }
  setMode('diving');
  ui.setBadge(null);
  audio.tide();
  ui.toast(t('toast.tide', { tide: TIDES[G.dive].en, ko: TIDES[G.dive].ko }), 2.6);
}

function startBlackout() {
  clearInput();
  // A blackout after banking cannot overwrite the finalized dive result.
  if (!G.banked) G.results[G.dive] = {
    dive: G.dive, tide: TIDES[G.dive], ratingKey: 'blackout', ratingEn: 'Blackout', ratingKo: '흑잠',
    mult: 0, items: 0, points: 0, lost: G.pending.points,
  };
  G.pending = { count: 0, points: 0 };
  G.rating = null;
  G.pry = { item: null, t: 0 };
  G.blackoutT = 0;
  setMode('blackout');
  audio.blackout();
  ui.setBadge(null);
  ui.toast(t('toast.blackout'), 3.4);
}

function onSurfaceUp() {
  if (!playing()) return;
  if (G.breath <= 0) return startBlackout();
  setMode('surfaced');
  audio.splash();
  creatures.spawnBubbles(camera.position, 14, 0.7, 1.1);
  ui.flash();
  if (!G.surfacedThisDive) {
    G.surfacedThisDive = true;
    G.rating = ratingFor(G.breath);
    const key = G.rating.key === 'golden' ? 'toast.golden' : G.rating.key === 'edge' ? 'toast.edge' : 'toast.leisurely';
    ui.toast(t(key), 2.4);
    audio.sumbi();
  }
}

function onDiveDown() {
  if (G.mode === 'surfaced') setMode('diving');
  audio.dive();
  audio.bubbles();
}

function bankNow() {
  if (!playing()) return false;
  if (G.banked || !G.surfacedThisDive) return false;
  if (player.state.pos.y < G.seaLevel + 0.02) return false;
  if (Math.hypot(player.state.pos.x - TEWAK.x, player.state.pos.z - TEWAK.z) > TEWAK.bankRadius) return false;
  const mult = G.rating ? G.rating.mult : 1.0;
  const pts = Math.round(G.pending.points * mult);
  G.total += pts;
  G.results[G.dive] = {
    dive: G.dive, tide: TIDES[G.dive],
    ratingKey: G.rating ? G.rating.key : 'leisurely',
    ratingEn: G.rating ? G.rating.en : 'Leisurely',
    ratingKo: G.rating ? G.rating.ko : '여유',
    mult, items: G.pending.count, points: pts,
  };
  G.banked = true;
  G.pry = { item: null, t: 0 };
  G.restT = 0;
  G.pending = { count: 0, points: 0 };
  audio.bank();
  const r = G.rating ? ratingLabel(G.rating) : ratingLabel(ratingFor(100));
  const mTxt = mult === 1 ? '1' : String(mult);
  ui.toast(t('toast.bank', { p: pts, m: mTxt, r }), 2.8);
  return true;
}

function doCollect(it) {
  const res = items.collect(it);
  if (!res) return null;
  if (res.juvenile) {
    G.pending.points = Math.max(0, G.pending.points + res.points);
    ui.toast(t('toast.juvenile'), 2.6);
    audio.juvenilePenalty();
  } else {
    G.pending.points += res.points;
    G.pending.count += 1;
    audio.harvest();
    audio.pryClack(KINDS[it.kind].clack);
    creatures.spawnBubbles(it.pos, 10, 0.35, 0.9);
    if (!G.firstHarvest) { G.firstHarvest = true; ui.hideHints(); }
  }
  G.pry = { item: null, t: 0 };
  return res;
}

function showSummary() {
  clearInput();
  audio.setUnderwater(false);
  document.body.classList.remove('blackout');
  const rows = [];
  for (let d = 0; d < DAY_DIVES; d++) {
    rows.push(G.results[d] || {
      dive: d, tide: TIDES[d], ratingKey: 'leisurely', ratingEn: 'Leisurely', ratingKo: '여유', mult: 1, items: 0, points: 0,
    });
  }
  const prev = loadBest().score || 0;
  const newBest = G.total > prev;
  if (newBest) { saveBest(G.total); G.best = G.total; }
  const rank = RANKS.find((r) => G.total < r.max) || RANKS[RANKS.length - 1];
  ui.setSummary({ rows, total: G.total, rank, best: Math.max(prev, G.total), newBest });
  ui.setBest(G.best);
  ui.showScreen('summary');
  setMode('summary');
  ui.setBadge(null);
  if (document.pointerLockElement) document.exitPointerLock();
}

function requestPointerLock() {
  if (isTouch) return;
  try { if (document.pointerLockElement !== canvas) canvas.requestPointerLock?.()?.catch(() => {}); } catch { /* ignore */ }
}

function pauseGame() {
  if (G.mode !== 'diving' && G.mode !== 'surfaced') return;
  G.wasLocked = false;
  G.prevMode = G.mode;
  clearInput();
  setMode('paused');
  ui.showScreen('pause');
  if (document.pointerLockElement) document.exitPointerLock();
}
function resumeGame() {
  if (G.mode !== 'paused') return;
  setMode(G.prevMode || 'diving');
  ui.showScreen(null);
  requestPointerLock();
}

// ---------------------------------------------------------------------------
// Input
// ---------------------------------------------------------------------------
const isTouch = (typeof matchMedia !== 'undefined') && matchMedia('(pointer: coarse)').matches;
if (isTouch) ui.setTouchVisible(true);
document.querySelector('[data-pause]').addEventListener('click', pauseGame);

function playing() {
  return G.mode === 'diving' || G.mode === 'surfaced';
}

function clearInput() {
  player.clearKeys();
  joyId = lookId = null;
  knob.style.transform = '';
}

window.addEventListener('keydown', (e) => {
  if (!playing() && e.code !== 'Escape' && e.code !== 'KeyP') return;
  if (playing() && e.code.startsWith('Arrow')) e.preventDefault();
  if (e.repeat) { if (['Space', 'KeyE', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyC'].includes(e.code)) e.preventDefault(); return; }
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  if (e.code === 'Escape' || e.code === 'KeyP') {
    if (!document.getElementById('screen-howto').hidden) backFromHowto();
    else if (G.mode === 'paused') resumeGame();
    else if (G.mode === 'diving' || G.mode === 'surfaced') pauseGame();
    return;
  }
  if (e.code === 'KeyF' && (G.mode === 'diving' || G.mode === 'surfaced') && player.state.pos.y >= G.seaLevel) {
    audio.sumbi();
    creatures.spawnBubbles(_tmp.copy(camera.position).setY(G.seaLevel + 0.02), 10, 0.5, 0.5);
    return;
  }
  if (playing()) player.setKey(e.code, true);
});
window.addEventListener('keyup', (e) => { player.setKey(e.code, false); });
window.addEventListener('blur', clearInput);

document.addEventListener('mousemove', (e) => {
  if (document.pointerLockElement === canvas && (G.mode === 'diving' || G.mode === 'surfaced')) {
    // browsers sometimes deliver one huge synthetic movement right after the lock — ignore spikes
    if (performance.now() - G.lockedAt < 250) return;
    if (Math.abs(e.movementX) > 220 || Math.abs(e.movementY) > 220) return;
    player.look(e.movementX, e.movementY);
  }
});
canvas.addEventListener('click', () => {
  audio.resume();
  if ((G.mode === 'diving' || G.mode === 'surfaced') && !isTouch) requestPointerLock();
});
document.addEventListener('pointerlockchange', () => {
  if (document.pointerLockElement === canvas && !playing() && G.mode !== 'blackout') {
    document.exitPointerLock();
    return;
  }
  if (!document.pointerLockElement && (G.mode === 'diving' || G.mode === 'surfaced') && !isTouch && G.wasLocked) pauseGame();
  G.wasLocked = !!document.pointerLockElement;
  if (G.wasLocked) G.lockedAt = performance.now();
});
document.addEventListener('visibilitychange', () => { if (document.hidden) pauseGame(); });

// ---- touch: joystick (left) + look drag (right) + buttons -----------------
const joy = document.getElementById('joy');
const knob = document.getElementById('joy-knob');
let joyId = null, lookId = null, lookX = 0, lookY = 0;
function joyMove(e) {
  const r = joy.getBoundingClientRect();
  if (!r.width || !r.height) return;
  let dx = (e.clientX - (r.left + r.width / 2)) / (r.width / 2);
  let dy = (e.clientY - (r.top + r.height / 2)) / (r.height / 2);
  const len = Math.hypot(dx, dy);
  if (len > 1) { dx /= len; dy /= len; }
  player.touch.x = dx;
  player.touch.y = -dy;
  knob.style.transform = `translate(${dx * 34}px, ${dy * 34}px)`;
}
joy.addEventListener('pointerdown', (e) => { joyId = e.pointerId; joy.setPointerCapture(e.pointerId); joyMove(e); e.preventDefault(); });
joy.addEventListener('pointermove', (e) => { if (e.pointerId === joyId) joyMove(e); });
const joyEnd = (e) => { if (e.pointerId === joyId) { joyId = null; player.touch.x = 0; player.touch.y = 0; knob.style.transform = ''; } };
joy.addEventListener('pointerup', joyEnd);
joy.addEventListener('pointercancel', joyEnd);
joy.addEventListener('lostpointercapture', joyEnd);

canvas.addEventListener('pointerdown', (e) => {
  if (!playing() || e.pointerType !== 'touch') return;
  if (e.clientX > window.innerWidth * 0.42) { lookId = e.pointerId; lookX = e.clientX; lookY = e.clientY; }
});
canvas.addEventListener('pointermove', (e) => {
  if (e.pointerType === 'touch' && e.pointerId === lookId) {
    player.look((e.clientX - lookX) * 2.2, (e.clientY - lookY) * 2.2);
    lookX = e.clientX; lookY = e.clientY;
  }
});
const lookEnd = (e) => { if (e.pointerId === lookId) lookId = null; };
canvas.addEventListener('pointerup', lookEnd);
canvas.addEventListener('pointercancel', lookEnd);

function bindHold(id, on, off) {
  const b = document.getElementById(id);
  if (!b) return;
  b.addEventListener('pointerdown', (e) => { e.preventDefault(); b.setPointerCapture?.(e.pointerId); on(); });
  b.addEventListener('pointerup', (e) => { e.preventDefault(); off(); });
  b.addEventListener('pointercancel', () => off());
  b.addEventListener('lostpointercapture', off);
}
bindHold('t-up', () => { player.touch.up = 1; }, () => { player.touch.up = 0; });
bindHold('t-down', () => { player.touch.down = 1; }, () => { player.touch.down = 0; });
bindHold('t-pry', () => { player.keys.add('KeyE'); }, () => { player.keys.delete('KeyE'); });
bindHold('t-sprint', () => { player.touch.sprint = true; }, () => { player.touch.sprint = false; });
document.getElementById('t-whistle')?.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  if (player.state.pos.y >= G.seaLevel) audio.sumbi();
});

// ---- UI buttons -----------------------------------------------------------
document.getElementById('btn-dive').addEventListener('click', () => { audio.resume(); audio.click(); startDay(); });
document.getElementById('btn-howto').addEventListener('click', () => openHowto('title'));
document.getElementById('btn-howto-close').addEventListener('click', backFromHowto);
document.getElementById('btn-quality').addEventListener('click', () => {
  audio.click();
  quality.value = quality.value === 'auto' ? 'low' : quality.value === 'low' ? 'high' : 'auto';
  applyQuality();
  ui.setSettings({ quality: quality.value, lang: getLang(), sound: audio.isEnabled() });
});
document.getElementById('btn-lang').addEventListener('click', () => {
  audio.click();
  toggleLang();
  ui.refreshI18n();
  ui.setSettings({ quality: quality.value, lang: getLang(), sound: audio.isEnabled() });
  ui.setBest(G.best);
  if (playing() || G.mode === 'paused') ui.setBadge(G.rating);
});
document.getElementById('btn-sound').addEventListener('click', () => {
  audio.resume();
  audio.setEnabled(!audio.isEnabled());
  if (audio.isEnabled()) audio.click();
  ui.setSettings({ quality: quality.value, lang: getLang(), sound: audio.isEnabled() });
});
document.getElementById('btn-resume').addEventListener('click', () => { audio.click(); resumeGame(); });
document.getElementById('btn-restart').addEventListener('click', () => { audio.click(); startDay(); });
document.getElementById('btn-pause-howto').addEventListener('click', () => openHowto('pause'));
document.getElementById('btn-pause-home').addEventListener('click', () => { audio.click(); showTitle(); });
document.getElementById('btn-again').addEventListener('click', () => { audio.click(); startDay(); });
document.getElementById('btn-home').addEventListener('click', () => { audio.click(); showTitle(); });

let howtoFrom = 'title';
function openHowto(from) {
  howtoFrom = from;
  ui.showScreen('howto');
  if (G.mode !== 'paused') setMode('howto');
}
function backFromHowto() {
  if (howtoFrom === 'pause' && (G.mode === 'paused' || G.mode === 'howto')) {
    setMode('paused');
    ui.showScreen('pause');
  } else {
    showTitle();
  }
}



// ---------------------------------------------------------------------------
// Per-frame update
// ---------------------------------------------------------------------------
function update(dt, time) {


  if (G.mode === 'title') {
    // slow orbit over the cove behind the title card
    const a = time * 0.045;
    camera.fov = 60;
    camera.updateProjectionMatrix();
    camera.position.set(Math.sin(a) * 26, 6.2 + Math.sin(time * 0.12) * 0.9, 14 + Math.cos(a) * 14);
    camera.lookAt(0, 0.2, 0);
    shared.uTime.value = time;
    shared.uSeaLevel.value = G.seaLevel;
    shared.uUnderwater.value = 0;
    shared.uCaustic.value = 0;
    scene.fog.color.copy(fogAirColor);
    scene.fog.density = 0.0032;
    scene.background = world.skyTex;
    world.update(dt, time, G.seaLevel);
    creatures.update(dt, time, null, G.seaLevel);
    return;
  }

  if (G.mode === 'summary' || G.mode === 'paused' || G.mode === 'howto') {
    shared.uTime.value += dt * 0.35;
    world.update(0.0001, shared.uTime.value, G.seaLevel);
    creatures.update(dt * 0.2, shared.uTime.value, null, G.seaLevel);
    return;
  }

  // ---- active dive: diving / surfaced / blackout ----
  if (playing() && G.breath <= 0) startBlackout();
  if (G.mode === 'blackout') {
    G.blackoutT += dt;
    if (G.blackoutT > 1.7) {
      G.blackoutT = 0;
      advanceDive(true);
      if (!playing()) return;
    }
  } else {
    const crossed = player.update(dt, time, currents[G.dive]);
    if (crossed) G.lastCrossed = crossed;
    if (crossed === 'up') onSurfaceUp();
    else if (crossed === 'down') onDiveDown();
  }

  // ---- breath -------------------------------------------------------------
  const above = player.state.pos.y >= G.seaLevel + 0.06;
  if (G.mode !== 'blackout' && !G.frozenBreath) {
    if (above) {
      G.breath = Math.min(100, G.breath + BREATH.refill * dt);
    } else {
      const depthForDrain = Math.max(0, player.state.depth - BREATH.depthFree);
      const drain = (BREATH.base + BREATH.perMeter * depthForDrain) * (player.state.sprinting ? BREATH.sprint : 1);
      G.breath -= drain * dt;
      if (G.breath <= 0) { G.breath = 0; startBlackout(); }
      // exhale bubbles + heartbeat
      G.bubbleT -= dt;
      if (G.bubbleT <= 0) {
        player.getForward(_fwd);
        _tmp.copy(camera.position).addScaledVector(_fwd, 0.35); _tmp.y -= 0.18;
        creatures.spawnBubbles(_tmp, 5 + Math.floor(Math.random() * 4), 0.1, 0.75);
        G.bubbleT = 2.6 + Math.random() * 1.6;
      }
      if (G.breath < BREATH.heartAt) {
        G.hbT -= dt;
        if (G.hbT <= 0) {
          audio.heartbeat((BREATH.heartAt - G.breath) / BREATH.heartAt);
          G.hbT = clamp(0.55 + G.breath / 40, 0.55, 1.1);
        }
      }
    }
  }

  // ---- aim / pry / bank / rest ---------------------------------------------
  let aim = null, prompt = null, pryFrac = 0;
  if (G.mode === 'diving' || G.mode === 'surfaced') {
    player.getForward(_fwd);
    aim = G.banked ? null : items.findAim(camera.position, _fwd, G.pry.item);
    const wantPry = player.keys.has('KeyE');
    if (aim && wantPry) {
      if (G.pry.item !== aim) { G.pry.item = aim; G.pry.t = 0; }
      G.pry.t += dt / aim.pry;
      if (G.pry.t >= 1) { doCollect(aim); aim = null; }
    } else if (G.pry.item) {
      G.pry.t -= dt * 3;
      if (G.pry.t <= 0 || G.pry.item.alive === false) G.pry = { item: null, t: 0 };
    }
    pryFrac = G.pry.item ? clamp(G.pry.t, 0, 1) : 0;
    if (G.pry.item && G.pry.item.alive === false) { G.pry = { item: null, t: 0 }; pryFrac = 0; }

    if (aim) {
      const ko = t('name.' + aim.kind);
      if (aim.juvenile) {
        prompt = { text: t('prompt.juvenile', { item: ko.toLowerCase(), ko }), warn: true };
      } else {
        prompt = { text: t('prompt.pry', { item: ko.toLowerCase(), v: aim.value, ko }), warn: false };
      }
    }
    // banked → rest prompt; else surfaced away from tewak → bank prompt
    if (G.banked) {
      if (above) prompt = { text: t('prompt.rest'), warn: false };
    } else if (G.surfacedThisDive && above) {
      const dTewak = Math.hypot(player.state.pos.x - TEWAK.x, player.state.pos.z - TEWAK.z);
      if (dTewak <= TEWAK.bankRadius) {
        bankNow();
      } else if (!aim) {
        prompt = { text: t('prompt.bank'), warn: false };
      }
    }
    // next dive once rested
    if (G.banked) {
      G.restT += dt;
      const wantsNext = player.keys.has('Space') || isTouch;
      if ((G.breath >= 99.5 && G.restT > 0.8) || (wantsNext && G.restT > 0.5)) {
        advanceDive(false);
        if (!playing()) return;
        prompt = null;
        pryFrac = 0;
      }
    }
    // boundary warning
    const rh = Math.hypot(player.state.pos.x, player.state.pos.z);
    if (rh > PLAYER.bound - 4) {
      G.outT -= dt;
      if (G.outT <= 0) { ui.toast(t('prompt.tooFar'), 1.8); G.outT = 4; }
    }
  }

  // ---- underwater atmosphere blend -----------------------------------------
  const tide = TIDES[G.dive];
  const isUnder = camera.position.y < G.seaLevel - 0.02;
  G.uUnder += ((isUnder ? 1 : 0) - G.uUnder) * damp(dt, 5.5);
  const uw = clamp(G.uUnder, 0, 1);
  shared.uTime.value = time;
  shared.uSeaLevel.value = G.seaLevel;
  shared.uUnderwater.value = uw;
  shared.uCaustic.value = uw;
  scene.fog.color.copy(fogAirColor).lerp(fogDeepColor, uw);
  scene.fog.density = lerp(0.0032, tide.fog, uw);
  scene.background = uw > 0.55 ? bgDeepColor : world.skyTex;
  scene.environmentIntensity = lerp(0.55, 0.30, uw);
  world.hemi.intensity = lerp(0.5, 0.8, uw);
  godrays.group.visible = uw > 0.001;
  godrays.mat.uniforms.uOpacity.value = uw * 0.21;
  const fovTarget = lerp(PLAYER.fovAir, PLAYER.fovWater, uw);
  if (Math.abs(camera.fov - fovTarget) > 0.05) {
    camera.fov += (fovTarget - camera.fov) * damp(dt, 4);
    camera.updateProjectionMatrix();
  }
  audio.setUnderwater(isUnder);

  world.update(dt, time, G.seaLevel);
  creatures.update(dt, time, camera.position, G.seaLevel);

  // ---- HUD ------------------------------------------------------------------
  ui.updateHUD({
    dive: G.dive, tide, breath: G.breath, depth: player.state.depth,
    total: G.total, pending: G.pending, rating: G.rating, underwater: isUnder,
    prompt, pry: pryFrac,
  });
}

// ---------------------------------------------------------------------------
// Loop
// ---------------------------------------------------------------------------
let last = performance.now();
let fpsAcc = 0, fpsN = 0;

function frame(now) {
  requestAnimationFrame(frame);
  if (document.hidden) { last = now; return; }
  let raw = (now - last) / 1000;
  last = now;
  if (!(raw > 0)) raw = 0.016;
  raw = Math.min(raw, 0.05);
  fpsAcc += raw; fpsN++;
  if (fpsAcc > 0.5) { G.fps = Math.round(fpsN / fpsAcc); fpsAcc = 0; fpsN = 0; }
  const sdt = raw * G.timeScale;
  G.time += sdt;
  try {
    update(sdt, G.time);
  } catch (err) {
    console.error('update error', err);
  }
  renderer.render(scene, camera);
}

// ---------------------------------------------------------------------------
// Debug API (?debug) for automated tests and capture
// ---------------------------------------------------------------------------
const DEBUG = /[?&]debug/.test(location.search);
if (DEBUG) {
  const D = {
    config: { seaLevel: TIDES[0].level, tides: TIDES, dayDives: DAY_DIVES, tewak: TEWAK },
    get ready() { return ready; },
    state() {
      return {
        mode: G.mode, dive: G.dive, dayDives: DAY_DIVES, tide: TIDES[G.dive],
        breath: +G.breath.toFixed(2), depth: +player.state.depth.toFixed(2),
        pending: { ...G.pending }, total: G.total,
        rating: G.rating ? G.rating.key : null, ratingMult: G.rating ? G.rating.mult : null,
        banked: G.banked, surfaced: G.surfacedThisDive,
        seaLevel: G.seaLevel,
        playerPos: [player.state.pos.x, player.state.pos.y, player.state.pos.z],
        yaw: player.state.yaw, pitch: player.state.pitch,
        itemsAlive: items.counts().alive, counts: items.counts(),
        fps: G.fps, time: G.time,
        keys: [...player.keys], pry: G.pry.item ? { id: G.pry.item.id, t: +G.pry.t.toFixed(2) } : null,
        lastCrossed: G.lastCrossed || null, prevY: +player.state.prevY.toFixed(2),
      };
    },
    getState() { return D.state(); },
    start() { startDay(); },
    teleport(x, y, z, yaw, pitch) {
      player.state.pos.set(x, y, z);
      player.state.vel.set(0, 0, 0);
      if (typeof yaw === 'number') player.state.yaw = yaw;
      if (typeof pitch === 'number') player.state.pitch = clamp(pitch, -PLAYER.pitchMax, PLAYER.pitchMax);
      player.state.prevY = y;
    },
    setLook(yaw, pitch) { player.setLook(yaw, pitch); },
    lookAt(x, y, z) {
      const p = player.state.pos;
      const dx = x - p.x, dy = y - p.y, dz = z - p.z;
      player.state.yaw = Math.atan2(-dx, -dz);
      player.state.pitch = clamp(Math.atan2(dy, Math.hypot(dx, dz)), -PLAYER.pitchMax, PLAYER.pitchMax);
      return [player.state.yaw, player.state.pitch];
    },
    school(i) {
      const t = G.time, ph = [0.2, 1.7, 3.1][i] || 0;
      const d = [[-12, -6.5, -10, 13, 9], [14, -12.5, -24, 15, 11], [-4, -18.5, -38, 17, 10]][i] || [0, -10, -20, 12, 8];
      return [d[0] + Math.sin(t * 0.07 + ph) * d[3], d[1], d[2] + Math.cos(t * 0.055 + ph * 1.3) * d[4]];
    },
    teleportToItem(kind, opts = {}) {
      const list = items.items.filter((it) => it.alive && it.kind === kind && (opts.juvenile === undefined || it.juvenile === opts.juvenile));
      const it = opts.deepest ? list.sort((a, b) => b.depth - a.depth)[0] : opts.shallowest ? list.sort((a, b) => a.depth - b.depth)[0] : list[0];
      if (!it) return null;
      return D.aimAtItem(it.id);
    },
    aimAtItem(id) {
      const it = items.items.find((x) => x.id === id && x.alive);
      if (!it) return null;
      const pose = items.aimPose(it);
      player.state.pos.copy(pose.pos);
      player.state.vel.set(0, 0, 0);
      const dx = pose.target.x - pose.pos.x, dy = pose.target.y - pose.pos.y, dz = pose.target.z - pose.pos.z;
      const horiz = Math.hypot(dx, dz);
      player.state.yaw = Math.atan2(-dx, -dz);
      player.state.pitch = clamp(Math.atan2(dy, horiz), -PLAYER.pitchMax, PLAYER.pitchMax);
      player.state.prevY = pose.pos.y;
      return { id: it.id, kind: it.kind, juvenile: it.juvenile, pos: [pose.pos.x, pose.pos.y, pose.pos.z] };
    },
    harvest(id) {
      const it = items.items.find((x) => x.id === id && x.alive);
      if (!it) return null;
      return doCollect(it);
    },
    forceSurface() {
      player.state.pos.set(TEWAK.x + 1.2, G.seaLevel + 0.34, TEWAK.z + 1.2);
      player.state.vel.set(0, 0, 0);
      onSurfaceUp();
      return D.state();
    },
    surfaceNow() { return D.forceSurface(); },
    bankNow() {
      player.state.pos.set(TEWAK.x + 1.2, G.seaLevel + 0.34, TEWAK.z + 1.2);
      const ok = bankNow();
      return { ok, state: D.state() };
    },
    forceBank() { return D.bankNow(); },
    nextDive() { advanceDive(false); return D.state(); },
    skipToSummary() { showSummary(); return D.state(); },
    resetDay() { startDay(); return D.state(); },
    setBreath(n) { G.breath = clamp(n, 0, 100); return G.breath; },
    freezeBreath(b) { G.frozenBreath = !!b; return G.frozenBreath; },
    setTimeScale(x) { G.timeScale = x; return G.timeScale; },
    setKeys(obj) { for (const k in obj) player.setKey(k, !!obj[k]); return [...player.keys]; },
    setInput(obj) { return D.setKeys(obj); },
    items() { return items.list(); },
    counts() { return items.counts(); },
    pause() { pauseGame(); },
    resume() { resumeGame(); },
    showTitle() { showTitle(); },
  };
  window.__SUMBI = D;
}

// ---------------------------------------------------------------------------
// Boot
// ---------------------------------------------------------------------------
let ready = false;
window.addEventListener('error', (e) => { console.error('SUMBI error:', e.message); });

showTitle();
requestAnimationFrame((t0) => {
  last = t0;
  frame(t0);
  // wait two frames so the first render is on screen before we declare ready
  requestAnimationFrame(() => {
    ready = true;
    document.body.dataset.mode = G.mode;
  });
});
