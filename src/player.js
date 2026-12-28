// First-person freediver: look, swim physics, floor/bound collision, surface bobbing.
import * as THREE from 'three';
import { PLAYER, START } from './config.js';
import { clamp, damp } from './util.js';
import { floorHeight } from './world.js';

export function createPlayer(camera) {
  const state = {
    pos: new THREE.Vector3(START.x, 0.4, START.z),
    vel: new THREE.Vector3(),
    yaw: 0,
    pitch: -0.04,
    roll: 0,
    prevY: 0.4,
    sprinting: false,
    depth: 0,
  };
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const keys = new Set();
  const touch = { x: 0, y: 0, up: 0, down: 0, sprint: false };

  const _fwd = new THREE.Vector3();
  const _right = new THREE.Vector3();
  const _target = new THREE.Vector3();

  function setKey(code, down) {
    if (down) keys.add(code); else keys.delete(code);
  }
  function clearKeys() {
    keys.clear();
    touch.x = touch.y = touch.up = touch.down = 0;
    touch.sprint = false;
  }

  function look(dx, dy) {
    state.yaw -= dx * PLAYER.lookSens;
    state.pitch -= dy * PLAYER.lookSens;
    state.pitch = clamp(state.pitch, -PLAYER.pitchMax, PLAYER.pitchMax);
  }

  function setLook(yaw, pitch) {
    state.yaw = yaw;
    state.pitch = clamp(pitch, -PLAYER.pitchMax, PLAYER.pitchMax);
  }

  function reset(seaLevel) {
    state.pos.set(START.x, seaLevel + PLAYER.eyeAbove, START.z);
    state.prevY = state.pos.y;
    state.vel.set(0, 0, 0);
    state.yaw = 0;
    state.pitch = -0.06;
    state.roll = 0;
    state.depth = 0;
    applyCamera(0);
  }

  function applyCamera(t) {
    camera.position.copy(state.pos);
    camera.rotation.order = 'YXZ';
    camera.rotation.set(state.pitch, state.yaw, reducedMotion.matches ? 0 : state.roll + Math.sin(t * 0.7) * 0.006);
  }

  // Returns 'up' when the eye breaks the surface, 'down' when it goes under, else null.
  function update(dt, t, env) {
    const { seaLevel, curX = 0, curZ = 0 } = env;

    // arrow keys turn (works without pointer lock)
    if (keys.has('ArrowLeft')) state.yaw += PLAYER.arrowTurn * dt;
    if (keys.has('ArrowRight')) state.yaw -= PLAYER.arrowTurn * dt;
    if (keys.has('ArrowUp')) state.pitch += PLAYER.arrowTurn * 0.7 * dt;
    if (keys.has('ArrowDown')) state.pitch -= PLAYER.arrowTurn * 0.7 * dt;
    state.pitch = clamp(state.pitch, -PLAYER.pitchMax, PLAYER.pitchMax);

    const cp = Math.cos(state.pitch), sp = Math.sin(state.pitch);
    const sy = Math.sin(state.yaw), cy = Math.cos(state.yaw);
    _fwd.set(-sy * cp, sp, -cy * cp);
    _right.set(cy, 0, -sy);

    let f = (keys.has('KeyW') ? 1 : 0) - (keys.has('KeyS') ? 1 : 0) + touch.y;
    let s = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0) + touch.x;
    let u = (keys.has('Space') ? 1 : 0) - (keys.has('KeyC') ? 1 : 0) + touch.up - touch.down;
    f = clamp(f, -1, 1); s = clamp(s, -1, 1); u = clamp(u, -1, 1);

    const moving = Math.abs(f) + Math.abs(s) + Math.abs(u) > 0.15;
    state.sprinting = moving && (keys.has('ShiftLeft') || keys.has('ShiftRight') || touch.sprint);
    const speed = PLAYER.speed * (state.sprinting ? PLAYER.sprintMult : 1);

    _target.set(0, 0, 0);
    _target.addScaledVector(_fwd, f * speed);
    _target.addScaledVector(_right, s * speed);
    _target.y += u * PLAYER.vertical * (state.sprinting ? 1.15 : 1);

    const k = damp(dt, PLAYER.drag);
    state.vel.x += (_target.x - state.vel.x) * k;
    state.vel.y += (_target.y - state.vel.y) * k;
    state.vel.z += (_target.z - state.vel.z) * k;

    const prevY = state.pos.y;
    // current only pushes underwater
    if (prevY < seaLevel) {
      state.vel.x += curX * dt;
      state.vel.z += curZ * dt;
    }
    state.pos.addScaledVector(state.vel, dt);

    // soft boundary
    const rh = Math.hypot(state.pos.x, state.pos.z);
    if (rh > PLAYER.bound) {
      const kk = PLAYER.bound / rh;
      state.pos.x *= kk; state.pos.z *= kk;
      state.vel.x *= 0.4; state.vel.z *= 0.4;
    }

    // sea floor
    const fy = floorHeight(state.pos.x, state.pos.z) + PLAYER.minFloor;
    if (state.pos.y < fy) { state.pos.y = fy; if (state.vel.y < 0) state.vel.y = 0; }

    // surface: float with a gentle bob, report crossings
    let crossed = null;
    const surfLine = seaLevel + 0.06;
    if (state.pos.y >= surfLine) {
      if (prevY < surfLine) crossed = 'up';
      // Let downward input accumulate across frames until the eye submerges.
      if (_target.y >= 0 || crossed === 'up') {
        const bob = reducedMotion.matches ? 0 : Math.sin(t * 1.3) * 0.05;
        state.pos.y = Math.max(fy, seaLevel + PLAYER.eyeAbove + bob);
        state.vel.y = 0;
      }
    } else if (prevY >= surfLine) {
      crossed = 'down';
    }

    state.depth = Math.max(0, seaLevel - state.pos.y);
    state.prevY = prevY;

    const targetRoll = -s * 0.032;
    state.roll += (targetRoll - state.roll) * damp(dt, 4.5);
    applyCamera(t);
    return crossed;
  }

  function getForward(out) {
    return camera.getWorldDirection(out);
  }

  return { state, keys, touch, setKey, clearKeys, look, setLook, reset, update, getForward };
}
