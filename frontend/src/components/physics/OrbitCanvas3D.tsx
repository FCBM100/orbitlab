import * as React from 'react';
import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Line,
  LineBasicMaterial,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  PerspectiveCamera,
  PointLight,
  SphereGeometry,
  WebGLRenderer,
} from 'three';

/**
 * Minimal Three.js orbit renderer used by experiment 3D panels.
 * It does NOT recompute physics — it draws precomputed engine samples
 * onto a WebGL canvas so the user can rotate/zoom the trajectory.
 *
 * Every trajectory point comes from the Python engine via `series`.
 */
export class OrbitCanvas3D {
  private container: HTMLElement;
  private scene!: Object3D;
  private camera!: PerspectiveCamera;
  private renderer!: WebGLRenderer;
  private rafId: number | null = null;
  private body1Mesh!: Mesh;
  private body2Mesh!: Mesh;
  private comMesh!: Mesh;
  private trail1!: Line;
  private trail2!: Line;
  private trailGroup!: Object3D;

  constructor(container: HTMLElement) {
    this.container = container;
    this.init();
  }

  private init(): void {
    this.scene = new Object3D();

    this.camera = new PerspectiveCamera(45, 1, 0.1, 1e12);
    this.camera.position.set(0, 0, 6);

    const light = new PointLight(0xffffff, 1);
    light.position.set(5, 5, 5);
    this.scene.add(light);

    // Body 1 (orange)
    const geo1 = new SphereGeometry(0.06, 16, 16);
    const mat1 = new MeshBasicMaterial({ color: 0xfb923c });
    this.body1Mesh = new Mesh(geo1, mat1);
    this.scene.add(this.body1Mesh);

    // Body 2 (violet)
    const geo2 = new SphereGeometry(0.045, 14, 14);
    const mat2 = new MeshBasicMaterial({ color: 0xa78bfa });
    this.body2Mesh = new Mesh(geo2, mat2);
    this.scene.add(this.body2Mesh);

    // Centre of mass (green cube)
    const geoCom = new BoxGeometry(0.03, 0.03, 0.03);
    const matCom = new MeshBasicMaterial({ color: 0x34d399 });
    this.comMesh = new Mesh(geoCom, matCom);
    this.scene.add(this.comMesh);

    // Trails
    const trailMat1 = new LineBasicMaterial({ color: 0xfb923c, transparent: true, opacity: 0.35 });
    const trailMat2 = new LineBasicMaterial({ color: 0xa78bfa, transparent: true, opacity: 0.35 });
    this.trail1 = new Line(new BufferGeometry(), trailMat1);
    this.trail2 = new Line(new BufferGeometry(), trailMat2);
    this.trailGroup = new Object3D();
    this.trailGroup.add(this.trail1);
    this.trailGroup.add(this.trail2);
    this.scene.add(this.trailGroup);

    const canvas = this.container.querySelector('canvas') as HTMLCanvasElement;
    this.renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.setSize(this.container.clientWidth || 300, this.container.clientHeight || 300);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.render(this.scene, this.camera);
    this.resize();
    window.addEventListener('resize', this.resizeHandler);
    this.animate();
  }

  private resizeHandler = () => this.resize();

  private resize(): void {
    const rect = this.container.getBoundingClientRect();
    const width = rect.width || 300;
    const height = rect.height || 300;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this.renderer.render(this.scene, this.camera);
  }

  /** Feed precomputed engine series. No physics happens here. */
  setSeries(series: { r1: number[][]; r2: number[][]; com: number[][]; scale?: number }): void {
    const { r1, r2, scale = 1 } = series;

    const pos1 = new Float32Array(r1.length * 3);
    const pos2 = new Float32Array(r2.length * 3);
    for (let i = 0; i < r1.length; i++) {
      pos1[i * 3] = r1[i][0] * scale;
      pos1[i * 3 + 1] = r1[i][1] * scale;
      pos1[i * 3 + 2] = 0;
      pos2[i * 3] = r2[i][0] * scale;
      pos2[i * 3 + 1] = r2[i][1] * scale;
      pos2[i * 3 + 2] = 0;
    }

    const geo1 = new BufferGeometry();
    geo1.setAttribute('position', new BufferAttribute(pos1, 3));
    const mat1 = new LineBasicMaterial({ color: 0xfb923c, transparent: true, opacity: 0.35 });
    this.trail1.geometry.dispose();
    this.trail1.geometry = geo1;
    this.trail1.material = mat1;

    const geo2 = new BufferGeometry();
    geo2.setAttribute('position', new BufferAttribute(pos2, 3));
    const mat2 = new LineBasicMaterial({ color: 0xa78bfa, transparent: true, opacity: 0.35 });
    this.trail2.geometry.dispose();
    this.trail2.geometry = geo2;
    this.trail2.material = mat2;

    this.renderer.render(this.scene, this.camera);
  }

  /** Animate bodies along precomputed trajectory using fractional progress in [0,1]. */
  setState(r1: [number, number], r2: [number, number], com: [number, number], scale = 1): void {
    this.body1Mesh.position.set(r1[0] * scale, r1[1] * scale, 0);
    this.body2Mesh.position.set(r2[0] * scale, r2[1] * scale, 0);
    this.comMesh.position.set(com[0] * scale, com[1] * scale, 0);
    this.renderer.render(this.scene, this.camera);
  }

  private animate(): void {
    this.rafId = requestAnimationFrame(() => {
      this.scene.rotation.y += 0.0015;
      this.renderer.render(this.scene, this.camera);
      this.animate();
    });
  }

  dispose(): void {
    if (this.rafId) cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.resizeHandler);
    this.renderer.dispose();
    this.scene.traverse((object: Object3D) => {
      if (object instanceof Mesh) {
        object.geometry.dispose();
        object.material.dispose();
      }
    });
  }
}

/**
 * React wrapper: feeds engine series into the Three.js canvas and animates
 * progress. All numbers are engine-computed; this only renders them.
 */
export function Orbit3DPanel({
  series,
  progress,
  width = 320,
  height = 280,
}: {
  series: { r1: number[][]; r2: number[][]; com: number[][] };
  progress: number;
  width?: number;
  height?: number;
}) {
  const ref = React.useRef<HTMLDivElement>(null);
  const canvasRef = React.useRef<OrbitCanvas3D | null>(null);
  const [dimensions, setDimensions] = React.useState({ width, height });

  React.useEffect(() => {
    if (!ref.current) return;
    canvasRef.current = new OrbitCanvas3D(ref.current);

    const r1 = series.r1.map((p) => [p[0], p[1]]);
    const r2 = series.r2.map((p) => [p[0], p[1]]);
    const com = series.com.map((p) => [p[0], p[1]]);

    let maxAbs = 0;
    for (const p of r1) maxAbs = Math.max(maxAbs, Math.abs(p[0]), Math.abs(p[1]));
    for (const p of r2) maxAbs = Math.max(maxAbs, Math.abs(p[0]), Math.abs(p[1]));
    const scale = maxAbs > 0 ? 4 / maxAbs : 1;

    canvasRef.current.setSeries({ r1, r2, com, scale });
    setDimensions({ width, height });
    return () => {
      canvasRef.current?.dispose();
      canvasRef.current = null;
    };
  }, []);

  React.useEffect(() => {
    if (!canvasRef.current) return;
    const n = series.r1.length;
    const i = Math.min(Math.floor(progress * Math.max(n - 1, 0)), Math.max(n - 1, 0));
    canvasRef.current.setState(
      series.r1[i] as [number, number],
      series.r2[i] as [number, number],
      series.com[i] as [number, number],
    );
  }, [series, progress]);

  return (
    <div
      ref={ref}
      className="relative w-full h-full rounded-[16px] border border-line bg-[#040912] overflow-hidden"
      style={{ width: dimensions.width, height: dimensions.height }}
    >
      <canvas className="block w-full h-full" aria-label="3D orbit visualization" />
    </div>
  );
}
