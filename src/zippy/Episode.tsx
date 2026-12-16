import { ThreeCanvas } from "@remotion/three";
import { useThree } from "@react-three/fiber";
import React, { useMemo } from "react";
import { AbsoluteFill, Audio, getInputProps, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import * as THREE from "three";
import { Backyard, Table } from "./Backyard";
import { Boy } from "./Boy";
import { Cat } from "./Cat";
import { G } from "./materials";
import { Pizza } from "./Pizza";
import { T, frameState, Shot } from "./timeline";
import { mulberry32 } from "./util";

const CameraRig: React.FC<{ shot: Shot }> = ({ shot }) => {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  camera.fov = shot.fov;
  camera.near = 0.02;
  camera.far = 200;
  camera.position.set(...shot.pos);
  camera.up.set(Math.sin(shot.roll), Math.cos(shot.roll), 0);
  camera.lookAt(...shot.look);
  camera.updateProjectionMatrix();
  return null;
};

const Lights: React.FC = () => {
  const light = useMemo(() => {
    const l = new THREE.DirectionalLight("#fff1d6", 3.2);
    l.position.set(-4, 7, 4.5);
    l.castShadow = true;
    l.shadow.mapSize.set(2048, 2048);
    l.shadow.camera.left = -4;
    l.shadow.camera.right = 4;
    l.shadow.camera.top = 4;
    l.shadow.camera.bottom = -4;
    l.shadow.camera.near = 1;
    l.shadow.camera.far = 20;
    l.shadow.bias = -0.0004;
    l.shadow.normalBias = 0.02;
    l.shadow.radius = 4;
    l.target.position.set(-0.5, 0, 0);
    return l;
  }, []);
  return (
    <>
      <primitive object={light} />
      <primitive object={light.target} />
      <hemisphereLight args={["#bcdcff", "#6a7a3a", 1.25]} />
      {/* warm rim light from behind */}
      <directionalLight color="#ffd39a" intensity={1.6} position={[3, 3, -5]} />
      <ambientLight intensity={0.15} />
    </>
  );
};

const Dust: React.FC<{ pos: [number, number, number]; t: number; seed: number }> = ({ pos, t, seed }) => {
  const puffs = useMemo(() => {
    const r = mulberry32(seed);
    return new Array(12).fill(0).map(() => ({ a: r() * Math.PI * 2, s: 0.5 + r() * 0.7, u: r() }));
  }, [seed]);
  return (
    <group position={pos}>
      {puffs.map((p, i) => {
        const d = (0.08 + 0.35 * Math.pow(t, 0.6)) * p.s;
        return (
          <mesh key={i} geometry={G.sphereLo} position={[Math.cos(p.a) * d, 0.04 + t * 0.15 * p.u, Math.sin(p.a) * d]} scale={(0.05 + 0.08 * t) * p.s}>
            <meshStandardMaterial color="#d8c39b" transparent opacity={(1 - t) * 0.7} roughness={1} depthWrite={false} />
          </mesh>
        );
      })}
    </group>
  );
};

const Crumbs: React.FC<{ pos: [number, number, number]; t: number }> = ({ pos, t }) => {
  const bits = useMemo(() => {
    const r = mulberry32(77);
    return new Array(10).fill(0).map(() => [r() - 0.5, r() * 0.8 + 0.3, r() - 0.5] as [number, number, number]);
  }, []);
  return (
    <group position={pos}>
      {bits.map((b, i) => (
        <mesh key={i} geometry={G.sphereLo} position={[b[0] * 0.3 * t, -0.08 + b[1] * 0.15 * t - 0.8 * t * t, b[2] * 0.3 * t + 0.12]} scale={0.008 + (i % 3) * 0.003}>
          <meshStandardMaterial color={i % 2 ? "#e9b05c" : "#ffcf4a"} />
        </mesh>
      ))}
    </group>
  );
};

const Scene: React.FC<{ frame: number }> = ({ frame }) => {
  const st = frameState(frame);
  const dbg = getInputProps() as { cam?: Shot };
  return (
    <>
      <CameraRig shot={dbg.cam ?? st.cam} />
      <Lights />
      <Backyard />
      <Table />
      <Boy pose={st.boy} />
      <Cat pose={st.cat} />
      <Pizza position={st.pizza.pos} quaternion={st.pizza.quat} gap={st.pizza.gap} sag={st.pizza.sag} tip={st.pizza.tip} squash={st.pizza.squash} />
      {st.dust.map((d, i) => (
        <Dust key={i} pos={d.pos} t={d.t} seed={i + 3} />
      ))}
      {st.crumbs ? <Crumbs pos={st.crumbs.pos} t={st.crumbs.t} /> : null}
    </>
  );
};

const LOGO = "ZIPPYTOONS";
const COLORS = ["#ff4d4d", "#ff9f1c", "#ffd23f", "#3ddc97", "#2ec4ff", "#7b61ff", "#ff5fa2", "#ff4d4d", "#ffd23f", "#3ddc97"];

const Logo: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const f = frame - T.logo;
  if (f < 0) return null;
  const bg = spring({ frame: f, fps, config: { damping: 11, stiffness: 160 } });
  return (
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "flex-start", paddingTop: 210 }}>
      <div
        style={{
          transform: `scale(${bg}) rotate(${interpolate(bg, [0, 1], [-12, -4])}deg)`,
          padding: "26px 46px 34px",
          borderRadius: 48,
          background: "linear-gradient(180deg,#2b1a6b,#170c3d)",
          border: "8px solid #ffffff",
          boxShadow: "0 18px 0 #0b0522, 0 30px 60px rgba(0,0,0,0.45)",
          display: "flex",
        }}
      >
        {LOGO.split("").map((ch, i) => {
          const s = spring({ frame: f - 3 - i * 1.6, fps, config: { damping: 8, stiffness: 220 } });
          const bob = Math.sin((frame + i * 5) * 0.25) * 6 * Math.min(1, Math.max(0, f - 20) / 10);
          return (
            <span
              key={i}
              style={{
                fontFamily: "'Arial Black', 'Helvetica Neue', Arial, sans-serif",
                fontWeight: 900,
                fontSize: 112,
                lineHeight: 1,
                color: COLORS[i],
                display: "inline-block",
                transform: `translateY(${(1 - s) * -160 + bob}px) scale(${s})`,
                WebkitTextStroke: "6px #ffffff",
                paintOrder: "stroke fill",
                textShadow: "0 8px 0 #0b0522, 0 10px 18px rgba(0,0,0,0.5)",
                letterSpacing: -2,
              }}
            >
              {ch}
            </span>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};

export const ZippyEpisode: React.FC = () => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const st = frameState(frame);
  // cut flash / fade in
  const fadeIn = interpolate(frame, [0, 8], [1, 0], { extrapolateRight: "clamp" });
  return (
    <AbsoluteFill style={{ backgroundColor: "#9cc9f0" }}>
      <ThreeCanvas
        width={width}
        height={height}
        shadows={{ type: THREE.PCFSoftShadowMap }}
        gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.05, preserveDrawingBuffer: true }}
        camera={{ fov: 40, position: [0, 1, 3], near: 0.02, far: 200 }}
      >
        <Scene frame={frame} />
      </ThreeCanvas>
      {/* warm cinematic grade + vignette */}
      <AbsoluteFill
        style={{
          background: "radial-gradient(ellipse at 50% 45%, rgba(0,0,0,0) 55%, rgba(30,15,0,0.38) 100%)",
          pointerEvents: "none",
        }}
      />
      <AbsoluteFill style={{ background: "rgba(255,200,120,0.05)", mixBlendMode: "soft-light" }} />
      <AbsoluteFill style={{ background: "#fff", opacity: st.flash }} />
      <AbsoluteFill style={{ background: "#000", opacity: fadeIn }} />
      <Logo />
      <Audio src={staticFile("zippy/music.wav")} volume={0.55} />
      <Audio src={staticFile("zippy/sfx.wav")} volume={1} />
    </AbsoluteFill>
  );
};
