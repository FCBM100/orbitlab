import * as THREE from 'three';
import { createPlanetTexture, createSolarTexture } from './runtime';

/**
 * Composite 5-part procedural Primary Body (m1 - Solar Amber)
 * Layers: photosphere core, inner plasma shell, outer corona rim, equatorial gimbal ring, polar axis pins.
 */
export function createPrimaryBody(radius = 0.72): THREE.Group {
  const group = new THREE.Group();
  const tex = createSolarTexture();

  const core = new THREE.Mesh(
    new THREE.SphereGeometry(radius, 36, 36),
    new THREE.MeshStandardMaterial({
      map: tex,
      color: '#fef3c7',
      emissive: '#f59e0b',
      emissiveIntensity: 0.72,
      roughness: 0.35,
      metalness: 0.08,
    }),
  );
  core.castShadow = true;
  group.add(core);

  const halo = new THREE.Mesh(
    new THREE.SphereGeometry(radius * 1.18, 28, 28),
    new THREE.MeshBasicMaterial({
      color: '#f59e0b',
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
      side: THREE.BackSide,
    }),
  );
  halo.renderOrder = 2;
  group.add(halo);

  const outerGlow = new THREE.Mesh(
    new THREE.SphereGeometry(radius * 1.38, 24, 24),
    new THREE.MeshBasicMaterial({
      color: '#fb923c',
      transparent: true,
      opacity: 0.06,
      depthWrite: false,
      side: THREE.BackSide,
    }),
  );
  outerGlow.renderOrder = 3;
  group.add(outerGlow);

  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(radius * 1.48, radius * 0.032, 12, 64),
    new THREE.MeshStandardMaterial({
      color: '#d97706',
      metalness: 0.85,
      roughness: 0.25,
    }),
  );
  ring.rotation.x = Math.PI / 2;
  group.add(ring);

  const pinGeo = new THREE.CylinderGeometry(radius * 0.025, radius * 0.025, radius * 2.45, 10);
  const pinMat = new THREE.MeshStandardMaterial({ color: '#fde68a', metalness: 0.7, roughness: 0.3 });
  const pin = new THREE.Mesh(pinGeo, pinMat);
  group.add(pin);

  // Subtle internal warm light that tints the orbiting body
  const glowLight = new THREE.PointLight('#fbbf24', 1.4, 18, 1.5);
  group.add(glowLight);

  return group;
}

/**
 * Composite 4-part procedural Secondary Body (m2 - Ice Cyan)
 * Layers: textured planetary sphere, atmospheric rim shell, inclined calibration ring, north/south cap nodes.
 */
export function createSecondaryBody(radius = 0.42): THREE.Group {
  const group = new THREE.Group();
  const tex = createPlanetTexture();

  const planet = new THREE.Mesh(
    new THREE.SphereGeometry(radius, 32, 32),
    new THREE.MeshStandardMaterial({
      map: tex,
      roughness: 0.42,
      metalness: 0.12,
      emissive: '#0284c7',
      emissiveIntensity: 0.18,
    }),
  );
  planet.castShadow = true;
  planet.receiveShadow = true;
  group.add(planet);

  const atmosphere = new THREE.Mesh(
    new THREE.SphereGeometry(radius * 1.15, 24, 24),
    new THREE.MeshBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.18,
      depthWrite: false,
      side: THREE.BackSide,
    }),
  );
  atmosphere.renderOrder = 2;
  group.add(atmosphere);

  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(radius * 1.45, radius * 0.04, 10, 48),
    new THREE.MeshStandardMaterial({
      color: '#7dd3fc',
      metalness: 0.8,
      roughness: 0.22,
    }),
  );
  ring.rotation.x = Math.PI / 2;
  group.add(ring);

  const collar = new THREE.Mesh(
    new THREE.TorusGeometry(radius * 1.24, radius * 0.025, 8, 36),
    new THREE.MeshStandardMaterial({
      color: '#e0f2fe',
      metalness: 0.75,
      roughness: 0.35,
    }),
  );
  collar.rotation.z = Math.PI / 3;
  group.add(collar);

  return group;
}

/**
 * Composite 5-part Precision Barycenter Gimbal (Center of Mass R)
 */
export function createBarycenterGimbal(scale = 0.28): THREE.Group {
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color: '#34d399',
    emissive: '#10b981',
    emissiveIntensity: 0.55,
    metalness: 0.85,
    roughness: 0.22,
  });

  const core = new THREE.Mesh(new THREE.OctahedronGeometry(scale * 0.55, 0), mat);
  group.add(core);

  const ringA = new THREE.Mesh(new THREE.TorusGeometry(scale * 1.05, scale * 0.06, 10, 40), mat);
  ringA.rotation.x = Math.PI / 2;
  group.add(ringA);

  const ringB = new THREE.Mesh(new THREE.TorusGeometry(scale * 1.35, scale * 0.045, 8, 40), mat);
  ringB.rotation.y = Math.PI / 4;
  group.add(ringB);

  const axisGeo = new THREE.CylinderGeometry(scale * 0.04, scale * 0.04, scale * 3.1, 8);
  const axisX = new THREE.Mesh(axisGeo, mat);
  axisX.rotation.z = Math.PI / 2;
  group.add(axisX);

  const axisZ = new THREE.Mesh(axisGeo, mat);
  axisZ.rotation.x = Math.PI / 2;
  group.add(axisZ);

  return group;
}

/**
 * Composite 3-part Reduced-Mass Virtual Particle (μ)
 */
export function createReducedParticle(radius = 0.34): THREE.Group {
  const group = new THREE.Group();
  const core = new THREE.Mesh(
    new THREE.IcosahedronGeometry(radius * 0.72, 1),
    new THREE.MeshStandardMaterial({
      color: '#c4b5fd',
      emissive: '#7c3aed',
      emissiveIntensity: 0.5,
      roughness: 0.28,
      metalness: 0.65,
      transparent: true,
      opacity: 0.88,
    }),
  );
  group.add(core);

  const wire = new THREE.Mesh(
    new THREE.IcosahedronGeometry(radius * 1.02, 1),
    new THREE.MeshBasicMaterial({
      color: '#a78bfa',
      wireframe: true,
      transparent: true,
      opacity: 0.55,
    }),
  );
  group.add(wire);

  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(radius * 1.35, radius * 0.04, 8, 40),
    new THREE.MeshBasicMaterial({ color: '#ddd6fe', transparent: true, opacity: 0.6 }),
  );
  ring.rotation.x = Math.PI / 2;
  group.add(ring);

  return group;
}

/**
 * Reusable 3D Vector Arrow (shaft + cone tip) aligned along +Y at length 1.
 */
export function createVectorArrow(color: string): {
  group: THREE.Group;
  setVector: (origin: THREE.Vector3, dir: THREE.Vector3, length: number) => void;
} {
  const group = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ color });

  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 1, 8), mat);
  shaft.position.y = 0.5;
  group.add(shaft);

  const head = new THREE.Mesh(new THREE.ConeGeometry(0.095, 0.28, 12), mat);
  head.position.y = 1.0;
  group.add(head);

  const up = new THREE.Vector3(0, 1, 0);
  const _dir = new THREE.Vector3();
  const _quat = new THREE.Quaternion();

  const setVector = (origin: THREE.Vector3, dir: THREE.Vector3, length: number) => {
    if (
      !Number.isFinite(length) ||
      length < 0.06 ||
      !Number.isFinite(origin.x) ||
      !Number.isFinite(origin.y) ||
      !Number.isFinite(origin.z) ||
      !Number.isFinite(dir.x) ||
      !Number.isFinite(dir.y) ||
      !Number.isFinite(dir.z) ||
      dir.lengthSq() < 1e-12
    ) {
      group.visible = false;
      return;
    }
    group.visible = true;
    group.position.copy(origin);
    _dir.copy(dir).normalize();
    _quat.setFromUnitVectors(up, _dir);
    group.quaternion.copy(_quat);
    const shaftLen = Math.max(0.05, length - 0.26);
    shaft.scale.set(1, shaftLen, 1);
    shaft.position.y = shaftLen * 0.5;
    head.position.y = shaftLen + 0.13;
  };

  return { group, setVector };
}
