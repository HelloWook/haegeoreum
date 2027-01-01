import { offset } from '../lib/geo.ts';
import type { TerrainFile } from '../lib/terrain.ts';

export const GRID = 256;
export const SHADOW = 512;
const ROUTE = 1024;
/** 높이를 조금 키워 능선이 읽히게 한다. 그림자 계산에는 쓰지 않는다. */
const LIFT = 1.35;

export interface SceneState {
  azimuth: number;
  altitude: number;
  /** 0 = 낮, 1 = 밤 */
  night: number;
}

export type Vec3 = [number, number, number];

export const HEIGHT = `
uniform highp sampler2D uH; uniform float uSize;
float hAt(vec2 uv){ vec2 p = clamp(uv,0.,1.)*${GRID - 1}.; ivec2 i = ivec2(floor(p)); vec2 f = p-vec2(i); ivec2 m = ivec2(${GRID - 1});
  float a=texelFetch(uH,min(i,m),0).r, b=texelFetch(uH,min(i+ivec2(1,0),m),0).r, c=texelFetch(uH,min(i+ivec2(0,1),m),0).r, d=texelFetch(uH,min(i+ivec2(1,1),m),0).r;
  return mix(mix(a,b,f.x),mix(c,d,f.x),f.y); }`;

/** 『사회과부도』의 등고 채색 */
export const TINT = `
vec3 tint(float t){
  vec3 a=vec3(.525,.678,.455), b=vec3(.784,.820,.553), c=vec3(.941,.859,.608), d=vec3(.878,.690,.420), e=vec3(.757,.510,.318), f=vec3(.965,.953,.925);
  float s=t*6.; float w=.12;
  vec3 r=mix(a,b,smoothstep(1.-w,1.+w,s)); r=mix(r,c,smoothstep(2.-w,2.+w,s)); r=mix(r,d,smoothstep(3.-w,3.+w,s)); r=mix(r,e,smoothstep(4.-w,4.+w,s)); return mix(r,f,smoothstep(5.3-w,5.3+w,s)); }`;

export const QUAD_VS = `#version 300 es
out vec2 v; void main(){ vec2 p = vec2((gl_VertexID<<1)&2, gl_VertexID&2); v = p; gl_Position = vec4(p*2.-1.,0.,1.); }`;

export const SHADOW_FS = `#version 300 es
precision highp float; in vec2 v; out vec4 o; ${HEIGHT}
uniform vec3 uSun; uniform float uTop;
void main(){
  float h = hAt(v)+4.; float lit = 1.;
  if (uSun.z <= 0.) { o = vec4(0.); return; }
  vec2 dir = vec2(uSun.x,-uSun.y); float len = length(dir); dir /= max(len,1e-4); float slope = uSun.z/max(len,1e-4);
  float d = 24.;
  for (int i=0;i<150;i++){
    vec2 uv = v + dir*d/uSize; float ray = h + d*slope;
    if (uv.x<0.||uv.y<0.||uv.x>1.||uv.y>1.||ray>uTop) break;
    float gap = ray - hAt(uv);
    lit = min(lit, clamp(.5 + gap/(d*.022+6.), 0., 1.));
    if (lit<=0.) break;
    d += max(18., d*.028);
  }
  o = vec4(lit,0.,0.,1.);
}`;

const LAND_VS = `#version 300 es
precision highp float; ${HEIGHT}
uniform mat4 uM; uniform float uBase; uniform float uMode;
out vec2 vUv; out float vH; out float vWall; out vec3 vN;
void main(){
  vec2 uv; float drop = 0.;
  if (uMode < .5) { uv = vec2(gl_VertexID % ${GRID}, gl_VertexID / ${GRID}) / ${GRID - 1}.; vN = vec3(0.); }
  else {
    int side = gl_VertexID / ${GRID * 2}; int k = gl_VertexID % ${GRID * 2}; float t = float(k/2)/${GRID - 1}.; drop = float(k%2);
    uv = side==0 ? vec2(t,1.) : side==1 ? vec2(1.,1.-t) : side==2 ? vec2(1.-t,0.) : vec2(0.,t);
    vN = side==0 ? vec3(0.,-1.,0.) : side==1 ? vec3(1.,0.,0.) : side==2 ? vec3(0.,1.,0.) : vec3(-1.,0.,0.);
  }
  float h = hAt(uv); vUv = uv; vH = mix(h, uBase, drop); vWall = uMode;
  gl_Position = uM * vec4((uv.x-.5)*uSize, (.5-uv.y)*uSize, (vH-uBase)*${LIFT}, 1.);
}`;

const LAND_FS = `#version 300 es
precision highp float; in vec2 vUv; in float vH; in float vWall; in vec3 vN; out vec4 o; ${HEIGHT} ${TINT}
uniform sampler2D uShade, uRoute; uniform vec3 uSun; uniform float uNight, uMin, uMax, uPx;
void main(){
  float t = clamp((vH-uMin)/(uMax-uMin),0.,1.);
  vec3 ink = vec3(.110,.205,.300);
  if (vWall > .5) {
    float band = step(.5, fract(vH/100.));
    vec3 c = mix(vec3(.663,.455,.298), vec3(.612,.412,.267), band);
    float l = clamp(dot(vN, normalize(vec3(uSun.xy,.35))),0.,1.)*step(0.,uSun.z);
    c *= mix(.72,1.,l); c = mix(c, c*vec3(.30,.34,.50), uNight); o = vec4(c,1.); return;
  }
  float e = 1./${GRID - 1}.; float s = uSize*e*2.;
  vec3 n = normalize(vec3(hAt(vUv-vec2(e,0.))-hAt(vUv+vec2(e,0.)), hAt(vUv+vec2(0.,e))-hAt(vUv-vec2(0.,e)), s));
  float lit = texture(uShade, vUv).r * smoothstep(-.02,.10,dot(n,uSun));
  vec3 base = tint(t);
  float line = abs(fract(vH/100.-.5)-.5)/max(fwidth(vH/100.),1e-5);
  base *= 1.-.16*(1.-smoothstep(.5,1.4,line));
  float relief = .80+.28*clamp(dot(n,normalize(vec3(uSun.xy+vec2(1e-4),.75))),0.,1.);
  vec3 sunny = base*vec3(1.09,1.04,.93)*relief;
  float sky = .74+.26*n.z;
  float lum = dot(base, vec3(.3,.59,.11));
  vec3 shade = mix(mix(vec3(lum), base, .30), ink*1.75, .58)*sky*.92;
  vec3 c = mix(shade, sunny, lit);
  float moon = .55+.55*clamp(dot(n,normalize(vec3(-.55,.45,.6))),0.,1.);
  c = mix(c, mix(base*.42, vec3(.27,.36,.52), .55)*moon, uNight);
  vec2 r = texture(uRoute, vUv).rg;
  float casing = smoothstep(.25,.6,r.g), core = smoothstep(.35,.65,r.r);
  c = mix(c, mix(vec3(1.),vec3(.62,.67,.80),uNight), casing*.95);
  c = mix(c, mix(vec3(.85,.18,.13),vec3(1.,.42,.30),uNight), core);
  o = vec4(c,1.);
}`;

export function program(gl: WebGL2RenderingContext, vs: string, fs: string) {
  const p = gl.createProgram()!;
  for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    gl.attachShader(p, s);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
    const log = gl.getAttachedShaders(p)!.map((s) => gl.getShaderInfoLog(s)).join('\n');
    throw new Error(log || gl.getProgramInfoLog(p) || 'WebGL');
  }
  const cache = new Map<string, WebGLUniformLocation | null>();
  return { p, u: (n: string) => cache.get(n) ?? (cache.set(n, gl.getUniformLocation(p, n)), cache.get(n)!) };
}

export function texture(gl: WebGL2RenderingContext, w: number, h: number, ifmt: number, fmt: number, type: number, data: ArrayBufferView | null, filter: number): WebGLTexture {
  const t = gl.createTexture()!;
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.texImage2D(gl.TEXTURE_2D, 0, ifmt, w, h, 0, fmt, type, data);
  for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, filter);
  for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
  return t;
}

/** 위도·경도를 지형 격자 한가운데에서 잰 자리(동쪽 m, 북쪽 m)로 */
export function toLocal(terrain: TerrainFile, point: number): [number, number] {
  const [lat, lon] = terrain.points[point]!;
  const c = terrain.center;
  const [north, east] = [offset(c, 0, 1000), offset(c, 90, 1000)];
  return [((lon - c.lon) / (east.lon - c.lon)) * 1000, ((lat - c.lat) / (north.lat - c.lat)) * 1000];
}

export async function loadHeights(url: string): Promise<Float32Array> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`지형 ${res.status}`);
  const bitmap = await createImageBitmap(await res.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  const canvas = new OffscreenCanvas(GRID, GRID);
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(bitmap, 0, 0);
  const { data } = ctx.getImageData(0, 0, GRID, GRID);
  const out = new Float32Array(GRID * GRID);
  for (let i = 0; i < out.length; i++) out[i] = (data[i * 4]! * 256 + data[i * 4 + 1]!) / 16;
  return out;
}

export class Scene {
  private canvas: HTMLCanvasElement;
  private terrain: TerrainFile;
  private heights: Float32Array;
  private gl: WebGL2RenderingContext;
  private land; private shadow;
  private tex: { h: WebGLTexture; shade: WebGLTexture; route: WebGLTexture };
  private fbo: WebGLFramebuffer;
  private index: WebGLBuffer;
  private count: number;
  private matrix = new Float32Array(16);
  private base: number;
  private state: SceneState = { azimuth: 200, altitude: 30, night: 0 };
  private dirty = 3;
  private raf = 0;
  heading: number;
  onDraw: (() => void) | null = null;

  constructor(
    canvas: HTMLCanvasElement,
    terrain: TerrainFile,
    heights: Float32Array,
    topPoint: number,
  ) {
    this.canvas = canvas;
    this.terrain = terrain;
    this.heights = heights;
    const gl = canvas.getContext('webgl2', { antialias: true, alpha: true, powerPreference: 'low-power' });
    if (!gl) throw new Error('WebGL2 없음');
    this.gl = gl;
    this.shadow = program(gl, QUAD_VS, SHADOW_FS);
    this.land = program(gl, LAND_VS, LAND_FS);
    gl.bindVertexArray(gl.createVertexArray());
    this.base = terrain.min - terrain.size * 0.035;

    this.tex = {
      h: texture(gl, GRID, GRID, gl.R32F, gl.RED, gl.FLOAT, heights, gl.NEAREST),
      shade: texture(gl, SHADOW, SHADOW, gl.R8, gl.RED, gl.UNSIGNED_BYTE, null, gl.LINEAR),
      route: this.drawRoute(),
    };
    this.fbo = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.tex.shade, 0);

    const idx = new Uint32Array((GRID - 1) * (GRID - 1) * 6 + 4 * (GRID - 1) * 6);
    let o = 0;
    for (let j = 0; j < GRID - 1; j++)
      for (let i = 0; i < GRID - 1; i++) {
        const a = j * GRID + i;
        idx.set([a, a + GRID, a + 1, a + 1, a + GRID, a + GRID + 1], o);
        o += 6;
      }
    this.count = o;
    for (let s = 0; s < 4; s++)
      for (let i = 0; i < GRID - 1; i++) {
        const a = s * GRID * 2 + i * 2;
        idx.set([a, a + 1, a + 2, a + 2, a + 1, a + 3], o);
        o += 6;
      }
    this.index = gl.createBuffer()!;
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.index);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);

    this.heading = this.bestHeading(topPoint);
    new ResizeObserver(() => this.invalidate(1)).observe(canvas);
  }

  /** 들머리를 앞에, 꼭대기를 뒤에 둔다. */
  private bestHeading(top: number): number {
    const [a, b] = [this.toLocal(0), this.toLocal(top)];
    return (Math.atan2(b[0] - a[0], b[1] - a[1]) * 180) / Math.PI;
  }

  /** 위도·경도를 모형 안의 자리(m)로 */
  private toLocal(point: number): Vec3 {
    const [x, y] = toLocal(this.terrain, point);
    return [x, y, this.heightAt(x, y)];
  }

  private heightAt(x: number, y: number): number {
    const s = this.terrain.size;
    const i = Math.round((x / s + 0.5) * (GRID - 1));
    const j = Math.round((0.5 - y / s) * (GRID - 1));
    return this.heights[Math.max(0, Math.min(GRID - 1, j)) * GRID + Math.max(0, Math.min(GRID - 1, i))]!;
  }

  private drawRoute(): WebGLTexture {
    const gl = this.gl;
    const c = new OffscreenCanvas(ROUTE, ROUTE);
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, ROUTE, ROUTE);
    ctx.lineJoin = ctx.lineCap = 'round';
    ctx.globalCompositeOperation = 'lighter';
    const s = this.terrain.size;
    const path = new Path2D();
    this.terrain.points.forEach((_, i) => {
      const [x, y] = this.toLocal(i);
      path[i ? 'lineTo' : 'moveTo']((x / s + 0.5) * ROUTE, (0.5 - y / s) * ROUTE);
    });
    ctx.strokeStyle = '#0f0';
    ctx.lineWidth = 13;
    ctx.stroke(path);
    ctx.strokeStyle = '#f00';
    ctx.lineWidth = 6.5;
    ctx.stroke(path);
    const t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c as unknown as TexImageSource);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
    return t;
  }

  set(state: SceneState): void {
    this.state = state;
    this.invalidate(3);
  }

  rotate(degrees: number): void {
    this.heading = (this.heading + degrees + 360) % 360;
    this.invalidate(1);
  }

  /** 1 = 다시 그리기, 2 = 그림자부터 */
  private invalidate(bits: number): void {
    this.dirty |= bits;
    this.raf ||= requestAnimationFrame(() => {
      this.raf = 0;
      this.draw();
    });
  }

  /** 등산로의 한 지점이 화면 어디에 놓이는지(px) */
  project(point: number, next = point, t = 0): { x: number; y: number } {
    const a = this.toLocal(point);
    const b = this.toLocal(next);
    const v = [0, 1, 2].map((k) => a[k]! + (b[k]! - a[k]!) * t) as Vec3;
    v[2] = (v[2] - this.base) * LIFT;
    const m = this.matrix;
    const f = (r: number) => m[r]! * v[0] + m[4 + r]! * v[1] + m[8 + r]! * v[2] + m[12 + r]!;
    const w = f(3);
    return { x: ((f(0) / w + 1) / 2) * this.canvas.clientWidth, y: ((1 - f(1) / w) / 2) * this.canvas.clientHeight };
  }

  private camera(aspect: number): void {
    const s = this.terrain.size;
    const a = (this.heading * Math.PI) / 180;
    const tilt = (36 * Math.PI) / 180;
    const fov = 0.42;
    const dist = (s * 0.72) / Math.tan(fov / 2);
    const mid = ((this.terrain.min + this.terrain.max) / 2 - this.base) * LIFT * 0.62;
    const eye: Vec3 = [-Math.sin(a) * Math.cos(tilt) * dist, -Math.cos(a) * Math.cos(tilt) * dist, Math.sin(tilt) * dist + mid];
    const fwd = norm([-eye[0], -eye[1], mid - eye[2]]);
    const right = norm(cross(fwd, [0, 0, 1]));
    const up = cross(right, fwd);
    const f = 1 / Math.tan(fov / 2);
    const [n, r] = [dist * 0.2, dist * 2.4];
    const [A, B] = [(r + n) / (n - r), (2 * r * n) / (n - r)];
    const view = [right, up, fwd.map((v) => -v) as Vec3].map((v) => [...v, -(v[0] * eye[0] + v[1] * eye[1] + v[2] * eye[2])]);
    for (let c = 0; c < 4; c++) {
      this.matrix[c * 4] = (f / aspect) * view[0]![c]!;
      this.matrix[c * 4 + 1] = f * view[1]![c]!;
      this.matrix[c * 4 + 2] = A * view[2]![c]! + (c === 3 ? B : 0);
      this.matrix[c * 4 + 3] = -view[2]![c]!;
    }
    this.frame();
  }

  /** 모형이 화면을 벗어나지 않으면서 가장 크게 보이도록 맞춘다. 꼭대기 표지 자리로 위를 조금 비운다. */
  private frame(): void {
    const m = this.matrix;
    const r = this.terrain.size / 2;
    let [x0, x1, y0, y1] = [9, -9, 9, -9];
    const add = (x: number, y: number, z: number) => {
      const w = m[3]! * x + m[7]! * y + m[11]! * z + m[15]!;
      const px = (m[0]! * x + m[4]! * y + m[8]! * z + m[12]!) / w;
      const py = (m[1]! * x + m[5]! * y + m[9]! * z + m[13]!) / w;
      [x0, x1, y0, y1] = [Math.min(x0, px), Math.max(x1, px), Math.min(y0, py), Math.max(y1, py)];
    };
    for (let k = 0; k <= 16; k++) {
      const t = (k / 16) * 2 * r - r;
      for (const [x, y] of [[t, r], [t, -r], [r, t], [-r, t]] as const) {
        add(x, y, (this.heightAt(x, y) - this.base) * LIFT);
        add(x, y, 0);
      }
      for (let q = 1; q < 16; q++) {
        const y = (q / 16) * 2 * r - r;
        add(t, y, (this.heightAt(t, y) - this.base) * LIFT);
      }
    }
    const pad = Math.min(0.24, 80 / this.canvas.clientHeight);
    const scale = Math.min(1.94 / (x1 - x0), (1.97 - pad) / (y1 - y0));
    const dx = -((x0 + x1) / 2) * scale;
    const dy = -((y0 + y1) / 2) * scale - pad / 2;
    for (let c = 0; c < 4; c++) {
      const w = m[c * 4 + 3]!;
      m[c * 4] = m[c * 4]! * scale + dx * w;
      m[c * 4 + 1] = m[c * 4 + 1]! * scale + dy * w;
    }
  }

  /** 지금 모습을 그림으로 */
  image(): string {
    this.dirty = 3;
    this.draw();
    return this.canvas.toDataURL('image/webp', 0.9);
  }

  private draw(): void {
    const { gl, canvas, terrain } = this;
    const dpr = Math.min(2, devicePixelRatio || 1);
    const w = Math.round(canvas.clientWidth * dpr);
    const h = Math.round(canvas.clientHeight * dpr);
    if (!w || !h) return;
    if (canvas.width !== w || canvas.height !== h) [canvas.width, canvas.height] = [w, h];
    const az = (this.state.azimuth * Math.PI) / 180;
    const alt = (this.state.altitude * Math.PI) / 180;
    const sun: Vec3 = [Math.sin(az) * Math.cos(alt), Math.cos(az) * Math.cos(alt), Math.sin(alt)];

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.tex.h);
    if (this.dirty & 2) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
      gl.viewport(0, 0, SHADOW, SHADOW);
      gl.disable(gl.DEPTH_TEST);
      gl.useProgram(this.shadow.p);
      gl.uniform1i(this.shadow.u('uH'), 0);
      gl.uniform1f(this.shadow.u('uSize'), terrain.size);
      gl.uniform1f(this.shadow.u('uTop'), terrain.max + 10);
      gl.uniform3fv(this.shadow.u('uSun'), sun);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    this.dirty = 0;
    this.camera(w / h);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, w, h);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    const { p, u } = this.land;
    gl.useProgram(p);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.tex.shade);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, this.tex.route);
    gl.uniform1i(u('uH'), 0);
    gl.uniform1i(u('uShade'), 1);
    gl.uniform1i(u('uRoute'), 2);
    gl.uniform1f(u('uSize'), terrain.size);
    gl.uniform1f(u('uBase'), this.base);
    gl.uniform1f(u('uMin'), terrain.min);
    gl.uniform1f(u('uMax'), terrain.max);
    gl.uniform1f(u('uNight'), this.state.night);
    gl.uniform3fv(u('uSun'), sun);
    gl.uniformMatrix4fv(u('uM'), false, this.matrix);
    gl.uniform1f(u('uMode'), 0);
    gl.drawElements(gl.TRIANGLES, this.count, gl.UNSIGNED_INT, 0);
    gl.uniform1f(u('uMode'), 1);
    gl.drawElements(gl.TRIANGLES, 4 * (GRID - 1) * 6, gl.UNSIGNED_INT, this.count * 4);
    this.onDraw?.();
  }
}

export const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const norm = (v: Vec3): Vec3 => {
  const l = Math.hypot(...v);
  return [v[0] / l, v[1] / l, v[2] / l];
};
