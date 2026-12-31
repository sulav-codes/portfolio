"use client";

import { useEffect, useRef, useState } from "react";
import { useTheme } from "next-themes";
import { Canvas, useFrame } from "@react-three/fiber";
import {
  OrbitControls,
  MeshDistortMaterial,
  RoundedBox,
} from "@react-three/drei";
import * as THREE from "three";
import { createDistanceMap } from "@/lib/silhouette";

interface PhotoDisplayProps {
  imageUrl?: string;
  isDay: boolean;
}

// Spinning sphere at bottom
function SpinningSphere({
  animateContinuously,
}: {
  animateContinuously: boolean;
}) {
  const meshRef = useRef<THREE.Mesh>(null);

  useFrame((state, delta) => {
    if (animateContinuously && meshRef.current) {
      meshRef.current.rotation.y += delta * 0.5;
      meshRef.current.rotation.x =
        Math.sin(state.clock.elapsedTime * 0.3) * 0.1;
    }
  });

  return (
    <mesh ref={meshRef} position={[0, -2.8, 0]}>
      <sphereGeometry args={[1, 32, 32]} />
      <MeshDistortMaterial
        color="#8b5cf6"
        attach="material"
        distort={0.4}
        speed={2}
        roughness={0.2}
        metalness={0.7}
        emissive="#8b5cf6"
        emissiveIntensity={0.3}
      />
    </mesh>
  );
}

const CARD_SIZE = 3.2;
const CARD_DEPTH = 0.24;
const CARD_RADIUS = 0.12;
const CARD_FRONT = CARD_DEPTH / 2;
const HALO_SIZE = CARD_SIZE + 1; // leaves room for the glow to fade out
const PHOTO_SIZE = CARD_SIZE - CARD_RADIUS * 2; // the flat part of the card

/** Fades the bottom of the photo into the card, so it has no hard edge there. */
function createBottomFade() {
  const rows = 64;
  const pixels = new Uint8Array(rows * 4);
  for (let row = 0; row < rows; row++) {
    const shade = THREE.MathUtils.smoothstep(row / (rows - 1), 0, 0.14) * 255;
    pixels.fill(shade, row * 4, row * 4 + 4);
  }
  const fade = new THREE.DataTexture(pixels, 1, rows);
  fade.magFilter = THREE.LinearFilter;
  fade.needsUpdate = true;
  return fade;
}

type Photo = { texture: THREE.Texture; distance: THREE.Texture | null };

/** Loads the cut-out photo and measures its outline. */
function usePhoto(imageUrl?: string) {
  const [photo, setPhoto] = useState<Photo | null>(null);

  useEffect(() => {
    if (!imageUrl) return;
    let loaded: Photo | undefined;
    let cancelled = false;
    new THREE.TextureLoader().load(imageUrl, (texture) => {
      if (cancelled) {
        texture.dispose();
        return;
      }
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = 4; // stays sharp when the card is turned
      loaded = {
        texture,
        distance: createDistanceMap(texture.image as HTMLImageElement),
      };
      setPhoto(loaded);
    });

    return () => {
      cancelled = true;
      loaded?.texture.dispose();
      loaded?.distance?.dispose();
    };
  }, [imageUrl]);

  return photo;
}

const skyVertexShader = `
  varying vec2 vUv;
  varying vec3 toCamera;
  void main() {
    vUv = uv;
    // The direction to the camera as the card sees it, which gives the sky depth.
    vec4 camera = inverse(modelMatrix) * vec4(cameraPosition, 1.0);
    toCamera = camera.xyz - position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`;

const skyFragmentShader = `
  uniform float time;
  uniform float strength;
  uniform float day; // 0 at night, 1 by day
  varying vec2 vUv;
  varying vec3 toCamera;

  float random(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  // One star in some of the cells of a grid, each twinkling at its own pace.
  float stars(vec2 p, float cells, float amount) {
    vec2 cell = floor(p * cells);
    float seed = random(cell);
    vec2 center = 0.25 + 0.5 * vec2(random(cell + 7.1), random(cell + 3.7));
    float size = mix(0.05, 0.11, random(cell + 1.3));
    float star = 1.0 - smoothstep(size * 0.2, size, length(fract(p * cells) - center));
    float twinkle = 0.65 + 0.35 * sin(time * (0.6 + seed * 1.6) + seed * 40.0);
    return star * twinkle * step(1.0 - amount, seed);
  }

  float cloud(vec2 p, vec2 center, float size) {
    vec2 away = (p - center) / size;
    return exp(-dot(away, away));
  }

  vec3 nightSky(vec2 shift) {
    vec2 near = vUv + shift * 0.06;
    vec2 far = vUv + shift * 0.14;
    vec2 drift = 0.05 * vec2(sin(time * 0.21), cos(time * 0.17));

    vec3 color = mix(vec3(0.012, 0.014, 0.035), vec3(0.03, 0.036, 0.085), vUv.y);
    // The brightest cloud sits behind the shoulders, to set off the dark jacket.
    color += vec3(0.16, 0.2, 0.62) * cloud(far, vec2(0.5, 0.5) + drift, 0.36) * 0.75;
    color += vec3(0.36, 0.14, 0.62) * cloud(far, vec2(0.86, 0.74) - drift, 0.3) * 0.5;
    color += vec3(0.03, 0.34, 0.5) * cloud(far, vec2(0.12, 0.3) + drift.yx, 0.3) * 0.45;
    color *= 1.0 + 0.3 * strength;
    color += vec3(0.8, 0.88, 1.0) * stars(near, 13.0, 0.3) * 0.9;
    color += vec3(0.6, 0.7, 1.0) * stars(far + 0.37, 24.0, 0.3) * 0.5;

    return color;
  }

  float puff(vec2 p, float x, float y, float size) {
    return length(p - vec2(x, y)) - size;
  }

  // Distance to the clouds, which are built from circles like the theme button's.
  float clouds(vec2 p) {
    // Banks that rise behind the shoulders
    float d = min(puff(p, 1.0, 0.52, 0.13), puff(p, 0.87, 0.5, 0.1));
    d = min(d, min(puff(p, 1.02, 0.3, 0.22), puff(p, 0.8, 0.38, 0.14)));
    d = min(d, min(puff(p, -0.02, 0.38, 0.14), puff(p, 0.12, 0.34, 0.11)));
    d = min(d, min(puff(p, -0.02, 0.16, 0.22), puff(p, 0.23, 0.24, 0.12)));
    d = min(d, min(puff(p, 0.35, 0.02, 0.17), puff(p, 0.58, 0.02, 0.18)));
    d = min(d, puff(p, 0.8, 0.04, 0.18));
    d = min(d, min(puff(p, 1.02, 0.06, 0.2), puff(p, 0.12, 0.02, 0.18)));
    // Two small ones higher up
    d = min(d, min(puff(p, 0.74, 0.8, 0.045), puff(p, 0.81, 0.825, 0.065)));
    d = min(d, min(puff(p, 0.885, 0.805, 0.05), puff(p, 0.815, 0.785, 0.045)));
    d = min(d, min(puff(p, 0.09, 0.7, 0.035), puff(p, 0.145, 0.72, 0.05)));
    return min(d, min(puff(p, 0.2, 0.703, 0.037), puff(p, 0.145, 0.69, 0.034)));
  }

  // The movement of the theme button's clouds: right, left and back in 6 seconds.
  float sway(float seconds) {
    float t = fract(seconds / 6.0);
    if (t < 0.4) return smoothstep(0.0, 0.4, t);
    if (t < 0.8) return 1.0 - 2.0 * smoothstep(0.4, 0.8, t);
    return smoothstep(0.8, 1.0, t) - 1.0;
  }

  // A small plane, like the one in the site's logo, with a trail behind it.
  vec3 addPlane(vec3 color, vec2 p) {
    float flight = mod(time + 17.0, 24.0) / 10.0;
    if (flight > 1.6) return color;
    vec2 heading = normalize(vec2(1.0, 0.3));
    vec2 q = p - (vec2(-0.1, 0.56) + heading * flight * 1.3);
    q = vec2(dot(q, heading), dot(q, vec2(-heading.y, heading.x)));

    float width = 0.0025 + 0.012 * clamp(-q.x, 0.0, 1.0);
    float trail = (1.0 - smoothstep(0.0, width, abs(q.y))) * smoothstep(-0.55, -0.02, q.x) * step(q.x, -0.02);
    color = mix(color, vec3(1.0), trail * 0.75);

    float side = abs(q.y);
    float body = length(vec2(max(abs(q.x) - 0.017, 0.0), q.y)) - 0.0035;
    float wings = max(abs(q.x + side * 0.7) - 0.0045 + side * 0.1, side - 0.021);
    float tail = max(abs(q.x + 0.016 + side * 0.7) - 0.003, side - 0.008);
    float plane = min(body, min(wings, tail));
    return mix(color, vec3(0.99, 0.8, 0.16), 1.0 - smoothstep(-0.001, 0.002, plane));
  }

  vec3 daySky(vec2 shift) {
    vec2 near = vUv + shift * 0.05;
    vec2 far = vUv + shift * 0.1;
    vec3 color = mix(vec3(0.42, 0.74, 1.0), vec3(0.1, 0.5, 0.95), smoothstep(0.1, 1.0, vUv.y));
    color = addPlane(color, near);

    // Grey clouds behind white ones, a second apart, as in the theme button.
    float back = clouds(far + vec2(0.035 - 0.05 * sway(time - 1.0), -0.045));
    color = mix(color, vec3(0.76, 0.84, 0.93), 1.0 - smoothstep(-0.003, 0.003, back));
    float front = clouds(near - vec2(0.05 * sway(time), 0.0));
    color *= 1.0 - 0.1 * exp(-max(front, 0.0) * 40.0);
    vec3 white = mix(vec3(0.9, 0.945, 0.99), vec3(1.0), 1.0 - smoothstep(-0.06, 0.0, front));
    return mix(color, white, 1.0 - smoothstep(-0.003, 0.003, front));
  }

  void main() {
    // Farther layers shift more as the card turns, as if seen through a window.
    vec2 shift = -toCamera.xy / max(toCamera.z, 0.3);
    float light = smoothstep(0.0, 1.0, day);

    // Only the sky that shows is worked out; both are needed at sunrise and sunset.
    vec3 color = vec3(0.0);
    if (day < 1.0) color = nightSky(shift);
    if (day > 0.0) {
      color = mix(color, daySky(shift), smoothstep(0.1, 0.85, day));
      float dawn = 4.0 * light * (1.0 - light);
      vec3 warm = mix(vec3(1.0, 0.45, 0.2), vec3(0.75, 0.25, 0.6), smoothstep(0.0, 0.8, vUv.y));
      color = mix(color, warm, dawn * 0.6 * (1.0 - smoothstep(0.0, 1.0, vUv.y)));
    }

    // Darker towards the edges, so the lit rim of the card stands out.
    vec2 border = min(vUv, 1.0 - vUv);
    color *= mix(mix(0.45, 0.9, light), 1.0, smoothstep(0.0, 0.16, min(border.x, border.y)));
    // A grain too fine to see hides the bands in the dark gradients.
    color += (random(gl_FragCoord.xy * 0.013) - 0.5) / 255.0;
    gl_FragColor = vec4(color, 1.0);
  }`;

type Uniform = { value: number };

// Front of the card: a small sky behind the person, night or day with the theme
function Sky({ active, day }: { active: boolean; day: Uniform }) {
  const materialRef = useRef<THREE.ShaderMaterial>(null);
  const [shader] = useState(() => ({
    uniforms: { time: { value: 0 }, strength: { value: 0 }, day },
    vertexShader: skyVertexShader,
    fragmentShader: skyFragmentShader,
  }));

  useFrame((state, delta) => {
    const uniforms = materialRef.current?.uniforms;
    if (!uniforms) return;
    uniforms.time.value = state.clock.elapsedTime;
    uniforms.strength.value = THREE.MathUtils.damp(
      uniforms.strength.value,
      active ? 1 : 0,
      6,
      delta,
    );
  });

  return (
    <mesh position={[0, 0, CARD_FRONT + 0.002]}>
      <planeGeometry args={[PHOTO_SIZE, PHOTO_SIZE]} />
      <shaderMaterial ref={materialRef} args={[shader]} />
    </mesh>
  );
}

// The light in the edge of the card, shared by the edge itself and its halo.
const edgeLight = `
  uniform float time;
  uniform float strength;
  uniform float reveal;
  uniform float day;

  // Colour in rgb, brightness in a, for a point around the card.
  vec4 edgeLight(vec2 p) {
    float turn = atan(p.x, -p.y) / 6.2831853; // 0 at the bottom, 0.5 at the top

    // Cyan, blue and violet drift slowly around, in step with the sky inside.
    float wave = 6.2831853 * (turn - time * 0.03);
    vec3 color = mix(vec3(0.16, 0.42, 1.0), vec3(0.56, 0.24, 1.0), 0.5 + 0.5 * sin(wave));
    color = mix(color, vec3(0.1, 0.8, 1.0), 0.75 * smoothstep(0.2, 1.0, sin(wave * 2.0 + 1.0)));

    // By day it is the blue of the sky, with golden glints like sunlight.
    vec3 dayColor = mix(vec3(0.08, 0.45, 1.0), vec3(0.2, 0.75, 1.0), 0.5 + 0.5 * sin(wave));
    color = mix(color, dayColor, day);

    // Two glints circle the card, each with a fading tail.
    float behind = fract((time * 0.09 - turn) * 2.0);
    float glint = exp(-behind * 7.0) + exp(-(1.0 - behind) * 45.0);

    // On load the light runs up both sides and meets at the top.
    float reach = abs(fract(turn + 0.5) - 0.5) * 2.0;
    float front = reveal * 1.15;
    float lit = 1.0 - smoothstep(front - 0.12, front, reach);
    float spark = exp(-pow((reach - front + 0.08) * 14.0, 2.0)) * (1.0 - smoothstep(0.85, 1.0, reveal));

    float bright = lit * (0.72 + 0.6 * glint + 0.2 * strength) + spark * 1.2;
    vec3 glintColor = mix(vec3(0.9, 0.97, 1.0), vec3(1.0, 0.8, 0.25), day);
    color = mix(color, glintColor, clamp(lit * glint * mix(0.55, 0.9, day) + spark, 0.0, 0.9));
    return vec4(color, bright);
  }`;

const edgeShaders = {
  body: {
    vertexShader: `
      varying vec3 vPoint;
      varying vec3 vFacing;
      varying vec3 vNormalView;
      void main() {
        vPoint = position;
        vFacing = normal;
        vNormalView = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      ${edgeLight}
      varying vec3 vPoint;
      varying vec3 vFacing;
      varying vec3 vNormalView;
      void main() {
        vec4 light = edgeLight(vPoint.xy);
        // Brightest where the edge faces the viewer, which makes it look round.
        float round = mix(0.5, 1.0, max(normalize(vNormalView).z, 0.0));
        vec3 color = vec3(0.03, 0.035, 0.09) + light.rgb * light.a * round;
        // The flat back of the card stays dark.
        color = mix(color, vec3(0.03, 0.035, 0.09), smoothstep(0.97, 1.0, -normalize(vFacing).z));
        gl_FragColor = vec4(color, 1.0);
      }`,
  },
  halo: {
    vertexShader: `
      varying vec2 vPoint;
      void main() {
        vPoint = position.xy;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      ${edgeLight}
      varying vec2 vPoint;
      void main() {
        // Distance from the edge of the card, which has rounded corners.
        vec2 corner = abs(vPoint) - ${(CARD_SIZE / 2 - CARD_RADIUS).toFixed(3)};
        float away = length(max(corner, 0.0)) - ${CARD_RADIUS.toFixed(3)};
        float glow = 0.55 * exp(-max(away, 0.0) * 14.0) + 0.3 * exp(-max(away, 0.0) * 5.0);
        glow *= 1.0 - smoothstep(0.2, 0.48, away);
        vec4 light = edgeLight(vPoint);
        gl_FragColor = vec4(light.rgb, clamp(glow * light.a, 0.0, 1.0));
      }`,
  },
};

const outlineVertexShader = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`;

const outlineFragmentShader = `
  uniform sampler2D distanceMap;
  uniform float strength;
  uniform float day;
  varying vec2 vUv;
  void main() {
    float away = texture2D(distanceMap, vUv).r;
    float line = 1.0 - smoothstep(0.005, 0.01, away);
    float glow = 0.85 * exp(-away * 22.0);
    // Fade out before the edges of the picture, so the glow has no straight cuts.
    float side = min(vUv.x, 1.0 - vUv.x);
    float inside = smoothstep(0.0, 0.07, min(side, 1.0 - vUv.y));
    inside *= smoothstep(0.0, 0.14, vUv.y);
    // Nothing behind the person where the photo itself fades out.
    inside *= mix(smoothstep(0.0, 0.005, away), 1.0, smoothstep(0.14, 0.2, vUv.y));
    // At rest there is a soft rim of light, as a shadow would not show on the dark card.
    vec4 rim = vec4(0.36, 0.46, 1.0, 0.5 * exp(-away * 30.0));
    // By day a soft shadow does that job, and the neon is a deeper blue to stay visible.
    rim = mix(rim, vec4(0.03, 0.14, 0.36, 0.42 * exp(-away * 26.0)), day);
    vec3 neonGlow = mix(vec3(0.3, 0.62, 1.0), vec3(0.0, 0.28, 1.0), day);
    vec3 neonLine = mix(vec3(0.82, 0.94, 1.0), vec3(1.0), day);
    vec4 neon = vec4(mix(neonGlow, neonLine, line), max(line, glow));
    gl_FragColor = mix(rim, neon, strength);
    gl_FragColor.a *= inside;
  }`;

// Neon outline of the person: on hover, or always where there is no hover
function NeonOutline({
  distance,
  active,
  day,
  allowAnimation,
  demandMode,
}: {
  distance: THREE.Texture;
  active: boolean;
  day: Uniform;
  allowAnimation: boolean;
  demandMode: boolean;
}) {
  const materialRef = useRef<THREE.ShaderMaterial>(null);
  const [alwaysOn] = useState(() =>
    window.matchMedia("(hover: none), (width < 40rem)"),
  );
  const [shader] = useState(() => ({
    uniforms: {
      distanceMap: { value: distance },
      strength: { value: 0 },
      day,
    },
    vertexShader: outlineVertexShader,
    fragmentShader: outlineFragmentShader,
  }));

  useFrame((state, delta) => {
    const strength = materialRef.current?.uniforms.strength;
    if (!strength || !allowAnimation) return;
    const target = active || alwaysOn.matches ? 1 : 0;
    strength.value = THREE.MathUtils.damp(strength.value, target, 10, delta);
    if (demandMode && Math.abs(target - strength.value) > 0.001) {
      state.invalidate();
    }
  });

  return (
    <mesh position={[0, 0, CARD_FRONT + 0.004]} renderOrder={1}>
      <planeGeometry args={[PHOTO_SIZE, PHOTO_SIZE]} />
      <shaderMaterial
        ref={materialRef}
        args={[shader]}
        transparent
        depthWrite={false}
      />
    </mesh>
  );
}

// Floating card above, with the person set into its surface
function PhotoCard({
  imageUrl,
  isDay,
  animateContinuously,
  allowAnimation,
  demandMode,
}: PhotoDisplayProps & {
  animateContinuously: boolean;
  allowAnimation: boolean;
  demandMode: boolean;
}) {
  const cardRef = useRef<THREE.Mesh>(null);
  const [hovered, setHovered] = useState(false);
  const photo = usePhoto(imageUrl);
  const edgeRef = useRef<THREE.ShaderMaterial>(null);
  const [edge] = useState(() => {
    const uniforms = {
      time: { value: 0 },
      strength: { value: 0 },
      reveal: { value: 0 },
      day: { value: isDay ? 1 : 0 },
    };
    // All parts share the same values, so they always change together.
    return {
      day: uniforms.day,
      body: { ...edgeShaders.body, uniforms },
      halo: { ...edgeShaders.halo, uniforms },
    };
  });
  const [bottomFade] = useState(createBottomFade);

  useFrame((state, delta) => {
    if (!cardRef.current) return;
    if (!allowAnimation && !animateContinuously) return;
    const time = state.clock.elapsedTime;
    if (animateContinuously) {
      cardRef.current.position.y = Math.sin(time * 0.8) * 0.1;
      cardRef.current.rotation.y = hovered ? Math.sin(time * 2) * 0.1 : 0;
      cardRef.current.rotation.z = Math.sin(time) * 0.05;
    }

    const uniforms = edgeRef.current?.uniforms;
    if (!uniforms || !photo || !allowAnimation) return;
    uniforms.time.value = time;
    uniforms.strength.value = THREE.MathUtils.damp(
      uniforms.strength.value,
      hovered ? 1 : 0,
      6,
      delta,
    );
    // Capped, so a slow first frame cannot skip the opening.
    const step = Math.min(delta, 0.05) / 1.8;
    uniforms.reveal.value = Math.min(uniforms.reveal.value + step, 1);
    // Switching the theme plays a sunrise or a sunset.
    uniforms.day.value = THREE.MathUtils.clamp(
      uniforms.day.value + (isDay ? step : -step),
      0,
      1,
    );
    if (
      demandMode &&
      (Math.abs(uniforms.strength.value - (hovered ? 1 : 0)) > 0.001 ||
        uniforms.reveal.value < 1 ||
        Math.abs(uniforms.day.value - (isDay ? 1 : 0)) > 0.001)
    ) {
      state.invalidate();
    }
  });

  return (
    // Everything is a child of the card, so it all moves as one piece.
    <RoundedBox
      ref={cardRef}
      visible={photo !== null} // never an empty card while the photo loads
      args={[CARD_SIZE, CARD_SIZE, CARD_DEPTH]}
      radius={CARD_RADIUS}
      smoothness={4}
      onPointerEnter={() => setHovered(true)}
      onPointerLeave={() => setHovered(false)}
    >
      <shaderMaterial ref={edgeRef} args={[edge.body]} />

      {/* Ignores the pointer, so only the card itself counts as hovering. */}
      <mesh raycast={() => null}>
        <planeGeometry args={[HALO_SIZE, HALO_SIZE]} />
        <shaderMaterial
          args={[edge.halo]}
          transparent
          depthWrite={false}
          side={THREE.DoubleSide}
        />
      </mesh>

      <Sky active={hovered} day={edge.day} />

      {photo?.distance && (
        <NeonOutline
          key={photo.distance.uuid}
          distance={photo.distance}
          active={hovered}
          day={edge.day}
          allowAnimation={allowAnimation}
          demandMode={demandMode}
        />
      )}

      {photo && (
        <mesh position={[0, 0, CARD_FRONT + 0.008]} renderOrder={2}>
          <planeGeometry args={[PHOTO_SIZE, PHOTO_SIZE]} />
          <meshStandardMaterial
            map={photo.texture}
            alphaMap={bottomFade}
            metalness={0}
            roughness={0.5}
            transparent
            depthWrite={false}
          />
        </mesh>
      )}
    </RoundedBox>
  );
}

function Scene({
  isDay,
  isMobile,
  allowAnimation,
}: {
  isDay: boolean;
  isMobile: boolean;
  allowAnimation: boolean;
}) {
  const animateContinuously = allowAnimation && !isMobile;

  return (
    <>
      <ambientLight intensity={0.6} />
      <directionalLight position={[5, 5, 5]} intensity={1.2} />
      <pointLight position={[-5, 3, -5]} intensity={0.8} color="#818cf8" />
      <spotLight
        position={[0, 5, 0]}
        intensity={1}
        angle={0.3}
        penumbra={1}
        color="#fbbf24"
      />

      <SpinningSphere animateContinuously={animateContinuously} />
      <PhotoCard
        imageUrl="/profile.png"
        isDay={isDay}
        animateContinuously={animateContinuously}
        allowAnimation={allowAnimation}
        demandMode={isMobile}
      />

      <OrbitControls
        enableZoom={false}
        enablePan={false}
        autoRotate={false}
        rotateSpeed={0.4}
        minPolarAngle={Math.PI / 2.5}
        maxPolarAngle={Math.PI / 2}
      />
    </>
  );
}

export function ThreeJSPhoto() {
  const { resolvedTheme } = useTheme();
  const containerRef = useRef<HTMLDivElement>(null);
  const [isVisible, setIsVisible] = useState(
    () =>
      typeof window !== "undefined" &&
      !("IntersectionObserver" in window),
  );
  const [isPageVisible, setIsPageVisible] = useState(true);
  const [isMobile, setIsMobile] = useState(
    () =>
      typeof window !== "undefined" &&
      window.matchMedia("(pointer: coarse) and (hover: none)").matches,
  );

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    if (!("IntersectionObserver" in window)) return;

    const observer = new IntersectionObserver(([entry]) => {
      setIsVisible(entry.isIntersecting && entry.intersectionRatio > 0);
    });
    observer.observe(container);

    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const mobileQuery = window.matchMedia("(pointer: coarse) and (hover: none)");
    const updateDeviceMode = () => setIsMobile(mobileQuery.matches);
    const updatePageVisibility = () =>
      setIsPageVisible(document.visibilityState === "visible");

    updateDeviceMode();
    updatePageVisibility();
    mobileQuery.addEventListener("change", updateDeviceMode);
    document.addEventListener("visibilitychange", updatePageVisibility);

    return () => {
      mobileQuery.removeEventListener("change", updateDeviceMode);
      document.removeEventListener("visibilitychange", updatePageVisibility);
    };
  }, []);

  const allowAnimation = isVisible && isPageVisible;

  return (
    <div ref={containerRef} className="h-full w-full">
      <Canvas
        camera={{ position: [0, 0.2, 5], fov: 45 }}
        dpr={Math.min(
          typeof window !== "undefined" ? window.devicePixelRatio : 1,
          isMobile ? 1.25 : 1.5,
        )}
        frameloop={isMobile || !allowAnimation ? "demand" : "always"}
        style={{
          width: "100%",
          height: "100%",
          display: "block",
          margin: 0,
          padding: 0,
        }}
        gl={{
          antialias: !isMobile,
          alpha: true,
          powerPreference: "high-performance",
        }}
      >
        <Scene
          isDay={resolvedTheme === "light"}
          isMobile={isMobile}
          allowAnimation={allowAnimation}
        />
      </Canvas>
    </div>
  );
}
