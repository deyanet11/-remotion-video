import React from "react";
import {
  AbsoluteFill,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";

export const TestVideo: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames, width, height } = useVideoConfig();

  const hue = interpolate(frame, [0, durationInFrames], [200, 320]);
  const scale = spring({ frame, fps, config: { damping: 12 } });
  const rotation = interpolate(frame, [0, durationInFrames], [0, 360]);
  const textOpacity = interpolate(frame, [15, 40], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const seconds = Math.floor(frame / fps) + 1;
  const progress = frame / (durationInFrames - 1);

  return (
    <AbsoluteFill
      style={{
        background: `linear-gradient(160deg, hsl(${hue}, 70%, 45%), hsl(${hue + 60}, 70%, 25%))`,
        justifyContent: "center",
        alignItems: "center",
        fontFamily: "Helvetica, Arial, sans-serif",
        color: "white",
      }}
    >
      <div
        style={{
          width: 400,
          height: 400,
          borderRadius: 80,
          background: "rgba(255,255,255,0.9)",
          transform: `scale(${scale}) rotate(${rotation}deg)`,
          boxShadow: "0 30px 80px rgba(0,0,0,0.35)",
        }}
      />
      <div
        style={{
          position: "absolute",
          top: 300,
          fontSize: 110,
          fontWeight: 800,
          opacity: textOpacity,
          textAlign: "center",
        }}
      >
        Test Video
      </div>
      <div
        style={{
          position: "absolute",
          bottom: 360,
          fontSize: 260,
          fontWeight: 800,
        }}
      >
        {seconds}
      </div>
      <div
        style={{
          position: "absolute",
          bottom: 200,
          fontSize: 48,
          opacity: 0.85,
        }}
      >
        {width}×{height} · {fps} FPS
      </div>
      <div
        style={{
          position: "absolute",
          bottom: 100,
          left: 100,
          width: 880,
          height: 20,
          borderRadius: 10,
          background: "rgba(255,255,255,0.25)",
        }}
      >
        <div
          style={{
            width: `${progress * 100}%`,
            height: "100%",
            borderRadius: 10,
            background: "white",
          }}
        />
      </div>
    </AbsoluteFill>
  );
};
