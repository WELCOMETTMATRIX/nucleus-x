import { useMemo, useRef, useEffect } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { OrbitControls, Environment, Lightformer } from "@react-three/drei";
import { EffectComposer, Bloom, Vignette } from "@react-three/postprocessing";
import * as THREE from "three";

export interface SceneState { TkeV: number; B: number; qm: number; n20: number; showField: boolean; }

const R0 = 3;
const N = 400, TRAIL = 6;

function Plasma({ state, aspectRatio }: { state: React.RefObject<SceneState>; aspectRatio: number }) {
  const A = R0 / aspectRatio;
  const mat = useRef<THREE.MeshBasicMaterial>(null);
  useFrame(() => {
    const T = state.current.TkeV;
    const h = THREE.MathUtils.clamp(0.08 - T / 400, -0.1, 0.08);
    if (!mat.current) return;
    mat.current.color.setHSL((h + 1) % 1, 0.9, 0.45 + Math.min(T / 120, 0.3));
    mat.current.opacity = THREE.MathUtils.clamp(0.08 + state.current.n20 * 0.08, 0.08, 0.4);
  });
  return (
    <mesh rotation-x={Math.PI / 2}>
      <torusGeometry args={[R0, A * 0.7, 48, 160]} />
      <meshBasicMaterial ref={mat} transparent depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
    </mesh>
  );
}

// Boris pusher for ions in a tokamak field: Bφ = B0 R0/R, Bθ = B0 r/(q R0). Dimensionless units.
function Particles({ state, aspectRatio }: { state: React.RefObject<SceneState>; aspectRatio: number }) {
  const A = R0 / aspectRatio;
  const { pos, vel, geo } = useMemo(() => {
    const pos = new Float32Array(N * 3), vel = new Float32Array(N * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(N * TRAIL * 3), 3));
    return { pos, vel, geo };
  }, []);
  const seed = (i: number) => {
    const phi = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * A * 0.6, th = Math.random() * Math.PI * 2;
    const R = R0 + r * Math.cos(th);
    pos[i * 3] = R * Math.cos(phi); pos[i * 3 + 1] = r * Math.sin(th); pos[i * 3 + 2] = R * Math.sin(phi);
    const v = Math.sqrt(state.current.TkeV) * 0.12;
    for (let k = 0; k < 3; k++) vel[i * 3 + k] = (Math.random() * 2 - 1) * v;
  };
  useEffect(() => { for (let i = 0; i < N; i++) seed(i); }, []);
  useFrame((_, delta) => {
    const { B, qm } = state.current;
    const dt = Math.min(delta, 0.05) / 8;
    const arr = geo.getAttribute("position").array as Float32Array;
    arr.copyWithin(N * 3, 0, N * (TRAIL - 1) * 3);
    for (let i = 0; i < N; i++) {
      for (let s = 0; s < 8; s++) {
        const x = (pos[i * 3] ?? 0), y = (pos[i * 3 + 1] ?? 0), z = (pos[i * 3 + 2] ?? 0);
        const R = Math.hypot(x, z), r = Math.hypot(R - R0, y);
        if (r > A * 0.95) { seed(i); break; }
        const cp = x / R, sp = z / R, th = Math.atan2(y, R - R0);
        const Bphi = (B * R0) / R, Bth = (B * r) / (2.5 * R0);
        // φ̂ = (-sinφ,0,cosφ); θ̂ = (-sinθ cosφ, cosθ, -sinθ sinφ)
        const bx = -sp * Bphi - Math.sin(th) * cp * Bth, by = Math.cos(th) * Bth, bz = cp * Bphi - Math.sin(th) * sp * Bth;
        const tx = bx * qm * dt * 0.5, ty = by * qm * dt * 0.5, tz = bz * qm * dt * 0.5;
        const t2 = tx * tx + ty * ty + tz * tz, sx = (2 * tx) / (1 + t2), sy = (2 * ty) / (1 + t2), sz = (2 * tz) / (1 + t2);
        let vx = (vel[i * 3] ?? 0), vy = (vel[i * 3 + 1] ?? 0), vz = (vel[i * 3 + 2] ?? 0);
        const px = vx + (vy * tz - vz * ty), py = vy + (vz * tx - vx * tz), pz = vz + (vx * ty - vy * tx);
        vx += py * sz - pz * sy; vy += pz * sx - px * sz; vz += px * sy - py * sx;
        vel[i * 3] = vx; vel[i * 3 + 1] = vy; vel[i * 3 + 2] = vz;
        pos[i * 3] = x + vx * dt * 20; pos[i * 3 + 1] = y + vy * dt * 20; pos[i * 3 + 2] = z + vz * dt * 20;
      }
      arr.set(pos.subarray(i * 3, i * 3 + 3), i * 3);
    }
    geo.getAttribute("position").needsUpdate = true;
  });
  return (
    <points geometry={geo} frustumCulled={false}>
      <pointsMaterial size={0.045} color="#ffd9a0" transparent opacity={0.9} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
    </points>
  );
}

function FieldLines({ state, aspectRatio }: { state: React.RefObject<SceneState>; aspectRatio: number }) {
  const A = R0 / aspectRatio;
  const group = useRef<THREE.Group>(null);
  const lines = useMemo(() => {
    const out: THREE.BufferGeometry[] = [];
    for (const r of [A * 0.3, A * 0.55, A * 0.8]) for (let k = 0; k < 3; k++) {
      const pts: THREE.Vector3[] = [], q = 1 + r * 3, th0 = (k / 3) * Math.PI * 2;
      for (let j = 0; j <= 1200; j++) {
        const phi = (j / 1200) * Math.PI * 2 * Math.ceil(q), th = th0 + phi / q, R = R0 + r * Math.cos(th);
        pts.push(new THREE.Vector3(R * Math.cos(phi), r * Math.sin(th), R * Math.sin(phi)));
      }
      out.push(new THREE.BufferGeometry().setFromPoints(pts));
    }
    return out;
  }, []);
  useFrame(() => { if (!group.current) return; group.current.visible = state.current.showField; group.current.rotation.y += 0.001 * state.current.B; });
  return (
    <group ref={group}>
      {lines.map((g, i) => (
        <primitive key={i} object={new THREE.Line(g, new THREE.LineBasicMaterial({ color: "#5fb8ff", transparent: true, opacity: 0.35 }))} />
      ))}
    </group>
  );
}

function Hardware({ aspectRatio }: { aspectRatio: number }) {
  const A = R0 / aspectRatio;
  const coils = useMemo(() => Array.from({ length: 18 }, (_, i) => (i / 18) * Math.PI * 2).filter((a) => { const d = Math.abs(((a - 0.84 + 3 * Math.PI) % (2 * Math.PI)) - Math.PI); return d > 0.9; }), []);
  return (
    <group>
      {/* vacuum vessel (cutaway) */}
      <mesh rotation-x={Math.PI / 2} rotation-z={-4.5}>
        <torusGeometry args={[R0, A * 1.15, 32, 128, Math.PI * 1.3]} />
        <meshStandardMaterial color="#8a8f98" metalness={0.9} roughness={0.35} side={THREE.DoubleSide} />
      </mesh>
      {coils.map((phi, i) => (
        <mesh key={i} position={[R0 * Math.cos(phi), 0, R0 * Math.sin(phi)]} rotation-y={-phi}>
          <torusGeometry args={[A * 1.55, 0.12, 12, 48]} />
          <meshStandardMaterial color="#b87333" metalness={1} roughness={0.3} />
        </mesh>
      ))}
      {/* central solenoid */}
      <mesh><cylinderGeometry args={[0.9, 0.9, 5, 48]} /><meshStandardMaterial color="#555b66" metalness={0.8} roughness={0.4} /></mesh>
      {[2.6, -2.6].map((y) => (
        <mesh key={y} position={[0, y, 0]} rotation-x={Math.PI / 2}><torusGeometry args={[R0 + 1.6, 0.1, 12, 96]} /><meshStandardMaterial color="#b87333" metalness={1} roughness={0.3} /></mesh>
      ))}
      <mesh position={[0, -3, 0]} rotation-x={-Math.PI / 2}><circleGeometry args={[14, 64]} /><meshStandardMaterial color="#1c1f24" metalness={0.4} roughness={0.7} /></mesh>
      <gridHelper args={[28, 28, "#333a44", "#232830"]} position={[0, -2.99, 0]} />
    </group>
  );
}

function CameraFraming() {
  const { camera, size } = useThree();
  useEffect(() => {
    const distance = Math.max(18, 6 / (Math.tan(21 * Math.PI / 180) * (size.width / size.height)));
    camera.position.copy(new THREE.Vector3(9, 6, 10).normalize().multiplyScalar(distance));
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
  }, [camera, size.width, size.height]);
  return null;
}

export function Reactor({ state, aspectRatio = 3.1, elongation = 1.7 }: { state: React.RefObject<SceneState>; aspectRatio?: number; elongation?: number }) {
  const wrap = useRef<HTMLDivElement>(null);
  return (
    <div ref={wrap} className="absolute inset-0">
      <Canvas camera={{ position: [9, 6, 10], fov: 42 }} dpr={[1, 2]} onCreated={() => setTimeout(() => wrap.current?.setAttribute("data-scene-ready", ""), 300)}>
        <color attach="background" args={["#0b0d10"]} />
        <fog attach="fog" args={["#0b0d10", 30, 70]} />
        <CameraFraming />
        <ambientLight intensity={0.2} />
        <pointLight position={[0, 0, 0]} intensity={30} color="#ff9a5a" />
        <directionalLight position={[5, 8, 3]} intensity={1.2} />
        <Environment resolution={128}>
          <Lightformer intensity={2} position={[0, 6, 0]} scale={[10, 10, 1]} rotation-x={Math.PI / 2} />
          <Lightformer intensity={1} color="#8bb" position={[-6, 1, -1]} rotation-y={Math.PI / 2} scale={[20, 1, 1]} />
          <Lightformer intensity={1} color="#fca" position={[6, 1, 1]} rotation-y={-Math.PI / 2} scale={[20, 1, 1]} />
        </Environment>
        <group scale={[1, elongation, 1]} key={aspectRatio}>
          <Hardware aspectRatio={aspectRatio} />
          <Plasma state={state} aspectRatio={aspectRatio} />
          <Particles state={state} aspectRatio={aspectRatio} />
          <FieldLines state={state} aspectRatio={aspectRatio} />
        </group>
        <OrbitControls enableDamping minDistance={3} maxDistance={40} target={[0, 0, 0]} />
        <EffectComposer>
          <Bloom intensity={1.1} luminanceThreshold={0.6} mipmapBlur />
          <Vignette darkness={0.6} />
        </EffectComposer>
      </Canvas>
    </div>
  );
}
