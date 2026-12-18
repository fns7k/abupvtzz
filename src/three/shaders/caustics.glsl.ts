import * as THREE from 'three';

export interface CausticsUniforms {
  uCausticsMap: { value: THREE.Texture };
  uLightDir: { value: THREE.Vector3 };
  uCausticColor: { value: THREE.Color };
  uShadowColor: { value: THREE.Color };
  uIntensity: { value: number };
  uShadowStrength: { value: number };
  uFade: { value: number }; // 1 = resting on table, 0 = elevated in Inspector
  uTime: { value: number };
}

export interface CausticsHandle {
  material: THREE.ShaderMaterial;
  uniforms: CausticsUniforms;
}

const VERTEX_SHADER = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
}
`;

const FRAGMENT_SHADER = /* glsl */ `
uniform sampler2D uCausticsMap;
uniform vec3 uLightDir;
uniform vec3 uCausticColor;
uniform vec3 uShadowColor;
uniform float uIntensity;
uniform float uShadowStrength;
uniform float uFade;
uniform float uTime;

varying vec2 vUv;

void main() {
  // Subtle directional shift matching active light azimuth (Golden Hour / Studio / Gallery)
  vec2 shift = -uLightDir.xz * 0.055;
  vec2 uvLight = clamp( vUv + shift, 0.002, 0.998 );

  // R = focused Snell caustic light rays, G = soft green-tinted glass shadow, B = tight contact AO
  vec3 cSample = texture2D( uCausticsMap, uvLight ).rgb;
  vec3 contactSample = texture2D( uCausticsMap, vUv ).rgb;

  // Soft radial border mask so quad edges are completely invisible
  float edgeDist = length( ( vUv - 0.5 ) * 2.0 );
  float edgeMask = smoothstep( 1.0, 0.78, edgeDist );

  // Subtle living sunlight shimmer (organic air/foliage modulation, extremely restrained)
  float shimmer = 0.96 + 0.04 * sin( uTime * 0.7 + vUv.x * 8.0 + vUv.y * 6.0 );

  float causticLight = pow( clamp( cSample.r, 0.0, 1.0 ), 0.85 ) * uIntensity * shimmer * edgeMask;
  // Keep contact shadow concentrated softly under the physical base footprint; outer halo stays airy & luminous
  float centerRadial = smoothstep( 0.56, 0.14, edgeDist );
  float softShadow = cSample.g * uShadowStrength * edgeMask * ( 0.22 + 0.55 * centerRadial );
  float contactAo = contactSample.b * ( uShadowStrength * 0.62 ) * centerRadial;

  float shadowAlpha = clamp( max( softShadow * 0.26, contactAo * 0.36 ), 0.0, 0.34 );
  float causticAlpha = clamp( causticLight * 0.68, 0.0, 0.66 );

  float lightRatio = clamp( causticLight * 1.45 / max( causticLight * 1.45 + shadowAlpha, 0.001 ), 0.0, 1.0 );
  vec3 col = mix( uShadowColor, uCausticColor, lightRatio );
  float finalAlpha = clamp( max( shadowAlpha, causticAlpha ), 0.0, 0.64 ) * uFade;

  if ( finalAlpha < 0.004 ) discard;
  gl_FragColor = vec4( col, finalAlpha );
}
`;

/**
 * Physically grounded caustic + contact-shadow projection shader.
 * Sits 0.8 mm above travertine / marble tabletops with polygonOffset for ZERO z-fighting.
 */
export function createCausticsMaterial(causticsMap: THREE.Texture): CausticsHandle {
  const uniforms: CausticsUniforms = {
    uCausticsMap: { value: causticsMap },
    uLightDir: { value: new THREE.Vector3(-0.78, 0.52, 0.34).normalize() },
    uCausticColor: { value: new THREE.Color('#fff9ee') },
    uShadowColor: { value: new THREE.Color('#344d46') },
    uIntensity: { value: 0.95 },
    uShadowStrength: { value: 0.75 },
    uFade: { value: 1.0 },
    uTime: { value: 0.0 },
  };

  const material = new THREE.ShaderMaterial({
    uniforms: uniforms as unknown as Record<string, THREE.IUniform>,
    vertexShader: VERTEX_SHADER,
    fragmentShader: FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    side: THREE.FrontSide,
  });

  return { material, uniforms };
}
