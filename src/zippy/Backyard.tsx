import React, { useMemo } from "react";
import * as THREE from "three";
import { G, dirtTex, grassTex, roofTex, woodTex } from "./materials";
import { mulberry32 } from "./util";

const SkyDome: React.FC = () => {
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        uniforms: {},
        vertexShader: `varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0);} `,
        fragmentShader: `varying vec3 vP; void main(){
          float h = clamp(vP.y*1.2+0.05,0.0,1.0);
          vec3 top = vec3(0.20,0.48,0.92);
          vec3 mid = vec3(0.50,0.75,0.98);
          vec3 hor = vec3(0.98,0.93,0.80);
          vec3 c = mix(hor, mid, smoothstep(0.0,0.25,h));
          c = mix(c, top, smoothstep(0.25,0.9,h));
          // sun glow (upper left)
          vec3 sd = normalize(vec3(-0.6,0.55,-0.6));
          float s = max(dot(normalize(vP), sd),0.0);
          c += vec3(1.0,0.85,0.55)*pow(s,24.0)*0.8 + vec3(1.0,0.8,0.5)*pow(s,4.0)*0.15;
          gl_FragColor = vec4(c,1.0);
          #include <colorspace_fragment>
        }`,
      }),
    [],
  );
  return <mesh geometry={G.sphereLo} material={mat} scale={60} />;
};

const Cloud: React.FC<{ position: [number, number, number]; scale: number; seed: number }> = ({
  position,
  scale,
  seed,
}) => {
  const puffs = useMemo(() => {
    const r = mulberry32(seed);
    return new Array(9).fill(0).map((_, i) => ({
      p: [(i - 4) * 0.55 + (r() - 0.5) * 0.3, Math.sin((i / 8) * Math.PI) * 0.5 + r() * 0.3, (r() - 0.5) * 0.4] as [
        number,
        number,
        number,
      ],
      s: 0.45 + Math.sin((i / 8) * Math.PI) * 0.5 + r() * 0.2,
    }));
  }, [seed]);
  return (
    <group position={position} scale={scale}>
      {puffs.map((p, i) => (
        <mesh key={i} geometry={G.sphereLo} position={p.p} scale={p.s}>
          <meshStandardMaterial color="#ffffff" emissive="#dfe8ff" emissiveIntensity={0.55} roughness={1} />
        </mesh>
      ))}
    </group>
  );
};

const Fence: React.FC = () => {
  const { planks, mat } = useMemo(() => {
    const r = mulberry32(42);
    const arr: { x: number; h: number; tilt: number; tone: number }[] = [];
    for (let x = -7; x <= 7; x += 0.2) arr.push({ x, h: 1.7 + r() * 0.25, tilt: (r() - 0.5) * 0.04, tone: r() });
    return {
      planks: arr,
      mat: new THREE.MeshStandardMaterial({ map: woodTex([0.4, 1.2], "#b89a7a"), roughness: 0.9 }),
    };
  }, []);
  return (
    <group position={[0, 0, -3.2]}>
      {planks.map((p, i) => (
        <group key={i} position={[p.x, 0, 0]} rotation={[0, 0, p.tilt]}>
          <mesh geometry={G.box} material={mat} position={[0, p.h / 2, 0]} scale={[0.18, p.h, 0.04]} castShadow receiveShadow />
          <mesh geometry={G.cone} material={mat} position={[0, p.h + 0.04, 0]} scale={[0.09, 0.08, 0.02]} rotation={[0, Math.PI / 4, 0]} />
        </group>
      ))}
      <mesh geometry={G.box} material={mat} position={[0, 0.45, -0.05]} scale={[14, 0.1, 0.04]} />
      <mesh geometry={G.box} material={mat} position={[0, 1.35, -0.05]} scale={[14, 0.1, 0.04]} />
    </group>
  );
};

const Tree: React.FC = () => {
  const leaves = useMemo(() => {
    const r = mulberry32(7);
    return new Array(46).fill(0).map(() => ({
      p: [(r() - 0.5) * 3.2, 3.3 + r() * 1.6, (r() - 0.5) * 2.2] as [number, number, number],
      s: 0.45 + r() * 0.5,
      c: `hsl(${85 + r() * 25},${45 + r() * 20}%,${28 + r() * 18}%)`,
    }));
  }, []);
  const bark = useMemo(() => new THREE.MeshStandardMaterial({ map: woodTex([1, 3], "#7a5333"), roughness: 1 }), []);
  return (
    <group position={[-3.0, 0, -1.9]}>
      <mesh geometry={G.cyl} material={bark} position={[0, 1.6, 0]} scale={[0.32, 3.2, 0.32]} rotation={[0, 0, -0.08]} castShadow />
      <mesh geometry={G.cyl} material={bark} position={[0.55, 3.0, 0.2]} scale={[0.14, 1.6, 0.14]} rotation={[0.2, 0, -0.9]} castShadow />
      <mesh geometry={G.cyl} material={bark} position={[-0.4, 3.1, -0.1]} scale={[0.12, 1.3, 0.12]} rotation={[0, 0, 0.8]} castShadow />
      {leaves.map((l, i) => (
        <mesh key={i} geometry={G.sphereLo} position={l.p} scale={l.s} castShadow>
          <meshStandardMaterial color={l.c} roughness={0.9} flatShading />
        </mesh>
      ))}
    </group>
  );
};

const House: React.FC = () => {
  const wall = useMemo(() => new THREE.MeshStandardMaterial({ map: woodTex([2, 1], "#c99a5c"), roughness: 0.85 }), []);
  const roof = useMemo(() => new THREE.MeshStandardMaterial({ map: roofTex(), roughness: 0.8 }), []);
  return (
    <group position={[3.6, 0, -2.0]} rotation={[0, -0.35, 0]}>
      <mesh geometry={G.box} material={wall} position={[0, 1.4, 0]} scale={[3, 2.8, 2.6]} castShadow receiveShadow />
      <mesh geometry={G.box} material={roof} position={[0, 3.05, 0.25]} scale={[3.4, 0.12, 3.4]} rotation={[0.32, 0, 0]} castShadow />
      {/* window */}
      <mesh geometry={G.box} position={[-0.9, 1.6, 1.31]} scale={[0.8, 0.9, 0.04]}>
        <meshStandardMaterial color="#5f88a8" roughness={0.2} metalness={0.3} />
      </mesh>
      <mesh geometry={G.box} position={[-0.9, 1.6, 1.33]} scale={[0.86, 0.06, 0.04]}>
        <meshStandardMaterial color="#5b3b22" />
      </mesh>
      {/* birdhouse */}
      <group position={[0.4, 2.0, 1.4]}>
        <mesh geometry={G.box} scale={[0.35, 0.4, 0.3]} castShadow>
          <meshStandardMaterial map={woodTex([0.5, 0.5], "#a0703c")} />
        </mesh>
        <mesh geometry={G.cone} position={[0, 0.32, 0]} scale={[0.32, 0.25, 0.32]} rotation={[0, Math.PI / 4, 0]}>
          <meshStandardMaterial color="#6b4528" />
        </mesh>
        <mesh geometry={G.cyl} position={[0, 0.03, 0.155]} scale={[0.06, 0.01, 0.06]} rotation={[Math.PI / 2, 0, 0]}>
          <meshStandardMaterial color="#1e140c" />
        </mesh>
      </group>
    </group>
  );
};

const Barrel: React.FC<{ position: [number, number, number] }> = ({ position }) => {
  const geo = useMemo(() => {
    const pts: THREE.Vector2[] = [];
    for (let i = 0; i <= 12; i++) {
      const y = i / 12;
      pts.push(new THREE.Vector2(0.34 + Math.sin(y * Math.PI) * 0.06, y * 0.9));
    }
    return new THREE.LatheGeometry(pts, 32);
  }, []);
  const wood = useMemo(() => new THREE.MeshStandardMaterial({ map: woodTex([4, 1], "#a5753f"), roughness: 0.8, side: THREE.DoubleSide }), []);
  return (
    <group position={position}>
      <mesh geometry={geo} material={wood} castShadow receiveShadow />
      {[0.12, 0.45, 0.78].map((y) => (
        <mesh key={y} geometry={G.cyl} position={[0, y, 0]} scale={[0.375 + Math.sin(y * Math.PI) * 0.03, 0.04, 0.375 + Math.sin(y * Math.PI) * 0.03]}>
          <meshStandardMaterial color="#4b4f55" metalness={0.7} roughness={0.4} />
        </mesh>
      ))}
      <mesh geometry={G.cyl} position={[0, 0.88, 0]} scale={[0.33, 0.02, 0.33]}>
        <meshStandardMaterial color="#3a5a78" metalness={0.2} roughness={0.1} />
      </mesh>
    </group>
  );
};

const Bucket: React.FC<{ position: [number, number, number] }> = ({ position }) => (
  <group position={position} rotation={[0, 0.4, 0]}>
    <mesh position={[0, 0.17, 0]} castShadow>
      <cylinderGeometry args={[0.2, 0.15, 0.34, 28, 1, true]} />
      <meshStandardMaterial color="#9aa3ab" metalness={0.8} roughness={0.35} side={THREE.DoubleSide} />
    </mesh>
    <mesh position={[0, 0.34, 0]} rotation={[Math.PI / 2, 0, 0]}>
      <torusGeometry args={[0.2, 0.01, 8, 32]} />
      <meshStandardMaterial color="#7c858c" metalness={0.8} roughness={0.3} />
    </mesh>
  </group>
);

const GrassTufts: React.FC = () => {
  const mesh = useMemo(() => {
    const r = mulberry32(99);
    const n = 3000;
    const geo = new THREE.ConeGeometry(0.012, 0.16, 3);
    geo.translate(0, 0.08, 0);
    const mat = new THREE.MeshStandardMaterial({ color: "#7fae3a", roughness: 0.9 });
    const im = new THREE.InstancedMesh(geo, mat, n);
    const m = new THREE.Matrix4();
    const c = new THREE.Color();
    let k = 0;
    for (let i = 0; i < n * 3 && k < n; i++) {
      const x = (r() - 0.5) * 10;
      const z = -3 + r() * 6;
      // keep the path area clear-ish
      if (Math.abs(z - 0.2) < 1.1 && Math.abs(x) < 2.8 && r() < 0.9) continue;
      m.compose(
        new THREE.Vector3(x, 0, z),
        new THREE.Quaternion().setFromEuler(new THREE.Euler((r() - 0.5) * 0.5, r() * 6, (r() - 0.5) * 0.5)),
        new THREE.Vector3(1, 0.6 + r() * 0.9, 1),
      );
      im.setMatrixAt(k, m);
      im.setColorAt(k, c.setHSL(0.2 + r() * 0.08, 0.5, 0.28 + r() * 0.2));
      k++;
    }
    im.count = k;
    im.receiveShadow = true;
    return im;
  }, []);
  return <primitive object={mesh} />;
};

const Stones: React.FC = () => {
  const stones = useMemo(() => {
    const r = mulberry32(5);
    return new Array(14).fill(0).map(() => ({
      p: [(r() - 0.5) * 8, 0.03, -2.7 + r() * 0.5] as [number, number, number],
      s: [0.12 + r() * 0.15, 0.07 + r() * 0.07, 0.1 + r() * 0.12] as [number, number, number],
    }));
  }, []);
  return (
    <>
      {stones.map((s, i) => (
        <mesh key={i} geometry={G.sphereLo} position={s.p} scale={s.s} castShadow receiveShadow>
          <meshStandardMaterial color="#9a958c" roughness={0.9} />
        </mesh>
      ))}
    </>
  );
};

export const Table: React.FC = () => {
  const wood = useMemo(() => new THREE.MeshStandardMaterial({ map: woodTex([1.5, 1], "#a86b38"), roughness: 0.6 }), []);
  return (
    <group>
      <mesh geometry={G.box} material={wood} position={[0, 0.6, 0]} scale={[1.4, 0.05, 0.85]} castShadow receiveShadow />
      {[
        [-0.62, -0.36],
        [0.62, -0.36],
        [-0.62, 0.36],
        [0.62, 0.36],
      ].map(([x, z], i) => (
        <mesh key={i} geometry={G.box} material={wood} position={[x, 0.29, z]} scale={[0.07, 0.58, 0.07]} castShadow />
      ))}
      {/* plate */}
      <mesh position={[0, 0.632, 0]} receiveShadow castShadow>
        <cylinderGeometry args={[0.24, 0.18, 0.018, 40]} />
        <meshStandardMaterial color="#f4f1ea" roughness={0.25} />
      </mesh>
      <mesh position={[0, 0.642, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.225, 0.008, 8, 48]} />
        <meshStandardMaterial color="#3f7fc4" roughness={0.3} />
      </mesh>
      {/* crate the cat stands on */}
      <group position={[0.98, 0, 0.05]}>
        <mesh geometry={G.box} position={[0, 0.16, 0]} scale={[0.42, 0.32, 0.42]} castShadow receiveShadow>
          <meshStandardMaterial map={woodTex([1, 1], "#c08a4a")} roughness={0.85} />
        </mesh>
        {[-0.08, 0.08].map((y) => (
          <mesh key={y} geometry={G.box} position={[0, 0.16 + y, 0.212]} scale={[0.43, 0.05, 0.01]}>
            <meshStandardMaterial color="#7d5530" />
          </mesh>
        ))}
      </group>
    </group>
  );
};

export const Backyard: React.FC = () => {
  const grass = useMemo(() => new THREE.MeshStandardMaterial({ map: grassTex(), roughness: 0.95 }), []);
  const dirt = useMemo(() => new THREE.MeshStandardMaterial({ map: dirtTex(), roughness: 1 }), []);
  return (
    <group>
      <SkyDome />
      <mesh geometry={G.box} material={grass} position={[0, -0.05, 0]} scale={[40, 0.1, 40]} receiveShadow />
      {/* worn dirt patio under table */}
      <mesh position={[-0.3, 0.002, 0.2]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow material={dirt}>
        <circleGeometry args={[2.6, 48]} />
      </mesh>
      <Fence />
      <Tree />
      <House />
      <Barrel position={[2.2, 0, -0.9]} />
      <Bucket position={[-2.6, 0, -0.6]} />
      <GrassTufts />
      <Stones />
      <Cloud position={[3, 7, -14]} scale={1.6} seed={1} />
      <Cloud position={[-6, 8.5, -16]} scale={1.3} seed={2} />
      <Cloud position={[9, 9, -18]} scale={1.8} seed={3} />
      <Cloud position={[-1, 10, -20]} scale={1.2} seed={4} />
    </group>
  );
};
