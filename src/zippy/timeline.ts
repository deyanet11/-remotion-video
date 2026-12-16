import * as THREE from "three";
import { BoyPose, FacePose, boyLocal, boyRig } from "./Boy";
import { CatPose, catLocal, catRig } from "./Cat";
import { CRUST_GRIP, TIP_GRIP } from "./Pizza";
import {
  V3,
  addV,
  applyM,
  blinkAt,
  clamp,
  easeIn,
  easeOut,
  kf,
  lerp,
  lerpV,
  mMul,
  noise1,
  prog,
  springAt,
  wobble,
} from "./util";

export const T = {
  grab: 92,
  contact: 101,
  pull: 122,
  harder: 182,
  release: 212,
  launch: 221,
  land: 244,
  splat: 262,
  catGo: 300,
  peel: 356,
  bite: 372,
  shock: 388,
  logo: 404,
};

const neutralFace = (): FacePose => ({
  look: [0, 0],
  lid: 0.12,
  lower: 0,
  slant: 0,
  eyeScale: 1,
  brow: 0,
  mouthOpen: 0,
  smile: 0.4,
  teeth: 0,
  blush: 0,
});

export type PizzaState = {
  pos: V3;
  quat: THREE.Quaternion;
  gap: number;
  sag: number;
  tip: boolean;
  squash: number;
};

export type Shot = { pos: V3; look: V3; fov: number; roll: number };

export type FrameState = {
  boy: BoyPose;
  cat: CatPose;
  pizza: PizzaState;
  cam: Shot;
  dust: { pos: V3; t: number }[];
  flash: number;
  crumbs: { pos: V3; t: number } | null;
};

const qFromEuler = (x: number, y: number, z: number) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z));

/** pizza frame from crust & tip grip points (world) */
const pizzaFromGrips = (C: V3, Tp: V3): { pos: V3; quat: THREE.Quaternion; gap: number } => {
  const c = new THREE.Vector3(...C);
  const t = new THREE.Vector3(...Tp);
  const d = t.clone().sub(c);
  const D = d.length();
  const u = d.normalize();
  const gap = Math.max(0, D - (TIP_GRIP - CRUST_GRIP));
  // keep slice flat: build basis with x=u, y=world up orthogonalised
  const up = new THREE.Vector3(0, 1, 0);
  const z = new THREE.Vector3().crossVectors(u, up).normalize();
  const y = new THREE.Vector3().crossVectors(z, u).normalize();
  const m = new THREE.Matrix4().makeBasis(u, y, z);
  const quat = new THREE.Quaternion().setFromRotationMatrix(m);
  // origin (split point) sits at crust grip + (0 - CRUST_GRIP) + gap/2 along u
  const origin = c.clone().add(u.clone().multiplyScalar(-CRUST_GRIP + gap / 2));
  return { pos: [origin.x, origin.y, origin.z], quat, gap };
};

const PLATE_POS: V3 = [0, 0.645, 0];
const PLATE_Q = qFromEuler(0, 0.0, 0);

// world-space point of the pizza local frame
const pizzaPoint = (pos: V3, q: THREE.Quaternion, local: V3): V3 => {
  const v = new THREE.Vector3(...local).applyQuaternion(q).add(new THREE.Vector3(...pos));
  return [v.x, v.y, v.z];
};

/** pizza on the boy's face, given his rig head matrix */
const faceAttach = (head: THREE.Matrix4) => {
  const local = new THREE.Matrix4().compose(
    new THREE.Vector3(0, -0.03, 0.31),
    new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -Math.PI / 2 + 0.3).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2)),
    new THREE.Vector3(1, 1, 1),
  );
  const m = mMul(head, local);
  const pos = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  m.decompose(pos, quat, new THREE.Vector3());
  return { pos: [pos.x, pos.y, pos.z] as V3, quat };
};

// ================= BOY =================
const boyBase = (f: number) => {
  // position & body
  let x = kf(f, [
    [0, -0.95],
    [T.grab, -0.95],
    [T.contact, -0.82],
    [T.pull, -0.86],
    [T.harder, -1.05],
    [T.release, -1.12],
    [T.release + 10, -1.25],
    [T.land, -1.3],
  ]);
  const hipY = kf(f, [
    [0, 0.42],
    [T.release + 8, 0.42],
    [T.land - 4, 0.16, ],
    [T.land, 0.2],
    [T.land + 5, 0.24],
    [T.land + 10, 0.2],
    [T.shock, 0.2],
    [T.shock + 6, 0.32],
    [T.shock + 12, 0.17],
  ]);
  const breathe = Math.sin(f * 0.18) * 0.015;
  let lean = kf(f, [
    [0, 0.12],
    [T.grab, 0.15],
    [T.contact, 0.45],
    [T.pull, 0.3],
    [T.harder, -0.2],
    [T.release, -0.38],
    [T.release + 8, -0.7],
    [T.land - 2, -1.45],
    [T.land + 4, -1.32],
    [T.land + 9, -1.42],
    [T.shock, -1.42],
    [T.shock + 8, 0.12],
    [T.shock + 14, -0.12],
    [450, -0.08],
  ]) + breathe;
  // tug shaking
  const tug = clamp((f - T.pull) / 10) * (f < T.release ? 1 : 0);
  const shake = f >= T.harder && f < T.release ? 1 : tug * 0.5;
  x += noise1(f * 1.9, 1) * 0.012 * shake;
  lean += noise1(f * 2.3, 2) * 0.03 * shake;
  const sway = noise1(f * 1.3, 4) * 0.04 * shake + Math.sin(f * 0.07) * 0.01;
  const legL = kf(f, [
    [0, 0],
    [T.pull, -0.15],
    [T.harder, 0.3],
    [T.release, 0.35],
    [T.release + 7, -0.5],
    [T.land - 3, -1.6],
    [T.land + 4, -2.1],
    [T.land + 12, -1.7],
    [T.splat, -1.75],
    [T.splat + 4, -2.2],
    [T.splat + 10, -1.65],
    [T.shock, -1.62],
    [T.shock + 8, -1.4],
    [T.shock + 14, -1.52],
  ]);
  const legR = kf(f, [
    [0, 0],
    [T.pull, 0.25],
    [T.harder, -0.25],
    [T.release, -0.3],
    [T.release + 7, -0.9],
    [T.land - 3, -1.8],
    [T.land + 4, -1.9],
    [T.land + 12, -1.55],
    [T.splat, -1.6],
    [T.splat + 5, -2.0],
    [T.splat + 11, -1.5],
    [T.shock, -1.5],
    [T.shock + 8, -1.3],
    [T.shock + 14, -1.45],
  ]);
  const head: V3 = [
    kf(f, [
      [0, 0.15],
      [T.contact, 0.1],
      [T.harder, 0.3],
      [T.release, 0.35],
      [T.release + 6, 0.4],
      [T.land, -0.1],
      [T.land + 4, 0.15],
      [T.splat, 0.1],
      [T.shock, 0.05],
      [T.shock + 8, -0.12],
      [450, -0.05],
    ]) + noise1(f * 2.1, 7) * 0.03 * shake,
    kf(f, [
      [0, 0],
      [T.contact + 5, 0],
      [T.pull, 0],
      [T.peel + 10, 0],
      [T.shock, -0.1],
      [T.shock + 10, -0.45],
      [T.shock + 30, -0.4],
    ]),
    kf(f, [
      [0, 0],
      [T.harder, 0.08],
      [T.release, 0],
    ]),
  ];
  return { pos: [x, 0, 0.05] as V3, rotY: Math.PI / 2 - 0.55 * prog(f, T.shock, T.shock + 12), hipY, lean, sway, legL, legR, head };
};

const boyFace = (f: number): FacePose => {
  const face = neutralFace();
  const stare = prog(f, 0, 45);
  face.look = [0, -0.55];
  face.lid = lerp(0.15, 0.48, stare) + blinkAt(f, [22, 75, 140]) * 0.9;
  face.lower = lerp(0, 0.5, stare);
  face.slant = lerp(0, 1, stare);
  face.brow = lerp(0, -1, stare);
  face.smile = lerp(0.5, 0.1, stare);
  if (f >= T.grab - 4) {
    face.look = [0, -0.2];
    face.lid = 0.35;
    face.lower = 0.35;
    face.smile = 0.2;
    face.teeth = 0.6;
  }
  if (f >= T.pull) {
    face.look = [0, 0];
    face.lid = 0.38 + blinkAt(f, [160]) * 0.6;
    face.teeth = 1;
    face.smile = -0.2;
    face.blush = clamp((f - T.pull) / 60) * 0.6;
  }
  if (f >= T.harder) {
    // full strain: eyes squeezed shut
    face.lid = 0.6 + Math.sin(f * 0.9) * 0.04;
    face.lower = 0.55;
    face.look = [0, 0.3];
    face.slant = 1.2;
    face.brow = -1.3;
    face.teeth = 1;
    face.smile = -0.4;
    face.blush = 1;
  }
  if (f >= T.release + 2) {
    // surprise
    face.lid = 0;
    face.lower = 0;
    face.slant = -0.4;
    face.brow = 1.4;
    face.eyeScale = 1.25;
    face.mouthOpen = 1;
    face.smile = -0.2;
    face.teeth = 0;
    face.blush = 0.3;
    face.look = [0, 0.5];
  }
  if (f >= T.splat) {
    face.eyeScale = 1;
    face.lid = 0.9;
    face.mouthOpen = 0.3;
  }
  if (f >= T.peel + 4) {
    // dizzy, eyes spinning
    face.lid = 0.2;
    face.eyeScale = 1.05;
    face.look = [Math.sin(f * 0.5) * 0.8, Math.cos(f * 0.5) * 0.6];
    face.mouthOpen = 0.25;
    face.brow = 0.3;
    face.slant = -0.5;
  }
  if (f >= T.shock) {
    const s = prog(f, T.shock, T.shock + 6, easeOut);
    face.lid = 0;
    face.lower = 0;
    face.eyeScale = 1 + 0.45 * s + wobble(f, T.shock + 4, 0.08, 1.1, 0.2);
    face.look = [-0.4, -0.1];
    face.brow = 1.6;
    face.slant = -0.6;
    face.mouthOpen = 1.1 * s;
    face.smile = -0.5;
    face.teeth = 0;
    face.blush = 0;
  }
  return face;
};

// ================= CAT =================
const catPath = (f: number) => {
  // returns pos & rotY & hop/walk params
  const facing = -Math.PI / 2;
  const crate: V3 = [0.98, 0.32, 0.05];
  if (f < T.catGo) {
    const fwd = kf(f, [
      [0, 0],
      [T.grab, 0],
      [T.contact, -0.12],
      [T.pull, -0.1],
      [T.harder, -0.06],
      [T.release, -0.08],
      [T.release + 8, 0],
    ]);
    return { pos: [crate[0] + fwd, crate[1], crate[2]] as V3, rotY: facing, walk: 0, hop: 0 };
  }
  // hop to table
  const p0: V3 = crate;
  const p1: V3 = [0.42, 0.625, -0.24];
  const p2: V3 = [-0.48, 0.625, -0.24];
  const p3: V3 = [-1.2, 0, -0.3];
  const p4: V3 = [-1.56, 0, -0.27];
  const hopArc = (a: V3, b: V3, t: number, h: number): V3 => {
    const p = lerpV(a, b, t);
    p[1] += 4 * h * t * (1 - t);
    return p;
  };
  if (f < 312) {
    const t = prog(f, T.catGo + 2, 312, (x) => x);
    return { pos: hopArc(p0, p1, t, 0.28), rotY: facing - 0.25 * Math.sin(t * Math.PI), walk: 0, hop: t };
  }
  if (f < 336) {
    const t = prog(f, 312, 336, (x) => x);
    return { pos: lerpV(p1, p2, t), rotY: facing, walk: (f - 312) / 24, hop: 0 };
  }
  if (f < 346) {
    const t = prog(f, 336, 346, (x) => x);
    return { pos: hopArc(p2, p3, t, 0.15), rotY: facing, walk: 0, hop: t };
  }
  if (f < T.peel - 2) {
    const t = prog(f, 346, T.peel - 2, (x) => x);
    return {
      pos: lerpV(p3, p4, t),
      rotY: lerp(facing, -0.62, prog(f, 346, T.peel - 2)),
      walk: (f - 346) / 12,
      hop: 0,
    };
  }
  const p5: V3 = [-0.78, 0, 0.5];
  if (f >= T.shock) {
    const t = prog(f, T.shock, T.shock + 14);
    return {
      pos: lerpV(p4, p5, t),
      rotY: lerp(-0.45, -0.35, t),
      walk: f < T.shock + 14 ? (f - T.shock) / 7 : 0,
      hop: 0,
    };
  }
  // stand by the boy's head
  return {
    pos: p4,
    rotY: kf(f, [
      [T.peel, -0.62],
      [T.bite + 14, -0.45],
      [T.shock + 4, 0.15],
      [450, 0.25],
    ]),
    walk: 0,
    hop: 0,
  };
};

const catFace = (f: number): FacePose => {
  const face = neutralFace();
  const stare = prog(f, 50, 80);
  face.look = [0, -0.5];
  face.lid = lerp(0.3, 0.5, stare) + blinkAt(f, [30]) * 0.5;
  face.lower = lerp(0.1, 0.55, stare);
  face.slant = lerp(0.2, 1.0, stare);
  face.brow = lerp(0, -0.8, stare);
  face.smile = -0.3;
  if (f >= T.grab - 4) {
    face.look = [0, 0.0];
    face.lid = 0.4;
    face.lower = 0.4;
    face.slant = 1;
    face.smile = -0.4;
  }
  if (f >= T.harder + 10) {
    // smug sarcastic look to camera
    face.look = [0.7, 0.1];
    face.lid = 0.5;
    face.lower = 0.3;
    face.slant = 0.3;
    face.brow = 0.5;
    face.smile = 0.9;
  }
  if (f >= T.release + 4) {
    face.look = [0, -0.2];
    face.lid = 0.45 + blinkAt(f, [250, 330]) * 0.5;
    face.lower = 0.2;
    face.slant = 0.2;
    face.brow = 0.6;
    face.smile = 0.7;
  }
  if (f >= T.peel) {
    face.look = [0, -0.6];
  }
  if (f >= T.bite - 6) {
    face.mouthOpen = kf(f, [
      [T.bite - 6, 0],
      [T.bite - 2, 1.4],
      [T.bite, 0],
    ]);
  }
  if (f >= T.bite) {
    face.lid = 0.5; // blissful chewing
    face.lower = 0.35;
    face.smile = 0.6;
    face.look = [0, 0];
  }
  if (f >= T.shock + 6) {
    // proud
    face.lid = 0.62 + blinkAt(f, [432]) * 0.35;
    face.lower = 0.45;
    face.slant = -0.1;
    face.brow = 0.8;
    face.smile = 1.2;
    face.look = [-0.3, 0.1];
  }
  return face;
};

const catBase = (f: number) => {
  const path = catPath(f);
  const walkPh = path.walk * Math.PI * 2 * 2;
  const walking = path.walk > 0 ? 1 : 0;
  const hopSquash = path.hop > 0 ? Math.sin(path.hop * Math.PI) : 0;
  const lean =
    kf(f, [
      [0, 0.05],
      [T.grab, 0.05],
      [T.contact, 0.5],
      [T.pull, 0.25],
      [T.harder, -0.15],
      [T.release, -0.2],
      [T.release + 6, 0.05],
      [T.peel - 4, 0.05],
      [T.peel + 4, 0.55],
      [T.bite - 4, 0.15],
      [T.shock, 0.05],
      [T.shock + 8, -0.12],
    ]) +
    walking * 0.08 +
    (f >= T.pull && f < T.release ? noise1(f * 2.2, 9) * 0.02 : 0);
  const sway = walking * Math.sin(walkPh / 2) * 0.12;
  const legSwing = walking * Math.sin(walkPh / 2) * 0.55;
  const hopLeg = -0.5 * hopSquash;
  const bob = walking * Math.abs(Math.sin(walkPh / 2)) * 0.03;
  const head: V3 = [
    kf(f, [
      [0, 0.12],
      [T.harder, 0.05],
      [T.release, -0.1],
      [T.peel, 0.25],
      [T.bite - 8, -0.12],
      [T.bite + 12, -0.15],
      [T.shock + 6, -0.22],
    ]),
    kf(f, [
      [0, 0],
      [T.harder + 6, 0],
      [T.harder + 12, 0.5],
      [T.release - 2, 0.5],
      [T.release + 2, 0],
    ]) + walking * Math.sin(walkPh / 2) * 0.1,
    kf(f, [
      [0, 0],
      [T.harder + 12, 0.15],
      [T.release, 0],
      [T.shock + 6, -0.12],
    ]),
  ];
  const ears: [number, number] = [
    kf(f, [
      [0, 0],
      [68, 0],
      [70, 0.8],
      [74, 0],
      [T.contact, -0.5],
      [T.release, -0.5],
      [T.release + 4, 0.3],
      [T.release + 10, 0],
    ]),
    kf(f, [
      [0, 0],
      [T.contact, -0.5],
      [T.release, -0.5],
      [T.release + 4, 0.3],
      [T.release + 10, 0],
      [T.bite + 2, 0],
      [T.bite + 4, 0.6],
      [T.bite + 8, 0],
    ]),
  ];
  const chew = f >= T.bite && f < T.shock + 10 ? Math.max(0, Math.sin((f - T.bite) * 0.9)) : 0;
  return {
    pos: [path.pos[0], path.pos[1] + bob, path.pos[2]] as V3,
    rotY: path.rotY,
    hipY: 0.2 - hopSquash * 0.0 - chew * 0.004,
    lean,
    sway,
    legL: legSwing + hopLeg,
    legR: -legSwing + hopLeg,
    head,
    ears,
    tail: f * 0.12,
    tailUp: f >= T.shock ? 1 : 0.6,
    chew,
    cheeks: f >= T.bite && f < T.shock + 14 ? 0.6 + chew * 0.4 : 0,
  };
};

// ================= CAMERA =================
const shot = (pos: V3, look: V3, fov = 40, roll = 0): Shot => ({ pos, look, fov, roll });
const lerpShot = (a: Shot, b: Shot, t: number): Shot => ({
  pos: lerpV(a.pos, b.pos, t),
  look: lerpV(a.look, b.look, t),
  fov: lerp(a.fov, b.fov, t),
  roll: lerp(a.roll, b.roll, t),
});
const move = (f: number, f0: number, f1: number, a: Shot, b: Shot, e?: (t: number) => number) =>
  lerpShot(a, b, prog(f, f0, f1, e));

const camera = (f: number, boyHead: V3, catHead: V3, boyHips: V3): Shot => {
  let s: Shot;
  if (f < 32) {
    s = move(f, 0, 32, shot([1.0, 2.7, 4.6], [0, 0.75, 0], 50, 0.03), shot([0.7, 1.45, 3.3], [-0.05, 0.8, 0], 46, 0));
  } else if (f < 56) {
    s = move(f, 32, 56, shot(addV(boyHead, [1.75, 0.12, 0.55]), addV(boyHead, [0.05, -0.02, 0]), 38, -0.05), shot(addV(boyHead, [1.45, 0.1, 0.46]), addV(boyHead, [0.05, -0.02, 0]), 38, -0.09));
  } else if (f < 80) {
    s = move(f, 56, 80, shot(addV(catHead, [-1.2, 0.05, 0.4]), addV(catHead, [-0.04, -0.04, 0]), 34, 0.05), shot(addV(catHead, [-1.0, 0.05, 0.33]), addV(catHead, [-0.04, -0.04, 0]), 34, 0.09));
  } else if (f < T.grab) {
    const ang = lerp(0.95, 1.45, prog(f, 80, T.grab));
    s = shot([Math.cos(ang) * 0.85, 0.98, Math.sin(ang) * 0.85], [0, 0.66, 0], 38, 0);
  } else if (f < 130) {
    s = move(f, T.grab, 130, shot([0.9, 1.35, 3.6], [0.0, 0.82, 0], 48), shot([0.6, 1.2, 3.0], [-0.05, 0.82, 0], 46));
  } else if (f < T.harder) {
    if (f < 156) s = move(f, 130, 156, shot([-1.85, 1.25, 1.35], [0.15, 0.8, 0], 48, 0.03), shot([-1.6, 1.15, 1.2], [0.15, 0.82, 0], 46, 0.05));
    else s = move(f, 156, T.harder, shot([1.85, 1.2, 1.4], [-0.45, 0.82, 0], 48, -0.03), shot([1.6, 1.1, 1.25], [-0.45, 0.84, 0], 46, -0.05));
  } else if (f < 200) {
    s = move(f, T.harder, 200, shot(addV(boyHead, [0.95, 0.05, 1.45]), addV(boyHead, [0.08, -0.1, 0]), 40, 0.04), shot(addV(boyHead, [0.82, 0.04, 1.25]), addV(boyHead, [0.08, -0.1, 0]), 40, 0.08));
  } else if (f < T.release) {
    s = move(f, 200, T.release, shot(addV(catHead, [-1.1, 0.03, 0.62]), addV(catHead, [0, -0.06, 0]), 34), shot(addV(catHead, [-0.92, 0.03, 0.52]), addV(catHead, [0, -0.06, 0]), 34));
  } else if (f < 268) {
    const tgt = lerpV([-0.6, 0.78, 0], [-1.5, 0.45, 0.05], prog(f, T.release, T.splat));
    s = shot(lerpV([0.5, 1.35, 3.4], [-0.5, 1.1, 2.9], prog(f, T.release, 268)), tgt, 48, 0);
  } else if (f < T.catGo) {
    const a = prog(f, 268, T.catGo);
    s = shot([-1.45 + a * 0.1, 2.25 - a * 0.25, 0.95 - a * 0.15], [boyHips[0] - 0.4, 0.25, 0.05], 44, 0);
  } else if (f < 340) {
    const cx = catHead[0];
    s = shot([cx * 0.7 + 0.35, 1.55, 3.0], [cx * 0.9, 0.85, -0.2], 46, 0);
  } else if (f < 366) {
    s = move(f, 340, 366, shot([-2.75, 0.5, 1.5], [-1.55, 0.5, -0.2], 46, -0.03), shot([-2.55, 0.45, 1.25], [-1.55, 0.52, -0.2], 44, -0.03));
  } else if (f < T.shock) {
    s = move(f, 366, T.shock, shot(addV(catHead, [-0.45, 0.55, 0.95]), addV(catHead, [0, -0.08, 0]), 40), shot(addV(catHead, [-0.4, 0.48, 0.82]), addV(catHead, [0, -0.08, 0]), 40));
  } else {
    s = move(f, T.shock, 450, shot([-0.85, 0.85, 3.0], [-1.0, 0.62, 0.15], 48, 0), shot([-0.95, 0.8, 2.55], [-1.02, 0.62, 0.15], 46, 0));
  }
  // impact shakes
  let sh = 0;
  sh += Math.max(0, 1 - Math.abs(f - T.land) / 8) * 0.03;
  sh += Math.max(0, 1 - Math.abs(f - T.splat) / 7) * 0.02;
  sh += Math.max(0, 1 - Math.abs(f - T.shock - 3) / 8) * 0.012;
  if (sh > 0) {
    s.pos = addV(s.pos, [noise1(f * 4.1, 1) * sh, noise1(f * 3.7, 2) * sh, 0]);
  }
  // handheld micro motion
  s.pos = addV(s.pos, [noise1(f * 0.11, 5) * 0.006, noise1(f * 0.13, 6) * 0.006, 0]);
  return s;
};

// ================= MAIN =================
export const frameState = (f: number): FrameState => {
  // ---- boy body (without hands) ----
  const bb = boyBase(f);
  const bface = boyFace(f);
  const cb = catBase(f);
  const cface = catFace(f);

  const bL = (p: V3) => boyLocal(bb, p);
  const cL = (p: V3) => catLocal(cb, p);

  // ---------------- pizza & hands ----------------
  let handL: V3, handR: V3, cHandL: V3, cHandR: V3;
  let pizza: PizzaState = { pos: PLATE_POS, quat: PLATE_Q, gap: 0, sag: 0, tip: true, squash: 0 };

  // boy idle hands
  const boyIdleL = bL([0.17, 0.08, 0.2]);
  const boyIdleR = bL([-0.17, 0.08, 0.2]);
  const catIdleL = cL([0.08, 0.16, 0.12]);
  const catIdleR = cL([-0.08, 0.16, 0.12]);

  // grips while the slice is on the plate
  const plateCrust = pizzaPoint(PLATE_POS, PLATE_Q, [CRUST_GRIP, 0.02, 0]);
  const plateTip = pizzaPoint(PLATE_POS, PLATE_Q, [TIP_GRIP, 0.02, 0]);

  // desired grip positions during tug
  const lift = prog(f, T.contact + 2, T.pull - 4);
  const sep = kf(f, [
    [0, 0],
    [T.pull, 0],
    [T.harder, 0.42],
    [T.release, 0.7],
  ]) + (f >= T.pull && f < T.release ? Math.max(0, noise1(f * 0.6, 3)) * 0.04 : 0);

  let C: V3 = plateCrust;
  let Tp: V3 = plateTip;
  if (f >= T.contact) {
    const mid = lerpV(lerpV(plateCrust, plateTip, 0.5), [
      kf(f, [
        [T.contact, 0],
        [T.pull, 0.0],
        [T.harder, -0.08],
        [T.release, -0.12],
      ]),
      0.82,
      0.05,
    ], lift);
    const half = (TIP_GRIP - CRUST_GRIP) / 2 + sep / 2;
    C = [mid[0] - half, mid[1] + noise1(f * 1.7, 11) * 0.01 * lift, mid[2]];
    Tp = [mid[0] + half, mid[1] + noise1(f * 1.5, 12) * 0.01 * lift, mid[2]];
  }

  const reachB = prog(f, T.grab, T.contact, easeOut);
  const reachC = prog(f, T.grab + 1, T.contact, easeOut);

  // boy hands
  if (f < T.release + 1) {
    const gl: V3 = addV(C, [-0.02, 0.0, 0.05]);
    const gr: V3 = addV(C, [-0.02, 0.0, -0.05]);
    // left hand (side +1) is at world -z because boy faces +x
    handL = lerpV(boyIdleL, gr, reachB);
    handR = lerpV(boyIdleR, gl, reachB);
  } else {
    // flail upward while falling, then flop
    const up = prog(f, T.release + 1, T.release + 8, easeOut);
    const flop = prog(f, T.land, T.land + 8);
    const flailL = bL([0.3, 0.55 + Math.sin(f * 0.8) * 0.06, 0.15]);
    const flailR = bL([-0.3, 0.5 + Math.cos(f * 0.8) * 0.06, 0.15]);
    const lieL = bL([0.42, 0.25, 0.05]);
    const lieR = bL([-0.42, 0.28, 0.05]);
    handL = lerpV(lerpV(bL([0.12, 0.3, 0.3]), flailL, up), lieL, flop);
    handR = lerpV(lerpV(bL([-0.12, 0.3, 0.3]), flailR, up), lieR, flop);
    // twitch at splat
    const tw = wobble(f, T.splat, 0.12, 1.4, 0.25);
    handL = addV(handL, [0, tw, 0]);
    handR = addV(handR, [0, -tw, 0]);
    if (f >= T.shock) {
      // shocked: hands up beside face
      const s = prog(f, T.shock, T.shock + 8, easeOut);
      handL = lerpV(handL, bL([0.26, 0.62, 0.22]), s);
      handR = lerpV(handR, bL([-0.26, 0.62, 0.22]), s);
    }
  }

  // cat hands
  const cgl: V3 = addV(Tp, [0.02, 0.0, 0.045]);
  const cgr: V3 = addV(Tp, [0.02, 0.0, -0.045]);
  const release = prog(f, T.release, T.release + 6, easeOut);
  if (f < T.peel - 8) {
    const grip = reachC * (1 - release);
    // cat faces -x: its left side (+1) is world +z
    cHandL = lerpV(catIdleL, cgl, grip);
    cHandR = lerpV(catIdleR, cgr, grip);
    if (f >= T.release) {
      // paws open wide "who, me?"
      const shrug = prog(f, T.release, T.release + 8, easeOut) * (1 - prog(f, T.release + 30, T.release + 45));
      cHandL = lerpV(cHandL, cL([0.24, 0.32, 0.08]), shrug);
      cHandR = lerpV(cHandR, cL([-0.24, 0.32, 0.08]), shrug);
    }
    if (f >= T.catGo) {
      // swaggering arm swing
      const w = Math.sin(f * 0.5) * 0.05;
      cHandL = cL([0.12, 0.13, 0.04 + w]);
      cHandR = cL([-0.12, 0.13, 0.04 - w]);
    }
  } else {
    cHandL = catIdleL;
    cHandR = catIdleR;
  }

  // ---------------- boy rig for real hand positions ----------------
  let boy: BoyPose = { ...bb, handL, handR, face: bface, sauce: f >= T.peel + 6 ? prog(f, T.peel + 6, T.peel + 12) : 0, bristle: 0 };
  let brig = boyRig(boy);

  // ---------------- pizza state machine ----------------
  if (f < T.contact) {
    pizza = { pos: PLATE_POS, quat: PLATE_Q, gap: 0, sag: 0, tip: true, squash: 0 };
  } else if (f < T.release) {
    // gripped: crust follows boy's real hands, tip follows cat's grip target
    const bh = lerpV(brig.L.handW, brig.R.handW, 0.5);
    const crust = lerpV(C, addV(bh, [0.0, -0.01, 0]), 0.85);
    const pf = pizzaFromGrips(crust, Tp);
    pizza = { ...pf, sag: 0.02 + pf.gap * 0.18, tip: true, squash: 0 };
  } else if (f < T.launch) {
    // tip snaps back (elastic), slice whips back with the boy
    const bh = lerpV(brig.L.handW, brig.R.handW, 0.5);
    const snap = springAt(f, T.release, 0.9, 0.35);
    const gapNow = Math.max(0, 0.7 * (1 - snap));
    const dirX = 1;
    const tipPos: V3 = [bh[0] + dirX * (TIP_GRIP - CRUST_GRIP + gapNow), bh[1] + 0.02 * Math.sin(f), bh[2]];
    const pf = pizzaFromGrips(bh, tipPos);
    pizza = { ...pf, gap: gapNow, sag: gapNow * 0.1, tip: true, squash: 0 };
  } else {
    // ballistic flight onto face
    const bh0 = (() => {
      const b0: BoyPose = { ...boyBase(T.launch), handL, handR, face: bface, sauce: 0, bristle: 0 };
      const r0 = boyRig({ ...b0, handL: boyLocal(b0, [0.12, 0.3, 0.3]), handR: boyLocal(b0, [-0.12, 0.3, 0.3]) });
      return lerpV(r0.L.handW, r0.R.handW, 0.5);
    })();
    const fa = faceAttach(brig.head);
    if (f < T.splat) {
      const t = prog(f, T.launch, T.splat, (x) => x);
      const p = lerpV(bh0, fa.pos, t);
      p[1] += 4 * 0.75 * t * (1 - t);
      const q0 = qFromEuler(0, 0, 0.4);
      const q = q0.clone().slerp(fa.quat, t);
      const spin = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), (1 - t) * Math.PI * 2);
      pizza = { pos: p, quat: q.multiply(spin), gap: 0, sag: 0, tip: true, squash: 0 };
    } else if (f < T.peel) {
      const sq = Math.max(0, wobble(f, T.splat, 0.5, 1.2, 0.3));
      pizza = { pos: fa.pos, quat: fa.quat, gap: 0, sag: 0, tip: true, squash: sq };
    } else {
      // cat peels pizza off and holds it
      const crig0 = catRig({ ...cb, handL: cHandL, handR: cHandR, face: cface });
      void crig0;
      const peelT = prog(f, T.peel, T.peel + 10, easeIn);
      // where the cat holds it: in front of its mouth then aside
      const hold = cL([-0.02, 0.43, 0.2]);
      const holdBite = cL([0.0, 0.46, 0.17]);
      const holdProud = cL([-0.16, 0.42, 0.13]);
      let hp = lerpV(fa.pos, hold, peelT);
      hp = lerpV(hp, holdBite, prog(f, T.bite - 8, T.bite - 2));
      hp = lerpV(hp, hold, prog(f, T.bite, T.bite + 8));
      hp = lerpV(hp, holdProud, prog(f, T.shock, T.shock + 12));
      // orientation: tip toward cat mouth, then upright beside shoulder
      const catQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, cb.rotY, 0));
      const toMouth = catQ.clone().multiply(qFromEuler(0, Math.PI / 2, -0.7));
      const proud = catQ.clone().multiply(qFromEuler(0, Math.PI / 2, 1.35));
      let q = fa.quat.clone().slerp(toMouth, peelT);
      q = q.slerp(proud, prog(f, T.shock, T.shock + 12));
      // the cheese strand stays stuck to the face briefly while peeling
      const stretch = f < T.peel + 12 ? Math.sin(prog(f, T.peel, T.peel + 12) * Math.PI) * 0.12 : 0;
      pizza = { pos: hp, quat: q, gap: 0, sag: stretch, tip: f < T.bite, squash: 0 };
      // paws follow the pizza
      const grab = prog(f, T.peel - 8, T.peel, easeOut);
      const ph = pizzaPoint(hp, q, [CRUST_GRIP + 0.03, 0, 0]);
      cHandL = lerpV(cHandL, addV(ph, [0, -0.02, 0.0]), grab);
      cHandR = lerpV(cHandR, addV(ph, [0, 0.0, 0.0]), grab);
      if (f >= T.shock) {
        // cross arms (pizza tucked in right paw)
        const cr = prog(f, T.shock, T.shock + 12, easeOut);
        cHandL = lerpV(cHandL, cL([-0.06, 0.25, 0.17]), cr);
        cHandR = lerpV(cHandR, cL([0.09, 0.3, 0.17]), cr);
      }
    }
  }

  // sauce on face after peel: boy.sauce already handled
  const cat: CatPose = { ...cb, handL: cHandL, handR: cHandR, face: cface };
  const crig = catRig(cat);

  // after crossing, re-place pizza in cat paw if needed (real IK result)
  if (f >= T.peel) {
    const paw = crig.R.handW;
    const off = new THREE.Vector3(CRUST_GRIP + 0.03, 0, 0).applyQuaternion(pizza.quat);
    pizza.pos = [paw[0] - off.x, paw[1] - off.y, paw[2] - off.z];
  }

  boy = { ...boy, bristle: f >= T.shock ? prog(f, T.shock, T.shock + 5) * (1 + wobble(f, T.shock + 5, 0.4, 1.2, 0.2)) : f >= T.release && f < T.land ? 0.6 : 0 };
  brig = boyRig(boy);

  const boyHead = applyM(brig.head, [0, 0, 0]);
  const catHead = applyM(crig.head, [0, 0, 0]);
  const boyHips = applyM(brig.hips, [0, 0, 0]);

  const dust: { pos: V3; t: number }[] = [];
  if (f >= T.land - 1 && f < T.land + 24) dust.push({ pos: [boyHips[0] - 0.1, 0.02, 0.05], t: (f - T.land + 1) / 24 });
  if (f >= 312 && f < 330) dust.push({ pos: [0.42, 0.63, -0.24], t: (f - 312) / 18 });
  if (f >= 346 && f < 366) dust.push({ pos: [-1.2, 0.02, -0.3], t: (f - 346) / 20 });

  const flash = Math.max(0, 1 - Math.abs(f - T.splat) / 3) * 0.35 + Math.max(0, 1 - Math.abs(f - T.land) / 3) * 0.2;
  const crumbs = f >= T.bite && f < T.bite + 20 ? { pos: catHead, t: (f - T.bite) / 20 } : null;

  return { boy, cat, pizza, cam: camera(f, boyHead, catHead, boyHips), dust, flash, crumbs };
};
