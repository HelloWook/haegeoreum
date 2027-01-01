import type { Spot } from '../lib/dusk.ts';
import type { Walk } from '../lib/plan.ts';
import { AZ_COUNT, AZ_FROM, AZ_STEP, ALT_UNIT, decodeHorizon, type TerrainFile } from '../lib/terrain.ts';
import { cross, GRID, HEIGHT, norm, program, QUAD_VS, SHADOW, SHADOW_FS, texture, TINT, toLocal, type Vec3 } from './scene.ts';

/** 산길에 선 사람의 눈높이에서 본 산. 땅은 30m 고도 격자, 그 너머 먼 산은 지점마다 재어 둔 능선 높이로 그린다. */
export interface Stand {
  spot: Spot;
  walk: Walk;
  passed: number;
  sun: { azimuth: number; altitude: number };
  snow: boolean;
  lamp: boolean;
}
type Rgb = [number, number, number];

const EYE = 2.4;
const WAY = 48;
const FOV = 54;
const RAD = Math.PI / 180;

/** 태양 높이마다의 하늘색: 꼭대기, 해 반대쪽 지평선, 해 쪽 지평선 */
const SKY: [number, Rgb, Rgb, Rgb][] = [
  [-13, [20, 29, 51], [25, 36, 62], [30, 40, 68]],
  [-8, [26, 36, 64], [44, 54, 90], [84, 72, 98]],
  [-4, [43, 56, 97], [92, 92, 128], [178, 108, 96]],
  [0, [64, 82, 128], [160, 138, 150], [240, 148, 84]],
  [4, [150, 180, 200], [228, 208, 180], [255, 208, 120]],
  [12, [207, 226, 228], [232, 236, 224], [250, 234, 186]],
];
export function skyAt(altitude: number): [Rgb, Rgb, Rgb] {
  const a = Math.max(SKY[0]![0], Math.min(SKY.at(-1)![0], altitude));
  const i = Math.max(1, SKY.findIndex(([x]) => a <= x));
  const [p, q] = [SKY[i - 1]!, SKY[i]!];
  const t = (a - p[0]) / (q[0] - p[0]);
  return [1, 2, 3].map((k) => (p[k] as Rgb).map((v, c) => Math.round(v + ((q[k] as Rgb)[c]! - v) * t))) as [Rgb, Rgb, Rgb];
}

/** 하늘은 번지지 않게 여섯 단으로 끊어 칠한다. */
const SKYFN = `
uniform vec3 uTop, uAway, uGlow; uniform vec2 uSunAt;
float turn(float a, float b){ return abs(mod(a-b+540.,360.)-180.); }
vec3 skyOf(float az, float alt){
  float g = exp(-pow(turn(az,uSunAt.x)/52., 2.));
  float s = clamp(alt/15.,0.,1.); s = min(1., floor(s*6.)/5.);
  return mix(mix(uAway,uGlow,g), uTop, s);
}`;

const SKY_FS = `#version 300 es
precision highp float; in vec2 v; out vec4 o; ${SKYFN}
uniform vec3 uRight, uUp, uFwd; uniform vec2 uHalf; uniform sampler2D uRidge; uniform float uDark;
float hash(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
void main(){
  vec2 q = (v*2.-1.)*uHalf;
  vec3 d = normalize(uFwd + uRight*q.x + uUp*q.y);
  float az = degrees(atan(d.x,d.y)); if (az<0.) az+=360.;
  float alt = degrees(asin(d.z));
  vec3 c = skyOf(az,alt);
  float sunR = length(vec2(turn(az,uSunAt.x)*cos(radians(alt)), alt-uSunAt.y));
  c = mix(c, vec3(1.,.773,.18), 1.-smoothstep(1.5,1.58,sunR));
  vec2 cell = vec2(az*cos(radians(alt)), alt)*1.1; vec2 id = floor(cell);
  float star = step(.93,hash(id)); vec2 at = vec2(hash(id+7.),hash(id+13.))*.8+.1;
  c = mix(c, vec3(.96,.97,.95), star*uDark*(1.-smoothstep(.04,.09,length(fract(cell)-at)))*step(0.,alt));
  float k = (az-${AZ_FROM}.)/${AZ_STEP}.;
  if (k>=0. && k<=${AZ_COUNT - 1}.) {
    float ridge = texture(uRidge, vec2((k+.5)/${AZ_COUNT}.,.5)).r*255.*${ALT_UNIT};
    float edge = smoothstep(0.,6.,min(k,${AZ_COUNT - 1}.-k));
    if (alt < ridge*edge) c = mix(skyOf(az,0.), uTop*.72, .42);
  }
  // 눈 아래 먼 땅은 격자 밖이라 아래로 갈수록 짙어지는 단으로만 칠한다.
  if (alt < 0.) c = mix(skyOf(az,0.), uTop*.72, .10+.11*min(4.,floor(-alt/1.6)));
  o = vec4(c,1.);
}`;

const LAND_VS = `#version 300 es
precision highp float; ${HEIGHT}
uniform mat4 uM; out vec2 vUv; out vec3 vP;
void main(){
  vUv = vec2(gl_VertexID % ${GRID}, gl_VertexID / ${GRID}) / ${GRID - 1}.;
  vP = vec3((vUv.x-.5)*uSize, (.5-vUv.y)*uSize, hAt(vUv));
  gl_Position = uM * vec4(vP,1.);
}`;

const LAND_FS = `#version 300 es
precision highp float; in vec2 vUv; in vec3 vP; out vec4 o; ${HEIGHT} ${SKYFN} ${TINT}
uniform sampler2D uShade; uniform vec3 uSun, uEye, uBeam; uniform float uNight, uMin, uMax, uSnow, uLamp, uPx;
uniform vec2 uWay[${WAY}];
float hash(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
float contour(float step){ float z=vP.z/step, w=max(fwidth(z),1e-5); return (1.-smoothstep(.5,1.5,abs(fract(z-.5)-.5)/w))*(1.-smoothstep(.08,.22,w)); }
void main(){
  vec3 to = vP-uEye; float d = length(to); vec3 dir = to/d;
  float e = 1./${GRID - 1}.; float s = uSize*e*2.;
  vec3 n = normalize(vec3(hAt(vUv-vec2(e,0.))-hAt(vUv+vec2(e,0.)), hAt(vUv+vec2(0.,e))-hAt(vUv-vec2(0.,e)), s));
  float t = clamp((vP.z-uMin)/(uMax-uMin),0.,1.);
  vec3 base = mix(tint(t), vec3(.93,.955,.975), uSnow*(.78+.17*smoothstep(.72,.92,n.z)));
  float near = 1.-smoothstep(30.,110.,d);
  base *= 1.-near*.22*(1.-noise(vP.xy*.9)*.6-noise(vP.xy*3.7)*.4);
  // 등고선. 가까운 땅은 2m, 먼 산은 10m와 50m마다 그어 지도 위에 서 있는 것처럼 기울기를 읽게 한다.
  float rule = max(contour(2.)*.16, max(contour(10.)*.26, contour(50.)*.36));
  base *= 1.-rule;
  float lit = texture(uShade, vUv).r * smoothstep(-.02,.10,dot(n,uSun));
  vec3 sunny = base*vec3(1.05,1.03,.98)*(.72+.34*clamp(dot(n,uSun),0.,1.));
  vec3 shade = mix(base*.62, vec3(.28,.38,.52), .5)*(.7+.3*n.z);
  vec3 dusk = mix(base*vec3(.50,.55,.66), uTop, .38)*(.42+.60*clamp(dot(n,normalize(vec3(uSun.xy+1e-4,.5))),0.,1.));
  vec3 dark = mix(base*.10, uTop, .62)*(.50+.34*n.z);
  vec3 c = mix(mix(shade,sunny,lit), mix(dusk,dark,smoothstep(.45,1.,uNight)), smoothstep(0.,.45,uNight));

  float way = 1e9;
  for (int i=0;i<${WAY - 1};i++){ vec2 a=uWay[i], b=uWay[i+1]-a, p=vP.xy-a; float h=clamp(dot(p,b)/max(dot(b,b),1e-3),0.,1.); way=min(way,length(p-b*h)); }
  float w = max(.15, d*uPx*1.6), soft = max(.03, d*uPx*.8);
  float core = 1.-smoothstep(w-soft,w+soft,way), casing = 1.-smoothstep(w*1.6-soft,w*1.6+soft,way);
  vec3 red = vec3(.788,.192,.125);
  float seen = mix(1.,.0,smoothstep(.35,.95,uNight));
  c = mix(c, mix(vec3(.96,.97,.95),uTop,uNight*.55), casing*.75*seen);
  c = mix(c, mix(red,red*.72,uNight), core*seen);

  float beam = smoothstep(.80,.975,dot(dir,uBeam)) * (1.-smoothstep(9.,62.,d)) * uLamp;
  vec3 torch = base*vec3(1.,.94,.80);
  torch = mix(torch, vec3(.97,.97,.93), casing*.5); torch = mix(torch, red*1.12, core);
  c = mix(c, torch, beam);

  float az = degrees(atan(dir.x,dir.y)); if (az<0.) az+=360.;
  float f = 1.-exp(-d/mix(9000.,5200.,uNight)); f = floor(f*9.+.5)/9.;
  c = mix(c, mix(skyOf(az,0.),uTop,.25), f*.86*(1.-beam));
  o = vec4(c,1.);
}`;

export class StandView {
  private canvas: HTMLCanvasElement;
  private terrain: TerrainFile;
  private heights: Float32Array;
  private gl: WebGL2RenderingContext;
  private land; private sky; private shadow;
  private tex: { h: WebGLTexture; shade: WebGLTexture; ridge: WebGLTexture };
  private fbo: WebGLFramebuffer;
  private horizon: Uint8Array;
  private count: number;
  private matrix = new Float32Array(16);
  private state: Stand | null = null;
  private turned = 0;
  private heading: number | null = null;
  private raf = 0;
  onDraw: (() => void) | null = null;

  constructor(canvas: HTMLCanvasElement, terrain: TerrainFile, heights: Float32Array) {
    this.canvas = canvas;
    this.terrain = terrain;
    this.heights = heights;
    this.horizon = decodeHorizon(terrain.horizon);
    const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'low-power' });
    if (!gl) throw new Error('WebGL2 없음');
    this.gl = gl;
    this.shadow = program(gl, QUAD_VS, SHADOW_FS);
    this.sky = program(gl, QUAD_VS, SKY_FS);
    this.land = program(gl, LAND_VS, LAND_FS);
    gl.bindVertexArray(gl.createVertexArray());
    this.tex = {
      h: texture(gl, GRID, GRID, gl.R32F, gl.RED, gl.FLOAT, heights, gl.NEAREST),
      shade: texture(gl, SHADOW, SHADOW, gl.R8, gl.RED, gl.UNSIGNED_BYTE, null, gl.LINEAR),
      ridge: texture(gl, AZ_COUNT, 1, gl.R8, gl.RED, gl.UNSIGNED_BYTE, new Uint8Array(AZ_COUNT), gl.LINEAR),
    };
    this.fbo = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.tex.shade, 0);
    const idx = new Uint32Array((GRID - 1) * (GRID - 1) * 6);
    for (let j = 0, o = 0; j < GRID - 1; j++)
      for (let i = 0; i < GRID - 1; i++, o += 6) {
        const a = j * GRID + i;
        idx.set([a, a + GRID, a + 1, a + 1, a + GRID, a + GRID + 1], o);
      }
    this.count = idx.length;
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
    new ResizeObserver(() => this.invalidate()).observe(canvas);
  }

  /** 삼각형 땅 위의 높이. 화면에 그린 땅과 같은 면이라야 눈이 땅속에 들어가지 않는다. */
  private ground(x: number, y: number): number {
    const s = this.terrain.size;
    const clamp = (v: number) => Math.max(0, Math.min(GRID - 1.001, v));
    const [u, v] = [clamp((x / s + 0.5) * (GRID - 1)), clamp((0.5 - y / s) * (GRID - 1))];
    const [i, j] = [Math.floor(u), Math.floor(v)];
    const [fx, fy] = [u - i, v - j];
    const h = (a: number, b: number) => this.heights[b * GRID + a]!;
    return fx + fy <= 1
      ? h(i, j) + (h(i + 1, j) - h(i, j)) * fx + (h(i, j + 1) - h(i, j)) * fy
      : h(i + 1, j + 1) + (h(i, j + 1) - h(i + 1, j + 1)) * (1 - fx) + (h(i + 1, j) - h(i + 1, j + 1)) * (1 - fy);
  }
  private local(point: number): Vec3 {
    const [x, y] = toLocal(this.terrain, point);
    return [x, y, this.ground(x, y)];
  }

  /** 하늘 꼭대기 색을 돌려준다. 그림 위쪽 글자의 바탕이 된다. */
  set(state: Stand): Rgb {
    this.state = state;
    this.invalidate();
    return skyAt(state.sun.altitude)[0];
  }
  look(degrees: number): void {
    this.turned += degrees;
    this.invalidate();
  }
  private invalidate(): void {
    this.raf ||= requestAnimationFrame(() => {
      this.raf = 0;
      this.draw();
    });
  }
  picture(): Promise<Blob | null> {
    this.draw();
    return new Promise((done) => this.canvas.toBlob(done, 'image/png'));
  }

  /** 등산로의 한 지점이 화면 어디에 놓이는지(px). 등 뒤나 화면 밖이면 null */
  project(point: number): { x: number; y: number } | null {
    const v = this.local(point);
    const m = this.matrix;
    const f = (r: number) => m[r]! * v[0] + m[4 + r]! * v[1] + m[8 + r]! * v[2] + m[12 + r]!;
    const w = f(3);
    if (w < 60) return null;
    const [x, y] = [f(0) / w, f(1) / w];
    if (Math.abs(x) > 0.86 || y < -0.9 || y > 0.72) return null;
    return { x: ((x + 1) / 2) * this.canvas.clientWidth, y: ((1 - y) / 2) * this.canvas.clientHeight };
  }

  private draw(): void {
    const { gl, canvas, terrain, state } = this;
    const dpr = Math.min(2, devicePixelRatio || 1);
    const [w, h] = [Math.round(canvas.clientWidth * dpr), Math.round(canvas.clientHeight * dpr)];
    if (!w || !h || !state) return;
    if (canvas.width !== w || canvas.height !== h) [canvas.width, canvas.height] = [w, h];
    const { spot, walk, sun } = state;

    // 눈은 산길 위, 시선은 내려갈 길 쪽
    const order = walk.steps.map((x) => x.point).filter((p, i, all) => p !== all[i - 1]);
    const at = Math.max(0, walk.steps.slice(1).findIndex((x) => x.minute >= state.passed));
    const here = Math.min(order.length - 1, at - (walk.steps.length > order.length && state.passed > walk.topAt ? 1 : 0));
    const [a, b] = [this.local(spot.point), this.local(spot.next)];
    const [x, y] = [a[0] + (b[0] - a[0]) * spot.t, a[1] + (b[1] - a[1]) * spot.t];
    const eye: Vec3 = [x, y, this.ground(x, y) + EYE];
    const last = order.length - 1;
    const ahead = here >= last - 1 ? this.local(terrain.stops.find((q) => q.at > 0)?.at ?? 0) : this.local(order[Math.min(last, here + 2)]!);
    const want = Math.atan2(ahead[0] - x, ahead[1] - y);
    const gap = this.heading === null ? 0 : Math.atan2(Math.sin(want - this.heading), Math.cos(want - this.heading));
    this.heading = this.heading === null || Math.abs(gap) > 1.2 ? want : this.heading + gap * 0.06;
    const yaw = this.heading + this.turned * RAD;
    const slope = Math.atan2(ahead[2] - eye[2], Math.hypot(ahead[0] - x, ahead[1] - y)) / RAD;
    const pitch = Math.max(-13, Math.min(5, slope * 0.45 - 3)) * RAD;
    const fwd: Vec3 = [Math.sin(yaw) * Math.cos(pitch), Math.cos(yaw) * Math.cos(pitch), Math.sin(pitch)];
    const right = norm(cross(fwd, [0, 0, 1]));
    const up = cross(right, fwd);
    const aspect = w / h;
    const tan = Math.tan((FOV * RAD) / 2);
    const [near, far] = [0.6, terrain.size * 1.5];
    const view = [right, up, fwd.map((v) => -v) as Vec3].map((v) => [...v, -(v[0] * eye[0] + v[1] * eye[1] + v[2] * eye[2])]);
    for (let c = 0; c < 4; c++) {
      this.matrix[c * 4] = view[0]![c]! / tan / aspect;
      this.matrix[c * 4 + 1] = view[1]![c]! / tan;
      this.matrix[c * 4 + 2] = ((far + near) / (near - far)) * view[2]![c]! + (c === 3 ? (2 * far * near) / (near - far) : 0);
      this.matrix[c * 4 + 3] = -view[2]![c]!;
    }

    const [az, alt] = [sun.azimuth * RAD, sun.altitude * RAD];
    const dir: Vec3 = [Math.sin(az) * Math.cos(alt), Math.cos(az) * Math.cos(alt), Math.sin(alt)];
    const night = Math.max(0, Math.min(1, (4 - sun.altitude) / 13));
    const [top, away, glow] = skyAt(sun.altitude).map((c) => c.map((v) => v / 255) as Rgb) as [Rgb, Rgb, Rgb];
    const paint = (p: { u: (n: string) => WebGLUniformLocation | null }) => {
      gl.uniform3fv(p.u('uTop'), top);
      gl.uniform3fv(p.u('uAway'), away);
      gl.uniform3fv(p.u('uGlow'), glow);
      gl.uniform2f(p.u('uSunAt'), sun.azimuth, sun.altitude);
    };

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.tex.h);
    gl.disable(gl.DEPTH_TEST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    gl.viewport(0, 0, SHADOW, SHADOW);
    gl.useProgram(this.shadow.p);
    gl.uniform1i(this.shadow.u('uH'), 0);
    gl.uniform1f(this.shadow.u('uSize'), terrain.size);
    gl.uniform1f(this.shadow.u('uTop'), terrain.max + 10);
    gl.uniform3fv(this.shadow.u('uSun'), dir);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, w, h);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.tex.ridge);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, AZ_COUNT, 1, gl.RED, gl.UNSIGNED_BYTE, this.horizon.subarray(spot.point * AZ_COUNT, (spot.point + 1) * AZ_COUNT));
    gl.useProgram(this.sky.p);
    paint(this.sky);
    gl.uniform1i(this.sky.u('uRidge'), 1);
    gl.uniform3fv(this.sky.u('uRight'), right);
    gl.uniform3fv(this.sky.u('uUp'), up);
    gl.uniform3fv(this.sky.u('uFwd'), fwd);
    gl.uniform2f(this.sky.u('uHalf'), tan * aspect, tan);
    gl.uniform1f(this.sky.u('uDark'), Math.max(0, Math.min(1, (-4 - sun.altitude) / 7)));
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.enable(gl.DEPTH_TEST);
    gl.useProgram(this.land.p);
    paint(this.land);
    gl.bindTexture(gl.TEXTURE_2D, this.tex.shade);
    const way = new Float32Array(WAY * 2);
    for (let i = 0; i < WAY; i++) way.set(toLocal(terrain, order[Math.max(0, Math.min(last, here - 6 + i))]!).slice(0, 2), i * 2);
    const { u } = this.land;
    gl.uniform2fv(u('uWay[0]'), way);
    gl.uniform1i(u('uH'), 0);
    gl.uniform1i(u('uShade'), 1);
    gl.uniform1f(u('uSize'), terrain.size);
    gl.uniform1f(u('uMin'), terrain.min);
    gl.uniform1f(u('uMax'), terrain.max);
    gl.uniform1f(u('uNight'), night);
    gl.uniform1f(u('uSnow'), Number(state.snow));
    gl.uniform1f(u('uLamp'), Number(state.lamp));
    gl.uniform1f(u('uPx'), (2 * tan) / h);
    gl.uniform3fv(u('uSun'), dir);
    gl.uniform3fv(u('uEye'), eye);
    gl.uniform3fv(u('uBeam'), norm([fwd[0], fwd[1], fwd[2] - 0.1]));
    gl.uniformMatrix4fv(u('uM'), false, this.matrix);
    gl.drawElements(gl.TRIANGLES, this.count, gl.UNSIGNED_INT, 0);
    this.onDraw?.();
  }
}
