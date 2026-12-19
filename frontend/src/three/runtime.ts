import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

export const isSoftwareGl = (() => {
  if (typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
})();

export function hasWebGLSupport(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return false;
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return true;
  } catch {
    return false;
  }
}

export function createStudioRenderer(container: HTMLElement): THREE.WebGLRenderer {
  const renderer = new THREE.WebGLRenderer({
    antialias: !isSoftwareGl,
    powerPreference: 'high-performance',
    alpha: false,
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = !isSoftwareGl;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.setSize(container.clientWidth || 640, container.clientHeight || 420);
  renderer.domElement.style.display = 'block';
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  container.appendChild(renderer.domElement);
  return renderer;
}

export function setupStudioScene(renderer: THREE.WebGLRenderer): {
  scene: THREE.Scene;
  envDispose: () => void;
} {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#070b12');
  scene.fog = new THREE.FogExp2('#070b12', 0.011);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
  scene.environment = envTarget.texture;
  pmrem.dispose();

  // Warm key + cool hemisphere + crisp rim backlight
  const key = new THREE.DirectionalLight('#fff2dc', 2.4);
  key.position.set(16, 22, 14);
  if (!isSoftwareGl) {
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.left = -20;
    key.shadow.camera.right = 20;
    key.shadow.camera.top = 20;
    key.shadow.camera.bottom = -20;
    key.shadow.camera.near = 2;
    key.shadow.camera.far = 65;
    key.shadow.bias = -0.0005;
    key.shadow.normalBias = 0.02;
  }
  scene.add(key);

  const hemi = new THREE.HemisphereLight('#7db4f0', '#162032', 0.9);
  scene.add(hemi);

  const rim = new THREE.DirectionalLight('#52a8ff', 1.15);
  rim.position.set(-18, 8, -16);
  scene.add(rim);

  return {
    scene,
    envDispose: () => {
      envTarget.dispose();
    },
  };
}

export interface FrameHandle {
  cancel: () => void;
}

export function afterDraw(renderer: THREE.WebGLRenderer, cb: () => void): FrameHandle {
  let cancelled = false;
  let timer = 0;
  let sync: WebGLSync | null = null;
  let gl: WebGL2RenderingContext | null = null;

  try {
    gl = renderer.getContext() as WebGL2RenderingContext;
  } catch {
    gl = null;
  }

  const cleanupSync = () => {
    if (sync && gl) {
      try {
        gl.deleteSync(sync);
      } catch {
        // Ignore teardown errors on lost contexts
      }
      sync = null;
    }
  };

  if (!gl || typeof gl.fenceSync !== 'function' || gl.isContextLost?.()) {
    timer = window.setTimeout(() => {
      if (!cancelled) cb();
    }, 80);
    return {
      cancel: () => {
        cancelled = true;
        clearTimeout(timer);
      },
    };
  }

  try {
    sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
  } catch {
    sync = null;
  }

  const poll = () => {
    if (cancelled) {
      cleanupSync();
      return;
    }
    if (!gl || gl.isContextLost?.()) {
      cleanupSync();
      return;
    }
    const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
    if (state === gl.UNSIGNALED) {
      timer = window.setTimeout(poll, 5);
    } else {
      cleanupSync();
      timer = window.setTimeout(() => {
        if (!cancelled) cb();
      }, 80);
    }
  };
  timer = window.setTimeout(poll, 5);

  return {
    cancel: () => {
      cancelled = true;
      clearTimeout(timer);
      cleanupSync();
    },
  };
}

export function createStarfield(count = 320, radius = 48): THREE.InstancedMesh {
  const geo = new THREE.OctahedronGeometry(0.085, 0);
  const mat = new THREE.MeshBasicMaterial({ color: '#e2e8f0', fog: false });
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  mesh.frustumCulled = false;

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  const palette = ['#f8fafc', '#fde68a', '#bae6fd', '#cbd5e1'];

  // Deterministic pseudo-random generator for stable star layout
  let seed = 42197;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < count; i++) {
    const theta = rand() * Math.PI * 2;
    const phi = Math.acos(2 * rand() - 1);
    const r = radius + rand() * 34;
    dummy.position.set(
      r * Math.sin(phi) * Math.cos(theta),
      r * Math.cos(phi),
      r * Math.sin(phi) * Math.sin(theta),
    );
    const s = 0.55 + rand() * 1.1;
    dummy.scale.setScalar(s);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    color.set(palette[Math.floor(rand() * palette.length)]);
    mesh.setColorAt(i, color);
  }
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.computeBoundingSphere();
  return mesh;
}

let cachedGridCanvas: HTMLCanvasElement | null = null;
function getPolarGridCanvas(): HTMLCanvasElement {
  if (cachedGridCanvas) return cachedGridCanvas;
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 1024, 1024);

  const cx = 512;
  const cy = 512;
  const bg = ctx.createRadialGradient(cx, cy, 40, cx, cy, 500);
  bg.addColorStop(0, 'rgba(30, 41, 59, 0.24)');
  bg.addColorStop(0.7, 'rgba(15, 23, 42, 0.14)');
  bg.addColorStop(1, 'rgba(7, 11, 18, 0)');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1024, 1024);

  ctx.strokeStyle = 'rgba(148, 163, 184, 0.11)';
  ctx.lineWidth = 1;
  for (let i = 0; i <= 16; i++) {
    const p = (i / 16) * 1024;
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, 1024);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(1024, p);
    ctx.stroke();
  }

  for (let r = 80; r <= 480; r += 80) {
    ctx.strokeStyle = r === 240 ? 'rgba(245, 158, 11, 0.26)' : 'rgba(148, 163, 184, 0.22)';
    ctx.lineWidth = r === 240 ? 2 : 1.25;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.strokeStyle = 'rgba(148, 163, 184, 0.34)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(32, cy);
  ctx.lineTo(992, cy);
  ctx.moveTo(cx, 32);
  ctx.lineTo(cx, 992);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(148, 163, 184, 0.3)';
  for (let deg = 0; deg < 360; deg += 15) {
    const rad = (deg * Math.PI) / 180;
    const inner = deg % 45 === 0 ? 464 : 472;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(rad) * inner, cy + Math.sin(rad) * inner);
    ctx.lineTo(cx + Math.cos(rad) * 484, cy + Math.sin(rad) * 484);
    ctx.stroke();
  }

  cachedGridCanvas = canvas;
  return canvas;
}

export function createPolarGrid(renderer: THREE.WebGLRenderer, size = 24): THREE.Mesh {
  const texture = new THREE.CanvasTexture(getPolarGridCanvas());
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());

  const geo = new THREE.PlaneGeometry(size, size);
  const mat = new THREE.MeshBasicMaterial({
    map: texture,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = -0.04;
  return mesh;
}

let cachedSolarCanvas: HTMLCanvasElement | null = null;
export function createSolarTexture(): THREE.CanvasTexture {
  if (!cachedSolarCanvas) {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 256;
    const ctx = canvas.getContext('2d')!;
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, '#f59e0b');
    grad.addColorStop(0.5, '#fbbf24');
    grad.addColorStop(1, '#d97706');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 256);

    let s = 1337;
    const rand = () => {
      s = (s * 16807) % 2147483647;
      return (s - 1) / 2147483646;
    };
    for (let i = 0; i < 600; i++) {
      const x = rand() * 512;
      const y = rand() * 256;
      const r = 3 + rand() * 16;
      ctx.fillStyle = rand() > 0.45 ? 'rgba(255, 247, 205, 0.14)' : 'rgba(180, 83, 9, 0.16)';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    cachedSolarCanvas = canvas;
  }
  const tex = new THREE.CanvasTexture(cachedSolarCanvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  return tex;
}

let cachedPlanetCanvas: HTMLCanvasElement | null = null;
export function createPlanetTexture(): THREE.CanvasTexture {
  if (!cachedPlanetCanvas) {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 256;
    const ctx = canvas.getContext('2d')!;
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, '#0ea5e9');
    grad.addColorStop(0.3, '#0284c7');
    grad.addColorStop(0.5, '#0369a1');
    grad.addColorStop(0.75, '#0ea5e9');
    grad.addColorStop(1, '#bae6fd');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 256);

    let s = 9187;
    const rand = () => {
      s = (s * 16807) % 2147483647;
      return (s - 1) / 2147483646;
    };
    for (let i = 0; i < 220; i++) {
      const x = rand() * 512;
      const y = 24 + rand() * 208;
      const rx = 10 + rand() * 34;
      const ry = 4 + rand() * 11;
      ctx.fillStyle = rand() > 0.42 ? 'rgba(224, 242, 254, 0.16)' : 'rgba(15, 23, 42, 0.16)';
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, rand() * 0.6, 0, Math.PI * 2);
      ctx.fill();
    }
    cachedPlanetCanvas = canvas;
  }
  const tex = new THREE.CanvasTexture(cachedPlanetCanvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  return tex;
}

export function disposeSceneResources(root: THREE.Object3D) {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) {
      mesh.geometry.dispose();
    }
    const mat = mesh.material;
    if (mat) {
      const list = Array.isArray(mat) ? mat : [mat];
      for (const m of list) {
        const sm = m as THREE.MeshStandardMaterial;
        sm.map?.dispose();
        sm.normalMap?.dispose();
        sm.roughnessMap?.dispose();
        m.dispose();
      }
    }
  });
}
