import React, { useMemo } from "react";
import * as THREE from "three";
import { FacePose } from "./Boy";
import { Furry, G, capsule, ellipsoid } from "./materials";
import { V3, applyM, invApply, mMul, mTRS, solveArm } from "./util";

export type CatPose = {
  pos: V3;
  rotY: number;
  hipY: number;
  lean: number;
  sway: number;
  legL: number;
  legR: number;
  head: V3;
  handL: V3;
  handR: V3;
  face: FacePose;
  ears: [number, number];
  tail: number; // phase
  tailUp: number;
  chew: number;
  cheeks: number;
};

export const CAT = {
  shoulder: 0.13,
  shoulderY: 0.27,
  headY: 0.47,
  upper: 0.12,
  fore: 0.12,
  legLen: 0.2,
};

export const catRig = (p: CatPose) => {
  const root = mTRS(p.pos, [0, p.rotY, 0]);
  const body = mMul(root, mTRS([0, p.hipY, 0], [p.lean, 0, p.sway]));
  const head = mMul(body, mTRS([0, CAT.headY - 0.1, 0.02], p.head), mTRS([0, 0.1, 0]));
  const arm = (side: 1 | -1, target: V3) => {
    const sh = mMul(body, mTRS([side * CAT.shoulder, CAT.shoulderY, 0.03]));
    const sol = solveArm(invApply(sh, target), CAT.upper, CAT.fore, [side * 0.6, -0.2, -1]);
    return { sh, sol, handW: applyM(sh, sol.hand) };
  };
  return { root, body, head, L: arm(1, p.handL), R: arm(-1, p.handR) };
};

export const catLocal = (p: Pick<CatPose, "pos" | "rotY" | "hipY" | "lean" | "sway">, local: V3): V3 => {
  const root = mTRS(p.pos, [0, p.rotY, 0]);
  const body = mMul(root, mTRS([0, p.hipY, 0], [p.lean, 0, p.sway]));
  return applyM(body, local);
};

const GRAY = "#7d7f86";
const GRAY_TIP = "#b9bcc4";
const WHITE = "#eeeeec";
const WHITE_TIP = "#ffffff";

const pinkMat = new THREE.MeshStandardMaterial({ color: "#f08a8a", roughness: 0.6 });
const noseMat = new THREE.MeshStandardMaterial({ color: "#e97a83", roughness: 0.35 });
const eyeWhite = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.12 });
const irisMat = new THREE.MeshStandardMaterial({ color: "#5a3414", roughness: 0.25 });
const black = new THREE.MeshStandardMaterial({ color: "#0d0a08", roughness: 0.2 });
const lidMat = new THREE.MeshStandardMaterial({ color: "#8a8c93", roughness: 0.9 });
const grayMat = new THREE.MeshStandardMaterial({ color: "#7b7d84", roughness: 0.9 });
const whiteMat = new THREE.MeshStandardMaterial({ color: "#efefed", roughness: 0.9 });
const darkMat = new THREE.MeshStandardMaterial({ color: "#4a4b50", roughness: 0.9 });
const whiskerMat = new THREE.MeshStandardMaterial({ color: "#fafafa", roughness: 0.3 });
const mouthMat = new THREE.MeshStandardMaterial({ color: "#3a1a1a", roughness: 0.6 });

const CatEye: React.FC<{ side: 1 | -1; f: FacePose }> = ({ side, f }) => {
  const R = 0.062;
  const upper = THREE.MathUtils.lerp(-1.3, 1.5, f.lid);
  const lower = THREE.MathUtils.lerp(1.35, 0.5, f.lower);
  return (
    <group position={[side * 0.075, 0.035, 0.155]} rotation={[0, side * 0.18, 0]} scale={f.eyeScale}>
      <mesh geometry={G.sphere} material={eyeWhite} scale={[R, R * 1.1, R * 0.85]} />
      <group rotation={[-f.look[1] * 0.35, f.look[0] * 0.45, 0]}>
        <mesh geometry={G.sphere} material={irisMat} position={[0, 0, 0.043]} scale={[0.036, 0.04, 0.018]} />
        <mesh geometry={G.sphere} material={black} position={[0, 0, 0.051]} scale={[0.02 / f.eyeScale, 0.026 / f.eyeScale, 0.01]} />
        <mesh geometry={G.sphereLo} material={eyeWhite} position={[0.01, 0.014, 0.058]} scale={0.007} />
      </group>
      <group rotation={[0, 0, side * f.slant * 0.45]}>
        <mesh rotation={[upper, 0, 0]} material={lidMat} scale={R * 1.2}>
          <sphereGeometry args={[1, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
        </mesh>
      </group>
      <mesh rotation={[lower, 0, 0]} material={lidMat} scale={R * 1.18}>
        <sphereGeometry args={[1, 24, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2]} />
      </mesh>
    </group>
  );
};

const CatHead: React.FC<{ p: CatPose }> = ({ p }) => {
  const f = p.face;
  const head = ellipsoid(0.2, 0.17, 0.17, 36);
  const muzzle = ellipsoid(0.1, 0.07, 0.07, 24);
  const cheek = ellipsoid(0.09, 0.07, 0.08, 20);
  const smirk = f.smile;
  const mouthArc = useMemo(() => new THREE.TorusGeometry(0.028, 0.0045, 6, 16, Math.PI), []);
  return (
    <group>
      <Furry geometry={head} color={GRAY} tip={GRAY_TIP} length={0.03} shells={12} density={34} />
      {/* forehead stripes */}
      {[-0.035, 0, 0.035].map((x, i) => (
        <mesh key={i} geometry={G.sphereLo} material={darkMat} position={[x, 0.13, 0.11]} rotation={[0.9, 0, x * 4]} scale={[0.012, 0.045, 0.01]} />
      ))}
      {/* white muzzle and cheeks */}
      <Furry geometry={muzzle} position={[0, -0.06, 0.12]} color={WHITE} tip={WHITE_TIP} length={0.014} shells={7} density={48} />
      {[1, -1].map((s) => (
        <Furry key={s} geometry={cheek} position={[s * 0.15, -0.06, 0.06]} color={GRAY} tip={GRAY_TIP} length={0.03} shells={7} density={40} scale={[1 + p.cheeks * 0.25, 1 + p.cheeks * 0.2, 1 + p.cheeks * 0.2]} />
      ))}
      {/* chin fluff */}
      <Furry geometry={muzzle} position={[0, -0.12, 0.07]} scale={[0.8, 0.8, 0.9]} color={WHITE} tip={WHITE_TIP} length={0.02} shells={6} density={40} />
      {/* ears */}
      {[1, -1].map((s, i) => (
        <group key={s} position={[s * 0.115, 0.13, -0.01]} rotation={[-0.15 + p.ears[i] * 0.4, 0, s * (-0.38 - p.ears[i] * 0.25)]}>
          <mesh geometry={G.cone} material={grayMat} position={[0, 0.07, 0]} scale={[0.07, 0.15, 0.035]} castShadow />
          <mesh geometry={G.cone} material={pinkMat} position={[0, 0.065, 0.018]} scale={[0.05, 0.12, 0.012]} />
        </group>
      ))}
      <CatEye side={1} f={f} />
      <CatEye side={-1} f={f} />
      {/* brows (dark fur tufts) */}
      {[1, -1].map((s) => (
        <mesh key={s} geometry={capsule(0.011, 0.075)} material={darkMat} position={[s * 0.078, 0.11 + f.brow * 0.02, 0.16]} rotation={[0.3, s * 0.3, Math.PI / 2 + s * (0.15 - f.slant * 0.35 - f.brow * 0.1)]} />
      ))}
      {/* nose */}
      <mesh geometry={G.sphere} material={noseMat} position={[0, -0.035, 0.19]} scale={[0.022, 0.015, 0.014]} />
      {/* mouth: smirk arc or open chewing */}
      <group position={[0, -0.075, 0.185]} rotation={[0, 0, Math.PI + smirk * 0.25]}>
        <mesh geometry={mouthArc} material={mouthMat} scale={[1 + Math.abs(smirk) * 0.5, 0.6 + Math.max(smirk, 0) * 0.5, 1]} />
      </group>
      {f.mouthOpen > 0.02 ? (
        <mesh geometry={G.sphere} material={mouthMat} position={[0, -0.085, 0.18]} scale={[0.03, 0.03 * f.mouthOpen, 0.015]} />
      ) : null}
      {/* whiskers */}
      {[1, -1].map((s) =>
        [0, 1, 2].map((i) => (
          <mesh key={`${s}${i}`} geometry={G.cyl} material={whiskerMat} position={[s * 0.13, -0.055 + i * 0.012, 0.15]} rotation={[0, s * 0.3, Math.PI / 2 + s * (i - 1) * 0.18]} scale={[0.0018, 0.16, 0.0018]} />
        )),
      )}
    </group>
  );
};

const CatArm: React.FC<{ side: 1 | -1; q1: THREE.Quaternion; q2: THREE.Quaternion }> = ({ side, q1, q2 }) => {
  const up = ellipsoid(0.045, 0.075, 0.045, 16);
  return (
    <group position={[side * CAT.shoulder, CAT.shoulderY, 0.03]} quaternion={q1}>
      <Furry geometry={up} position={[0, -0.055, 0]} color={GRAY} tip={GRAY_TIP} length={0.014} shells={5} density={40} />
      <group position={[0, -CAT.upper, 0]} quaternion={q2}>
        <Furry geometry={up} position={[0, -0.055, 0]} scale={[0.92, 1, 0.92]} color={GRAY} tip={GRAY_TIP} length={0.012} shells={5} density={40} />
        <mesh geometry={G.sphere} material={whiteMat} position={[0, -CAT.fore - 0.005, 0]} scale={[0.045, 0.04, 0.045]} castShadow />
      </group>
    </group>
  );
};

const CatLeg: React.FC<{ side: 1 | -1; rot: number; hipY: number }> = ({ side, rot, hipY }) => {
  const thigh = ellipsoid(0.065, 0.1, 0.075, 16);
  return (
    <group position={[side * 0.085, hipY, 0]} rotation={[rot, 0, 0]}>
      <Furry geometry={thigh} position={[0, -0.07, 0]} color={GRAY} tip={GRAY_TIP} length={0.016} shells={5} density={40} />
      <mesh geometry={G.sphere} material={whiteMat} position={[0, -CAT.legLen + 0.025, 0.04]} scale={[0.055, 0.035, 0.08]} castShadow />
    </group>
  );
};

const Tail: React.FC<{ phase: number; up: number }> = ({ phase, up }) => {
  const segs = 13;
  const geos = useMemo(() => new Array(segs).fill(0).map((_, i) => ellipsoid(0.05 - i * 0.0012, 0.05 - i * 0.0012, 0.05 - i * 0.0012, 14)), []);
  const pts: V3[] = [];
  let x = 0,
    y = 0,
    z = 0;
  let ang = 0.6 * up - 0.4; // pitch upward
  for (let i = 0; i < segs; i++) {
    const t = i / (segs - 1);
    const yaw = Math.sin(phase - t * 2.2) * 0.35 * t;
    ang += 0.12 + 0.18 * t * up;
    x += Math.sin(yaw) * 0.04;
    y += Math.sin(ang) * 0.04;
    z -= Math.cos(ang) * 0.04;
    pts.push([x, y, z]);
  }
  return (
    <group position={[0, 0.03, -0.13]}>
      {pts.map((pt, i) => (
        <Furry key={i} geometry={geos[i]} position={pt} color={i > segs - 4 ? WHITE : GRAY} tip={i > segs - 4 ? WHITE_TIP : GRAY_TIP} length={0.028} shells={6} density={30} castShadow={i % 2 === 0} />
      ))}
    </group>
  );
};

export const Cat: React.FC<{ pose: CatPose }> = ({ pose }) => {
  const rig = catRig(pose);
  const body = ellipsoid(0.16, 0.2, 0.14, 32);
  const belly = ellipsoid(0.11, 0.16, 0.06, 24);
  const chest = ellipsoid(0.1, 0.07, 0.06, 20);
  return (
    <group position={pose.pos} rotation={[0, pose.rotY, 0]}>
      <CatLeg side={1} rot={pose.legL} hipY={pose.hipY} />
      <CatLeg side={-1} rot={pose.legR} hipY={pose.hipY} />
      <group position={[0, pose.hipY, 0]} rotation={[pose.lean, 0, pose.sway]}>
        <Furry geometry={body} position={[0, 0.13, 0]} color={GRAY} tip={GRAY_TIP} length={0.035} shells={12} density={30} />
        <Furry geometry={belly} position={[0, 0.12, 0.1]} color={WHITE} tip={WHITE_TIP} length={0.03} shells={10} density={30} />
        <Furry geometry={chest} position={[0, 0.3, 0.075]} color={WHITE} tip={WHITE_TIP} length={0.035} shells={10} density={30} />
        <Tail phase={pose.tail} up={pose.tailUp} />
        <CatArm side={1} q1={rig.L.sol.upper} q2={rig.L.sol.fore} />
        <CatArm side={-1} q1={rig.R.sol.upper} q2={rig.R.sol.fore} />
        <group position={[0, CAT.headY - 0.1, 0.02]} rotation={pose.head}>
          <group position={[0, 0.1, 0]}>
            <CatHead p={pose} />
          </group>
        </group>
      </group>
    </group>
  );
};
