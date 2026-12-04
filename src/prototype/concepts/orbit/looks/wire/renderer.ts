/**
 * PROTOTYPE: draws a wire model with three.js. Lines only (LineSegments + LineBasicMaterial).
 * three is loaded with a dynamic import, so it stays out of every other bundle.
 * Renders on demand: the caller asks for a frame when something changed.
 */
import type { BufferGeometry, LineBasicMaterial, LineSegments, OrthographicCamera, Scene, WebGLRenderer } from "three";
import { STYLE_ORDER, STYLES, TOKEN_VAR, type Frame, type LineSet, type StyleKey, type Token } from "./scene";

type Three = typeof import("three");

/** Resolves any CSS colour (oklch, color-mix…) to sRGB by painting one pixel. */
class ColourReader {
  private ctx: CanvasRenderingContext2D | null;
  constructor() {
    const c = document.createElement("canvas");
    c.width = 1;
    c.height = 1;
    this.ctx = c.getContext("2d", { willReadFrequently: true });
  }
  rgb(css: string): [number, number, number, number] {
    const ctx = this.ctx;
    if (!ctx || !css) return [0.5, 0.5, 0.5, 1];
    ctx.clearRect(0, 0, 1, 1);
    ctx.fillStyle = "#808080";
    ctx.fillStyle = css;
    ctx.fillRect(0, 0, 1, 1);
    const d = ctx.getImageData(0, 0, 1, 1).data;
    return [d[0]! / 255, d[1]! / 255, d[2]! / 255, d[3]! / 255];
  }
}

export class WireGL {
  private renderer: WebGLRenderer;
  private scene: Scene;
  private camera: OrthographicCamera;
  private objects = new Map<StyleKey, { mesh: LineSegments; geo: BufferGeometry; mat: LineBasicMaterial }>();
  private colours = new ColourReader();

  private constructor(private three: Three, canvas: HTMLCanvasElement) {
    this.renderer = new three.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "low-power" });
    this.renderer.setClearColor(0x000000, 0);
    this.scene = new three.Scene();
    this.camera = new three.OrthographicCamera(-1, 1, 1, -1, 0.1, 400);
  }

  static async create(canvas: HTMLCanvasElement): Promise<WireGL> {
    const three = await import("three");
    return new WireGL(three, canvas);
  }

  /** Replace the drawing. Old geometry is freed. */
  setLines(lines: LineSet) {
    const T = this.three;
    for (const key of STYLE_ORDER) {
      const flat = lines[key];
      const had = this.objects.get(key);
      if (!flat?.length) {
        if (had) {
          this.scene.remove(had.mesh);
          had.geo.dispose();
          had.mat.dispose();
          this.objects.delete(key);
        }
        continue;
      }
      const geo = new T.BufferGeometry();
      geo.setAttribute("position", new T.Float32BufferAttribute(flat, 3));
      if (had) {
        had.geo.dispose();
        had.mesh.geometry = geo;
        had.geo = geo;
      } else {
        const mat = new T.LineBasicMaterial({ transparent: true, depthTest: false, depthWrite: false });
        const mesh = new T.LineSegments(geo, mat);
        mesh.renderOrder = STYLE_ORDER.indexOf(key);
        mesh.frustumCulled = false;
        this.scene.add(mesh);
        this.objects.set(key, { mesh, geo, mat });
      }
    }
  }

  /** Line colours come from the theme's variables, read fresh every frame (theme changes need no event). */
  private paint(el: HTMLElement, muted: boolean) {
    const css = getComputedStyle(el);
    const cache = new Map<Token, [number, number, number, number]>();
    for (const [key, o] of this.objects) {
      const st = STYLES[key];
      let token: Token = st.token;
      if (muted && (token === "text" || token === "secondary")) token = "secondary";
      let c = cache.get(token);
      if (!c) {
        c = this.colours.rgb(css.getPropertyValue(TOKEN_VAR[token]).trim());
        cache.set(token, c);
      }
      o.mat.color.setRGB(c[0], c[1], c[2], this.three.SRGBColorSpace);
      o.mat.opacity = st.opacity * c[3] * (muted && key !== "grid" ? 0.7 : 1);
    }
  }

  render(fr: Frame, el: HTMLElement, muted = false) {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (this.renderer.getPixelRatio() !== dpr) this.renderer.setPixelRatio(dpr);
    const size = this.renderer.getSize(new this.three.Vector2());
    if (size.x !== fr.w || size.y !== fr.h) this.renderer.setSize(fr.w, fr.h, false);
    const cam = this.camera;
    cam.left = fr.left;
    cam.right = fr.left + fr.w / fr.s;
    cam.top = fr.top;
    cam.bottom = fr.top - fr.h / fr.s;
    const D = 100;
    cam.position.set(fr.ax.f[0] * D, fr.ax.f[1] * D, fr.ax.f[2] * D);
    cam.up.set(0, 1, 0);
    cam.lookAt(0, 0, 0);
    cam.near = 0.1;
    cam.far = 2 * D;
    cam.updateProjectionMatrix();
    this.paint(el, muted);
    this.renderer.render(this.scene, cam);
  }

  dispose() {
    for (const o of this.objects.values()) {
      o.geo.dispose();
      o.mat.dispose();
    }
    this.objects.clear();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }
}
