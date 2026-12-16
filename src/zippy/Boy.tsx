import React, { useMemo } from "react";
import * as THREE from "three";
import { G, canvasTex, capsule } from "./materials";
import { V3, applyM, invApply, mMul, mTRS, mulberry32, solveArm } from "./util";

export type FacePose = {
  look: [number, number]; // eye look x,y (-1..1)
  lid: number; // 0 open .. 1 closed (upper lids)
  lower: number; // 0..1 lower lid raise (squint)
  slant: number; // + angry slant, - sad/worried
  eyeScale: number;
  brow: number; // -1 angry low, +1 raised
  mouthOpen: number; // 0..1
  smile: number; // -1..1
  teeth: number; // 0..1 clenched teeth visible
  blush: number;
};

export type BoyPose = {
  pos: V3;
  rotY: number;
  hipY: number;
  lean: number;
  sway: number;
  legL: number;
  legR: number;
  head: V3;
  handL: V3; // world targets
  handR: V3;
  face: FacePose;
  sauce: number;
  bristle: number;
};

export const BOY = {
  shoulder: 0.22,
  shoulderY: 0.3,
  neckY: 0.38,
  headOff: 0.27,
  upper: 0.19,
  fore: 0.19,
  legLen: 0.42,
};

export const boyRig = (p: BoyPose) => {
  const root = mTRS(p.pos, [0, p.rotY, 0]);
  const hips = mMul(root, mTRS([0, p.hipY, 0], [p.lean, 0, p.sway]));
  const head = mMul(hips, mTRS([0, BOY.neckY, 0], p.head), mTRS([0, BOY.headOff, 0.02]));
  const arm = (side: 1 | -1, target: V3) => {
    const sh = mMul(hips, mTRS([side * BOY.shoulder, BOY.shoulderY, 0]));
    const local = invApply(sh, target);
    const sol = solveArm(local, BOY.upper, BOY.fore, [side * 0.5, -0.3, -1]);
    return { sh, sol, handW: applyM(sh, sol.hand) };
  };
  const L = arm(1, p.handL);
  const R = arm(-1, p.handR);
  return { root, hips, head, L, R };
};

/** torso-local point -> world (useful for poses relative to the body) */
export const boyLocal = (p: Pick<BoyPose, "pos" | "rotY" | "hipY" | "lean" | "sway">, local: V3): V3 => {
  const root = mTRS(p.pos, [0, p.rotY, 0]);
  const hips = mMul(root, mTRS([0, p.hipY, 0], [p.lean, 0, p.sway]));
  return applyM(hips, local);
};

// ---------------- materials ----------------
const skin = new THREE.MeshStandardMaterial({ color: "#f1b183", roughness: 0.55 });
const skinDark = new THREE.MeshStandardMaterial({ color: "#e49a72", roughness: 0.55 });
const white = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.15 });
const iris = new THREE.MeshStandardMaterial({ color: "#6b3a17", roughness: 0.3 });
const black = new THREE.MeshStandardMaterial({ color: "#120a06", roughness: 0.2 });
const browMat = new THREE.MeshStandardMaterial({ color: "#3a2010", roughness: 0.9 });
const mouthMat = new THREE.MeshStandardMaterial({ color: "#5a1410", roughness: 0.6 });
const tongueMat = new THREE.MeshStandardMaterial({ color: "#e0606a", roughness: 0.5 });
const greenShorts = new THREE.MeshStandardMaterial({ color: "#5d7a3a", roughness: 0.95 });
const red = new THREE.MeshStandardMaterial({ color: "#c8352a", roughness: 0.75 });
const sole = new THREE.MeshStandardMaterial({ color: "#f3efe6", roughness: 0.7 });
const sauceMat = new THREE.MeshStandardMaterial({ color: "#c0261a", roughness: 0.25 });
const blushMat = new THREE.MeshStandardMaterial({ color: "#ff5a5a", transparent: true, opacity: 0, roughness: 0.6 });

const shirtTex = () =>
  canvasTex("shirt", 512, 512, (ctx, r) => {
    ctx.fillStyle = "#dcae2c";
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 4000; i++) {
      ctx.fillStyle = `rgba(${120 + r() * 80},${90 + r() * 50},${10},${r() * 0.12})`;
      ctx.fillRect(r() * 512, r() * 512, 2 + r() * 3, 1);
    }
    for (let i = 0; i < 14; i++) {
      const x = r() * 512,
        y = r() * 512;
      const g = ctx.createRadialGradient(x, y, 0, x, y, 20 + r() * 40);
      g.addColorStop(0, "rgba(110,70,20,0.35)");
      g.addColorStop(1, "rgba(110,70,20,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 512, 512);
    }
    // holes
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = "rgba(60,35,15,0.9)";
      ctx.beginPath();
      const x = r() * 512,
        y = 200 + r() * 280;
      ctx.moveTo(x, y);
      for (let k = 0; k < 7; k++) ctx.lineTo(x + Math.cos(k) * (6 + r() * 12), y + Math.sin(k) * (5 + r() * 9));
      ctx.fill();
    }
  });
const shirt = new THREE.MeshStandardMaterial({ roughness: 0.9 });

// ---------------- hair & beard ----------------
const BEARD = "#8c4a22";
const beardBase = new THREE.MeshStandardMaterial({ color: "#4a2410", roughness: 0.9 });
const hairBase = new THREE.MeshStandardMaterial({ color: "#4f2812", roughness: 0.9 });
const mustBlob: { c: V3; r: V3 }[] = [{ c: [0, 0, 0], r: [0.075, 0.03, 0.04] }];

// a single wavy, tapered lock of hair (unit length along +Y)
const lockGeo = (() => {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.14, 0.28, 0.06),
    new THREE.Vector3(-0.12, 0.6, -0.05),
    new THREE.Vector3(0.1, 0.85, 0.04),
    new THREE.Vector3(0.0, 1, -0.02),
  ]);
  const g = new THREE.TubeGeometry(curve, 10, 0.09, 5, false);
  const pos = g.attributes.position as THREE.BufferAttribute;
  for (let s = 0; s <= 10; s++) {
    const t = s / 10;
    const c = curve.getPoint(t);
    const k = 1 - t * 0.85;
    for (let v = 0; v <= 5; v++) {
      const i = s * 6 + v;
      pos.setXYZ(i, c.x + (pos.getX(i) - c.x) * k, c.y + (pos.getY(i) - c.y) * k, c.z + (pos.getZ(i) - c.z) * k);
    }
  }
  g.computeVertexNormals();
  return g;
})();

type Blob = { c: V3; r: V3 };

const Locks: React.FC<{
  seed: number;
  count: number;
  blobs: Blob[];
  len: [number, number];
  thick: number;
  color: string;
  hang: number; // 0 = radial, 1 = hang downward
  filter?: (n: THREE.Vector3, b: Blob) => boolean;
}> = ({ seed, count, blobs, len, thick, color, hang, filter }) => {
  const mesh = useMemo(() => {
    const r = mulberry32(seed);
    const mat = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.7 });
    const im = new THREE.InstancedMesh(lockGeo, mat, count);
    const m = new THREE.Matrix4();
    const col = new THREE.Color();
    const base = new THREE.Color(color);
    const hi = new THREE.Color("#b06a34");
    let k = 0;
    for (let i = 0; i < count * 8 && k < count; i++) {
      const b = blobs[Math.floor(r() * blobs.length)];
      const n = new THREE.Vector3(r() * 2 - 1, r() * 2 - 1, r() * 2 - 1);
      if (n.lengthSq() < 0.01 || n.lengthSq() > 1) continue;
      n.normalize();
      if (filter && !filter(n, b)) continue;
      const p = new THREE.Vector3(b.c[0] + n.x * b.r[0] * 0.92, b.c[1] + n.y * b.r[1] * 0.92, b.c[2] + n.z * b.r[2] * 0.92);
      const dir = n
        .clone()
        .multiplyScalar(1 - hang * 0.6)
        .add(new THREE.Vector3(0, -hang, 0))
        .add(new THREE.Vector3((r() - 0.5) * 0.8, (r() - 0.5) * 0.6, (r() - 0.5) * 0.8))
        .normalize();
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
      q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), r() * Math.PI * 2));
      const L = len[0] + r() * (len[1] - len[0]);
      const th = thick * (0.7 + r() * 0.6);
      m.compose(p, q, new THREE.Vector3(L * th, L, L * th));
      im.setMatrixAt(k, m);
      col.copy(base).multiplyScalar(0.7 + r() * 0.55);
      if (r() < 0.18) col.lerp(hi, 0.5);
      im.setColorAt(k, col);
      k++;
    }
    im.count = k;
    im.castShadow = true;
    im.receiveShadow = true;
    return im;
  }, [seed, count, blobs, len, thick, color, hang, filter]);
  return <primitive object={mesh} />;
};

const beardBlobs: Blob[] = [
  { c: [0.15, -0.13, 0.1], r: [0.1, 0.09, 0.12] },
  { c: [-0.15, -0.13, 0.1], r: [0.1, 0.09, 0.12] },
  { c: [0, -0.23, 0.15], r: [0.2, 0.13, 0.14] },
  { c: [0, -0.37, 0.14], r: [0.23, 0.16, 0.14] },
  { c: [0, -0.5, 0.12], r: [0.18, 0.12, 0.11] },
  { c: [0.19, -0.29, 0.05], r: [0.1, 0.15, 0.11] },
  { c: [-0.19, -0.29, 0.05], r: [0.1, 0.15, 0.11] },
];
const hairBlobs: Blob[] = [
  { c: [0, 0.14, -0.08], r: [0.27, 0.2, 0.24] },
  { c: [0, 0.02, -0.14], r: [0.25, 0.22, 0.16] },
  { c: [0.17, 0.12, 0.0], r: [0.11, 0.13, 0.13] },
  { c: [-0.17, 0.12, 0.0], r: [0.11, 0.13, 0.13] },
];
const hairFilter = (n: THREE.Vector3, b: Blob) => {
  const p = new THREE.Vector3(b.c[0] + n.x * b.r[0], b.c[1] + n.y * b.r[1], b.c[2] + n.z * b.r[2]);
  // keep the forehead, eyes and ears clear
  if (p.z > 0.12 && p.y < 0.2) return false;
  if (p.y < -0.02 && Math.abs(p.x) > 0.2 && p.z > -0.08) return false;
  return p.y > -0.12;
};
const beardFilter = (n: THREE.Vector3, b: Blob) => {
  const p = new THREE.Vector3(b.c[0] + n.x * b.r[0], b.c[1] + n.y * b.r[1], b.c[2] + n.z * b.r[2]);
  // keep eyes/nose and the mouth area open
  if (p.y > -0.05) return false;
  if (p.z > 0.2 && p.y > -0.16 && Math.abs(p.x) < 0.11) return false;
  return true;
};

const Eye: React.FC<{ side: 1 | -1; f: FacePose }> = ({ side, f }) => {
  const R = 0.075;
  const lookX = f.look[0] * 0.45;
  const lookY = f.look[1] * 0.35;
  const upper = THREE.MathUtils.lerp(-1.3, 1.5, f.lid);
  const lower = THREE.MathUtils.lerp(1.35, 0.55, f.lower);
  return (
    <group position={[side * 0.088, 0.05, 0.19]} scale={f.eyeScale}>
      <mesh geometry={G.sphere} material={white} scale={[R, R * 1.12, R * 0.9]} />
      <group rotation={[-lookY, lookX, 0]}>
        <mesh geometry={G.sphere} material={iris} position={[0, 0, 0.05]} scale={[0.043, 0.047, 0.022]} />
        <mesh geometry={G.sphere} material={black} position={[0, 0, 0.062]} scale={[0.024 / f.eyeScale, 0.026 / f.eyeScale, 0.012]} />
        <mesh geometry={G.sphereLo} material={white} position={[0.012, 0.016, 0.07]} scale={0.008} />
      </group>
      {/* upper lid */}
      <group rotation={[0, 0, side * f.slant * 0.35]}>
        <mesh rotation={[upper, 0, 0]} material={skin} scale={R * 1.2}>
          <sphereGeometry args={[1, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
        </mesh>
      </group>
      <mesh rotation={[lower, 0, 0]} material={skin} scale={R * 1.18}>
        <sphereGeometry args={[1, 24, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2]} />
      </mesh>
    </group>
  );
};

const BoyHead: React.FC<{ f: FacePose; sauce: number; bristle: number }> = ({ f, sauce, bristle }) => {
  blushMat.opacity = f.blush * 0.55;
  const browY = 0.15 + f.brow * 0.03;
  const browRot = -f.brow * 0.12 + 0.18;
  const mo = f.mouthOpen;
  return (
    <group>
      <mesh geometry={G.sphere} material={skin} scale={[0.25, 0.27, 0.24]} castShadow />
      {/* ears */}
      {[1, -1].map((s) => (
        <mesh key={s} geometry={G.sphere} material={skinDark} position={[s * 0.245, 0.0, 0.0]} scale={[0.035, 0.075, 0.055]} />
      ))}
      {/* nose */}
      <mesh geometry={G.sphere} material={skinDark} position={[0, -0.025, 0.25]} scale={[0.05, 0.045, 0.05]} castShadow />
      {/* blush */}
      {[1, -1].map((s) => (
        <mesh key={s} geometry={G.sphereLo} material={blushMat} position={[s * 0.15, -0.04, 0.2]} scale={[0.05, 0.03, 0.02]} />
      ))}
      <Eye side={1} f={f} />
      <Eye side={-1} f={f} />
      {/* brows */}
      {[1, -1].map((s) => (
        <mesh
          key={s}
          geometry={capsule(0.02, 0.11)}
          material={browMat}
          position={[s * 0.1, browY, 0.215]}
          rotation={[0.35, s * 0.35, Math.PI / 2 + s * (browRot - f.slant * 0.25)]}
          scale={[1.1, 1, 0.8]}
        />
      ))}
      {/* beard */}
      <group scale={[1 + bristle * 0.1, 1 + bristle * 0.05, 1 + bristle * 0.1]}>
        {beardBlobs.map((b, i) => (
          <mesh key={i} geometry={G.sphereLo} material={beardBase} position={b.c} scale={[b.r[0] * 0.95, b.r[1] * 0.95, b.r[2] * 0.95]} castShadow />
        ))}
        <Locks seed={21} count={2600} blobs={beardBlobs} len={[0.07, 0.15]} thick={0.95} color={BEARD} hang={0.75} filter={beardFilter} />
      </group>
      {/* mouth (sits in front of beard) */}
      <group position={[0, -0.115, 0.305]} rotation={[-0.25, 0, 0]}>
        <mesh geometry={G.sphere} material={mouthMat} scale={[0.07 + f.smile * 0.015, 0.012 + mo * 0.05, 0.02]} />
        <mesh geometry={G.box} material={white} position={[0, 0.006 + mo * 0.02, 0.012]} scale={[0.09 * (0.6 + 0.4 * Math.max(f.teeth, 0.6 + f.smile * 0.3)), 0.016 + f.teeth * 0.012, 0.012]} />
        <mesh geometry={G.sphereLo} material={tongueMat} position={[0, -0.01 - mo * 0.022, 0.008]} scale={[0.04, 0.012 + mo * 0.012, 0.012]} />
        {/* smile corners */}
        {[1, -1].map((s) => (
          <mesh key={s} geometry={G.sphereLo} material={mouthMat} position={[s * (0.068 + f.smile * 0.012), 0.008 + f.smile * 0.012, 0.0]} scale={[0.014, 0.012, 0.012]} />
        ))}
      </group>
      {/* mustache */}
      {[1, -1].map((side) => (
        <group key={side} position={[side * 0.065, -0.08, 0.265]} rotation={[0, 0, side * -0.35]}>
          <mesh geometry={G.sphereLo} material={beardBase} scale={[0.08, 0.035, 0.045]} castShadow />
          <Locks seed={40 + side} count={90} blobs={mustBlob} len={[0.04, 0.07]} thick={0.8} color={"#5c2f15"} hang={0.5} />
        </group>
      ))}
      {/* hair */}
      <group scale={1 + bristle * 0.08}>
        {hairBlobs.map((b, i) => (
          <mesh key={i} geometry={G.sphereLo} material={hairBase} position={b.c} scale={[b.r[0] * 0.95, b.r[1] * 0.95, b.r[2] * 0.95]} castShadow />
        ))}
        <Locks seed={33} count={1800} blobs={hairBlobs} len={[0.08, 0.18]} thick={1.0} color={"#8e4c24"} hang={-0.15} filter={hairFilter} />
      </group>
      {/* tomato sauce smears */}
      {sauce > 0
        ? [
            [0.07, 0.13, 0.22, 0.03],
            [-0.12, 0.08, 0.2, 0.025],
            [0.0, 0.2, 0.2, 0.02],
            [0.14, -0.02, 0.2, 0.022],
            [-0.04, -0.03, 0.27, 0.018],
          ].map(([x, y, z, r], i) => (
            <mesh key={i} geometry={G.sphereLo} material={sauceMat} position={[x, y, z]} scale={[r * sauce, r * 0.8 * sauce, 0.02]} />
          ))
        : null}
    </group>
  );
};

const Arm: React.FC<{ side: 1 | -1; q1: THREE.Quaternion; q2: THREE.Quaternion }> = ({ side, q1, q2 }) => (
  <group position={[side * BOY.shoulder, BOY.shoulderY, 0]} quaternion={q1}>
    {/* torn sleeve */}
    <mesh material={shirt} position={[0, -0.04, 0]} castShadow>
      <cylinderGeometry args={[0.07, 0.085, 0.11, 10, 1, true]} />
    </mesh>
    {[0, 1, 2, 3, 4].map((i) => (
      <mesh key={i} geometry={G.cone} material={shirt} position={[Math.cos(i * 1.3) * 0.075, -0.11, Math.sin(i * 1.3) * 0.075]} rotation={[Math.PI, 0, 0]} scale={[0.025, 0.04, 0.012]} />
    ))}
    <mesh geometry={capsule(0.045, BOY.upper + 0.04)} material={skin} position={[0, -BOY.upper / 2, 0]} castShadow />
    <group position={[0, -BOY.upper, 0]} quaternion={q2}>
      <mesh geometry={capsule(0.042, BOY.fore + 0.03)} material={skin} position={[0, -BOY.fore / 2, 0]} castShadow />
      <mesh geometry={G.sphere} material={skin} position={[0, -BOY.fore - 0.02, 0]} scale={[0.05, 0.06, 0.045]} castShadow />
      <mesh geometry={G.sphere} material={skin} position={[-side * 0.04, -BOY.fore - 0.0, 0.025]} scale={[0.022, 0.032, 0.022]} />
    </group>
  </group>
);

const Leg: React.FC<{ side: 1 | -1; rot: number; hipY: number }> = ({ side, rot, hipY }) => (
  <group position={[side * 0.1, hipY, 0]} rotation={[rot, 0, side * 0.04]}>
    <mesh material={greenShorts} position={[0, -0.07, 0]} castShadow>
      <cylinderGeometry args={[0.085, 0.1, 0.16, 12]} />
    </mesh>
    {[0, 1, 2, 3, 4, 5].map((i) => (
      <mesh key={i} geometry={G.cone} material={greenShorts} position={[Math.cos(i * 1.05) * 0.095, -0.16, Math.sin(i * 1.05) * 0.095]} rotation={[Math.PI, 0, 0]} scale={[0.02, 0.03, 0.01]} />
    ))}
    <mesh geometry={capsule(0.045, 0.3)} material={skin} position={[0, -0.25, 0]} castShadow />
    {/* sneaker */}
    <group position={[0, -BOY.legLen + 0.02, 0.05]}>
      <mesh geometry={capsule(0.065, 0.25)} material={red} position={[0, 0.05, 0.0]} rotation={[Math.PI / 2, 0, 0]} scale={[1, 1, 0.8]} castShadow />
      <mesh geometry={G.box} material={sole} position={[0, 0.0, 0.0]} scale={[0.135, 0.035, 0.27]} castShadow />
      <mesh geometry={G.sphere} material={sole} position={[0, 0.03, 0.11]} scale={[0.066, 0.045, 0.045]} />
      {[0, 1, 2].map((i) => (
        <mesh key={i} geometry={G.cyl} material={sole} position={[0, 0.095, 0.02 + i * 0.03]} rotation={[0, 0, Math.PI / 2]} scale={[0.006, 0.07, 0.006]} />
      ))}
    </group>
  </group>
);

export const Boy: React.FC<{ pose: BoyPose }> = ({ pose }) => {
  shirt.map = shirtTex();
  const rig = boyRig(pose);
  const torso = useMemo(() => {
    const pts = [
      [0.0, -0.02],
      [0.17, 0.0],
      [0.2, 0.1],
      [0.21, 0.2],
      [0.19, 0.3],
      [0.13, 0.37],
      [0.06, 0.4],
    ].map(([x, y]) => new THREE.Vector2(x, y));
    return new THREE.LatheGeometry(pts, 32);
  }, []);
  return (
    <group position={pose.pos} rotation={[0, pose.rotY, 0]}>
      <Leg side={1} rot={pose.legL} hipY={pose.hipY} />
      <Leg side={-1} rot={pose.legR} hipY={pose.hipY} />
      <group position={[0, pose.hipY, 0]} rotation={[pose.lean, 0, pose.sway]}>
        {/* pelvis/shorts */}
        <mesh geometry={G.sphere} material={greenShorts} position={[0, 0.01, 0]} scale={[0.2, 0.12, 0.17]} castShadow />
        <mesh geometry={torso} material={shirt} castShadow receiveShadow />
        {/* torn hem rags */}
        {new Array(14).fill(0).map((_, i) => {
          const a = (i / 14) * Math.PI * 2;
          return (
            <mesh key={i} geometry={G.cone} material={shirt} position={[Math.cos(a) * 0.17, -0.03, Math.sin(a) * 0.15]} rotation={[Math.PI, 0, 0]} scale={[0.03, 0.06 + (i % 3) * 0.02, 0.012]} />
          );
        })}
        <mesh geometry={G.cyl} material={skin} position={[0, BOY.neckY, 0]} scale={[0.07, 0.06, 0.07]} />
        <Arm side={1} q1={rig.L.sol.upper} q2={rig.L.sol.fore} />
        <Arm side={-1} q1={rig.R.sol.upper} q2={rig.R.sol.fore} />
        <group position={[0, BOY.neckY, 0]} rotation={pose.head}>
          <group position={[0, BOY.headOff, 0.02]}>
            <BoyHead f={pose.face} sauce={pose.sauce} bristle={pose.bristle} />
          </group>
        </group>
      </group>
    </group>
  );
};
