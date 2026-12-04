import * as THREE from 'three';
import type { WorldTheme } from '@/data/worlds';

/**
 * Atmospheric 3-stop vertical sky dome shader with sun glow & optional void starfield.
 */
export function createSkyDomeMaterial(theme: WorldTheme): THREE.ShaderMaterial {
  const sunDir = new THREE.Vector3(...theme.sunDirection).normalize();
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTopColor: { value: new THREE.Color(theme.skyTop) },
      uMidColor: { value: new THREE.Color(theme.skyMid) },
      uBottomColor: { value: new THREE.Color(theme.skyBottom) },
      uSunColor: { value: new THREE.Color(theme.sunColor) },
      uSunDir: { value: sunDir },
      uTime: { value: 0 },
      uStars: { value: theme.darkTheme ? 1.0 : 0.0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uTopColor;
      uniform vec3 uMidColor;
      uniform vec3 uBottomColor;
      uniform vec3 uSunColor;
      uniform vec3 uSunDir;
      uniform float uTime;
      uniform float uStars;
      varying vec3 vWorldDir;

      float hash(vec3 p) {
        p = fract(p * 0.3183099 + 0.1);
        p *= 17.0;
        return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
      }

      void main() {
        vec3 d = normalize(vWorldDir);
        float h = d.y;
        vec3 col = h >= 0.0
          ? mix(uMidColor, uTopColor, pow(clamp(h, 0.0, 1.0), 0.65))
          : mix(uMidColor, uBottomColor, pow(clamp(-h, 0.0, 1.0), 0.55));

        // Soft drifting atmospheric ribbon
        float band = sin(d.x * 4.0 + uTime * 0.06) * cos(d.z * 3.5 - uTime * 0.04);
        col += uSunColor * (0.025 * band * (1.0 - abs(h)));

        // Sun halo
        float sunAmt = max(dot(d, normalize(uSunDir)), 0.0);
        col += uSunColor * pow(sunAmt, 14.0) * (uStars > 0.5 ? 0.16 : 0.34);
        col += uSunColor * smoothstep(0.994, 0.999, sunAmt) * (uStars > 0.5 ? 0.45 : 0.75);

        // Cosmic starfield for World 05 (The Final Loop)
        if (uStars > 0.5) {
          vec3 grid = floor(d * 140.0);
          float s = hash(grid);
          if (s > 0.992) {
            float twinkle = 0.65 + 0.35 * sin(uTime * 2.5 + s * 200.0);
            col += vec3(0.92, 0.94, 1.0) * twinkle * smoothstep(0.992, 0.999, s) * 1.4;
          }
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

/**
 * Translucent holographic Afterimage shader with Fresnel rim glow,
 * animated scan lines, standby dimming, and vertical materialization sweep.
 */
export function createAfterimageMaterial(
  colorHex: string,
  opacity: number
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.FrontSide,
    blending: THREE.NormalBlending,
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uTime: { value: 0 },
      uOpacity: { value: opacity },
      uMaterialize: { value: 1.0 },
      uStandby: { value: 0.0 },
      uBaseY: { value: 0.0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying vec3 vWorldPos;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldPos = worldPos.xyz;
        vNormal = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - worldPos.xyz);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uTime;
      uniform float uOpacity;
      uniform float uMaterialize;
      uniform float uStandby;
      uniform float uBaseY;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying vec3 vWorldPos;

      void main() {
        float localH = clamp((vWorldPos.y - uBaseY) / 1.85, 0.0, 1.0);
        if (localH > uMaterialize + 0.04) discard;

        float fresnel = pow(1.0 - max(dot(normalize(vNormal), normalize(vViewDir)), 0.0), 2.1);
        float scan = 0.78 + 0.22 * sin(vWorldPos.y * 44.0 - uTime * 7.5);
        float fineShimmer = 0.94 + 0.06 * sin(uTime * 11.0 + vWorldPos.x * 6.0);

        // Bright horizontal materialization ring edge
        float edgeDist = abs(localH - uMaterialize);
        float matEdge = (1.0 - smoothstep(0.0, 0.08, edgeDist)) * step(uMaterialize, 0.98);

        vec3 core = mix(uColor * 0.9, vec3(1.0), fresnel * 0.62 + matEdge * 0.85);
        float alpha = (0.30 + fresnel * 0.66) * scan * fineShimmer * uOpacity;
        alpha = mix(alpha, alpha * 0.42, uStandby);
        alpha = clamp(alpha + matEdge * 0.7, 0.0, 0.96);

        gl_FragColor = vec4(core, alpha);
      }
    `,
  });
}

/**
 * Swirling concentric temporal exit portal shader.
 */
export function createPortalMaterial(accentHex: string): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uColor: { value: new THREE.Color(accentHex) },
      uTime: { value: 0 },
      uUnlocked: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uTime;
      uniform float uUnlocked;
      varying vec2 vUv;

      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        if (r > 1.0) discard;

        float angle = atan(p.y, p.x);
        float spiral = sin(r * 18.0 - uTime * (2.0 + uUnlocked * 4.5) + angle * 3.0);
        float ring = smoothstep(0.96, 0.75, r) * (0.45 + 0.55 * smoothstep(0.0, 0.5, spiral));
        float rim = smoothstep(0.72, 0.94, r) * (1.0 - smoothstep(0.94, 1.0, r));
        float center = exp(-r * r * 5.0);

        vec3 lockedCol = vec3(0.45, 0.52, 0.64);
        vec3 activeCol = mix(uColor, vec3(1.0), center * 0.7 + rim * 0.6);
        vec3 col = mix(lockedCol, activeCol, uUnlocked);

        float alpha = mix(0.18 + rim * 0.35, 0.42 + ring * 0.4 + rim * 0.55 + center * 0.45, uUnlocked);
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.95));
      }
    `,
  });
}

/**
 * Hexagonal energy barrier shield shader.
 */
export function createBarrierMaterial(colorHex: string): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uTime: { value: 0 },
      uOpacity: { value: 1.0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uTime;
      uniform float uOpacity;
      varying vec2 vUv;

      void main() {
        vec2 g = vUv * vec2(12.0, 9.0);
        float diag1 = abs(fract(g.x + g.y * 0.5) - 0.5);
        float diag2 = abs(fract(g.x - g.y * 0.5) - 0.5);
        float horiz = abs(fract(g.y) - 0.5);
        float line = smoothstep(0.44, 0.49, max(max(diag1, diag2), horiz));

        float pulse = 0.75 + 0.25 * sin(vUv.y * 12.0 - uTime * 4.0);
        float edge = smoothstep(0.0, 0.08, vUv.x) * smoothstep(1.0, 0.92, vUv.x)
                   * smoothstep(0.0, 0.08, vUv.y) * smoothstep(1.0, 0.92, vUv.y);
        float border = 1.0 - edge;

        vec3 col = mix(uColor, vec3(1.0), line * 0.55 + border * 0.65);
        float a = (0.18 + line * 0.34 + border * 0.45) * pulse * uOpacity;
        gl_FragColor = vec4(col, clamp(a, 0.0, 0.85));
      }
    `,
  });
}

/**
 * Expanding translucent spherical wave shell triggered during temporal reset.
 */
export function createResetWaveMaterial(colorHex: string): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uAlpha: { value: 0.0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vNormal = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uAlpha;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        float rim = pow(1.0 - abs(dot(normalize(vNormal), normalize(vViewDir))), 2.2);
        vec3 col = mix(uColor, vec3(1.0), rim * 0.7);
        gl_FragColor = vec4(col, rim * uAlpha);
      }
    `,
  });
}
