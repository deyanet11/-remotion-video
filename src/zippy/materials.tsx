import React, { useMemo } from "react";
import * as THREE from "three";
import { mulberry32 } from "./util";

const cache = new Map<string, THREE.Texture>();

export const canvasTex = (
  key: string,
  w: number,
  h: number,
  draw: (ctx: CanvasRenderingContext2D, rnd: () => number) => void,
  repeat: [number, number] = [1, 1],
  srgb = true,
) => {
  const k = `${key}:${repeat.join("x")}`;
  const hit = cache.get(k);
  if (hit) return hit;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d")!;
  draw(ctx, mulberry32(key.length * 9973 + w));
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(...repeat);
  t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  cache.set(k, t);
  return t;
};

export const woodTex = (repeat: [number, number] = [1, 1], tone = "#b07a45") =>
  canvasTex(
    "wood" + tone,
    512,
    512,
    (ctx, r) => {
      ctx.fillStyle = tone;
      ctx.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 260; i++) {
        const y = r() * 512;
        ctx.strokeStyle = `rgba(${60 + r() * 40},${30 + r() * 25},${10 + r() * 10},${0.08 + r() * 0.18})`;
        ctx.lineWidth = 0.5 + r() * 2.5;
        ctx.beginPath();
        ctx.moveTo(0, y);
        for (let x = 0; x <= 512; x += 32)
          ctx.lineTo(x, y + Math.sin(x * 0.02 + i) * 3 * r());
        ctx.stroke();
      }
      for (let i = 0; i < 6; i++) {
        const x = r() * 512,
          y = r() * 512;
        const g = ctx.createRadialGradient(x, y, 1, x, y, 10 + r() * 10);
        g.addColorStop(0, "rgba(60,30,10,0.55)");
        g.addColorStop(1, "rgba(60,30,10,0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(x, y, 22, 9, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    },
    repeat,
  );

export const grassTex = () =>
  canvasTex(
    "grass",
    1024,
    1024,
    (ctx, r) => {
      ctx.fillStyle = "#6d9a2e";
      ctx.fillRect(0, 0, 1024, 1024);
      for (let i = 0; i < 60; i++) {
        const x = r() * 1024,
          y = r() * 1024;
        const g = ctx.createRadialGradient(x, y, 0, x, y, 60 + r() * 120);
        const light = r() > 0.5;
        g.addColorStop(0, light ? "rgba(170,200,70,0.35)" : "rgba(40,80,20,0.3)");
        g.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, 1024, 1024);
      }
      for (let i = 0; i < 26000; i++) {
        const x = r() * 1024,
          y = r() * 1024;
        const l = 4 + r() * 10;
        const hue = 70 + r() * 30;
        ctx.strokeStyle = `hsla(${hue},${45 + r() * 25}%,${25 + r() * 30}%,0.8)`;
        ctx.lineWidth = 1 + r();
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + (r() - 0.5) * 4, y - l);
        ctx.stroke();
      }
    },
    [14, 14],
  );

export const dirtTex = () =>
  canvasTex(
    "dirt",
    512,
    512,
    (ctx, r) => {
      ctx.fillStyle = "#a88456";
      ctx.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 9000; i++) {
        const x = r() * 512,
          y = r() * 512;
        const s = r() * 3 + 0.5;
        ctx.fillStyle = `rgba(${90 + r() * 90},${60 + r() * 60},${30 + r() * 40},${0.3 + r() * 0.5})`;
        ctx.fillRect(x, y, s, s);
      }
      for (let i = 0; i < 40; i++) {
        ctx.fillStyle = `rgba(150,140,130,${0.5 + r() * 0.4})`;
        ctx.beginPath();
        ctx.ellipse(r() * 512, r() * 512, 2 + r() * 6, 2 + r() * 4, r() * 3, 0, 7);
        ctx.fill();
      }
    },
    [3, 3],
  );

export const roofTex = () =>
  canvasTex(
    "roof",
    512,
    512,
    (ctx, r) => {
      ctx.fillStyle = "#9c4a2a";
      ctx.fillRect(0, 0, 512, 512);
      for (let row = 0; row < 8; row++) {
        for (let col = 0; col < 9; col++) {
          const x = col * 64 + (row % 2) * 32 - 32;
          const y = row * 64;
          ctx.fillStyle = `hsl(${14 + r() * 10},${45 + r() * 15}%,${34 + r() * 12}%)`;
          ctx.beginPath();
          ctx.moveTo(x + 2, y);
          ctx.lineTo(x + 62, y);
          ctx.quadraticCurveTo(x + 64, y + 60, x + 32, y + 62);
          ctx.quadraticCurveTo(x, y + 60, x + 2, y);
          ctx.fill();
          ctx.fillStyle = "rgba(0,0,0,0.25)";
          ctx.fillRect(x, y + 58, 64, 6);
        }
      }
    },
    [3, 2],
  );

/** random-value texture for shell fur (alphaTest per shell). */
export const furNoise = (density: number) =>
  canvasTex(
    "fur" + density,
    256,
    256,
    (ctx, r) => {
      const img = ctx.createImageData(256, 256);
      for (let i = 0; i < 256 * 256; i++) {
        const v = Math.pow(r(), 0.8) * 255;
        img.data[i * 4] = v;
        img.data[i * 4 + 1] = v;
        img.data[i * 4 + 2] = v;
        img.data[i * 4 + 3] = 255;
      }
      ctx.putImageData(img, 0, 0);
    },
    [density, density],
    false,
  );

export const fixNearest = (t: THREE.Texture) => {
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestMipmapLinearFilter;
  return t;
};

// ---------- shell fur ----------
const shellGeoCache = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry[]>();
const makeShells = (geo: THREE.BufferGeometry, n: number, len: number) => {
  const hit = shellGeoCache.get(geo);
  if (hit && hit.length === n) return hit;
  const out: THREE.BufferGeometry[] = [];
  const pos = geo.attributes.position;
  const nor = geo.attributes.normal;
  for (let i = 1; i <= n; i++) {
    const g = geo.clone();
    const p = g.attributes.position as THREE.BufferAttribute;
    const k = (len * i) / n;
    for (let v = 0; v < pos.count; v++) {
      // slight gravity droop toward -Y for outer shells
      const droop = k * k * 1.2;
      p.setXYZ(
        v,
        pos.getX(v) + nor.getX(v) * k,
        pos.getY(v) + nor.getY(v) * k - droop,
        pos.getZ(v) + nor.getZ(v) * k,
      );
    }
    p.needsUpdate = true;
    out.push(g);
  }
  shellGeoCache.set(geo, out);
  return out;
};

const matCache = new Map<string, THREE.MeshStandardMaterial[]>();
const shellMats = (color: string, tip: string, n: number, density: number) => {
  const key = `${color}|${tip}|${n}|${density}`;
  const hit = matCache.get(key);
  if (hit) return hit;
  const base = new THREE.Color(color);
  const tc = new THREE.Color(tip);
  const noise = fixNearest(furNoise(density));
  const mats: THREE.MeshStandardMaterial[] = [];
  for (let i = 1; i <= n; i++) {
    const t = i / n;
    const c = base.clone().multiplyScalar(0.55 + 0.45 * t).lerp(tc, t * t * 0.6);
    mats.push(
      new THREE.MeshStandardMaterial({
        color: c,
        roughness: 0.95,
        alphaMap: noise,
        alphaTest: 0.08 + 0.85 * t,
        side: THREE.DoubleSide,
      }),
    );
  }
  matCache.set(key, mats);
  return mats;
};

export const Furry: React.FC<{
  geometry: THREE.BufferGeometry;
  color: string;
  tip?: string;
  length?: number;
  shells?: number;
  density?: number;
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: [number, number, number] | number;
  castShadow?: boolean;
}> = ({
  geometry,
  color,
  tip,
  length = 0.03,
  shells = 10,
  density = 24,
  castShadow = true,
  ...rest
}) => {
  const geos = useMemo(() => makeShells(geometry, shells, length), [geometry, shells, length]);
  const mats = useMemo(() => shellMats(color, tip ?? color, shells, density), [color, tip, shells, density]);
  const baseMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: new THREE.Color(color).multiplyScalar(0.5),
        roughness: 1,
      }),
    [color],
  );
  return (
    <group {...rest}>
      <mesh geometry={geometry} material={baseMat} castShadow={castShadow} receiveShadow />
      {geos.map((g, i) => (
        <mesh key={i} geometry={g} material={mats[i]} receiveShadow />
      ))}
    </group>
  );
};

// shared geometries
export const G = {
  sphere: new THREE.SphereGeometry(1, 40, 28),
  sphereLo: new THREE.SphereGeometry(1, 20, 14),
  sphereFur: new THREE.SphereGeometry(1, 36, 24),
  box: new THREE.BoxGeometry(1, 1, 1),
  cyl: new THREE.CylinderGeometry(1, 1, 1, 24),
  cone: new THREE.ConeGeometry(1, 1, 16),
  capsule: new THREE.CapsuleGeometry(1, 1, 8, 16),
};

const ellCache = new Map<string, THREE.BufferGeometry>();
/** cached ellipsoid geometry baked to real size (so shell fur length is in world units) */
export const ellipsoid = (rx: number, ry: number, rz: number, seg = 36) => {
  const k = `${rx}|${ry}|${rz}|${seg}`;
  const hit = ellCache.get(k);
  if (hit) return hit;
  const g = new THREE.SphereGeometry(1, seg, Math.round(seg * 0.7));
  g.scale(rx, ry, rz);
  g.computeVertexNormals();
  ellCache.set(k, g);
  return g;
};

const capCache = new Map<string, THREE.BufferGeometry>();
/** capsule with true radius r and total length len (along Y) */
export const capsule = (r: number, len: number) => {
  const k = `${r}|${len}`;
  const hit = capCache.get(k);
  if (hit) return hit;
  const g = new THREE.CapsuleGeometry(r, Math.max(0.001, len - 2 * r), 8, 16);
  capCache.set(k, g);
  return g;
};
