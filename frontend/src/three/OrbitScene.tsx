import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { SimulationSeries, Vec2 } from '../types';
import {
  createBarycenterGimbal,
  createPrimaryBody,
  createReducedParticle,
  createSecondaryBody,
  createVectorArrow,
} from './models';
import {
  afterDraw,
  createPolarGrid,
  createStarfield,
  createStudioRenderer,
  disposeSceneResources,
  hasWebGLSupport,
  isSoftwareGl,
  setupStudioScene,
} from './runtime';

export type CameraPreset = 'perspective' | 'top' | 'side';

export interface OrbitSceneProps {
  /** Primary two-body series (when showing full two-body system) */
  series?: SimulationSeries | null;
  /** Optional reduced-mass relative trajectory overlay */
  reducedRelative?: Vec2[] | null;
  /** Comparison mode: plot originalRelative vs reducedRelative */
  compareMode?: {
    originalRelative: Vec2[];
    reducedRelative: Vec2[];
  } | null;
  /** Normalized playback index in [0, 1] */
  progress: number;
  /** Visual mass ratio hint for body sizing */
  massRatio?: number;
  showTrajectories?: boolean;
  showVelocityVectors?: boolean;
  showForceVectors?: boolean;
  showDistanceLine?: boolean;
  showReducedGhost?: boolean;
  showGrid?: boolean;
  cameraPreset?: CameraPreset;
  /** Optional continuous subtle spin / animation */
  autoSpin?: boolean;
  /** Optional internal progress rate (cycles/sec) so static showcase pages avoid 60fps React re-renders */
  autoAdvanceSpeed?: number;
  className?: string;
  onWebGLError?: () => void;
}

const _p1 = new THREE.Vector3();
const _p2 = new THREE.Vector3();
const _pc = new THREE.Vector3();
const _pr = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _targetPos = new THREE.Vector3();
const _targetLook = new THREE.Vector3();

function isVec2(v: unknown): v is Vec2 {
  return (
    Array.isArray(v) &&
    v.length >= 2 &&
    typeof v[0] === 'number' &&
    typeof v[1] === 'number' &&
    Number.isFinite(v[0]) &&
    Number.isFinite(v[1])
  );
}

function isFiniteNum(x: unknown): x is number {
  return typeof x === 'number' && Number.isFinite(x);
}

function computeScale(points: Array<Vec2 | null | undefined>): { cx: number; cy: number; scale: number } {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let validCount = 0;
  for (let i = 0; i < points.length; i++) {
    const pt = points[i];
    if (!isVec2(pt)) continue;
    const [x, y] = pt;
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
    validCount++;
  }
  if (!validCount || !Number.isFinite(minX) || !Number.isFinite(maxX) || !Number.isFinite(minY) || !Number.isFinite(maxY)) {
    return { cx: 0, cy: 0, scale: 1 };
  }
  const cx = (minX + maxX) * 0.5;
  const cy = (minY + maxY) * 0.5;
  const span = Math.max(maxX - minX, maxY - minY, 1e-12);
  const scale = 12.5 / span;
  if (!Number.isFinite(cx) || !Number.isFinite(cy) || !Number.isFinite(scale) || scale <= 0) {
    return { cx: 0, cy: 0, scale: 1 };
  }
  return { cx, cy, scale };
}

function buildLine(
  points: Array<Vec2 | null | undefined>,
  transform: { cx: number; cy: number; scale: number },
  color: string,
  opacity = 0.85,
  yOffset = 0,
  dashed = false,
): THREE.Line | null {
  const valid: Vec2[] = [];
  for (let i = 0; i < points.length; i++) {
    const pt = points[i];
    if (!isVec2(pt)) continue;
    const sx = (pt[0] - transform.cx) * transform.scale;
    const sz = (pt[1] - transform.cy) * transform.scale;
    if (!Number.isFinite(sx) || !Number.isFinite(sz)) continue;
    valid.push([sx, sz]);
  }
  if (valid.length < 2) return null;
  const arr = new Float32Array(valid.length * 3);
  for (let i = 0; i < valid.length; i++) {
    arr[i * 3] = valid[i][0];
    arr[i * 3 + 1] = yOffset;
    arr[i * 3 + 2] = valid[i][1];
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
  const mat = dashed
    ? new THREE.LineDashedMaterial({ color, transparent: true, opacity, dashSize: 0.32, gapSize: 0.2 })
    : new THREE.LineBasicMaterial({ color, transparent: true, opacity });
  const line = new THREE.Line(geo, mat);
  if (dashed) line.computeLineDistances();
  return line;
}

export function OrbitScene({
  series,
  reducedRelative,
  compareMode,
  progress,
  massRatio = 0.05,
  showTrajectories = true,
  showVelocityVectors = false,
  showForceVectors = true,
  showDistanceLine = true,
  showReducedGhost = false,
  showGrid = true,
  cameraPreset = 'perspective',
  autoSpin = false,
  autoAdvanceSpeed = 0,
  className = '',
  onWebGLError,
}: OrbitSceneProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglOk, setWebglOk] = useState(true);
  const onWebGLErrorRef = useRef(onWebGLError);
  onWebGLErrorRef.current = onWebGLError;
  const stateRef = useRef({
    progress,
    internalProgress: progress,
    autoAdvanceSpeed,
    showTrajectories,
    showVelocityVectors,
    showForceVectors,
    showDistanceLine,
    showReducedGhost,
    showGrid,
    autoSpin,
    cameraPreset,
    cameraDirty: false,
  });

  stateRef.current.progress = progress;
  stateRef.current.autoAdvanceSpeed = autoAdvanceSpeed;
  stateRef.current.showTrajectories = showTrajectories;
  stateRef.current.showVelocityVectors = showVelocityVectors;
  stateRef.current.showForceVectors = showForceVectors;
  stateRef.current.showDistanceLine = showDistanceLine;
  stateRef.current.showReducedGhost = showReducedGhost;
  stateRef.current.showGrid = showGrid;
  stateRef.current.autoSpin = autoSpin;
  if (stateRef.current.cameraPreset !== cameraPreset) {
    stateRef.current.cameraPreset = cameraPreset;
    stateRef.current.cameraDirty = true;
  }

  const sceneDataRef = useRef<{
    rebuild?: () => void;
    transform: { cx: number; cy: number; scale: number };
    maxForce: number;
    series: SimulationSeries | null | undefined;
    reducedRelative: Vec2[] | null | undefined;
    compareMode: OrbitSceneProps['compareMode'];
    massRatio: number;
  }>({
    transform: { cx: 0, cy: 0, scale: 1 },
    maxForce: 0,
    series: series,
    reducedRelative,
    compareMode,
    massRatio,
  });

  sceneDataRef.current.series = series;
  sceneDataRef.current.reducedRelative = reducedRelative;
  sceneDataRef.current.compareMode = compareMode;
  sceneDataRef.current.massRatio = massRatio;

  useEffect(() => {
    if (!hasWebGLSupport()) {
      setWebglOk(false);
      onWebGLErrorRef.current?.();
      return;
    }
    const container = mountRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    let scene: THREE.Scene;
    let envDispose: () => void;
    try {
      renderer = createStudioRenderer(container);
      const studio = setupStudioScene(renderer);
      scene = studio.scene;
      envDispose = studio.envDispose;
    } catch {
      setWebglOk(false);
      onWebGLErrorRef.current?.();
      return;
    }

    const camera = new THREE.PerspectiveCamera(
      42,
      (container.clientWidth || 640) / Math.max(1, container.clientHeight || 420),
      0.1,
      200,
    );
    camera.position.set(11.5, 9.2, 13.5);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.minDistance = 4;
    controls.maxDistance = 42;
    controls.maxPolarAngle = Math.PI * 0.49;

    // Cancel scripted camera transition immediately when user grabs the scene
    controls.addEventListener('start', () => {
      stateRef.current.cameraDirty = false;
    });

    const starfield = createStarfield(320, 46);
    scene.add(starfield);

    const grid = createPolarGrid(renderer, 22);
    scene.add(grid);

    const dynamicGroup = new THREE.Group();
    scene.add(dynamicGroup);

    // Core composite actors
    const body1 = createPrimaryBody(0.68);
    const body2 = createSecondaryBody(0.42);
    const barycenter = createBarycenterGimbal(0.28);
    const reducedActor = createReducedParticle(0.36);

    scene.add(body1, body2, barycenter, reducedActor);

    // Vectors
    const vel1 = createVectorArrow('#fcd34d');
    const vel2 = createVectorArrow('#7dd3fc');
    const force1 = createVectorArrow('#fb7185');
    const force2 = createVectorArrow('#fb7185');
    scene.add(vel1.group, vel2.group, force1.group, force2.group);

    // Distance line between body1 and body2
    const distArr = new Float32Array(6);
    const distGeo = new THREE.BufferGeometry();
    distGeo.setAttribute('position', new THREE.BufferAttribute(distArr, 3));
    const distLine = new THREE.Line(
      distGeo,
      new THREE.LineDashedMaterial({
        color: '#94a3b8',
        transparent: true,
        opacity: 0.6,
        dashSize: 0.25,
        gapSize: 0.2,
      }),
    );
    scene.add(distLine);

    // Delta connector in compare mode
    const deltaArr = new Float32Array(6);
    const deltaGeo = new THREE.BufferGeometry();
    deltaGeo.setAttribute('position', new THREE.BufferAttribute(deltaArr, 3));
    const deltaLine = new THREE.Line(
      deltaGeo,
      new THREE.LineBasicMaterial({ color: '#f87171', transparent: true, opacity: 0.9 }),
    );
    scene.add(deltaLine);

    // Track trajectory meshes for visibility toggle
    const trajLines: THREE.Object3D[] = [];
    let ghostLine: THREE.Object3D | null = null;
    let hadData = false;

    const hideAllDynamic = () => {
      body1.visible = false;
      body2.visible = false;
      barycenter.visible = false;
      reducedActor.visible = false;
      distLine.visible = false;
      deltaLine.visible = false;
      vel1.group.visible = false;
      vel2.group.visible = false;
      force1.group.visible = false;
      force2.group.visible = false;
    };

    const rebuild = () => {
      while (dynamicGroup.children.length > 0) {
        const child = dynamicGroup.children.pop()!;
        disposeSceneResources(child);
      }
      trajLines.length = 0;
      ghostLine = null;
      sceneDataRef.current.maxForce = 0;
      stateRef.current.internalProgress = stateRef.current.progress;

      const { series: s, reducedRelative: rr, compareMode: cm, massRatio: mr } = sceneDataRef.current;

      if (cm && Array.isArray(cm.originalRelative) && cm.originalRelative.length > 1) {
        const allPts = [...cm.originalRelative, ...(Array.isArray(cm.reducedRelative) ? cm.reducedRelative : [])];
        const tr = computeScale(allPts);
        sceneDataRef.current.transform = tr;

        const origLine = buildLine(cm.originalRelative, tr, '#38bdf8', 0.95, 0.02);
        const redLine = Array.isArray(cm.reducedRelative)
          ? buildLine(cm.reducedRelative, tr, '#a78bfa', 0.92, 0.14, true)
          : null;
        if (origLine) {
          dynamicGroup.add(origLine);
          trajLines.push(origLine);
        }
        if (redLine) {
          dynamicGroup.add(redLine);
          trajLines.push(redLine);
        }

        body1.scale.setScalar(0.85);
        body2.scale.setScalar(0.82);
        if (!hadData) {
          controls.target.set(0, 0, 0);
          stateRef.current.cameraDirty = true;
        }
        hadData = true;
      } else if (s && Array.isArray(s.r1) && s.r1.length > 1 && Array.isArray(s.r2) && s.r2.length > 1) {
        const comArr = Array.isArray(s.com) ? s.com : [];
        const allPts: Array<Vec2 | null | undefined> = [...s.r1, ...s.r2, ...comArr];
        const tr = computeScale(allPts);
        sceneDataRef.current.transform = tr;

        let peakForce = 0;
        if (Array.isArray(s.force)) {
          for (let i = 0; i < s.force.length; i++) {
            const fv = s.force[i];
            if (isFiniteNum(fv) && fv > peakForce) peakForce = fv;
          }
        }
        sceneDataRef.current.maxForce = peakForce;

        const l1 = buildLine(s.r1, tr, '#f59e0b', 0.85, 0.0);
        const l2 = buildLine(s.r2, tr, '#38bdf8', 0.92, 0.01);
        if (l1) {
          dynamicGroup.add(l1);
          trajLines.push(l1);
        }
        if (l2) {
          dynamicGroup.add(l2);
          trajLines.push(l2);
        }

        if (Array.isArray(rr) && rr.length > 1) {
          const rPts: Array<Vec2 | null> = rr.map((rel, idx) => {
            if (!isVec2(rel)) return null;
            const r2Idx =
              rr.length === s.r2.length
                ? idx
                : Math.min(s.r2.length - 1, Math.round((idx / Math.max(1, rr.length - 1)) * (s.r2.length - 1)));
            const base2 = s.r2[r2Idx];
            if (!isVec2(base2)) return null;
            return [base2[0] + rel[0], base2[1] + rel[1]];
          });
          ghostLine = buildLine(rPts, tr, '#a78bfa', 0.78, 0.16, true);
          if (ghostLine) dynamicGroup.add(ghostLine);
        }

        // Subtle visual mass ratio sizing (clamped for clarity)
        const safeMr = Number.isFinite(mr) && mr > 0 ? mr : 0.05;
        const logRatio = Math.max(0.32, Math.min(1.0, 0.5 + 0.18 * Math.log10(Math.max(safeMr, 1e-4) + 0.08)));
        body1.scale.setScalar(1.0);
        body2.scale.setScalar(logRatio + 0.25);

        if (!hadData) {
          controls.target.set(0, 0, 0);
          stateRef.current.cameraDirty = true;
        }
        hadData = true;
      } else {
        sceneDataRef.current.transform = { cx: 0, cy: 0, scale: 1 };
        hideAllDynamic();
        hadData = false;
      }
    };

    sceneDataRef.current.rebuild = rebuild;
    rebuild();

    // Context loss safety
    const onLost = (e: Event) => {
      e.preventDefault();
      setWebglOk(false);
    };
    const onRestored = () => {
      setWebglOk(true);
    };
    renderer.domElement.addEventListener('webglcontextlost', onLost);
    renderer.domElement.addEventListener('webglcontextrestored', onRestored);

    const onResize = () => {
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (w <= 0 || h <= 0) return;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const ro = new ResizeObserver(onResize);
    ro.observe(container);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    let disposed = false;
    let frameId = 0;
    let frameHandle: { cancel: () => void } | null = null;
    let lastTime = performance.now();

    const applyCameraPreset = (preset: CameraPreset, dt: number) => {
      if (preset === 'top') {
        _targetPos.set(0.01, 20.5, 0.01);
      } else if (preset === 'side') {
        _targetPos.set(0, 3.2, 18.5);
      } else {
        _targetPos.set(11.5, 9.2, 13.5);
      }
      _targetLook.set(0, 0, 0);
      camera.position.x = THREE.MathUtils.damp(camera.position.x, _targetPos.x, 6, dt);
      camera.position.y = THREE.MathUtils.damp(camera.position.y, _targetPos.y, 6, dt);
      camera.position.z = THREE.MathUtils.damp(camera.position.z, _targetPos.z, 6, dt);
      controls.target.lerp(_targetLook, Math.min(1, dt * 6));
      if (camera.position.distanceTo(_targetPos) < 0.08) {
        stateRef.current.cameraDirty = false;
      }
    };

    const tick = () => {
      if (disposed) return;

      try {
        const gl = renderer.getContext();
        if (gl && gl.isContextLost?.()) {
          return;
        }

        const now = performance.now();
        const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) * 0.001));
        lastTime = now;

        const st = stateRef.current;
        const { series: s, reducedRelative: rr, compareMode: cm, transform: tr, maxForce } = sceneDataRef.current;
        if (st.autoAdvanceSpeed > 0) {
          st.internalProgress = (st.internalProgress + dt * st.autoAdvanceSpeed) % 1;
        }
        const activeProgress = st.autoAdvanceSpeed > 0 ? st.internalProgress : st.progress;
        const safeProgress = Number.isFinite(activeProgress) ? Math.min(1, Math.max(0, activeProgress)) : 0;

        grid.visible = st.showGrid;
        for (const l of trajLines) l.visible = st.showTrajectories;
        if (ghostLine) ghostLine.visible = st.showTrajectories && st.showReducedGhost;

        // Gentle ambient rotation of body meshes & gimbal
        body1.rotation.y += dt * 0.25;
        body2.rotation.y += dt * 0.45;
        barycenter.rotation.y -= dt * 0.6;
        reducedActor.rotation.y += dt * 0.7;

        if (st.cameraDirty) {
          applyCameraPreset(st.cameraPreset, dt);
        } else if (st.autoSpin && !isSoftwareGl) {
          const angle = dt * 0.09;
          const x = camera.position.x;
          const z = camera.position.z;
          camera.position.x = x * Math.cos(angle) - z * Math.sin(angle);
          camera.position.z = x * Math.sin(angle) + z * Math.cos(angle);
        }

        if (cm && Array.isArray(cm.originalRelative) && cm.originalRelative.length > 1) {
          const maxIdx = cm.originalRelative.length - 1;
          const idx = Math.min(maxIdx, Math.max(0, Math.round(safeProgress * maxIdx)));
          const orig = cm.originalRelative[idx];
          const red = Array.isArray(cm.reducedRelative) && cm.reducedRelative.length > 0
            ? cm.reducedRelative[Math.min(idx, cm.reducedRelative.length - 1)]
            : null;

          // Origin represents the central total mass M in relative coordinates
          body1.visible = true;
          body1.position.set(0, 0, 0);
          barycenter.visible = true;
          barycenter.position.set(0, 0.02, 0);

          if (isVec2(orig)) {
            body2.visible = true;
            body2.position.set((orig[0] - tr.cx) * tr.scale, 0.02, (orig[1] - tr.cy) * tr.scale);
          } else {
            body2.visible = false;
          }

          if (isVec2(red)) {
            reducedActor.visible = true;
            reducedActor.position.set((red[0] - tr.cx) * tr.scale, 0.14, (red[1] - tr.cy) * tr.scale);
          } else {
            reducedActor.visible = false;
          }

          if (body2.visible && reducedActor.visible) {
            const dPos = deltaGeo.attributes.position as THREE.BufferAttribute;
            dPos.setXYZ(0, body2.position.x, body2.position.y, body2.position.z);
            dPos.setXYZ(1, reducedActor.position.x, reducedActor.position.y, reducedActor.position.z);
            dPos.needsUpdate = true;
            deltaLine.visible = true;
          } else {
            deltaLine.visible = false;
          }

          if (st.showDistanceLine && body2.visible) {
            distLine.visible = true;
            const posAttr = distGeo.attributes.position as THREE.BufferAttribute;
            posAttr.setXYZ(0, 0, 0, 0);
            posAttr.setXYZ(1, body2.position.x, body2.position.y, body2.position.z);
            posAttr.needsUpdate = true;
            distLine.computeLineDistances();
          } else {
            distLine.visible = false;
          }

          vel1.group.visible = false;
          vel2.group.visible = false;
          force1.group.visible = false;
          force2.group.visible = false;
        } else if (s && Array.isArray(s.r1) && s.r1.length > 1 && Array.isArray(s.r2) && s.r2.length > 1) {
          deltaLine.visible = false;
          const maxIdx = Math.min(s.r1.length, s.r2.length) - 1;
          const idx = Math.min(maxIdx, Math.max(0, Math.round(safeProgress * maxIdx)));
          const r1 = s.r1[idx];
          const r2 = s.r2[idx];
          const com = Array.isArray(s.com) ? s.com[Math.min(idx, s.com.length - 1)] : null;
          const v1 = Array.isArray(s.v1) ? s.v1[Math.min(idx, s.v1.length - 1)] : null;
          const v2 = Array.isArray(s.v2) ? s.v2[Math.min(idx, s.v2.length - 1)] : null;

          const hasR1 = isVec2(r1);
          const hasR2 = isVec2(r2);

          if (hasR1) {
            _p1.set((r1[0] - tr.cx) * tr.scale, 0, (r1[1] - tr.cy) * tr.scale);
            body1.visible = true;
            body1.position.copy(_p1);
          } else {
            body1.visible = false;
          }

          if (hasR2) {
            _p2.set((r2[0] - tr.cx) * tr.scale, 0, (r2[1] - tr.cy) * tr.scale);
            body2.visible = true;
            body2.position.copy(_p2);
          } else {
            body2.visible = false;
          }

          if (isVec2(com)) {
            _pc.set((com[0] - tr.cx) * tr.scale, 0.01, (com[1] - tr.cy) * tr.scale);
            barycenter.visible = true;
            barycenter.position.copy(_pc);
          } else {
            barycenter.visible = false;
          }

          if (Array.isArray(rr) && rr.length > 1 && st.showReducedGhost) {
            const ri =
              rr.length === s.r2.length
                ? Math.min(idx, rr.length - 1)
                : Math.min(rr.length - 1, Math.round(safeProgress * (rr.length - 1)));
            const rel = rr[ri];
            if (isVec2(rel) && hasR2) {
              _pr.set((r2[0] + rel[0] - tr.cx) * tr.scale, 0.16, (r2[1] + rel[1] - tr.cy) * tr.scale);
              reducedActor.visible = true;
              reducedActor.position.copy(_pr);
            } else {
              reducedActor.visible = false;
            }
          } else {
            reducedActor.visible = false;
          }

          // Distance line
          if (st.showDistanceLine && hasR1 && hasR2) {
            distLine.visible = true;
            const posAttr = distGeo.attributes.position as THREE.BufferAttribute;
            posAttr.setXYZ(0, _p1.x, _p1.y, _p1.z);
            posAttr.setXYZ(1, _p2.x, _p2.y, _p2.z);
            posAttr.needsUpdate = true;
            distLine.computeLineDistances();
          } else {
            distLine.visible = false;
          }

          // Velocity vectors normalized to visible scale
          if (st.showVelocityVectors && isVec2(v1) && isVec2(v2) && hasR1 && hasR2) {
            const s1 = Math.hypot(v1[0], v1[1]);
            const s2 = Math.hypot(v2[0], v2[1]);
            const speedMax = Math.max(s1, s2, 1e-12);
            _dir.set(v1[0], 0, v1[1]);
            vel1.setVector(_p1, _dir, (s1 / speedMax) * 2.1);
            _dir.set(v2[0], 0, v2[1]);
            vel2.setVector(_p2, _dir, (s2 / speedMax) * 2.1);
          } else {
            vel1.group.visible = false;
            vel2.group.visible = false;
          }

          // Mutual gravitational force arrows (equal and opposite per Newton's 3rd law)
          if (st.showForceVectors && hasR1 && hasR2 && Array.isArray(s.force) && s.force.length > 0) {
            const fCur = s.force[Math.min(idx, s.force.length - 1)];
            const fRatio =
              isFiniteNum(fCur) && maxForce > 0
                ? Math.min(1.85, Math.max(0.75, (fCur / maxForce) * 1.45))
                : 0;
            const sep3 = _p1.distanceTo(_p2);
            if (fRatio > 0 && Number.isFinite(sep3) && sep3 > 1e-4) {
              _dir.subVectors(_p2, _p1);
              force1.setVector(_p1, _dir, Math.min(fRatio, sep3 * 0.42));
              _dir.subVectors(_p1, _p2);
              force2.setVector(_p2, _dir, Math.min(fRatio, sep3 * 0.42));
            } else {
              force1.group.visible = false;
              force2.group.visible = false;
            }
          } else {
            force1.group.visible = false;
            force2.group.visible = false;
          }
        } else {
          hideAllDynamic();
        }

        // Guard camera against accidental NaN propagation
        if (
          !Number.isFinite(camera.position.x) ||
          !Number.isFinite(camera.position.y) ||
          !Number.isFinite(camera.position.z)
        ) {
          camera.position.set(11.5, 9.2, 13.5);
          controls.target.set(0, 0, 0);
        }

        controls.update();
        renderer.render(scene, camera);
      } catch (err) {
        // Keep the render loop alive even if a single frame encounters malformed data
        console.warn('OrbitScene frame skipped:', err);
      } finally {
        if (!disposed) {
          if (isSoftwareGl) {
            frameHandle = afterDraw(renderer, tick);
          } else {
            frameId = requestAnimationFrame(tick);
          }
        }
      }
    };

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      frameHandle?.cancel();
      ro.disconnect();
      controls.dispose();
      renderer.domElement.removeEventListener('webglcontextlost', onLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onRestored);
      disposeSceneResources(scene);
      envDispose();
      renderer.dispose();
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  // Rebuild trajectories cleanly when simulation data changes without tearing down WebGL
  useEffect(() => {
    sceneDataRef.current.rebuild?.();
  }, [series, reducedRelative, compareMode, massRatio]);

  if (!webglOk) {
    return (
      <div
        className={`flex items-center justify-center bg-[#0b1322] text-slate-300 text-sm border border-white/10 rounded-xl ${className}`}
      >
        تعذّر تهيئة العرض ثلاثي الأبعاد (WebGL) في هذا المتصفح.
      </div>
    );
  }

  return <div ref={mountRef} data-testid="orbit-canvas-wrapper" className={`w-full h-full relative ${className}`} />;
}
