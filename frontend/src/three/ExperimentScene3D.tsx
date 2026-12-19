import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { ExperimentResult } from '../types';
import { createBarycenterGimbal, createPrimaryBody, createSecondaryBody, createVectorArrow } from './models';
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

interface ExperimentScene3DProps {
  experiment: ExperimentResult | null;
  experimentId: string;
  playing?: boolean;
  className?: string;
}

const SOLVER_COLORS: Record<string, string> = {
  euler: '#f87171',
  verlet: '#fbbf24',
  rk4: '#38bdf8',
  dop853: '#34d399',
};

function makeRibbon(points: THREE.Vector3[], color: string, heightBase = 0, opacity = 0.85): THREE.Group {
  const grp = new THREE.Group();
  const curve = new THREE.CatmullRomCurve3(points);
  const tubeGeo = new THREE.TubeGeometry(curve, Math.max(40, points.length * 2), 0.08, 10, false);
  const tubeMat = new THREE.MeshStandardMaterial({
    color,
    emissive: color,
    emissiveIntensity: 0.32,
    roughness: 0.32,
    metalness: 0.45,
  });
  grp.add(new THREE.Mesh(tubeGeo, tubeMat));

  // Translucent curtain down to base plane
  if (points.length >= 2) {
    const verts: number[] = [];
    for (let i = 0; i < points.length - 1; i++) {
      const a = points[i];
      const b = points[i + 1];
      verts.push(
        a.x, heightBase, a.z,
        b.x, heightBase, b.z,
        b.x, b.y, b.z,
        a.x, heightBase, a.z,
        b.x, b.y, b.z,
        a.x, a.y, a.z,
      );
    }
    const wallGeo = new THREE.BufferGeometry();
    wallGeo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    wallGeo.computeVertexNormals();
    const wallMat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: opacity * 0.24,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    grp.add(new THREE.Mesh(wallGeo, wallMat));
  }
  return grp;
}

export function ExperimentScene3D({
  experiment,
  experimentId,
  playing = true,
  className = '',
}: ExperimentScene3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglOk, setWebglOk] = useState(true);
  const playingRef = useRef(playing);
  playingRef.current = playing;

  const dataRef = useRef<{
    rebuild?: () => void;
    experiment: ExperimentResult | null;
    experimentId: string;
  }>({ experiment, experimentId });
  dataRef.current.experiment = experiment;
  dataRef.current.experimentId = experimentId;

  useEffect(() => {
    if (!hasWebGLSupport()) {
      setWebglOk(false);
      return;
    }
    const container = mountRef.current;
    if (!container) return;

    const renderer = createStudioRenderer(container);
    const { scene, envDispose } = setupStudioScene(renderer);

    const camera = new THREE.PerspectiveCamera(
      44,
      (container.clientWidth || 640) / Math.max(1, container.clientHeight || 400),
      0.1,
      200,
    );
    camera.position.set(11.5, 8.8, 12.8);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.minDistance = 5;
    controls.maxDistance = 38;
    controls.maxPolarAngle = Math.PI * 0.49;

    scene.add(createStarfield(240, 44));
    scene.add(createPolarGrid(renderer, 20));

    const stage = new THREE.Group();
    scene.add(stage);

    const animatables: Array<(t: number) => void> = [];

    const rebuild = () => {
      while (stage.children.length > 0) {
        const c = stage.children.pop()!;
        disposeSceneResources(c);
      }
      animatables.length = 0;

      const exp = dataRef.current.experiment;
      const id = dataRef.current.experimentId;

      if (!exp || !exp.series.length) {
        // Minimal clean geometric stand-in before first run
        const star = createPrimaryBody(0.65);
        const planet = createSecondaryBody(0.36);
        const com = createBarycenterGimbal(0.24);
        stage.add(star, planet, com);
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(4.6, 0.03, 8, 96),
          new THREE.MeshBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.45 }),
        );
        ring.rotation.x = Math.PI / 2;
        stage.add(ring);
        animatables.push((t) => {
          star.position.set(-Math.cos(t * 0.45) * 0.7, 0.05, -Math.sin(t * 0.45) * 0.7);
          planet.position.set(Math.cos(t * 0.45) * 4.6, 0.05, Math.sin(t * 0.45) * 4.6);
          com.rotation.y = t * 0.7;
        });
        return;
      }

      if (id === 'reduced-mass-ratio') {
        const s = exp.series[0]; // mu / M vs m2/m1
        const pts: THREE.Vector3[] = [];
        for (let i = 0; i < s.x.length; i++) {
          const lx = Math.log10(Math.max(s.x[i], 1e-12));
          const x = ((lx - Math.log10(Math.max(s.x[0], 1e-12))) / Math.max(1e-6, Math.log10(Math.max(s.x[s.x.length - 1], 1e-12)) - Math.log10(Math.max(s.x[0], 1e-12))) - 0.5) * 13;
          const y = (s.y[i] / 0.25) * 4.5 + 0.15;
          pts.push(new THREE.Vector3(x, y, -1.6));
        }
        stage.add(makeRibbon(pts, '#f59e0b', 0, 0.92));

        // Second ribbon for mu / m2
        const s2 = exp.series[1];
        if (s2) {
          const pts2: THREE.Vector3[] = s2.x.map((xv, i) => {
            const lx = Math.log10(Math.max(xv, 1e-12));
            const x = ((lx - Math.log10(Math.max(s2.x[0], 1e-12))) / Math.max(1e-6, Math.log10(Math.max(s2.x[s2.x.length - 1], 1e-12)) - Math.log10(Math.max(s2.x[0], 1e-12))) - 0.5) * 13;
            const y = Math.min(1, s2.y[i]) * 4.2 + 0.15;
            return new THREE.Vector3(x, y, 1.8);
          });
          stage.add(makeRibbon(pts2, '#38bdf8', 0, 0.85));
        }

        // Peak marker at exact equal-mass ratio (m2/m1 = 1, mu/M = 0.25)
        const minL = Math.log10(Math.max(s.x[0], 1e-12));
        const maxL = Math.log10(Math.max(s.x[s.x.length - 1], 1e-12));
        const peak = createBarycenterGimbal(0.38);
        if (0 >= minL && 0 <= maxL) {
          const peakX = ((0 - minL) / Math.max(1e-6, maxL - minL) - 0.5) * 13;
          peak.position.set(peakX, 4.65, -1.6);
          stage.add(peak);
        }

        // Moving probe spheres along mu/M curve
        const probe = createSecondaryBody(0.32);
        stage.add(probe);
        const curve = new THREE.CatmullRomCurve3(pts);
        animatables.push((t) => {
          const u = (Math.sin(t * 0.45) + 1) * 0.5;
          probe.position.copy(curve.getPointAt(u));
          peak.rotation.y = t * 0.9;
        });
      } else if (id === 'force-separation') {
        // 3D Gravitational Potential Funnel (-1/r) + radial force arrows
        const rings = 28;
        const segs = 48;
        const geo = new THREE.PlaneGeometry(14, 14, rings, segs);
        const pos = geo.attributes.position as THREE.BufferAttribute;
        const colors: number[] = [];
        const cNear = new THREE.Color('#f59e0b');
        const cMid = new THREE.Color('#38bdf8');
        const cFar = new THREE.Color('#1e293b');
        const _c = new THREE.Color();

        for (let i = 0; i < pos.count; i++) {
          const x = pos.getX(i);
          const y = pos.getY(i);
          const r = Math.hypot(x, y);
          const depth = -5.2 / Math.max(0.95, r * 0.85 + 0.65);
          pos.setZ(i, depth + 2.8);
          const tVal = Math.min(1, r / 7.2);
          if (tVal < 0.45) _c.lerpColors(cNear, cMid, tVal / 0.45);
          else _c.lerpColors(cMid, cFar, (tVal - 0.45) / 0.55);
          colors.push(_c.r, _c.g, _c.b);
        }
        geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
        geo.computeVertexNormals();

        const funnel = new THREE.Mesh(
          geo,
          new THREE.MeshStandardMaterial({
            vertexColors: true,
            wireframe: true,
            roughness: 0.4,
            metalness: 0.3,
          }),
        );
        funnel.rotation.x = -Math.PI / 2;
        stage.add(funnel);

        const core = createPrimaryBody(0.65);
        core.position.set(0, -1.8, 0);
        stage.add(core);

        // Radial 1/r^2 force arrows at 8 azimuths and 2 radii
        for (let a = 0; a < 8; a++) {
          const ang = (a / 8) * Math.PI * 2;
          const innerArrow = createVectorArrow('#f59e0b');
          innerArrow.setVector(
            new THREE.Vector3(Math.cos(ang) * 2.5, 1.35, Math.sin(ang) * 2.5),
            new THREE.Vector3(-Math.cos(ang), -0.32, -Math.sin(ang)),
            1.45,
          );
          stage.add(innerArrow.group);

          const outerArrow = createVectorArrow('#38bdf8');
          outerArrow.setVector(
            new THREE.Vector3(Math.cos(ang) * 5.2, 2.0, Math.sin(ang) * 5.2),
            new THREE.Vector3(-Math.cos(ang), -0.15, -Math.sin(ang)),
            0.55,
          );
          stage.add(outerArrow.group);
        }

        const orbiter = createSecondaryBody(0.32);
        stage.add(orbiter);
        animatables.push((t) => {
          core.rotation.y = t * 0.35;
          const rad = 2.8 + Math.sin(t * 0.45) * 1.6;
          const ang = t * (3.2 / rad);
          orbiter.position.set(Math.cos(ang) * rad, -5.2 / Math.max(0.95, rad * 0.85 + 0.65) + 3.25, Math.sin(ang) * rad);
        });
      } else if (id === 'velocity-orbit') {
        // Real nested 3D conic sections: circular, elliptical, parabolic, hyperbolic
        const sun = createPrimaryBody(0.62);
        stage.add(sun);

        const conicSpecs = [
          { e: 0.0, p: 3.1, color: '#34d399', y: 0.0, span: Math.PI * 2, speed: 1.0 },
          { e: 0.55, p: 3.1, color: '#38bdf8', y: 0.35, span: Math.PI * 2, speed: 0.72 },
          { e: 1.0, p: 3.1, color: '#fbbf24', y: 0.7, span: 1.95, speed: 0.48 },
          { e: 1.45, p: 3.1, color: '#f87171', y: 1.05, span: 1.55, speed: 0.42 },
        ];

        const tracers: Array<{ mesh: THREE.Object3D; pts: THREE.Vector3[]; speed: number }> = [];
        for (const spec of conicSpecs) {
          const pts: THREE.Vector3[] = [];
          const count = 80;
          for (let i = 0; i <= count; i++) {
            const th =
              spec.e < 1
                ? (i / count) * Math.PI * 2
                : -spec.span + (2 * spec.span * i) / count;
            const denom = 1 + spec.e * Math.cos(th);
            if (denom <= 0.08) continue;
            const r = Math.min(8.2, spec.p / denom);
            pts.push(new THREE.Vector3(Math.cos(th) * r, spec.y, Math.sin(th) * r));
          }
          if (pts.length > 2) {
            const curve = new THREE.CatmullRomCurve3(pts);
            const geo = new THREE.TubeGeometry(curve, 96, 0.055, 8, spec.e < 1);
            const mat = new THREE.MeshStandardMaterial({
              color: spec.color,
              emissive: spec.color,
              emissiveIntensity: 0.35,
              roughness: 0.3,
              metalness: 0.5,
            });
            stage.add(new THREE.Mesh(geo, mat));

            const tracer = new THREE.Mesh(
              new THREE.SphereGeometry(0.19, 16, 16),
              new THREE.MeshStandardMaterial({ color: spec.color, emissive: spec.color, emissiveIntensity: 0.65 }),
            );
            stage.add(tracer);
            tracers.push({ mesh: tracer, pts, speed: spec.speed });
          }
        }
        animatables.push((t) => {
          sun.rotation.y = t * 0.25;
          for (const tr of tracers) {
            const u = ((t * tr.speed * 0.22) % 1 + 1) % 1;
            const idx = Math.floor(u * (tr.pts.length - 1));
            tr.mesh.position.copy(tr.pts[idx]);
          }
        });
      } else if (id === 'energy-conservation' || id === 'angular-momentum' || id === 'integrator-comparison') {
        // 3D time-stacked logarithmic error ribbons comparing all solvers
        const count = exp.series.length;
        const zSpan = 6.8;
        const allLogVals: number[] = [];
        for (const s of exp.series) {
          for (const v of s.y) {
            allLogVals.push(Math.log10(Math.max(Math.abs(v), 1e-16)));
          }
        }
        const minL = Math.min(...allLogVals);
        const maxL = Math.max(...allLogVals, minL + 1);

        exp.series.forEach((s, si) => {
          const z = count === 1 ? 0 : (si / (count - 1) - 0.5) * zSpan;
          const color = SOLVER_COLORS[s.label.toLowerCase()] ?? '#38bdf8';
          const stride = Math.max(1, Math.floor(s.x.length / 48));
          const pts: THREE.Vector3[] = [];
          for (let i = 0; i < s.x.length; i += stride) {
            const x = (i / Math.max(1, s.x.length - 1) - 0.5) * 12.6;
            const lv = Math.log10(Math.max(Math.abs(s.y[i]), 1e-16));
            const h = ((lv - minL) / (maxL - minL)) * 5.2 + 0.2;
            pts.push(new THREE.Vector3(x, h, z));
          }
          if (pts.length >= 2) stage.add(makeRibbon(pts, color, 0, 0.85));
        });

        if (id === 'angular-momentum') {
          const plane = new THREE.Mesh(
            new THREE.RingGeometry(1.2, 4.6, 64),
            new THREE.MeshBasicMaterial({ color: '#34d399', transparent: true, opacity: 0.08, side: THREE.DoubleSide, depthWrite: false }),
          );
          plane.rotation.x = -Math.PI / 2;
          stage.add(plane);
          const lVec = createVectorArrow('#34d399');
          lVec.setVector(new THREE.Vector3(0, 0.1, 0), new THREE.Vector3(0, 1, 0), 4.6);
          stage.add(lVec.group);
        }

        animatables.push((t) => {
          stage.rotation.y = Math.sin(t * 0.18) * 0.1;
        });
      } else if (id === 'timestep-sensitivity') {
        // 3D Log-Log Convergence Slopes
        const allX = exp.series.flatMap((s) => s.x.map((v) => Math.log10(Math.max(v, 1e-12))));
        const allY = exp.series.flatMap((s) => s.y.map((v) => Math.log10(Math.max(v, 1e-12))));
        const minX = Math.min(...allX);
        const maxX = Math.max(...allX, minX + 0.1);
        const minY = Math.min(...allY);
        const maxY = Math.max(...allY, minY + 0.1);

        exp.series.forEach((s, si) => {
          const z = (si / Math.max(1, exp.series.length - 1) - 0.5) * 5.2;
          const color = SOLVER_COLORS[s.label.toLowerCase()] ?? '#38bdf8';
          const pts = s.x.map((xv, i) => {
            const x = ((Math.log10(Math.max(xv, 1e-12)) - minX) / (maxX - minX) - 0.5) * 11.5;
            const y = ((Math.log10(Math.max(s.y[i], 1e-12)) - minY) / (maxY - minY)) * 5.0 + 0.3;
            return new THREE.Vector3(x, y, z);
          });
          if (pts.length >= 2) stage.add(makeRibbon(pts, color, 0, 0.9));

          for (const p of pts) {
            const node = new THREE.Mesh(
              new THREE.SphereGeometry(0.18, 16, 16),
              new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.55 }),
            );
            node.position.copy(p);
            stage.add(node);
          }
        });
        animatables.push((t) => {
          stage.rotation.y = Math.sin(t * 0.2) * 0.08;
        });
      } else if (id === 'extreme-ratio') {
        // Animated binary pair smoothly sweeping mass ratio to show barycenter sliding inside m1
        const star = createPrimaryBody(0.85);
        const planet = createSecondaryBody(0.32);
        const com = createBarycenterGimbal(0.3);
        stage.add(star, planet, com);

        const rail = new THREE.Mesh(
          new THREE.CylinderGeometry(0.03, 0.03, 10, 8),
          new THREE.MeshBasicMaterial({ color: '#64748b', transparent: true, opacity: 0.45 }),
        );
        rail.rotation.z = Math.PI / 2;
        stage.add(rail);

        const orbit1 = new THREE.Mesh(
          new THREE.TorusGeometry(2.5, 0.025, 8, 64),
          new THREE.MeshBasicMaterial({ color: '#f59e0b', transparent: true, opacity: 0.45 }),
        );
        orbit1.rotation.x = Math.PI / 2;
        stage.add(orbit1);

        const orbit2 = new THREE.Mesh(
          new THREE.TorusGeometry(2.5, 0.025, 8, 64),
          new THREE.MeshBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.45 }),
        );
        orbit2.rotation.x = Math.PI / 2;
        stage.add(orbit2);

        animatables.push((t) => {
          const frac = 0.03 + 0.47 * ((Math.sin(t * 0.35) + 1) * 0.5); // m2/(m1+m2) from 0.03 to 0.5
          const sep = 6.2;
          const r1 = sep * frac;
          const r2 = sep * (1 - frac);
          const ang = t * 0.7;
          star.position.set(-Math.cos(ang) * r1, 0, -Math.sin(ang) * r1);
          planet.position.set(Math.cos(ang) * r2, 0, Math.sin(ang) * r2);
          planet.scale.setScalar(0.55 + frac * 1.65);
          orbit1.scale.setScalar(Math.max(0.08, r1 / 2.5));
          orbit2.scale.setScalar(Math.max(0.15, r2 / 2.5));
          com.rotation.y = t * 0.85;
          rail.rotation.y = -ang;
          rail.position.set((star.position.x + planet.position.x) * 0.5, 0, (star.position.z + planet.position.z) * 0.5);
          rail.scale.set(1, sep / 10, 1);
        });
      }
    };

    dataRef.current.rebuild = rebuild;
    rebuild();

    const onResize = () => {
      const w = container.clientWidth || 640;
      const h = Math.max(1, container.clientHeight || 400);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const ro = new ResizeObserver(onResize);
    ro.observe(container);

    const onLost = (e: Event) => {
      e.preventDefault();
      setWebglOk(false);
    };
    const onRestored = () => setWebglOk(true);
    renderer.domElement.addEventListener('webglcontextlost', onLost);
    renderer.domElement.addEventListener('webglcontextrestored', onRestored);

    if (!isSoftwareGl) renderer.compile(scene, camera);

    let disposed = false;
    let frameId = 0;
    let frameHandle: { cancel: () => void } | null = null;
    let simTime = 0;
    let lastNow = performance.now();

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, (now - lastNow) * 0.001);
      lastNow = now;
      if (playingRef.current) simTime += dt;
      for (const fn of animatables) fn(simTime);
      controls.update();
      renderer.render(scene, camera);
      if (isSoftwareGl) frameHandle = afterDraw(renderer, tick);
      else frameId = requestAnimationFrame(tick);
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

  useEffect(() => {
    dataRef.current.rebuild?.();
  }, [experiment, experimentId]);

  if (!webglOk) {
    return (
      <div className={`flex items-center justify-center bg-[#0b1322] text-slate-300 text-sm border border-white/10 rounded-xl ${className}`}>
        تعذّر تهيئة العرض ثلاثي الأبعاد (WebGL) في هذا المتصفح.
      </div>
    );
  }

  return <div ref={mountRef} className={`w-full h-full relative ${className}`} />;
}
