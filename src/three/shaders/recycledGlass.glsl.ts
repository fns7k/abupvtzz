import * as THREE from 'three';

export interface RecycledGlassUniforms {
  uReliefNormalMap: { value: THREE.Texture };
  uReliefRoughnessMap: { value: THREE.Texture };
  uThicknessMap: { value: THREE.Texture };
  uAoMap: { value: THREE.Texture };
  uMoldView: { value: number };
  uHoverGlow: { value: number };
  uPieceType: { value: number }; // 0 = Folhas, 1 = Zafira
  uLightDir: { value: THREE.Vector3 };
  uLightColor: { value: THREE.Color };
  uTime: { value: number };
}

export interface RecycledGlassOptions {
  pieceType: 'folhas' | 'zafira';
  reliefNormalMap: THREE.Texture;
  reliefRoughnessMap: THREE.Texture;
  thicknessMap: THREE.Texture;
  aoMap: THREE.Texture;
  envMap?: THREE.Texture | null;
}

export interface RecycledGlassHandle {
  material: THREE.MeshPhysicalMaterial;
  uniforms: RecycledGlassUniforms;
}

/**
 * Photorealistic 100% Recycled Soda-Lime Glass Material ("Natural" sea-green).
 *
 * Solves Three.js MeshPhysicalMaterial's single-layer transmission limitation by:
 * 1. Keeping the upper polished face glossy (roughness ~0.03) while refracting the
 *    opposite face's baked CAD relief normalMap + frosted roughnessMap along Snell's
 *    vector with true optical thickness parallax.
 * 2. Applying physical Beer-Lambert soda-lime iron-oxide absorption driven by the baked
 *    thicknessMap (#EBF4F0 thin -> #9DC9BD mid -> #3F7366 thick rims / pedestal junction).
 * 3. Preserving physical embossed relief + frosted texture when inspecting the underside.
 * 4. Injecting subtle pressed-glass normal undulation, sparse pinpoint micro-bubbles,
 *    and a seamless uMoldView (0 -> 1) transition for Engenharia do Molde.
 */
export function createRecycledGlassMaterial(options: RecycledGlassOptions): RecycledGlassHandle {
  const uniforms: RecycledGlassUniforms = {
    uReliefNormalMap: { value: options.reliefNormalMap },
    uReliefRoughnessMap: { value: options.reliefRoughnessMap },
    uThicknessMap: { value: options.thicknessMap },
    uAoMap: { value: options.aoMap },
    uMoldView: { value: 0.0 },
    uHoverGlow: { value: 0.0 },
    uPieceType: { value: options.pieceType === 'folhas' ? 0.0 : 1.0 },
    uLightDir: { value: new THREE.Vector3(-0.78, 0.52, 0.34).normalize() },
    uLightColor: { value: new THREE.Color('#fff1dc') },
    uTime: { value: 0.0 },
  };

  const material = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#ebf4f0'),
    metalness: 0.0,
    roughness: 0.04,
    transmission: 0.92,
    ior: 1.52,
    thickness: 0.022,
    thicknessMap: options.thicknessMap,
    attenuationColor: new THREE.Color('#6fa698'),
    attenuationDistance: 0.042,
    clearcoat: 1.0,
    clearcoatRoughness: 0.032,
    reflectivity: 0.96,
    dispersion: 0.08,
    envMap: options.envMap ?? null,
    envMapIntensity: 1.45,
    specularIntensity: 1.0,
    specularColor: new THREE.Color('#f4faf8'),
    side: THREE.FrontSide,
    transparent: false,
  });

  material.customProgramCacheKey = () => `vitazza_recycled_glass_${options.pieceType}_v2`;

  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);

    // ---- VERTEX SHADER INJECTION ----
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
attribute vec4 aSurfaceAttr;
varying vec2 vGlassUv;
varying vec3 vGlassLocalPos;
varying vec3 vGlassWorldPos;
varying vec3 vGlassWorldNormal;
varying vec4 vSurfaceAttr;
`,
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
vGlassUv = uv;
vGlassLocalPos = position;
vec4 vitazzaWp = modelMatrix * vec4( transformed, 1.0 );
vGlassWorldPos = vitazzaWp.xyz;
vGlassWorldNormal = normalize( mat3( modelMatrix ) * objectNormal );
vSurfaceAttr = aSurfaceAttr;
`,
      );

    // ---- FRAGMENT SHADER INJECTION ----
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform sampler2D uReliefNormalMap;
uniform sampler2D uReliefRoughnessMap;
uniform sampler2D uThicknessMap;
uniform sampler2D uAoMap;
uniform float uMoldView;
uniform float uHoverGlow;
uniform float uPieceType;
uniform vec3 uLightDir;
uniform vec3 uLightColor;
uniform float uTime;

varying vec2 vGlassUv;
varying vec3 vGlassLocalPos;
varying vec3 vGlassWorldPos;
varying vec3 vGlassWorldNormal;
varying vec4 vSurfaceAttr;

float vitazzaHash31( vec3 p ) {
  p = fract( p * 0.1031 );
  p += dot( p, p.yzx + 33.33 );
  return fract( ( p.x + p.y ) * p.z );
}

// Low-frequency pressed-glass surface undulation (organic industrial press tension)
vec2 vitazzaPressWave( vec3 p ) {
  float w1 = sin( p.x * 38.0 + p.z * 27.0 ) * cos( p.z * 41.0 - p.x * 19.0 );
  float w2 = sin( p.x * 84.0 - p.z * 73.0 + p.y * 55.0 );
  return vec2( w1 * 0.012 + w2 * 0.005, w2 * 0.011 - w1 * 0.006 );
}

// Sparse authentic pinpoint micro-bubbles trapped inside recycled soda-lime glass
float vitazzaMicroBubbles( vec3 localPos, float thickness ) {
  vec3 cell = floor( localPos * 95.0 );
  vec3 f = fract( localPos * 95.0 ) - 0.5;
  float rnd = vitazzaHash31( cell );
  // Very sparse: ~0.4% of cells contain a tiny pinpoint bubble
  if ( rnd < 0.9955 ) return 0.0;
  vec3 jitter = vec3(
    vitazzaHash31( cell + 1.7 ) - 0.5,
    vitazzaHash31( cell + 3.1 ) - 0.5,
    vitazzaHash31( cell + 5.9 ) - 0.5
  ) * 0.42;
  float d = length( f - jitter );
  float rad = 0.065 + 0.055 * fract( rnd * 113.0 );
  return smoothstep( rad, rad * 0.25, d ) * smoothstep( 0.25, 0.72, thickness );
}
`,
      )
      // Differentiate physical surface roughness: glossy polished top vs embossed frosted underside
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
vec3 vitazzaRoughSample = texture2D( uReliefRoughnessMap, vGlassUv ).rgb;
float isUnderside = smoothstep( 0.55, 0.90, vSurfaceAttr.r );
float isPedestal = step( 0.5, uPieceType ) * vSurfaceAttr.b;
float targetGlassRough = mix( vitazzaRoughSample.g, vitazzaRoughSample.r, isUnderside );
targetGlassRough = mix( targetGlassRough, 0.042, isPedestal );
roughnessFactor = mix( clamp( targetGlassRough, 0.022, 0.40 ), 0.68, uMoldView );
`,
      )
      // Perturb view-space normal on embossed underside (so upside-down inspection reveals razor-sharp relief)
      // plus subtle organic pressed-glass wave everywhere
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
{
  vec3 reliefN = texture2D( uReliefNormalMap, vGlassUv ).xyz * 2.0 - 1.0;
  vec2 pressW = vitazzaPressWave( vGlassLocalPos );
  float undersideBoost = smoothstep( 0.48, 0.88, vSurfaceAttr.r ) * ( 1.0 - step( 0.5, uPieceType ) * vSurfaceAttr.b );
  float moldBoost = uMoldView * 0.85 * ( 1.0 - step( 0.5, uPieceType ) * vSurfaceAttr.b );
  float reliefStrength = max( undersideBoost * 0.92, moldBoost );
  // Subtle relief telegraphing through top glass + full embossing on underside
  float subtleTop = ( 1.0 - undersideBoost ) * ( uPieceType < 0.5 ? 0.06 : 0.045 ) * ( 1.0 - step( 0.5, uPieceType ) * vSurfaceAttr.b );
  vec3 pert = vec3( reliefN.x * ( reliefStrength + subtleTop ) + pressW.x, reliefN.y * ( reliefStrength + subtleTop ) + pressW.y, 0.0 );
  normal = normalize( normal + pert );
}
`,
      )
      // Optical dual-layer refraction, Beer-Lambert recycled glass depth, micro-bubbles, & Mold View!
      .replace(
        '#include <opaque_fragment>',
        `{
  vec3 Nw = normalize( vGlassWorldNormal );
  vec3 Vw = normalize( cameraPosition - vGlassWorldPos );
  float ndotv = abs( dot( Nw, Vw ) );
  float fresnel = pow( clamp( 1.0 - ndotv, 0.0, 1.0 ), 3.4 );
  float thickRaw = texture2D( uThicknessMap, vGlassUv ).r;
  float aoVal = texture2D( uAoMap, vGlassUv ).r;
  float isTopFace = 1.0 - smoothstep( 0.35, 0.72, vSurfaceAttr.r );
  float isPedestalZone = step( 0.5, uPieceType ) * vSurfaceAttr.b;

  // --- 1. DUAL-LAYER REFRACTED UNDERSIDE RELIEF (Snell parallax through glass wall) ---
  vec3 refractedDir = refract( -Vw, Nw, 1.0 / 1.52 );
  float parallaxScale = uPieceType < 0.5 ? 0.022 : 0.026;
  vec2 uvBack = clamp( vGlassUv + refractedDir.xz * ( 0.45 + thickRaw ) * parallaxScale, 0.002, 0.998 );

  vec3 backN_ts = normalize( texture2D( uReliefNormalMap, uvBack ).xyz * 2.0 - 1.0 );
  vec3 backRough = texture2D( uReliefRoughnessMap, uvBack ).rgb;
  float backThick = texture2D( uThicknessMap, uvBack ).r;
  float reliefMask = backRough.b; // Folhas: CAD fern veins + frosted wide leaf; Zafira: diamond facets + stem ring

  // Transform tangent-space underside normal into approximate world normal for crisp internal light capture
  vec3 backN_w = normalize( vec3( backN_ts.x * 0.92, -1.0, backN_ts.y * 0.92 ) );
  vec3 Ldir = normalize( uLightDir );
  vec3 H_internal = normalize( Ldir + Vw );

  // Internal facet reflection / total internal reflection sparkle off underside relief
  float facetSpec = pow( max( dot( -backN_w, H_internal ), 0.0 ), uPieceType < 0.5 ? 18.0 : 54.0 );
  float facetSlope = length( backN_ts.xy );
  float internalGrazing = smoothstep( 0.08, 0.65, facetSlope );

  // --- 2. PHYSICAL BEER-LAMBERT SODA-LIME RECYCLED GLASS ABSORPTION ---
  // Exact Vitazza Natural palette: #EBF4F0 (thin) -> #9DC9BD (mid) -> #3F7366 / #234E43 (thick edges & pedestal ring)
  float rimFactor = vSurfaceAttr.g;
  float pathLen = ( 0.32 + 1.38 * mix( thickRaw, backThick, 0.5 ) + 0.85 * rimFactor + 0.55 * isPedestalZone )
                / max( 0.30, ndotv );
  pathLen += internalGrazing * 0.42;

  vec3 colThin = vec3( 0.922, 0.957, 0.941 );   // #EBF4F0
  vec3 colMid  = vec3( 0.616, 0.788, 0.741 );   // #9DC9BD
  vec3 colDeep = vec3( 0.195, 0.415, 0.358 );   // #326A5B (deep cool recycled sea-emerald)

  float tMid  = smoothstep( 0.38, 1.35, pathLen );
  float tDeep = smoothstep( 1.25, 2.75, pathLen );
  vec3 beerTint = mix( colThin, colMid, tMid );
  beerTint = mix( beerTint, colDeep, tDeep );

  // Preserve bright physical transmission while tinting organically by path length (NOT milky/flat!)
  vec3 glassCol = outgoingLight * mix( vec3( 1.0 ), beerTint, 0.88 );

  // Directional internal facet shading (creates crisp dark-vs-light micro-prism facets matching real photos!)
  float backDirectional = dot( normalize( vec3( backN_ts.x, 0.45, backN_ts.y ) ), normalize( vec3( Ldir.x, 0.65, Ldir.z ) ) );

  if ( uPieceType < 0.5 ) {
    // FOLHAS: crisp frosted satin contrast of CAD fern veins + pebbled wide leaves seen through smooth glossy top!
    float veinContrast = internalGrazing * reliefMask;
    float veinHighlight = clamp( backDirectional, 0.0, 1.0 ) * veinContrast;
    float veinShadow = clamp( -backDirectional * 0.8 + 0.35, 0.0, 1.0 ) * veinContrast;
    // Authentic cool-slate sea-green etched CAD fern ribs with soft frosted satin scatter
    vec3 frostedScatter = mix( colThin, uLightColor, 0.25 ) * ( 0.08 * reliefMask + 0.30 * veinHighlight );
    glassCol = glassCol * ( 1.0 - veinShadow * 0.46 - internalGrazing * 0.18 ) + frostedScatter * ( 0.55 + 0.45 * isTopFace );
    // Delicate specular catch along CAD fern ridges & deeper emerald rim thickness
    glassCol += uLightColor * facetSpec * reliefMask * 0.28;
    glassCol = mix( glassCol, glassCol * colDeep * 1.08, rimFactor * 0.42 );
  } else {
    // ZAFIRA: crisp jewel-like diamond pyramid facets + deep emerald central pedestal well + 52 fluted ribs!
    if ( isPedestalZone < 0.5 ) {
      float pyrLight = smoothstep( 0.05, 0.78, backDirectional ) * internalGrazing * reliefMask;
      float pyrShadow = smoothstep( -0.05, -0.72, backDirectional ) * internalGrazing * reliefMask;
      // Sharp diamond refraction contrast: deep bottle-green facet troughs opposite bright gleaming crystal facets!
      glassCol = glassCol * ( 1.0 - pyrShadow * 0.62 - internalGrazing * reliefMask * 0.24 );
      glassCol = mix( glassCol, colDeep * 0.72, pyrShadow * 0.38 );
      glassCol += uLightColor * ( facetSpec * 0.72 + pyrLight * 0.34 ) * reliefMask;
      // Rich deep emerald circular pedestal stem junction ring + subtle pedestal halo (matches Photo 3!)
      float centerWell = smoothstep( 0.72, 0.94, backThick );
      float centerHalo = smoothstep( 0.48, 0.68, backThick ) * ( 1.0 - centerWell ) * ( 1.0 - rimFactor );
      glassCol = mix( glassCol, glassCol * colDeep * 0.82, centerWell * 0.84 );
      glassCol = mix( glassCol, glassCol * colMid * 0.88, centerHalo * 0.46 );
      // Deep cool sea-emerald outer rectangular beveled perimeter edge!
      glassCol = mix( glassCol, glassCol * colDeep * 0.92, rimFactor * 0.58 );
    } else {
      // 52 vertical flutes on the bell pedestal: crisp vertical light streaks & deep cool green hollows
      float fluteSpec = pow( max( dot( Nw, H_internal ), 0.0 ), 46.0 );
      float fluteDark = pow( 1.0 - ndotv, 1.6 ) * 0.38;
      glassCol = mix( glassCol, glassCol * colDeep, fluteDark );
      glassCol += uLightColor * fluteSpec * 0.46;
      glassCol = mix( glassCol, glassCol * colMid, 0.32 );
    }
  }

  // Subtle chromatic edge dispersion glint on grazing rims
  vec3 dispersionGlint = vec3(
    pow( fresnel, 1.8 ) * 0.045,
    pow( fresnel, 1.5 ) * 0.075,
    pow( fresnel, 1.25 ) * 0.065
  ) * ( 0.5 + 0.5 * rimFactor );
  glassCol += dispersionGlint;

  // Authentic sparse pinpoint micro-bubbles trapped in recycled glass (visible on close macro zoom)
  float bubble = vitazzaMicroBubbles( vGlassLocalPos, thickRaw );
  glassCol += vec3( 0.92, 0.98, 0.96 ) * bubble * ( 0.45 + 0.35 * fresnel );

  // Cavity AO darkening in tight mold crevices
  glassCol *= mix( 0.84, 1.0, aoVal );

  // Subtle cool emerald Fresnel rim gleam on pointer hover
  glassCol += vec3( 0.58, 0.84, 0.76 ) * fresnel * uHoverGlow * 0.32;

  // --- 3. ENGENHARIA DO MOLDE (uMoldView 0.0 -> 1.0) ---
  if ( uMoldView > 0.001 ) {
    vec3 moldNormal = normalize( Nw + vec3( backN_ts.x * 0.75, 0.0, backN_ts.y * 0.75 ) * ( 1.0 - isPedestalZone ) );
    float keyL = max( dot( moldNormal, Ldir ), 0.0 );
    float fillL = max( dot( moldNormal, normalize( vec3( 0.6, 0.7, -0.4 ) ) ), 0.0 );
    float rimL = pow( 1.0 - ndotv, 2.2 );

    vec3 clayBase = vec3( 0.84, 0.82, 0.78 );
    vec3 clayShade = clayBase * ( 0.30 + 0.58 * keyL + 0.22 * fillL ) * mix( 0.72, 1.0, aoVal );
    // Curvature / relief contour accent in Vitazza architectural deep teal
    vec3 tealAccent = vec3( 0.22, 0.44, 0.38 );
    clayShade = mix( clayShade, tealAccent, internalGrazing * 0.46 + rimL * 0.32 );

    // Ultra-fine metric technical mold grid wireframe (1 cm intervals)
    vec3 gCoord = abs( fract( vGlassLocalPos * 100.0 - 0.5 ) - 0.5 ) / max( fwidth( vGlassLocalPos * 100.0 ), vec3( 0.0005 ) );
    float gridLine = 1.0 - min( min( gCoord.x, gCoord.z ), 1.0 );
    clayShade = mix( clayShade, vec3( 0.16, 0.34, 0.29 ), gridLine * 0.24 );

    glassCol = mix( glassCol, clayShade, smoothstep( 0.0, 1.0, uMoldView ) );
  }

  outgoingLight = glassCol;
}
#include <opaque_fragment>
`,
      );
  };

  return { material, uniforms };
}

/**
 * Translucent sea-green 100% recycled glass material tuned for the 3D cannon-es VITAZZA footer letters.
 * Uses crisp physical clearcoat + Fresnel alpha (zero extra full-scene transmission FBO pass in Act 5 -> locked 60 FPS!).
 */
export function createFooterGlassLetterMaterial(envMap?: THREE.Texture | null): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#6ba697'),
    metalness: 0.05,
    roughness: 0.08,
    transparent: true,
    opacity: 0.78,
    ior: 1.52,
    reflectivity: 1.0,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    sheen: 0.35,
    sheenColor: new THREE.Color('#d8efe8'),
    envMap: envMap ?? null,
    envMapIntensity: 2.1,
    depthWrite: true,
  });
}
