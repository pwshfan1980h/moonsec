import { PALETTE } from '../palette';

const RETRO_PALETTE_SIZE = PALETTE.length;
export const BURSTS = 4;
export const SHOCKS = 3;

export const RETRO_FRAG = `
#pragma phaserTemplate(shaderName)
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform sampler2D uMainSampler;
uniform vec2 uResolution;
uniform float uBlock;
uniform float uSpread;
uniform float uQuantize;
uniform float uScanlines;
uniform float uHardAlpha;
uniform vec4 uLamp;
uniform vec4 uThreat;
uniform float uFlash;
uniform vec4 uBurst[${BURSTS}];
uniform vec4 uShock[${SHOCKS}];
uniform vec3 uPalette[${RETRO_PALETTE_SIZE}];
varying vec2 outTexCoord;
#pragma phaserTemplate(fragmentHeader)

float bayer2(vec2 a) {
  a = floor(a);
  return fract(dot(a, vec2(0.5, a.y * 0.75)));
}
float bayer4(vec2 a) {
  return bayer2(0.5 * a) * 0.25 + bayer2(a);
}

float heightAt(vec2 p) {
  return dot(texture2D(uMainSampler,p).rgb,vec3(0.28,0.57,0.15));
}
vec3 surfaceNormal(vec2 p) {
  vec2 e = vec2(max(2.0,uBlock),0.0)/uResolution;
  return normalize(vec3(heightAt(p-e.xy)-heightAt(p+e.xy),
                        heightAt(p-e.yx)-heightAt(p+e.yx),0.32));
}
vec3 lit(vec3 albedo, vec3 n, vec2 px, vec4 light, vec3 color) {
  vec2 d = (light.xy-px)/max(1.0,light.z);
  float att = max(0.0,1.0-dot(d,d));
  vec3 L = normalize(vec3(d,0.38));
  float diffuse = max(0.0,dot(n,L));
  float shine = pow(max(0.0,dot(n,normalize(L+vec3(0.,0.,1.)))),16.0);
  return color*att*att*light.w*((albedo+0.06)*diffuse+shine*0.19);
}
vec2 warp(vec2 px) {
  vec2 shift = vec2(0.0);
  for (int i = 0; i < ${SHOCKS}; i++) {
    vec4 k = uShock[i];
    if (k.w <= 0.0) continue;
    vec2 d = px - k.xy;
    float r = length(d);
    float band = 1.0 - min(1.0, abs(r - k.z) / (10.0 + k.z * 0.22));
    shift -= d / max(r, 1.0) * band * band * k.w * 13.0;
  }
  return shift;
}
void main() {
  vec2 px = outTexCoord * uResolution;
  px = clamp(px + warp(px), vec2(0.5), uResolution - 0.5);
  vec2 cell = floor(px / uBlock);

  vec2 uv = (cell * uBlock + 0.5) / uResolution;
  vec4 src = texture2D(uMainSampler, uv);
  if (uLamp.w > 0.0 && src.a > 0.9) {
    vec3 n = surfaceNormal(uv);
    vec3 base = src.rgb;
    float rim = dot(n,vec3(-0.52,0.74,0.42));
    src.rgb *= 0.9 + 0.36 * rim + uFlash * max(0.,rim)*.64;
    src.rgb += lit(base,n,px,uThreat,vec3(1.,.45,.38));
    src.rgb += lit(base,n,px,uLamp,vec3(0.38,0.82,1.0));
    for (int i = 0; i < ${BURSTS}; i++) {
      if (uBurst[i].w > 0.0) src.rgb += lit(base,n,px,uBurst[i],vec3(1.0,0.39,0.13));
    }
  }
  if (uQuantize < 0.5 || src.a < 0.004) {
    gl_FragColor = src;
    return;
  }
  vec3 c = clamp(src.rgb / src.a, 0.0, 1.0);

  float alpha = uHardAlpha > 0.5 ? step(0.5, src.a) : src.a;
  if (alpha < 0.004) { gl_FragColor = vec4(0.0); return; }
  float d1 = 1e9;
  float d2 = 1e9;
  vec3 c1 = c;
  vec3 c2 = c;
  for (int i = 0; i < ${RETRO_PALETTE_SIZE}; i++) {
    vec3 p = uPalette[i];
    vec3 dv = c - p;
    float d = dot(dv * dv, vec3(0.30, 0.59, 0.11));
    if (d < d1) { d2 = d1; c2 = c1; d1 = d; c1 = p; }
    else if (d < d2) { d2 = d; c2 = p; }
  }
  float s1 = sqrt(d1);
  float s2 = sqrt(d2);

  float p2 = s1 < 0.006 ? 0.0 : s1 / max(s1 + s2, 0.000001);

  vec3 outc = (p2 * uSpread > bayer4(cell) + 0.03125) ? c2 : c1;
  if (uScanlines > 0.0 && mod(floor(px.y), 2.0) < 1.0) outc *= 1.0 - 0.3 * uScanlines;
  gl_FragColor = vec4(outc * alpha, alpha);
}
`;
