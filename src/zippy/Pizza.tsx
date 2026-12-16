import React, { useMemo } from "react";
import * as THREE from "three";
import { G } from "./materials";
import { mulberry32 } from "./util";

// Slice lies in local XZ plane, normal +Y. Crust at x=-L, tip at x=+L. Split at x=0.
export const PL = 0.17;
const HW = 0.13; // half width at crust
const hwAt = (x: number) => (HW * (PL - x)) / (2 * PL);

const shapeGeo = (pts: [number, number][], depth: number, bevel: number) => {
  const s = new THREE.Shape();
  pts.forEach(([x, z], i) => (i ? s.lineTo(x, -z) : s.moveTo(x, -z)));
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, {
    depth,
    bevelEnabled: bevel > 0,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: 3,
    curveSegments: 4,
  });
  g.rotateX(-Math.PI / 2);
  return g;
};

const piecePts = (x0: number, x1: number, inset = 0): [number, number][] => {
  const a: [number, number][] = [];
  const h0 = Math.max(hwAt(x0) - inset, 0.002);
  const h1 = Math.max(hwAt(x1) - inset, 0.002);
  a.push([x0 + inset, -h0], [x1 - (x1 >= PL - 1e-6 ? inset * 2 : inset * 0), -h1]);
  if (h1 > 0.003) a.push([x1, h1]);
  a.push([x0 + inset, h0]);
  return a;
};

type Topping = { x: number; z: number; r: number; kind: "pep" | "basil" };

const usePiece = (x0: number, x1: number, seed: number) =>
  useMemo(() => {
    const dough = shapeGeo(piecePts(x0, x1), 0.012, 0.004);
    const cheese = shapeGeo(piecePts(x0, x1, 0.012), 0.008, 0.006);
    const r = mulberry32(seed);
    const tops: Topping[] = [];
    for (let i = 0; i < 26; i++) {
      const x = x0 + 0.03 + r() * (x1 - x0 - 0.04);
      const hw = hwAt(x) - 0.03;
      if (hw <= 0.01) continue;
      const z = (r() * 2 - 1) * hw;
      if (tops.some((t) => Math.hypot(t.x - x, t.z - z) < 0.055)) continue;
      tops.push({ x, z, r: 0.022 + r() * 0.006, kind: tops.filter((t) => t.kind === "pep").length < 3 ? "pep" : "basil" });
    }
    return { dough, cheese, tops };
  }, [x0, x1, seed]);

const crustGeo = new THREE.CapsuleGeometry(0.022, 2 * HW - 0.05, 6, 12);
const doughMat = new THREE.MeshStandardMaterial({ color: "#e3b26a", roughness: 0.8 });
const crustMat = new THREE.MeshStandardMaterial({ color: "#c98a3e", roughness: 0.7 });
const cheeseMat = new THREE.MeshStandardMaterial({
  color: "#ffcf4a",
  roughness: 0.28,
  emissive: "#7a4a00",
  emissiveIntensity: 0.15,
});
const pepMat = new THREE.MeshStandardMaterial({ color: "#b5281c", roughness: 0.4 });
const basilMat = new THREE.MeshStandardMaterial({ color: "#2f7a2a", roughness: 0.6 });
const stringMat = new THREE.MeshStandardMaterial({
  color: "#ffd75a",
  roughness: 0.3,
  emissive: "#8a5a00",
  emissiveIntensity: 0.2,
});

const Piece: React.FC<{ x0: number; x1: number; seed: number; crust?: boolean; bitten?: boolean }> = ({
  x0,
  x1,
  seed,
  crust,
  bitten,
}) => {
  const { dough, cheese, tops } = usePiece(x0, x1, seed);
  return (
    <group>
      <mesh geometry={dough} material={doughMat} castShadow receiveShadow />
      <mesh geometry={cheese} material={cheeseMat} position={[0, 0.012, 0]} castShadow />
      {tops.map((t, i) =>
        t.kind === "pep" ? (
          <mesh key={i} geometry={G.cyl} material={pepMat} position={[t.x, 0.03, t.z]} scale={[t.r, 0.006, t.r]} castShadow />
        ) : (
          <mesh key={i} geometry={G.sphereLo} material={basilMat} position={[t.x, 0.028, t.z]} scale={[0.012, 0.003, 0.007]} rotation={[0, i, 0]} />
        ),
      )}
      {crust ? (
        <mesh geometry={crustGeo} material={crustMat} position={[x0 + 0.008, 0.016, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[1.1, 1, 0.95]} castShadow />
      ) : null}
      {bitten ? (
        // bite marks: dark crescents at the broken edge
        [0, 1, 2].map((i) => (
          <mesh key={i} geometry={G.sphereLo} position={[x1 + 0.006, 0.012, (i - 1) * 0.035]} scale={[0.014, 0.022, 0.02]}>
            <meshStandardMaterial color="#e9b05c" roughness={0.9} />
          </mesh>
        ))
      ) : null}
    </group>
  );
};

/** Gooey cheese strings between the two pieces */
const CheeseStrings: React.FC<{ gap: number; sag: number }> = ({ gap, sag }) => {
  const geos = useMemo(() => {
    if (gap < 0.004) return [];
    const zs = [-0.05, -0.028, -0.01, 0.012, 0.03, 0.052];
    const thin = Math.sqrt(0.08 / (0.08 + gap));
    return zs.map((z, i) => {
      const off = ((i * 37) % 10) / 10;
      const a = new THREE.Vector3(-gap / 2 - 0.01, 0.018, z * (1 + gap * 0.2));
      const b = new THREE.Vector3(gap / 2 + 0.01, 0.018, z * 0.6);
      const mid = new THREE.Vector3(off * 0.04 - 0.02, 0.018 - sag * (0.7 + off * 0.6), z * 0.8);
      const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
      const r = (0.006 + off * 0.004) * thin;
      // taper tube via custom radius: approximate with TubeGeometry + scaling vertices near middle
      const g = new THREE.TubeGeometry(curve, 24, r, 6, false);
      const pos = g.attributes.position as THREE.BufferAttribute;
      // squeeze middle thinner
      const n = 25;
      for (let s = 0; s < n; s++) {
        const t = s / (n - 1);
        const p = curve.getPoint(t);
        const k = 0.45 + 0.55 * Math.pow(Math.abs(t - 0.5) * 2, 1.5);
        for (let v = 0; v < 7; v++) {
          const idx = s * 7 + v;
          if (idx >= pos.count) continue;
          pos.setXYZ(
            idx,
            p.x + (pos.getX(idx) - p.x) * k,
            p.y + (pos.getY(idx) - p.y) * k,
            p.z + (pos.getZ(idx) - p.z) * k,
          );
        }
      }
      pos.needsUpdate = true;
      g.computeVertexNormals();
      return g;
    });
  }, [gap, sag]);
  return (
    <>
      {geos.map((g, i) => (
        <mesh key={i} geometry={g} material={stringMat} castShadow />
      ))}
    </>
  );
};

export const Pizza: React.FC<{
  position: [number, number, number];
  quaternion: THREE.Quaternion;
  gap?: number;
  sag?: number;
  tip?: boolean;
  squash?: number;
  steam?: number;
}> = ({ position, quaternion, gap = 0, sag = 0, tip = true, squash = 0 }) => {
  return (
    <group position={position} quaternion={quaternion} scale={[1 + squash * 0.3, 1 - squash * 0.5, 1 + squash * 0.3]}>
      <group position={[-gap / 2, 0, 0]}>
        <Piece x0={-PL} x1={0} seed={3} crust bitten={!tip} />
      </group>
      {tip ? (
        <group position={[gap / 2, 0, 0]}>
          <Piece x0={0} x1={PL} seed={11} />
        </group>
      ) : null}
      {tip ? <CheeseStrings gap={gap} sag={sag} /> : null}
    </group>
  );
};

/** grip points (local) */
export const CRUST_GRIP = -0.14;
export const TIP_GRIP = 0.11;
