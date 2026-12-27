/** Escuela: UI. */
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Constants } from "@babylonjs/core/Engines/constants";
import { ShaderMaterial } from "@babylonjs/core/Materials/shaderMaterial";
import type { Scene } from "@babylonjs/core/scene";

/**
 * Fuego + patrones de propagación de luz (rayos, abanico, cáustica).
 * No blobs circulares grandes delante de la llama.
 */

const VERTEX = `
precision highp float;
attribute vec3 position;
attribute vec2 uv;
uniform mat4 worldViewProjection;
varying vec2 vUv;

void main(void) {
  vUv = uv;
  gl_Position = worldViewProjection * vec4(position, 1.0);
}
`;

const COMMON = `
uniform float time;
uniform float life;
uniform float intensity;
uniform vec3 coolColor;
uniform vec3 midColor;
uniform vec3 hotColor;

const float PAD = 2.85;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

float valueNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  float a = hash(i);
  float b = hash(i + vec2(1.0, 0.0));
  float c = hash(i + vec2(0.0, 1.0));
  float d = hash(i + vec2(1.0, 1.0));
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(a, b, u.x) + (c - a) * u.y * (1.0 - u.x) + (d - b) * u.x * u.y;
}

float noise2(vec2 p) {
  return mix(valueNoise(p), valueNoise(p * 2.1 + 3.1), 0.45);
}

vec3 fireRamp(float t) {
  t = clamp(t, 0.0, 1.0);
  vec3 c = mix(coolColor, midColor, smoothstep(0.0, 0.45, t));
  c = mix(c, hotColor, smoothstep(0.35, 0.75, t));
  c = mix(c, vec3(1.0), smoothstep(0.72, 1.0, t));
  return c;
}

vec2 effectSpace(vec2 uv) {
  return (uv - vec2(0.5)) * PAD;
}

float rimFade(vec2 p) {
  float m = max(abs(p.x), abs(p.y));
  return 1.0 - smoothstep(1.05, 1.35, m);
}

/** Rayos angulares: propagación, no círculo. */
float rayField(vec2 p, float count, float sharpness) {
  float ang = atan(p.x, p.y);
  float spokes = abs(sin(ang * count * 0.5));
  return pow(1.0 - spokes, sharpness);
}
`;

const FIRE_FRAGMENT = `
precision highp float;
varying vec2 vUv;
${COMMON}

void main(void) {
  vec2 p = effectSpace(vUv);
  float rim = rimFade(p);
  if (rim < 0.01) discard;

  float tip = clamp(1.0 - p.y, 0.0, 1.2);
  float warp = noise2(vec2(p.x * 1.6, p.y * 2.0 - time * 2.4));
  vec2 q = p + vec2((warp - 0.5) * 0.35, 0.0);
  float width = mix(0.95, 0.12, clamp(tip, 0.0, 1.0));
  float envelope = exp(-pow(abs(q.x) / max(width, 0.04), 2.1) * 2.6);
  envelope *= smoothstep(-1.05, -0.15, q.y) * smoothstep(1.1, 0.2, q.y);
  float n = noise2(vec2(q.x * 2.2, q.y * 3.2 - time * 3.2));
  float flame = envelope * smoothstep(0.14, 0.7, n + tip * 0.25);
  flame *= (0.9 + 0.1 * sin(time * 22.0)) * life * intensity * rim;
  if (flame < 0.02) discard;
  gl_FragColor = vec4(fireRamp(flame * 1.15 + tip * 0.12), clamp(flame, 0.0, 1.0));
}
`;

/** Llama + luz alargada hacia adelante (no corona redonda). */
const BLAZE_FRAGMENT = `
precision highp float;
varying vec2 vUv;
${COMMON}

void main(void) {
  vec2 p = effectSpace(vUv);
  float rim = rimFade(p);
  if (rim < 0.01) discard;

  float tip = clamp(1.0 - p.y, 0.0, 1.2);
  float warp = noise2(vec2(p.x * 1.5, p.y * 2.0 - time * 2.2));
  vec2 q = p + vec2((warp - 0.5) * 0.3, 0.0);
  float width = mix(0.85, 0.12, clamp(tip, 0.0, 1.0));
  float envelope = exp(-pow(abs(q.x) / max(width, 0.04), 2.0) * 2.5);
  envelope *= smoothstep(-1.0, -0.12, q.y) * smoothstep(1.05, 0.2, q.y);
  float n = noise2(vec2(q.x * 2.2, q.y * 3.0 - time * 3.0));
  float flame = envelope * smoothstep(0.15, 0.68, n + tip * 0.22);

  // Luz: haz fino hacia +Y + 2–3 rayos, no disco.
  float forward = exp(-abs(p.x) * 5.5) * smoothstep(-0.2, 0.9, p.y) * exp(-max(p.y, 0.0) * 0.55);
  float spokes = rayField(p, 5.0, 3.2) * exp(-length(p) * 1.8) * smoothstep(-0.1, 0.6, p.y);
  float light = (forward * 0.55 + spokes * 0.35) * (0.7 + 0.3 * noise2(vUv * 2.0 + time * 0.4));

  float body = flame;
  float bloom = max(light - flame * 0.35, 0.0) * 0.65;
  float total = (body + bloom) * life * intensity * rim;
  if (total < 0.02) discard;
  vec3 fireCol = fireRamp(body * 1.15);
  vec3 lightCol = mix(midColor, vec3(1.0), 0.55);
  vec3 col = (fireCol * body + lightCol * bloom) / max(body + bloom, 0.001);
  gl_FragColor = vec4(col, clamp(total, 0.0, 1.0));
}
`;

/** Rayos radiales (estrella / muzzle). */
const RAYS_FRAGMENT = `
precision highp float;
varying vec2 vUv;
${COMMON}

void main(void) {
  vec2 p = effectSpace(vUv);
  float rim = rimFade(p);
  if (rim < 0.01) discard;

  float r = length(p);
  float n = noise2(vUv * 3.0 + time * 0.6);
  float spokes = rayField(p + vec2(n * 0.04 - 0.02), 8.0, 4.5);
  float fall = exp(-r * 2.2);
  float core = exp(-r * r * 14.0);
  float energy = (spokes * fall * 1.15 + core * 0.9) * (0.75 + 0.25 * n);
  energy *= life * intensity * rim;
  if (energy < 0.02) discard;
  vec3 col = mix(fireRamp(energy), vec3(1.0), core * 0.75 + spokes * fall * 0.25);
  gl_FragColor = vec4(col, clamp(energy, 0.0, 1.0));
}
`;

/** Abanico hacia adelante (propagación desde la boca). */
const FAN_FRAGMENT = `
precision highp float;
varying vec2 vUv;
${COMMON}

void main(void) {
  vec2 p = effectSpace(vUv);
  float rim = rimFade(p);
  if (rim < 0.01) discard;

  // Origen cerca de abajo del quad (boca); luz se abre hacia +Y.
  vec2 o = p - vec2(0.0, -0.55);
  float ang = atan(o.x, o.y);
  float r = length(o);
  float cone = smoothstep(0.85, 0.15, abs(ang) / 0.95);
  float beams = pow(1.0 - abs(sin(ang * 4.5)), 3.5);
  float n = noise2(vec2(ang * 3.0, r * 2.5 - time * 2.0));
  float travel = exp(-r * 1.6) * smoothstep(0.0, 0.12, r);
  float energy = cone * (beams * 0.85 + 0.25) * travel * (0.7 + 0.3 * n);
  float core = exp(-length(p - vec2(0.0, -0.45)) * 8.0);
  energy = (energy + core * 0.7) * life * intensity * rim;
  if (energy < 0.02) discard;
  vec3 col = mix(fireRamp(energy), vec3(1.0), core * 0.8);
  gl_FragColor = vec4(col, clamp(energy, 0.0, 1.0));
}
`;

/** Cáusticas / interferencia (ondas, no círculo limpio). */
const CAUSTIC_FRAGMENT = `
precision highp float;
varying vec2 vUv;
${COMMON}

void main(void) {
  vec2 p = effectSpace(vUv);
  float rim = rimFade(p);
  if (rim < 0.01) discard;

  float n = noise2(p * 2.4 + time * 0.7);
  float n2 = noise2(p * 3.6 - time * 0.55);
  float waveA = sin((p.x * 9.0 + p.y * 3.0) - time * 8.0 + n * 4.0);
  float waveB = sin((p.x * -6.0 + p.y * 11.0) + time * 6.5 + n2 * 3.0);
  float pattern = waveA * waveB;
  pattern = pow(abs(pattern), 1.4);
  float fall = exp(-length(p) * 1.5);
  float core = exp(-length(p) * length(p) * 7.0);
  float energy = (pattern * fall * 1.2 + core * 0.55) * life * intensity * rim;
  if (energy < 0.02) discard;
  vec3 col = mix(fireRamp(energy), vec3(1.0), core * 0.65 + pattern * fall * 0.2);
  gl_FragColor = vec4(col, clamp(energy, 0.0, 1.0));
}
`;

/** Racha alargada (haz / tracer). */
const STREAK_FRAGMENT = `
precision highp float;
varying vec2 vUv;
${COMMON}

void main(void) {
  vec2 p = effectSpace(vUv);
  float rim = rimFade(p);
  if (rim < 0.01) discard;

  float n = noise2(vec2(p.x * 4.0, p.y * 1.5 - time * 3.0));
  float shaft = exp(-abs(p.x) * (4.5 + n * 1.5)) * smoothstep(-1.0, 0.2, p.y) * smoothstep(1.15, -0.1, p.y);
  float tip = exp(-abs(p.x) * 8.0) * exp(-pow(p.y - 0.55, 2.0) * 8.0);
  float energy = (shaft * 0.95 + tip * 0.7) * life * intensity * rim;
  if (energy < 0.02) discard;
  vec3 col = mix(fireRamp(energy), vec3(1.0), tip * 0.8);
  gl_FragColor = vec4(col, clamp(energy, 0.0, 1.0));
}
`;

const NOVA_FRAGMENT = `
precision highp float;
varying vec2 vUv;
${COMMON}

void main(void) {
  vec2 p = effectSpace(vUv);
  float rim = rimFade(p);
  if (rim < 0.01) discard;

  float expand = mix(0.12, 1.0, 1.0 - life);
  float r = length(p);
  float n = noise2(vUv * 3.0 + time * 0.5);
  // Anillo + rayos (no velo circular grande).
  float ring = exp(-pow((r - expand) * 7.0, 2.0));
  float spokes = rayField(p, 10.0, 3.8) * exp(-abs(r - expand) * 4.0);
  float core = exp(-r * r * 12.0) * life;
  float energy = (ring * 1.1 + spokes * 0.85 + core * 0.7) * (0.8 + 0.2 * n);
  energy *= intensity * rim * mix(1.0, 0.35, 1.0 - life);
  if (energy < 0.02) discard;
  vec3 col = mix(fireRamp(energy), vec3(1.0), core * 0.75 + ring * 0.3);
  gl_FragColor = vec4(col, clamp(energy, 0.0, 1.0));
}
`;

export type FlameStyle = "fire" | "blaze" | "rays" | "fan" | "caustic" | "streak" | "nova";

const FRAGMENTS: Record<FlameStyle, string> = {
  fire: FIRE_FRAGMENT,
  blaze: BLAZE_FRAGMENT,
  rays: RAYS_FRAGMENT,
  fan: FAN_FRAGMENT,
  caustic: CAUSTIC_FRAGMENT,
  streak: STREAK_FRAGMENT,
  nova: NOVA_FRAGMENT,
};

export function createFlameMaterial(
  name: string,
  scene: Scene,
  style: FlameStyle,
  cool: Color3,
  mid: Color3,
  hot: Color3,
): ShaderMaterial {
  const material = new ShaderMaterial(
    name,
    scene,
    { vertexSource: VERTEX, fragmentSource: FRAGMENTS[style] },
    {
      attributes: ["position", "uv"],
      uniforms: [
        "worldViewProjection",
        "time",
        "life",
        "intensity",
        "coolColor",
        "midColor",
        "hotColor",
      ],
    },
  );
  material.setFloat("time", 0);
  material.setFloat("life", 1);
  material.setFloat("intensity", 1);
  material.setColor3("coolColor", cool);
  material.setColor3("midColor", mid);
  material.setColor3("hotColor", hot);
  material.alphaMode = Constants.ALPHA_ADD;
  material.backFaceCulling = false;
  material.disableDepthWrite = true;
  return material;
}

export function setFlameAge(material: ShaderMaterial, age: number, duration: number, intensity = 1): void {
  const life = Math.max(0, 1 - age / Math.max(duration, 0.001));
  material.setFloat("time", age * 1.35);
  material.setFloat("life", Math.pow(life, 1.1));
  material.setFloat("intensity", intensity);
}

export function setFlameColors(material: ShaderMaterial, cool: Color3, mid: Color3, hot: Color3): void {
  material.setColor3("coolColor", cool);
  material.setColor3("midColor", mid);
  material.setColor3("hotColor", hot);
}
