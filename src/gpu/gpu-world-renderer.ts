import { WORKSHOP_TIER_MAX } from '../configs/workshop.config';
import { GPU_ATLAS_URL, type PackedWorldData } from './world-data';

interface StaticProgramInfo {
  program: WebGLProgram;
  vao: WebGLVertexArrayObject;
  indexBuffer: WebGLBuffer;
  cameraPosLocation: WebGLUniformLocation | null;
  cameraDimLocation: WebGLUniformLocation | null;
  pixelsPerWorldLocation: WebGLUniformLocation | null;
  displayScaleLocation: WebGLUniformLocation | null;
  dataTextureSizeLocation: WebGLUniformLocation | null;
}

interface RouteProgramInfo {
  program: WebGLProgram;
  vao: WebGLVertexArrayObject;
  timeLocation: WebGLUniformLocation | null;
  cameraPosLocation: WebGLUniformLocation | null;
  cameraDimLocation: WebGLUniformLocation | null;
  pixelsPerWorldLocation: WebGLUniformLocation | null;
  displayScaleLocation: WebGLUniformLocation | null;
  dataTextureSizeLocation: WebGLUniformLocation | null;
  routeIndexLocation: WebGLUniformLocation | null;
}

interface WorkerProgramInfo {
  program: WebGLProgram;
  vao: WebGLVertexArrayObject;
  indexBuffer: WebGLBuffer;
  timeLocation: WebGLUniformLocation | null;
  cameraPosLocation: WebGLUniformLocation | null;
  cameraDimLocation: WebGLUniformLocation | null;
  pixelsPerWorldLocation: WebGLUniformLocation | null;
  displayScaleLocation: WebGLUniformLocation | null;
  dataTextureSizeLocation: WebGLUniformLocation | null;
}

interface FloatTextureInfo {
  texture: WebGLTexture;
  width: number;
  height: number;
}

const STATIC_TEXELS_PER_INSTANCE = 2;
const ROUTE_TEXELS_PER_INSTANCE = 3;
const WORKER_TEXELS_PER_INSTANCE = 3;

export type GpuCullingStrategy = 'route-grid' | 'entity-grid' | 'none';

const STATIC_VERTEX_SHADER = `#version 300 es
precision highp float;
precision highp sampler2D;

layout(location = 0) in float a_dummy;
layout(location = 1) in uint a_instanceIndex;

uniform sampler2D u_dataTexture;
uniform ivec2 u_dataTextureSize;
uniform vec2 u_cameraPos;
uniform vec2 u_cameraDim;
uniform float u_pixelsPerWorld;
uniform float u_displayScale;

out vec4 v_uv;

vec4 fetchTexel(int index) {
  int width = u_dataTextureSize.x;
  int x = index % width;
  int y = index / width;
  return texelFetch(u_dataTexture, ivec2(x, y), 0);
}

void main() {
  int base = int(a_instanceIndex) * 2;
  vec4 t0 = fetchTexel(base + 0);
  vec4 t1 = fetchTexel(base + 1);

  vec2 position = t0.xy;
  float size = t0.z;
  v_uv = vec4(t0.w, t1.x, t1.y, t1.z);

  vec2 clip = ((position - u_cameraPos) / (u_cameraDim * 0.5)) * u_displayScale;
  gl_Position = vec4(clip.x, -clip.y, 0.0, 1.0);
  gl_PointSize = size * u_pixelsPerWorld * u_displayScale;
}
`;

const ROUTE_VERTEX_SHADER = `#version 300 es
precision highp float;
precision highp sampler2D;

layout(location = 0) in float a_dummy;

uniform sampler2D u_dataTexture;
uniform ivec2 u_dataTextureSize;
uniform int u_routeIndex;
uniform float u_time;
uniform vec2 u_cameraPos;
uniform vec2 u_cameraDim;
uniform float u_pixelsPerWorld;
uniform float u_displayScale;

out vec4 v_uv;

vec4 fetchTexel(int index) {
  int width = u_dataTextureSize.x;
  int x = index % width;
  int y = index / width;
  return texelFetch(u_dataTexture, ivec2(x, y), 0);
}

void main() {
  int base = u_routeIndex * 3;
  vec4 t0 = fetchTexel(base + 0);
  vec4 t1 = fetchTexel(base + 1);
  vec4 t2 = fetchTexel(base + 2);

  vec2 start = t0.xy;
  vec2 delta = vec2(t0.z, t0.w);
  float duration = t1.x;
  float initialOffset = t1.y;
  float size = t1.z;
  float workerCount = max(t1.w, 1.0);
  float workerIndex = float(gl_InstanceID);
  float offset = (2.0 * duration * workerIndex) / workerCount + initialOffset;
  float cycle = mod(u_time + offset, 2.0 * duration);
  float t = abs(cycle / duration - 1.0);
  vec2 position = start + delta * t;
  v_uv = t2;

  vec2 clip = ((position - u_cameraPos) / (u_cameraDim * 0.5)) * u_displayScale;
  gl_Position = vec4(clip.x, -clip.y, 0.0, 1.0);
  gl_PointSize = size * u_pixelsPerWorld * u_displayScale;
}
`;

const WORKER_VERTEX_SHADER = `#version 300 es
precision highp float;
precision highp sampler2D;

layout(location = 0) in float a_dummy;
layout(location = 1) in uint a_instanceIndex;

uniform sampler2D u_dataTexture;
uniform ivec2 u_dataTextureSize;
uniform float u_time;
uniform vec2 u_cameraPos;
uniform vec2 u_cameraDim;
uniform float u_pixelsPerWorld;
uniform float u_displayScale;

out vec4 v_uv;

vec4 fetchTexel(int index) {
  int width = u_dataTextureSize.x;
  int x = index % width;
  int y = index / width;
  return texelFetch(u_dataTexture, ivec2(x, y), 0);
}

void main() {
  int base = int(a_instanceIndex) * 3;
  vec4 t0 = fetchTexel(base + 0);
  vec4 t1 = fetchTexel(base + 1);
  vec4 t2 = fetchTexel(base + 2);

  vec2 start = t0.xy;
  vec2 delta = vec2(t0.z, t0.w);
  float duration = t1.x;
  float initialOffset = t1.y;
  float size = t1.z;
  float cycle = mod(u_time + initialOffset, 2.0 * duration);
  float t = abs(cycle / duration - 1.0);
  vec2 position = start + delta * t;
  v_uv = vec4(t1.w, t2.x, t2.y, t2.z);

  vec2 clip = ((position - u_cameraPos) / (u_cameraDim * 0.5)) * u_displayScale;
  gl_Position = vec4(clip.x, -clip.y, 0.0, 1.0);
  gl_PointSize = size * u_pixelsPerWorld * u_displayScale;
}
`;

const FRAGMENT_SHADER = `#version 300 es
precision mediump float;

uniform sampler2D u_atlas;

in vec4 v_uv;
out vec4 outColor;

void main() {
  vec2 atlasUv = vec2(
    mix(v_uv.x, v_uv.z, gl_PointCoord.x),
    mix(v_uv.y, v_uv.w, gl_PointCoord.y)
  );
  vec4 color = texture(u_atlas, atlasUv);
  if (color.a < 0.01) {
    discard;
  }
  outColor = color;
}
`;

function createShader(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader {
  const shader = gl.createShader(type);
  if (!shader) {
    throw new Error('Failed to create shader.');
  }

  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  return shader;
}

function createProgram(gl: WebGL2RenderingContext, vertexSource: string, fragmentSource: string): WebGLProgram {
  const vertexShader = createShader(gl, gl.VERTEX_SHADER, vertexSource);
  const fragmentShader = createShader(gl, gl.FRAGMENT_SHADER, fragmentSource);
  const program = gl.createProgram();

  if (!program) {
    throw new Error('Failed to create program.');
  }

  gl.attachShader(program, vertexShader);
  gl.attachShader(program, fragmentShader);
  gl.linkProgram(program);

  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const message = gl.getProgramInfoLog(program) ?? 'Unknown shader link error.';
    gl.deleteShader(vertexShader);
    gl.deleteShader(fragmentShader);
    gl.deleteProgram(program);
    throw new Error(message);
  }

  gl.deleteShader(vertexShader);
  gl.deleteShader(fragmentShader);
  return program;
}

function createDummyBuffer(gl: WebGL2RenderingContext): WebGLBuffer {
  const buffer = gl.createBuffer();
  if (!buffer) {
    throw new Error('Failed to create dummy vertex buffer.');
  }

  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0]), gl.STATIC_DRAW);
  return buffer;
}

function createFloatTexture(
  gl: WebGL2RenderingContext,
  packedData: Float32Array,
  strideFloats: number,
  texelsPerInstance: number
): FloatTextureInfo {
  const texture = gl.createTexture();
  if (!texture) {
    throw new Error('Failed to create data texture.');
  }

  const instanceCount = Math.max(1, packedData.length / strideFloats);
  const floatsPerInstance = texelsPerInstance * 4;
  const textureData = new Float32Array(instanceCount * floatsPerInstance);

  for (let instanceIndex = 0; instanceIndex < instanceCount; instanceIndex++) {
    const sourceOffset = instanceIndex * strideFloats;
    const targetOffset = instanceIndex * floatsPerInstance;
    textureData.set(packedData.subarray(sourceOffset, sourceOffset + strideFloats), targetOffset);
  }

  const texelCount = Math.max(1, textureData.length / 4);
  const width = Math.min(2048, texelCount);
  const height = Math.max(1, Math.ceil(texelCount / width));
  const paddedTextureData = new Float32Array(width * height * 4);
  paddedTextureData.set(textureData);

  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, width, height, 0, gl.RGBA, gl.FLOAT, paddedTextureData);

  return { texture, width, height };
}

function createStaticProgram(gl: WebGL2RenderingContext, dummyBuffer: WebGLBuffer, maxInstances: number): StaticProgramInfo {
  const program = createProgram(gl, STATIC_VERTEX_SHADER, FRAGMENT_SHADER);
  const vao = gl.createVertexArray();
  const indexBuffer = gl.createBuffer();

  if (!vao || !indexBuffer) {
    throw new Error('Failed to create static GPU resources.');
  }

  gl.bindVertexArray(vao);

  gl.bindBuffer(gl.ARRAY_BUFFER, dummyBuffer);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 1, gl.FLOAT, false, 0, 0);

  gl.bindBuffer(gl.ARRAY_BUFFER, indexBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, Math.max(1, maxInstances) * 4, gl.DYNAMIC_DRAW);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribIPointer(1, 1, gl.UNSIGNED_INT, 4, 0);
  gl.vertexAttribDivisor(1, 1);

  return {
    program,
    vao,
    indexBuffer,
    cameraPosLocation: gl.getUniformLocation(program, 'u_cameraPos'),
    cameraDimLocation: gl.getUniformLocation(program, 'u_cameraDim'),
    pixelsPerWorldLocation: gl.getUniformLocation(program, 'u_pixelsPerWorld'),
    displayScaleLocation: gl.getUniformLocation(program, 'u_displayScale'),
    dataTextureSizeLocation: gl.getUniformLocation(program, 'u_dataTextureSize')
  };
}

function createRouteProgram(gl: WebGL2RenderingContext, dummyBuffer: WebGLBuffer): RouteProgramInfo {
  const program = createProgram(gl, ROUTE_VERTEX_SHADER, FRAGMENT_SHADER);
  const vao = gl.createVertexArray();

  if (!vao) {
    throw new Error('Failed to create route GPU resources.');
  }

  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, dummyBuffer);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 1, gl.FLOAT, false, 0, 0);

  return {
    program,
    vao,
    timeLocation: gl.getUniformLocation(program, 'u_time'),
    cameraPosLocation: gl.getUniformLocation(program, 'u_cameraPos'),
    cameraDimLocation: gl.getUniformLocation(program, 'u_cameraDim'),
    pixelsPerWorldLocation: gl.getUniformLocation(program, 'u_pixelsPerWorld'),
    displayScaleLocation: gl.getUniformLocation(program, 'u_displayScale'),
    dataTextureSizeLocation: gl.getUniformLocation(program, 'u_dataTextureSize'),
    routeIndexLocation: gl.getUniformLocation(program, 'u_routeIndex')
  };
}

function createWorkerProgram(gl: WebGL2RenderingContext, dummyBuffer: WebGLBuffer, maxInstances: number): WorkerProgramInfo {
  const program = createProgram(gl, WORKER_VERTEX_SHADER, FRAGMENT_SHADER);
  const vao = gl.createVertexArray();
  const indexBuffer = gl.createBuffer();

  if (!vao || !indexBuffer) {
    throw new Error('Failed to create worker GPU resources.');
  }

  gl.bindVertexArray(vao);

  gl.bindBuffer(gl.ARRAY_BUFFER, dummyBuffer);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 1, gl.FLOAT, false, 0, 0);

  gl.bindBuffer(gl.ARRAY_BUFFER, indexBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, Math.max(1, maxInstances) * 4, gl.DYNAMIC_DRAW);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribIPointer(1, 1, gl.UNSIGNED_INT, 4, 0);
  gl.vertexAttribDivisor(1, 1);

  return {
    program,
    vao,
    indexBuffer,
    timeLocation: gl.getUniformLocation(program, 'u_time'),
    cameraPosLocation: gl.getUniformLocation(program, 'u_cameraPos'),
    cameraDimLocation: gl.getUniformLocation(program, 'u_cameraDim'),
    pixelsPerWorldLocation: gl.getUniformLocation(program, 'u_pixelsPerWorld'),
    displayScaleLocation: gl.getUniformLocation(program, 'u_displayScale'),
    dataTextureSizeLocation: gl.getUniformLocation(program, 'u_dataTextureSize')
  };
}

function setCommonUniforms(
  gl: WebGL2RenderingContext,
  programInfo: {
    cameraPosLocation: WebGLUniformLocation | null;
    cameraDimLocation: WebGLUniformLocation | null;
    pixelsPerWorldLocation: WebGLUniformLocation | null;
    displayScaleLocation: WebGLUniformLocation | null;
    dataTextureSizeLocation: WebGLUniformLocation | null;
  },
  cameraPos: number[],
  cameraDim: number[],
  pixelsPerWorld: number,
  displayScale: number,
  textureInfo: FloatTextureInfo
): void {
  if (programInfo.cameraPosLocation) {
    gl.uniform2f(programInfo.cameraPosLocation, cameraPos[0], cameraPos[1]);
  }
  if (programInfo.cameraDimLocation) {
    gl.uniform2f(programInfo.cameraDimLocation, cameraDim[0], cameraDim[1]);
  }
  if (programInfo.pixelsPerWorldLocation) {
    gl.uniform1f(programInfo.pixelsPerWorldLocation, pixelsPerWorld);
  }
  if (programInfo.displayScaleLocation) {
    gl.uniform1f(programInfo.displayScaleLocation, displayScale);
  }
  if (programInfo.dataTextureSizeLocation) {
    gl.uniform2i(programInfo.dataTextureSizeLocation, textureInfo.width, textureInfo.height);
  }
}

export class GpuWorldRenderer {
  public readonly canvas: HTMLCanvasElement;

  private readonly _gl: WebGL2RenderingContext;
  private readonly _staticProgram: StaticProgramInfo;
  private readonly _routeProgram: RouteProgramInfo;
  private readonly _workerProgram: WorkerProgramInfo;
  private readonly _data: PackedWorldData;
  private readonly _staticTexture: FloatTextureInfo;
  private readonly _routeTexture: FloatTextureInfo;
  private readonly _workerTexture: FloatTextureInfo;
  private readonly _staticVisibleIndices: Uint32Array;
  private readonly _routeVisibleIndices: Uint32Array;
  private readonly _workerVisibleIndices: Uint32Array;
  private readonly _staticVisibleCounts: Uint32Array;
  private readonly _routeVisibleCounts: Uint32Array;
  private readonly _workerVisibleCounts: Uint32Array;
  private readonly _staticSeen: Uint32Array;
  private readonly _routeSeen: Uint32Array;
  private readonly _workerSeen: Uint32Array;
  private readonly _dynamicWorkerCells: number[][];

  private _textureReady = false;
  private _cameraPos = [0, 0];
  private _cameraDim = [1, 1];
  private _displayScale = 1;
  private _queryId = 1;
  private _cullingStrategy: GpuCullingStrategy = 'route-grid';

  constructor(data: PackedWorldData) {
    this.canvas = document.createElement('canvas');
    this.canvas.style.position = 'absolute';
    this.canvas.style.inset = '0';
    this.canvas.style.width = '100%';
    this.canvas.style.height = '100%';
    this.canvas.style.pointerEvents = 'none';
    this.canvas.style.zIndex = '0';

    const gl = this.canvas.getContext('webgl2', {
      alpha: true,
      antialias: false,
      preserveDrawingBuffer: false
    });
    if (!gl) {
      throw new Error('WebGL2 is not available.');
    }

    this._gl = gl;
    this._data = data;
    this._staticVisibleIndices = new Uint32Array(data.staticCount);
    this._routeVisibleIndices = new Uint32Array(data.routeCount);
    this._staticVisibleCounts = new Uint32Array(WORKSHOP_TIER_MAX + 1);
    this._routeVisibleCounts = new Uint32Array(WORKSHOP_TIER_MAX + 1);
    this._staticSeen = new Uint32Array(data.staticCount);
    this._routeSeen = new Uint32Array(data.routeCount);

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.disable(gl.DEPTH_TEST);

    const dummyBuffer = createDummyBuffer(gl);
    this._staticTexture = createFloatTexture(gl, data.staticData, data.staticStride, STATIC_TEXELS_PER_INSTANCE);
    this._routeTexture = createFloatTexture(gl, data.routeData, data.routeStride, ROUTE_TEXELS_PER_INSTANCE);
    this._workerTexture = createFloatTexture(gl, data.workerData, data.workerStride, WORKER_TEXELS_PER_INSTANCE);
    this._staticProgram = createStaticProgram(gl, dummyBuffer, data.staticCount);
    this._routeProgram = createRouteProgram(gl, dummyBuffer);
    this._workerProgram = createWorkerProgram(gl, dummyBuffer, data.workerCount);
    this._workerVisibleIndices = new Uint32Array(data.workerCount);
    this._workerVisibleCounts = new Uint32Array(WORKSHOP_TIER_MAX + 1);
    this._workerSeen = new Uint32Array(data.workerCount);
    this._dynamicWorkerCells = Array.from({ length: data.cellDimensions[0] * data.cellDimensions[1] }, () => [] as number[]);

    document.body.append(this.canvas);
    void this.loadAtlasTexture(GPU_ATLAS_URL);
  }

  resize(width: number, height: number): void {
    const devicePixelRatio = Math.max(window.devicePixelRatio || 1, 1);
    this.canvas.width = Math.max(1, Math.round(width * devicePixelRatio));
    this.canvas.height = Math.max(1, Math.round(height * devicePixelRatio));
    this._gl.viewport(0, 0, this.canvas.width, this.canvas.height);
  }

  setView(position: number[], dimensions: number[]): void {
    this._cameraPos[0] = position[0];
    this._cameraPos[1] = position[1];
    this._cameraDim[0] = Math.max(dimensions[0], 0.0001);
    this._cameraDim[1] = Math.max(dimensions[1], 0.0001);
  }

  setDisplayScale(value: number): void {
    this._displayScale = Math.max(value, 0.0001);
  }

  setCullingStrategy(strategy: GpuCullingStrategy): void {
    this._cullingStrategy = strategy;
  }

  render(totalMS: number): void {
    if (!this._textureReady) {
      return;
    }

    const gl = this._gl;
    const pixelsPerWorld = this.canvas.width / this._cameraDim[0];

    this.queryVisibleCells(totalMS);

    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);

    this.drawTiers(totalMS, pixelsPerWorld);
  }

  destroy(): void {
    this.canvas.remove();
  }

  private drawTiers(totalMS: number, pixelsPerWorld: number): void {
    const gl = this._gl;

    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this._staticTexture.texture);
    gl.useProgram(this._staticProgram.program);
    setCommonUniforms(
      gl,
      this._staticProgram,
      this._cameraPos,
      this._cameraDim,
      pixelsPerWorld,
      this._displayScale,
      this._staticTexture
    );
    gl.uniform1i(gl.getUniformLocation(this._staticProgram.program, 'u_dataTexture'), 1);

    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, this._routeTexture.texture);
    gl.useProgram(this._routeProgram.program);
    setCommonUniforms(
      gl,
      this._routeProgram,
      this._cameraPos,
      this._cameraDim,
      pixelsPerWorld,
      this._displayScale,
      this._routeTexture
    );
    gl.uniform1i(gl.getUniformLocation(this._routeProgram.program, 'u_dataTexture'), 2);
    if (this._routeProgram.timeLocation) {
      gl.uniform1f(this._routeProgram.timeLocation, totalMS);
    }

    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D, this._workerTexture.texture);
    gl.useProgram(this._workerProgram.program);
    setCommonUniforms(
      gl,
      this._workerProgram,
      this._cameraPos,
      this._cameraDim,
      pixelsPerWorld,
      this._displayScale,
      this._workerTexture
    );
    gl.uniform1i(gl.getUniformLocation(this._workerProgram.program, 'u_dataTexture'), 3);
    if (this._workerProgram.timeLocation) {
      gl.uniform1f(this._workerProgram.timeLocation, totalMS);
    }

    for (let tier = WORKSHOP_TIER_MAX; tier >= 0; tier--) {
      this.drawStaticTier(tier);
      if (this._cullingStrategy === 'entity-grid') {
        this.drawWorkerTier(tier);
      } else {
        this.drawRouteTier(tier);
      }
    }
  }

  private drawStaticTier(tier: number): void {
    const visibleCount = this._staticVisibleCounts[tier];
    if (visibleCount <= 0) {
      return;
    }

    const gl = this._gl;
    const range = this._data.staticTierRanges[tier];

    gl.useProgram(this._staticProgram.program);
    gl.bindVertexArray(this._staticProgram.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this._staticProgram.indexBuffer);
    gl.bufferSubData(gl.ARRAY_BUFFER, range.offset * 4, this._staticVisibleIndices.subarray(range.offset, range.offset + visibleCount));
    gl.vertexAttribIPointer(1, 1, gl.UNSIGNED_INT, 4, range.offset * 4);
    gl.drawArraysInstanced(gl.POINTS, 0, 1, visibleCount);
  }

  private drawRouteTier(tier: number): void {
    const visibleCount = this._routeVisibleCounts[tier];
    if (visibleCount <= 0) {
      return;
    }

    const gl = this._gl;
    const range = this._data.routeTierRanges[tier];

    gl.useProgram(this._routeProgram.program);
    gl.bindVertexArray(this._routeProgram.vao);

    for (let i = 0; i < visibleCount; i++) {
      const routeIndex = this._routeVisibleIndices[range.offset + i];
      const workerCount = this._data.routeWorkerCounts[routeIndex];
      if (workerCount <= 0) {
        continue;
      }
      if (this._routeProgram.routeIndexLocation) {
        gl.uniform1i(this._routeProgram.routeIndexLocation, routeIndex);
      }
      gl.drawArraysInstanced(gl.POINTS, 0, 1, workerCount);
    }
  }

  private drawWorkerTier(tier: number): void {
    const visibleCount = this._workerVisibleCounts[tier];
    if (visibleCount <= 0) {
      return;
    }

    const gl = this._gl;
    const range = this._data.workerTierRanges[tier];

    gl.useProgram(this._workerProgram.program);
    gl.bindVertexArray(this._workerProgram.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this._workerProgram.indexBuffer);
    gl.bufferSubData(gl.ARRAY_BUFFER, range.offset * 4, this._workerVisibleIndices.subarray(range.offset, range.offset + visibleCount));
    gl.vertexAttribIPointer(1, 1, gl.UNSIGNED_INT, 4, range.offset * 4);
    gl.drawArraysInstanced(gl.POINTS, 0, 1, visibleCount);
  }

  private queryVisibleCells(totalMS: number): void {
    this._staticVisibleCounts.fill(0);
    this._routeVisibleCounts.fill(0);
    this._workerVisibleCounts.fill(0);

    if (this._cullingStrategy === 'none') {
      this.collectAllStatic();
      this.collectAllRoutes();
      return;
    }

    const [minCellX, minCellY] = this.getVisibleCellIndex(
      this._cameraPos[0] - this._cameraDim[0] / 2,
      this._cameraPos[1] - this._cameraDim[1] / 2
    );
    const [maxCellX, maxCellY] = this.getVisibleCellIndex(
      this._cameraPos[0] + this._cameraDim[0] / 2,
      this._cameraPos[1] + this._cameraDim[1] / 2
    );

    this._queryId++;

    if (this._cullingStrategy === 'entity-grid') {
      this.populateDynamicWorkerCells(totalMS);
    }

    for (let x = minCellX; x <= maxCellX; x++) {
      for (let y = minCellY; y <= maxCellY; y++) {
        const cellIndex = x * this._data.cellDimensions[1] + y;
        this.collectVisibleStatic(this._data.staticCells[cellIndex]);
        if (this._cullingStrategy === 'entity-grid') {
          this.collectVisibleWorkers(this._dynamicWorkerCells[cellIndex]);
        } else {
          this.collectVisibleRoutes(this._data.routeCells[cellIndex]);
        }
      }
    }
  }

  private collectVisibleStatic(indices: ArrayLike<number>): void {
    for (let i = 0; i < indices.length; i++) {
      const instanceIndex = indices[i];
      if (this._staticSeen[instanceIndex] === this._queryId) {
        continue;
      }

      this._staticSeen[instanceIndex] = this._queryId;
      const tier = this._data.staticInstanceTiers[instanceIndex];
      const writeIndex = this._data.staticTierRanges[tier].offset + this._staticVisibleCounts[tier];
      this._staticVisibleIndices[writeIndex] = instanceIndex;
      this._staticVisibleCounts[tier]++;
    }
  }

  private collectVisibleRoutes(indices: ArrayLike<number>): void {
    for (let i = 0; i < indices.length; i++) {
      const routeIndex = indices[i];
      if (this._routeSeen[routeIndex] === this._queryId) {
        continue;
      }

      this._routeSeen[routeIndex] = this._queryId;
      const tier = this._data.routeInstanceTiers[routeIndex];
      const writeIndex = this._data.routeTierRanges[tier].offset + this._routeVisibleCounts[tier];
      this._routeVisibleIndices[writeIndex] = routeIndex;
      this._routeVisibleCounts[tier]++;
    }
  }

  private collectVisibleWorkers(indices: ArrayLike<number>): void {
    for (let i = 0; i < indices.length; i++) {
      const workerIndex = indices[i];
      if (this._workerSeen[workerIndex] === this._queryId) {
        continue;
      }

      this._workerSeen[workerIndex] = this._queryId;
      const tier = this._data.workerInstanceTiers[workerIndex];
      const writeIndex = this._data.workerTierRanges[tier].offset + this._workerVisibleCounts[tier];
      this._workerVisibleIndices[writeIndex] = workerIndex;
      this._workerVisibleCounts[tier]++;
    }
  }

  private collectAllStatic(): void {
    for (let tier = 0; tier <= WORKSHOP_TIER_MAX; tier++) {
      const range = this._data.staticTierRanges[tier];
      this._staticVisibleCounts[tier] = range.count;
      for (let i = 0; i < range.count; i++) {
        this._staticVisibleIndices[range.offset + i] = range.offset + i;
      }
    }
  }

  private collectAllRoutes(): void {
    for (let tier = 0; tier <= WORKSHOP_TIER_MAX; tier++) {
      const range = this._data.routeTierRanges[tier];
      this._routeVisibleCounts[tier] = range.count;
      for (let i = 0; i < range.count; i++) {
        this._routeVisibleIndices[range.offset + i] = range.offset + i;
      }
    }
  }

  private populateDynamicWorkerCells(totalMS: number): void {
    for (let i = 0; i < this._dynamicWorkerCells.length; i++) {
      this._dynamicWorkerCells[i].length = 0;
    }

    const stride = this._data.workerStride;
    const workerData = this._data.workerData;

    for (let workerIndex = 0; workerIndex < this._data.workerCount; workerIndex++) {
      const offset = workerIndex * stride;
      const duration = workerData[offset + 4];
      const initialOffset = workerData[offset + 5];
      const size = workerData[offset + 6];
      const cycle = (totalMS + initialOffset) % (2 * duration);
      const t = Math.abs(cycle / duration - 1);
      const x = workerData[offset + 0] + t * workerData[offset + 2];
      const y = workerData[offset + 1] + t * workerData[offset + 3];

      this.addDynamicWorkerToCells(
        x - size / 2,
        y - size / 2,
        x + size / 2,
        y + size / 2,
        workerIndex
      );
    }
  }

  private addDynamicWorkerToCells(minX: number, minY: number, maxX: number, maxY: number, workerIndex: number): void {
    const [minCellX, minCellY] = this.getVisibleCellIndex(minX, minY);
    const [maxCellX, maxCellY] = this.getVisibleCellIndex(maxX, maxY);

    for (let x = minCellX; x <= maxCellX; x++) {
      for (let y = minCellY; y <= maxCellY; y++) {
        this._dynamicWorkerCells[x * this._data.cellDimensions[1] + y].push(workerIndex);
      }
    }
  }

  private getVisibleCellIndex(x: number, y: number): [number, number] {
    const normalizedX = Math.min(
      Math.max((x - this._data.bounds[0][0]) / (this._data.bounds[1][0] - this._data.bounds[0][0]), 0),
      1
    );
    const normalizedY = Math.min(
      Math.max((y - this._data.bounds[0][1]) / (this._data.bounds[1][1] - this._data.bounds[0][1]), 0),
      1
    );

    return [
      Math.floor(normalizedX * (this._data.cellDimensions[0] - 1)),
      Math.floor(normalizedY * (this._data.cellDimensions[1] - 1))
    ];
  }

  private async loadAtlasTexture(url: string): Promise<void> {
    const image = new Image();
    image.decoding = 'async';
    image.src = url;
    await image.decode();

    const texture = this._gl.createTexture();
    if (!texture) {
      throw new Error('Failed to create atlas texture.');
    }

    this._gl.activeTexture(this._gl.TEXTURE0);
    this._gl.bindTexture(this._gl.TEXTURE_2D, texture);
    this._gl.pixelStorei(this._gl.UNPACK_FLIP_Y_WEBGL, 0);
    this._gl.texParameteri(this._gl.TEXTURE_2D, this._gl.TEXTURE_MIN_FILTER, this._gl.NEAREST);
    this._gl.texParameteri(this._gl.TEXTURE_2D, this._gl.TEXTURE_MAG_FILTER, this._gl.NEAREST);
    this._gl.texParameteri(this._gl.TEXTURE_2D, this._gl.TEXTURE_WRAP_S, this._gl.CLAMP_TO_EDGE);
    this._gl.texParameteri(this._gl.TEXTURE_2D, this._gl.TEXTURE_WRAP_T, this._gl.CLAMP_TO_EDGE);
    this._gl.texImage2D(this._gl.TEXTURE_2D, 0, this._gl.RGBA, this._gl.RGBA, this._gl.UNSIGNED_BYTE, image);

    this._gl.useProgram(this._staticProgram.program);
    this._gl.uniform1i(this._gl.getUniformLocation(this._staticProgram.program, 'u_atlas'), 0);
    this._gl.useProgram(this._routeProgram.program);
    this._gl.uniform1i(this._gl.getUniformLocation(this._routeProgram.program, 'u_atlas'), 0);
    this._gl.useProgram(this._workerProgram.program);
    this._gl.uniform1i(this._gl.getUniformLocation(this._workerProgram.program, 'u_atlas'), 0);
    this._textureReady = true;
  }
}
