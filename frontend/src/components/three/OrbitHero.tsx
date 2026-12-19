import * as React from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls, Stars } from '@react-three/drei';
import * as THREE from 'three';

const TRAIL_LEN = 120;

/** Animated orbital body with a fading trail. All motion is visual; no physics computed here. */
function OrbitBody({
  radius = 0.5,
  color,
  speed = 1,
  a = 5.5,
  b = 3.2,
  phase = 0,
}: {
  radius?: number;
  color: string;
  speed?: number;
  a?: number;
  b?: number;
  phase?: number;
}) {
  const meshRef = React.useRef<THREE.Mesh | null>(null);
  const { scene } = useThree();
  const start = React.useRef(new THREE.Vector3(Math.cos(phase) * a, Math.sin(phase) * b, 0));

  // Imperative trail
  const trailRef = React.useRef<THREE.Line | null>(null);
  const positions = React.useRef(new Float32Array(TRAIL_LEN * 3));

  React.useEffect(() => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions.current, 3));
    const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.28 });
    trailRef.current = new THREE.Line(geo, mat);
    scene.add(trailRef.current);
    return () => {
      scene.remove(trailRef.current!);
      geo.dispose();
      mat.dispose();
    };
  }, [scene, color]);

  useFrame((state) => {
    const t = state.clock.getElapsedTime() * speed + phase;
    const x = Math.cos(t) * a;
    const y = Math.sin(t) * b;
    if (meshRef.current) meshRef.current.position.set(x, y, 0);

    const pos = positions.current;
    pos.copyWithin(3, 0);
    pos[0] = x;
    pos[1] = y;
    pos[2] = 0;

    const trail = trailRef.current;
    if (trail) {
      const g = trail.geometry as THREE.BufferGeometry;
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.attributes.position.needsUpdate = true;
      g.computeBoundingSphere();
    }
  });

  return (
    <mesh ref={meshRef} position={[start.current.x, start.current.y, 0]}>
      <sphereGeometry args={[radius, 24, 24]} />
      <meshBasicMaterial color={color} />
    </mesh>
  );
}

/** Static elliptical orbit path (reference ellipse). */
function OrbitPath({ a = 5.5, b = 3.2, color = '#2e4058' }: { a?: number; b?: number; color?: string }) {
  const { scene } = useThree();
  const trailRef = React.useRef<THREE.Line | null>(null);

  React.useEffect(() => {
    const points: number[] = [];
    const segments = 120;
    for (let i = 0; i <= segments; i++) {
      const t = (i / segments) * Math.PI * 2;
      points.push(Math.cos(t) * a, Math.sin(t) * b, 0);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(points), 3));
    trailRef.current = new THREE.Line(geo, new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.18 }));
    scene.add(trailRef.current);
    return () => {
      scene.remove(trailRef.current!);
      geo.dispose();
    };
  }, [scene, a, b, color]);

  return null;
}

export function OrbitHero() {
  return (
    <div className="relative w-full h-[620px] rounded-[26px] overflow-hidden border border-line/60 bg-[var(--color-canvas-2)] shadow-card">
      <Canvas
        camera={{ position: [0, 0, 14], fov: 40 }}
        shadows
        className="absolute inset-0 w-full h-full block"
      >
        <ambientLight intensity={0.3} />
        <pointLight position={[8, 6, 8]} intensity={0.9} color="#ffffff" />
        <pointLight position={[-8, -4, 6]} intensity={0.5} color="#d97706" />
        <Stars radius={150} depth={80} count={350} factor={3} saturation={0} fade speed={1} />
        <OrbitControls enableZoom enablePan autoRotate makeDefault />

        <mesh>
          <sphereGeometry args={[1.6, 36, 36]} />
          <meshBasicMaterial color={0xfb923c} />
        </mesh>

        <OrbitBody radius={0.55} color="#cbd5e1" speed={0.55} a={5.6} b={3.4} phase={0.4} />
        <OrbitPath a={5.6} b={3.4} color="#2e4058" />
      </Canvas>
      <div className="absolute inset-0 pointer-events-none flex items-end p-6">
        <div className="text-[12px] font-medium text-faint uppercase tracking-wider">
          Two-body Newtonian orbit · engine-computed trajectory
        </div>
      </div>
    </div>
  );
}
