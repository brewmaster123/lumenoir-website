import { fragment, vertex } from './shader';

/** Everything the sky needs to know for one frame. Lengths are CSS pixels, y down. */
export interface Scene {
  x: number; y: number; r: number;          // moon
  az: number; el: number; lit: number;      // light: compass angle (deg, y up), elevation towards the viewer (deg), strength
  sx: number; sy: number; sr: number; star: number;
  sigFrom: number; sigStep: number; sigOn: number; sig: number;
  drift: number;
}

export class Sky {
  readonly canvas: HTMLCanvasElement;
  private gl: WebGL2RenderingContext;
  private u: Record<string, WebGLUniformLocation | null> = {};
  private dpr = 1;
  private ready = false;
  private fine = 1;
  private pictures: Blob[] = [];
  private round = 0;

  static create(canvas: HTMLCanvasElement): Sky | null {
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' });
    if (!gl) return null;
    try { return new Sky(canvas, gl); } catch (e) { console.warn('Lumenoir sky is off:', e); return null; }
  }

  private constructor(canvas: HTMLCanvasElement, gl: WebGL2RenderingContext) {
    this.canvas = canvas;
    this.gl = gl;
    this.init();
  }

  /** Runs once at the start, and again if the browser takes the graphics context away and gives it back. */
  private init(): void {
    const gl = this.gl;
    const prog = gl.createProgram()!;
    for (const [type, src] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'shader');
      gl.attachShader(prog, s);
    }
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) ?? 'link');
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'p');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    for (const n of ['uRes', 'uDpr', 'uTime', 'uMoon', 'uLight', 'uLit', 'uStar', 'uStarLit', 'uDrift', 'uSignal', 'uMeteor', 'uSlopeX', 'uSlopeY', 'uHeight', 'uGround', 'uDisc'])
      this.u[n] = gl.getUniformLocation(prog, n);
    this.resize();
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
  }

  /** Loads the surface of the moon and the fire of the star; the sky stays invisible until both are here. */
  async load(moon: string[], disc: string): Promise<void> {
    this.pictures = await Promise.all([...moon, disc].map(async (src) => {
      const answer = await fetch(src);
      if (!answer.ok) throw new Error(`${src}: ${answer.status}`);
      return answer.blob();
    }));
    await this.upload();
  }

  async restore(): Promise<void> {
    this.ready = false;
    this.init();
    await this.upload();
  }

  /** One picture after another, each unpacked away from the main thread, so the page keeps moving meanwhile. */
  private async upload(): Promise<void> {
    const gl = this.gl, round = ++this.round;
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    for (const [unit, blob] of this.pictures.entries()) {
      const img = await createImageBitmap(blob, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }).catch(() => createImageBitmap(blob));
      if (round !== this.round || gl.isContextLost()) return img.close();
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      // the four pictures of the moon are grey: one channel is enough for them
      const grey = unit < 4;
      gl.texImage2D(gl.TEXTURE_2D, 0, grey ? gl.R8 : gl.RGB8, grey ? gl.RED : gl.RGB, gl.UNSIGNED_BYTE, img);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      img.close();
    }
    ['uSlopeX', 'uSlopeY', 'uHeight', 'uGround', 'uDisc'].forEach((n, unit) => gl.uniform1i(this.u[n], unit));
    this.ready = this.pictures.length === 5;
  }

  /** Fewer pixels from now on, for a phone that cannot keep up; twice at most. */
  coarser(): void {
    if (this.fine < 0.65) return;
    this.fine *= 0.78;
    this.resize();
  }

  resize(): void {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    // at most ~2.6 million pixels: sharp on a phone, still light on a large display
    this.dpr = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(2.6e6 / Math.max(w * h, 1))) * this.fine;
    const W = Math.round(w * this.dpr), H = Math.round(h * this.dpr);
    if (this.canvas.width !== W || this.canvas.height !== H) {
      this.canvas.width = W;
      this.canvas.height = H;
      this.gl.viewport(0, 0, W, H);
    }
  }

  draw(s: Scene, time: number, meteor?: { x: number; y: number; len: number; lit: number }): void {
    if (!this.ready) return;
    const { gl, u, dpr } = this, k = Math.PI / 180;
    const ce = Math.cos(s.el * k);
    gl.uniform2f(u.uRes, this.canvas.width, this.canvas.height);
    gl.uniform1f(u.uDpr, dpr);
    gl.uniform1f(u.uTime, time % 4000);
    gl.uniform3f(u.uMoon, s.x * dpr, s.y * dpr, Math.max(s.r * dpr, 1));
    gl.uniform3f(u.uLight, Math.cos(s.az * k) * ce, Math.sin(s.az * k) * ce, Math.sin(s.el * k));
    gl.uniform1f(u.uLit, s.lit);
    gl.uniform3f(u.uStar, s.sx * dpr, s.sy * dpr, Math.max(s.sr * dpr, 1));
    gl.uniform1f(u.uStarLit, s.star);
    gl.uniform1f(u.uDrift, s.drift);
    gl.uniform4f(u.uSignal, s.sigFrom * k, s.sigStep * k, s.sigOn, s.sig);
    gl.uniform4f(u.uMeteor, (meteor?.x ?? 0) * dpr, (meteor?.y ?? 0) * dpr, (meteor?.len ?? 0) * dpr, meteor?.lit ?? 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}
