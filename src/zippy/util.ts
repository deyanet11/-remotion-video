import { Easing, interpolate } from "remotion";
import * as THREE from "three";

export type V3 = [number, number, number];

export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));

export const ease = Easing.bezier(0.45, 0, 0.25, 1);
export const easeOut = Easing.bezier(0.15, 0.85, 0.35, 1);
export const easeIn = Easing.bezier(0.55, 0, 0.9, 0.4);
export const backOut = Easing.back(1.8);

/** Piecewise keyframes: [[frame, value], ...] with smooth easing between keys. */
export const kf = (
  f: number,
  keys: [number, number][],
  easing: (t: number) => number = ease,
): number => {
  if (f <= keys[0][0]) return keys[0][1];
  for (let i = 0; i < keys.length - 1; i++) {
    const [f0, v0] = keys[i];
    const [f1, v1] = keys[i + 1];
    if (f <= f1) {
      return interpolate(f, [f0, f1], [v0, v1], {
        easing,
        extrapolateLeft: "clamp",
        extrapolateRight: "clamp",
      });
    }
  }
  return keys[keys.length - 1][1];
};

export const kv = (
  f: number,
  keys: [number, V3][],
  easing: (t: number) => number = ease,
): V3 => [0, 1, 2].map((i) =>
  kf(
    f,
    keys.map(([k, v]) => [k, v[i]] as [number, number]),
    easing,
  ),
) as V3;

export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const lerpV = (a: V3, b: V3, t: number): V3 => [
  lerp(a[0], b[0], t),
  lerp(a[1], b[1], t),
  lerp(a[2], b[2], t),
];
export const addV = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];

/** 0..1 progress inside [a,b] with easing */
export const prog = (f: number, a: number, b: number, e = ease) =>
  interpolate(f, [a, b], [0, 1], {
    easing: e,
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

/** damped spring response starting at frame f0 (0 -> 1 with overshoot) */
export const springAt = (f: number, f0: number, freq = 0.45, damp = 0.12) => {
  if (f < f0) return 0;
  const t = f - f0;
  return 1 - Math.exp(-damp * t) * Math.cos(freq * t);
};

/** decaying wobble starting at f0 */
export const wobble = (f: number, f0: number, amp = 1, freq = 0.9, damp = 0.15) => {
  if (f < f0) return 0;
  const t = f - f0;
  return amp * Math.exp(-damp * t) * Math.sin(freq * t);
};

export const mulberry32 = (seed: number) => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

/** smooth pseudo-noise for camera shake / idle motion */
export const noise1 = (t: number, seed = 0) =>
  Math.sin(t * 1.7 + seed) * 0.5 +
  Math.sin(t * 2.9 + seed * 2.1) * 0.3 +
  Math.sin(t * 5.3 + seed * 3.7) * 0.2;

/** Blink: returns 0..1 closure for blinks at given frames */
export const blinkAt = (f: number, frames: number[]) => {
  let v = 0;
  for (const b of frames) {
    const d = Math.abs(f - b);
    if (d < 3) v = Math.max(v, 1 - d / 3);
  }
  return v;
};

// ---------- matrices ----------
const _m = new THREE.Matrix4();
export const mTRS = (
  pos: V3,
  rot: V3 = [0, 0, 0],
  scale: V3 = [1, 1, 1],
): THREE.Matrix4 =>
  new THREE.Matrix4().compose(
    new THREE.Vector3(...pos),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)),
    new THREE.Vector3(...scale),
  );
export const mMul = (...ms: THREE.Matrix4[]) => {
  const out = new THREE.Matrix4();
  for (const m of ms) out.multiply(m);
  return out;
};
export const applyM = (m: THREE.Matrix4, p: V3): V3 => {
  const v = new THREE.Vector3(...p).applyMatrix4(m);
  return [v.x, v.y, v.z];
};
export const invApply = (m: THREE.Matrix4, p: V3): V3 => {
  _m.copy(m).invert();
  const v = new THREE.Vector3(...p).applyMatrix4(_m);
  return [v.x, v.y, v.z];
};

export type ArmSolve = {
  upper: THREE.Quaternion; // relative to shoulder frame
  fore: THREE.Quaternion; // relative to upper arm frame
  hand: V3; // in shoulder frame
};

/**
 * Two-bone IK in the shoulder's local frame. Bones rest pointing -Y.
 * pole: direction the elbow should bend toward (shoulder frame).
 */
export const solveArm = (target: V3, a: number, b: number, pole: V3): ArmSolve => {
  const t = new THREE.Vector3(...target);
  let d = t.length();
  const maxD = a + b - 0.002;
  const minD = Math.abs(a - b) + 0.02;
  if (d < 1e-5) t.set(0, -1, 0);
  const dir = t.clone().normalize();
  d = clamp(d, minD, maxD);
  const cosA = clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1);
  const angA = Math.acos(cosA);
  // bend plane
  const p = new THREE.Vector3(...pole);
  const side = p.sub(dir.clone().multiplyScalar(p.dot(dir)));
  if (side.lengthSq() < 1e-6) side.set(0, 0, -1);
  side.normalize();
  const upperDir = dir
    .clone()
    .multiplyScalar(Math.cos(angA))
    .add(side.clone().multiplyScalar(Math.sin(angA)))
    .normalize();
  const elbow = upperDir.clone().multiplyScalar(a);
  const hand = dir.clone().multiplyScalar(d);
  const foreDirW = hand.clone().sub(elbow).normalize();
  const down = new THREE.Vector3(0, -1, 0);
  const upper = new THREE.Quaternion().setFromUnitVectors(down, upperDir);
  const foreLocal = foreDirW.clone().applyQuaternion(upper.clone().invert());
  const fore = new THREE.Quaternion().setFromUnitVectors(down, foreLocal);
  return { upper, fore, hand: [hand.x, hand.y, hand.z] };
};
