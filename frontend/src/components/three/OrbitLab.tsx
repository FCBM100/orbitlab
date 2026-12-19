import * as React from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls, Stars } from '@react-three/drei';
import * as THREE from 'three';
import type { Vec2 } from '../../types';

interface OrbitLabProps {
  series: { r1: Vec2[]; r2: Vec2[]; com: Vec2[] };
  progress: number; // 0..1 (kept for API compatibility)
  playing: boolean;
  scale?: number;
}

const TRAIL_LEN = 200;

function scaleSeries(points: Vec2[], scale: number) {
  return points.map((p) => [p[0] * scale, p[1] * scale, 0] as [number, number, number]);
}

export function OrbitLab({ series, playing, scale = 1 }: OrbitLabProps) {
  const { scene } = useThree();
  const n = Math.max(series.r1.length, 1);

  const r1 = React.useMemo(() => scaleSeries(series.r1, scale), [series.r1, scale]);
  const r2 = React.useMemo(() => scaleSeries(series.r2, scale), [series.r2, scale]);
  const com = React.useMemo(() => scaleSeries(series.com, scale), [series.com, scale]);

  const body1Ref = React.useRef<THREE.Mesh | null>(null);
  const body2Ref = React.useRef<THREE.Mesh | null>(null);
  const comRef = React.useRef<THREE.Mesh | null>(null);
  const trail1Ref = React.useRef<THREE.Line | null>(null);
  const trail2Ref = React.useRef<THREE.Line | null>(null);
  const pos1 = React.useRef(new Float32Array(TRAIL_LEN * 3));
  const pos2 = React.useRef(new Float32Array(TRAIL_LEN * 3));

  // Create trails imperatively and add to scene
  React.useEffect(() => {
    const makeTrail = (color: number) => {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(TRAIL_LEN * 3), 3));
      const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.22 });
      const line = new THREE.Line(geo, mat);
      scene.add(line);
      return { line, geo, mat };
    };

    const t1 = makeTrail(0xfb923c);
    const t2 = makeTrail(0xcbd5e1);
    trail1Ref.current = t1.line;
    trail2Ref.current = t2.line;

    return () => {
      scene.remove(t1.line);
      scene.remove(t2.line);
      t1.geo.dispose();
      t1.mat.dispose();
      t2.geo.dispose();
      t2.mat.dispose();
    };
  }, [scene]);

  let maxAbs = 1;
  for (const p of r1) maxAbs = Math.max(maxAbs, Math.abs(p[0]), Math.abs(p[1]));
  for (const p of r2) maxAbs = Math.max(maxAbs, Math.abs(p[0]), Math.abs(p[1]));
  const camDist = Math.max(6, maxAbs * 1.15);

  useFrame((state) => {
    const t = state.clock.getElapsedTime();
    const speed = playing ? 0.5 : 0;
    const phase = ((t * speed) % n) / Math.max(n - 1, 1);
    const i = Math.min(Math.floor(phase * (n - 1)), n - 1);

    const [x1, y1] = r1[i];
    const [x2, y2] = r2[i];
    const [xc, yc] = com[i];

    if (body1Ref.current) body1Ref.current.position.set(x1, y1, 0);
    if (body2Ref.current) body2Ref.current.position.set(x2, y2, 0);
    if (comRef.current) comRef.current.position.set(xc, yc, 0);

    const p1 = pos1.current;
    p1.copyWithin(3, 0);
    p1[0] = x1; p1[1] = y1; p1[2] = 0;
    const p2 = pos2.current;
    p2.copyWithin(3, 0);
    p2[0] = x2; p2[1] = y2; p2[2] = 0;

    const g1 = trail1Ref.current?.geometry as THREE.BufferGeometry | undefined;
    if (g1) {
      g1.setAttribute('position', new THREE.BufferAttribute(p1, 3));
      g1.attributes.position.needsUpdate = true;
      g1.computeBoundingSphere();
    }
    const g2 = trail2Ref.current?.geometry as THREE.BufferGeometry | undefined;
    if (g2) {
      g2.setAttribute('position', new THREE.BufferAttribute(p2, 3));
      g2.attributes.position.needsUpdate = true;
      g2.computeBoundingSphere();
    }
  });

  return (
    <div className="relative w-full h-[520px] rounded-[22px] overflow-hidden border border-line bg-[var(--color-canvas-2)] shadow-card">
      <Canvas
        camera={{ position: [0, 0, camDist], fov: 45, near: 0.1, far: Math.max(100, camDist * 4) }}
        shadows
        className="absolute inset-0 w-full h-full block"
      >
        <ambientLight intensity={0.25} />
        <pointLight position={[camDist, camDist, camDist]} intensity={0.9} color="#ffffff" />
        <Stars radius={Math.max(120, camDist * 2)} depth={60} count={260} factor={3} saturation={0} fade speed={1} />
        <OrbitControls enableZoom enablePan autoRotate={playing} makeDefault />

        <mesh ref={body1Ref}>
          <sphereGeometry args={[0.7, 28, 28]} />
          <meshBasicMaterial color={0xfb923c} />
        </mesh>
        <mesh ref={body2Ref}>
          <sphereGeometry args={[0.5, 26, 26]} />
          <meshBasicMaterial color={0xcbd5e1} />
        </mesh>
        <mesh ref={comRef}>
          <boxGeometry args={[0.25, 0.25, 0.25]} />
          <meshBasicMaterial color={0x34d399} />
        </mesh>
      </Canvas>
    </div>
  );
}
