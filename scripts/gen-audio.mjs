// Generates the original music + cartoon SFX for "The Last Pizza Slice" (all synthesized, no samples).
import fs from "node:fs";
import path from "node:path";

const SR = 44100;
const DUR = 15;
const N = SR * DUR;
const FPS = 30;
const fr = (f) => f / FPS;

let seed = 12345;
const rnd = () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
};

const mkBuf = () => [new Float32Array(N), new Float32Array(N)];
const music = mkBuf();
const sfx = mkBuf();

const add = (buf, t0, samples, gain = 1, pan = 0) => {
  const i0 = Math.round(t0 * SR);
  const gl = gain * Math.min(1, 1 - pan);
  const gr = gain * Math.min(1, 1 + pan);
  for (let i = 0; i < samples.length; i++) {
    const k = i0 + i;
    if (k < 0 || k >= N) continue;
    buf[0][k] += samples[i] * gl;
    buf[1][k] += samples[i] * gr;
  }
};

const midi = (m) => 440 * Math.pow(2, (m - 69) / 12);
const env = (t, a, d, s, r, len) => {
  if (t < a) return t / a;
  if (t < a + d) return 1 - (1 - s) * ((t - a) / d);
  if (t < len) return s;
  if (t < len + r) return s * (1 - (t - len) / r);
  return 0;
};

// one-pole lowpass helper
const lp = (arr, cut) => {
  const a = Math.exp((-2 * Math.PI * cut) / SR);
  let y = 0;
  for (let i = 0; i < arr.length; i++) {
    y = (1 - a) * arr[i] + a * y;
    arr[i] = y;
  }
  return arr;
};
const hp = (arr, cut) => {
  const low = lp(Float32Array.from(arr), cut);
  for (let i = 0; i < arr.length; i++) arr[i] -= low[i];
  return arr;
};

// ---------- instruments ----------
const pluck = (freq, len = 0.25, bright = 0.5) => {
  // Karplus-Strong
  const n = Math.floor(SR * (len + 0.3));
  const out = new Float32Array(n);
  const p = Math.max(2, Math.round(SR / freq));
  const buf = new Float32Array(p).map(() => rnd() * 2 - 1);
  let idx = 0;
  for (let i = 0; i < n; i++) {
    const a = buf[idx];
    const b = buf[(idx + 1) % p];
    const v = (a * (0.5 + bright * 0.5) + b * (0.5 - bright * 0.5)) * 0.996;
    buf[idx] = v;
    out[i] = a * (i < SR * len ? 1 : Math.max(0, 1 - (i - SR * len) / (SR * 0.3)));
    idx = (idx + 1) % p;
  }
  return out;
};

const tone = (freq, len, { type = "sine", a = 0.005, d = 0.1, s = 0.6, r = 0.1, vib = 0, vibR = 5, glide = 0 } = {}) => {
  const n = Math.floor(SR * (len + r));
  const out = new Float32Array(n);
  let ph = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const f = (freq + glide * t) * (1 + vib * Math.sin(2 * Math.PI * vibR * t));
    ph += f / SR;
    const x = ph % 1;
    let v;
    if (type === "sine") v = Math.sin(2 * Math.PI * x);
    else if (type === "square") v = x < 0.5 ? 0.6 : -0.6;
    else if (type === "saw") v = 2 * x - 1;
    else v = 1 - 4 * Math.abs(x - 0.5); // triangle
    out[i] = v * env(t, a, d, s, r, len);
  }
  return out;
};

const noise = (len, { a = 0.002, d = 0.05, s = 0, r = 0.02 } = {}) => {
  const n = Math.floor(SR * (len + r));
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = (rnd() * 2 - 1) * env(i / SR, a, d, s, r, len);
  return out;
};

const kick = () => {
  const n = Math.floor(SR * 0.35);
  const out = new Float32Array(n);
  let ph = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const f = 45 + 110 * Math.exp(-t * 28);
    ph += f / SR;
    out[i] = Math.sin(2 * Math.PI * ph) * Math.exp(-t * 9);
  }
  return out;
};
const snare = () => {
  const nz = hp(noise(0.16, { d: 0.14 }), 1200);
  const t = tone(190, 0.08, { d: 0.07, s: 0 });
  for (let i = 0; i < t.length; i++) nz[i] += t[i] * 0.5;
  return nz;
};
const hat = () => hp(noise(0.04, { d: 0.035 }), 7000);

const brassStab = (notes, len = 0.5) => {
  let out = null;
  for (const m of notes) {
    const t = lp(tone(midi(m), len, { type: "saw", a: 0.02, d: 0.25, s: 0.5, r: 0.25, vib: 0.004 }), 1800);
    if (!out) out = t;
    else for (let i = 0; i < t.length; i++) out[i] += t[i];
  }
  return out;
};

const glock = (m, len = 0.6) => {
  const f = midi(m);
  const a = tone(f, len, { a: 0.001, d: len, s: 0, r: 0.05 });
  const b = tone(f * 2.76, len * 0.4, { a: 0.001, d: len * 0.4, s: 0, r: 0.02 });
  for (let i = 0; i < b.length; i++) a[i] += b[i] * 0.3;
  return a;
};

// ---------- MUSIC ----------
const BPM = 128;
const beat = 60 / BPM;

// 0-3s: suspense. low tremolo strings + ticking clock
{
  const len = 3.0;
  for (const [m, g] of [
    [38, 0.22],
    [45, 0.14],
    [50, 0.1],
  ]) {
    const t = lp(tone(midi(m), len, { type: "saw", a: 0.6, d: 0.1, s: 1, r: 0.2, vib: 0.006, vibR: 6 }), 900);
    for (let i = 0; i < t.length; i++) t[i] *= 0.6 + 0.4 * Math.sin((2 * Math.PI * 9 * i) / SR);
    add(music, 0, t, g);
  }
  for (let k = 0; k < 6; k++) add(music, 0.12 + k * 0.5, hp(noise(0.02, { d: 0.02 }), 3000), 0.25, k % 2 ? 0.4 : -0.4);
  // dramatic stabs on the eye close-ups
  add(music, fr(32), brassStab([38, 45, 50, 53], 0.6), 0.18);
  add(music, fr(32), kick(), 0.7);
  add(music, fr(56), brassStab([39, 46, 51, 54], 0.6), 0.18);
  add(music, fr(56), kick(), 0.7);
  add(music, fr(80), brassStab([40, 47, 52, 55], 0.35), 0.15);
}

// 3s-7.07s: bouncy tug-of-war comedy theme (D minor, quick)
const theme = [62, 65, 69, 67, 65, 64, 62, 64, 65, 67, 69, 72, 70, 69, 67, 65];
const bassLine = [38, 45, 38, 45, 41, 48, 43, 45];
{
  const start = fr(92);
  const stop = fr(212);
  let k = 0;
  for (let t = start; t < stop - 0.05; t += beat / 2, k++) {
    const intense = t > fr(182) ? 1 : 0;
    const semis = intense ? 2 : 0;
    // melody staccato pluck
    if (k % 1 === 0) add(music, t, pluck(midi(theme[k % 16] + semis + 12 * 0), 0.12, 0.6), 0.32, 0.25);
    // bass on beats
    if (k % 2 === 0) add(music, t, lp(tone(midi(bassLine[(k / 2) % 8] + semis), beat * 0.45, { type: "square", d: 0.1, s: 0.5, r: 0.05 }), 700), 0.22, 0);
    // drums
    if (k % 4 === 0) add(music, t, kick(), 0.55);
    if (k % 4 === 2) add(music, t, snare(), 0.3);
    add(music, t, hat(), intense ? 0.18 : 0.1, 0.3);
    if (intense && k % 2 === 1) add(music, t, kick(), 0.3);
  }
  // rising tension strings during the stretch
  const len = stop - fr(122);
  const n = Math.floor(SR * len);
  const s = new Float32Array(n);
  let ph = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const f = midi(57) * Math.pow(2, (t / len) * 1.0);
    ph += f / SR;
    s[i] = (2 * (ph % 1) - 1) * Math.min(1, t / 0.5) * (0.7 + 0.3 * Math.sin(2 * Math.PI * 11 * t));
  }
  add(music, fr(122), lp(s, 1500), 0.07);
}

// 8.7s-10s: dazed little wobble motif after the splat
{
  const t0 = fr(268);
  [74, 73, 72, 71, 70].forEach((m, i) => add(music, t0 + i * 0.22, tone(midi(m), 0.18, { type: "triangle", d: 0.15, s: 0.2, vib: 0.03, vibR: 7 }), 0.12, -0.2));
}

// 10s-13s: sneaky pizzicato cat walk
{
  const start = fr(300);
  const stop = fr(388);
  const sneak = [50, 53, 55, 56, 57, 56, 55, 53, 50, 53, 55, 57, 58, 57, 55, 53];
  let k = 0;
  for (let t = start; t < stop - 0.05; t += beat / 2, k++) {
    if (k % 2 === 0 || k % 8 === 7) add(music, t, pluck(midi(sneak[k % 16]), 0.1, 0.8), 0.4, -0.15);
    if (k % 4 === 0) add(music, t, pluck(midi(sneak[k % 16] - 12), 0.18, 0.9), 0.35, 0.1);
    if (k % 2 === 1) add(music, t, hat(), 0.08, 0.3);
    if (k % 8 === 4) add(music, t, hp(noise(0.03, { d: 0.03 }), 2000), 0.15); // woodblock-ish
  }
}

// 13s-15s: triumphant ta-da
{
  const t0 = fr(T_SHOCK());
  add(music, t0, brassStab([50, 54, 57, 62], 0.35), 0.16);
  const t1 = fr(404);
  add(music, t1, brassStab([50, 57, 62, 66, 69], 1.2), 0.2);
  add(music, t1, kick(), 0.7);
  add(music, t1, hp(noise(1.2, { a: 0.005, d: 1.2, s: 0 }), 5000), 0.18); // cymbal
  [74, 78, 81, 86, 90, 93].forEach((m, i) => add(music, t1 + 0.08 + i * 0.06, glock(m, 0.8), 0.18, (i - 2.5) * 0.12));
  // bouncy outro
  for (let i = 0; i < 4; i++) add(music, t1 + 0.6 + i * beat / 2, pluck(midi([62, 66, 69, 74][i]), 0.15, 0.6), 0.3);
  add(music, t1 + 0.6 + 2 * beat, brassStab([50, 57, 62, 66], 0.5), 0.18);
}
function T_SHOCK() {
  return 388;
}

// ---------- SFX ----------
const whoosh = (len = 0.35, up = true) => {
  const n = Math.floor(SR * len);
  const out = new Float32Array(n);
  let y = 0;
  for (let i = 0; i < n; i++) {
    const t = i / n;
    const cut = up ? 300 + 4000 * t : 4300 - 4000 * t;
    const a = Math.exp((-2 * Math.PI * cut) / SR);
    y = (1 - a) * (rnd() * 2 - 1) + a * y;
    out[i] = y * Math.sin(Math.PI * t) * 2.5;
  }
  return out;
};
const boing = (f0 = 180, len = 0.5, depth = 0.5) => {
  const n = Math.floor(SR * len);
  const out = new Float32Array(n);
  let ph = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const f = f0 * (1 + depth * Math.exp(-t * 6) * Math.sin(2 * Math.PI * 14 * t)) * (1 + 0.6 * Math.exp(-t * 20));
    ph += f / SR;
    out[i] = Math.sin(2 * Math.PI * ph) * Math.exp(-t * 4.5);
  }
  return out;
};
const slide = (f0, f1, len, wob = 0.02) => {
  const n = Math.floor(SR * len);
  const out = new Float32Array(n);
  let ph = 0;
  for (let i = 0; i < n; i++) {
    const t = i / n;
    const f = f0 * Math.pow(f1 / f0, t) * (1 + wob * Math.sin(2 * Math.PI * 6 * (i / SR)));
    ph += f / SR;
    out[i] = (Math.sin(2 * Math.PI * ph) + 0.15 * Math.sin(4 * Math.PI * ph)) * Math.min(1, t * 20) * Math.min(1, (1 - t) * 10);
  }
  return out;
};
const thud = () => {
  const n = Math.floor(SR * 0.6);
  const out = new Float32Array(n);
  let ph = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const f = 40 + 90 * Math.exp(-t * 18);
    ph += f / SR;
    out[i] = Math.sin(2 * Math.PI * ph) * Math.exp(-t * 6);
  }
  const nz = lp(noise(0.15, { d: 0.15 }), 500);
  for (let i = 0; i < nz.length; i++) out[i] += nz[i] * 1.2;
  return out;
};
const splat = () => {
  const n = Math.floor(SR * 0.45);
  const out = new Float32Array(n);
  let y = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const cut = 2500 * Math.exp(-t * 10) + 200;
    const a = Math.exp((-2 * Math.PI * cut) / SR);
    y = (1 - a) * (rnd() * 2 - 1) + a * y;
    out[i] = y * 3 * Math.exp(-t * 8) * (0.6 + 0.4 * Math.sin(2 * Math.PI * 35 * t));
  }
  // wet bubbles
  for (let k = 0; k < 6; k++) {
    const b = tone(300 + rnd() * 500, 0.03, { a: 0.001, d: 0.03, s: 0, r: 0.01, glide: 3000 });
    const off = Math.floor((0.05 + k * 0.04) * SR);
    for (let i = 0; i < b.length && off + i < n; i++) out[off + i] += b[i] * 0.3;
  }
  return out;
};
const stretch = (len, pitch0, pitch1) => {
  // rubbery creaky cheese stretch: pulse-train through resonant-ish lowpass with wobbling pitch
  const n = Math.floor(SR * len);
  const out = new Float32Array(n);
  let ph = 0;
  let y1 = 0,
    y2 = 0;
  for (let i = 0; i < n; i++) {
    const t = i / n;
    const f = pitch0 * Math.pow(pitch1 / pitch0, t) * (1 + 0.08 * Math.sin(2 * Math.PI * 7 * (i / SR)) + 0.05 * Math.sin(2 * Math.PI * 2.3 * (i / SR)));
    ph += f / SR;
    const x = ph % 1;
    const pulse = x < 0.12 ? 1 : 0; // creak grains
    const src = pulse * (0.6 + 0.4 * rnd()) + (rnd() * 2 - 1) * 0.05;
    // 2-pole resonator
    const fc = 600 + 900 * t;
    const r = 0.985;
    const w = (2 * Math.PI * fc) / SR;
    const y = src + 2 * r * Math.cos(w) * y1 - r * r * y2;
    y2 = y1;
    y1 = y;
    out[i] = y * 0.03 * Math.min(1, t * 8) * Math.min(1, (1 - t) * 8);
  }
  return out;
};
const crunch = (len = 0.12) => {
  const nz = hp(noise(len, { a: 0.001, d: len, s: 0 }), 1500);
  for (let i = 0; i < nz.length; i++) nz[i] *= rnd() < 0.15 ? 2.5 : 0.6;
  return nz;
};
const munch = () => {
  const a = lp(noise(0.09, { a: 0.005, d: 0.08 }), 900);
  const b = hp(noise(0.05, { d: 0.04 }), 2500);
  for (let i = 0; i < b.length; i++) a[i] += b[i] * 0.4;
  return a;
};
const tap = (f = 900) => {
  const t = tone(f, 0.03, { a: 0.001, d: 0.03, s: 0, r: 0.01 });
  const nz = hp(noise(0.02, { d: 0.02 }), 2500);
  for (let i = 0; i < nz.length; i++) t[i] += nz[i] * 0.4;
  return t;
};
const sparkle = (t0, base = 84) => {
  for (let i = 0; i < 5; i++) add(sfx, t0 + i * 0.035, glock(base + [0, 4, 7, 12, 16][i], 0.35), 0.12, (i - 2) * 0.2);
};
const scratch = () => {
  const n = Math.floor(SR * 0.35);
  const out = new Float32Array(n);
  let ph = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const f = 900 * (1 - t / 0.35) + 150 * Math.sin(2 * Math.PI * 9 * t);
    ph += Math.abs(f) / SR;
    out[i] = ((ph % 1) * 2 - 1) * 0.5 * (rnd() * 0.6 + 0.4) * Math.min(1, (0.35 - t) * 10);
  }
  return lp(out, 3000);
};

// timeline
add(sfx, fr(28), whoosh(0.3, true), 0.25, -0.3); // cut to boy eyes
add(sfx, fr(53), whoosh(0.3, true), 0.25, 0.3); // cut to cat eyes
sparkle(fr(82), 88); // pizza glint
add(sfx, fr(90), whoosh(0.25, true), 0.45, -0.4);
add(sfx, fr(91), whoosh(0.25, true), 0.45, 0.4);
add(sfx, fr(101), boing(140, 0.45, 0.4), 0.45);
add(sfx, fr(101), tap(500), 0.6);
add(sfx, fr(122), stretch(fr(182 - 122), 18, 30), 1.0); // cheese stretching
add(sfx, fr(182), stretch(fr(212 - 182), 30, 55), 1.2); // harder!
add(sfx, fr(182), slide(220, 520, fr(30), 0.04), 0.06); // strain rise
add(sfx, fr(212), boing(95, 0.7, 0.9), 0.7); // twang
add(sfx, fr(212), scratch(), 0.35); // record scratch
add(sfx, fr(214), slide(1400, 250, fr(30), 0.01), 0.12); // falling whistle
add(sfx, fr(221), whoosh(0.4, false), 0.4, 0.2); // pizza flies
add(sfx, fr(244), thud(), 0.95); // impact
add(sfx, fr(244), tap(160), 0.4);
add(sfx, fr(250), slide(900, 1300, 0.6, 0.05), 0.05); // tweety-dizzy
add(sfx, fr(262), splat(), 0.9); // pizza on face
add(sfx, fr(300), boing(330, 0.3, 0.3), 0.25); // cat hop
add(sfx, fr(312), tap(700), 0.4);
for (let f = 316; f < 336; f += 6) add(sfx, fr(f), tap(1100 + rnd() * 200), 0.18, -0.1);
add(sfx, fr(336), boing(300, 0.25, 0.3), 0.22);
add(sfx, fr(346), tap(650), 0.4);
for (let f = 349; f < 356; f += 5) add(sfx, fr(f), tap(1000), 0.16);
add(sfx, fr(356), stretch(fr(12), 25, 12), 1.0); // sticky peel
add(sfx, fr(366), tone(600, 0.04, { a: 0.001, d: 0.04, s: 0, glide: -6000 }), 0.35); // pop off
add(sfx, fr(372), crunch(0.14), 0.7); // CHOMP
add(sfx, fr(372), munch(), 0.6);
for (let f = 379; f < 400; f += 7) add(sfx, fr(f), munch(), 0.45); // chewing
add(sfx, fr(388), boing(260, 0.6, 0.8), 0.45); // shock
add(sfx, fr(388), slide(300, 1500, 0.35, 0.02), 0.12);
add(sfx, fr(404), whoosh(0.3, true), 0.3);
sparkle(fr(406), 91);
add(sfx, fr(418), tap(1200), 0.2);

// ---------- write ----------
const normalize = (buf, peak) => {
  let m = 0;
  for (const ch of buf) for (const v of ch) m = Math.max(m, Math.abs(v));
  const g = m > 0 ? peak / m : 1;
  for (const ch of buf) for (let i = 0; i < ch.length; i++) ch[i] = Math.tanh(ch[i] * g * 1.1) / Math.tanh(1.1);
};
// fade music tail
for (let i = 0; i < N; i++) {
  const t = i / SR;
  const g = t > 14.4 ? Math.max(0, (15 - t) / 0.6) : 1;
  music[0][i] *= g;
  music[1][i] *= g;
}
normalize(music, 0.8);
normalize(sfx, 0.9);

const writeWav = (file, buf) => {
  const data = Buffer.alloc(N * 4);
  for (let i = 0; i < N; i++) {
    data.writeInt16LE(Math.max(-1, Math.min(1, buf[0][i])) * 32767, i * 4);
    data.writeInt16LE(Math.max(-1, Math.min(1, buf[1][i])) * 32767, i * 4 + 2);
  }
  const h = Buffer.alloc(44);
  h.write("RIFF", 0);
  h.writeUInt32LE(36 + data.length, 4);
  h.write("WAVE", 8);
  h.write("fmt ", 12);
  h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20);
  h.writeUInt16LE(2, 22);
  h.writeUInt32LE(SR, 24);
  h.writeUInt32LE(SR * 4, 28);
  h.writeUInt16LE(4, 32);
  h.writeUInt16LE(16, 34);
  h.write("data", 36);
  h.writeUInt32LE(data.length, 40);
  fs.writeFileSync(file, Buffer.concat([h, data]));
  console.log("wrote", file);
};
const outDir = path.join(process.cwd(), "public", "zippy");
fs.mkdirSync(outDir, { recursive: true });
writeWav(path.join(outDir, "music.wav"), music);
writeWav(path.join(outDir, "sfx.wav"), sfx);
