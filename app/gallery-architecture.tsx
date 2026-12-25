'use client'

import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { MeshReflectorMaterial, useTexture } from '@react-three/drei'
import { type ThreeEvent } from '@react-three/fiber'
import {
  Color, DoubleSide, ExtrudeGeometry, InstancedMesh, Object3D,
  RepeatWrapping, Shape, SRGBColorSpace, Vector2, Vector3, type Texture,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { arch, bench, planters, pouf, room, windowCenters } from './gallery-space'

type Triple = [number, number, number]

// Poly Haven CC0 scans: beige_wall_001 (plaster) and marble_01 (Rob Tuytel).
const materialPaths = [
  '/gallery-plaster-diffuse.webp', '/gallery-plaster-normal.webp',
  '/gallery-marble.webp', '/gallery-marble-roughness.webp',
]

function Solid({ position, size, color, roughness = 0.72 }: {
  position: Triple; size: Triple; color: string; roughness?: number
}) {
  return <mesh position={position} castShadow receiveShadow>
    <boxGeometry args={size} />
    <meshStandardMaterial color={color} roughness={roughness} />
  </mesh>
}

function Archway({ plaster, normal }: { plaster: Texture; normal: Texture }) {
  const geometry = useMemo(() => {
    const end = room.front - room.back
    const mid = arch.center - room.back
    const shape = new Shape()
    shape.moveTo(0, 0)
    shape.lineTo(mid - arch.radius, 0)
    shape.lineTo(mid - arch.radius, arch.spring)
    shape.absarc(mid, arch.spring, arch.radius, Math.PI, 0, true)
    shape.lineTo(mid + arch.radius, 0)
    shape.lineTo(end, 0)
    shape.lineTo(end, room.height)
    shape.lineTo(0, room.height)
    shape.closePath()
    const wall = new ExtrudeGeometry(shape, { depth: arch.thickness, bevelEnabled: false, curveSegments: 32 })
    const trim = new Shape()
    const border = 0.09
    trim.moveTo(mid - arch.radius - border, 0)
    trim.lineTo(mid - arch.radius - border, arch.spring)
    trim.absarc(mid, arch.spring, arch.radius + border, Math.PI, 0, true)
    trim.lineTo(mid + arch.radius + border, 0)
    trim.lineTo(mid + arch.radius, 0)
    trim.lineTo(mid + arch.radius, arch.spring)
    trim.absarc(mid, arch.spring, arch.radius, 0, Math.PI, false)
    trim.lineTo(mid - arch.radius, 0)
    trim.closePath()
    const moulding = new ExtrudeGeometry(trim, {
      depth: arch.thickness + 0.11, bevelEnabled: true, bevelSize: 0.012,
      bevelThickness: 0.012, bevelSegments: 3, curveSegments: 48,
    })
    return { wall, moulding }
  }, [])
  useEffect(() => () => { geometry.wall.dispose(); geometry.moulding.dispose() }, [geometry])
  return <group position={[arch.thickness / 2, 0, room.back]} rotation={[0, -Math.PI / 2, 0]}>
    <mesh geometry={geometry.wall} castShadow receiveShadow>
      <meshStandardMaterial map={plaster} normalMap={normal} normalScale={[0.16, 0.16]} color="#f3e5d5" roughness={0.83} />
    </mesh>
    <mesh geometry={geometry.moulding} position={[0, 0, -0.055]} castShadow receiveShadow>
      <meshStandardMaterial color="#f7e7d2" roughness={0.76} />
    </mesh>
  </group>
}

const branches: [Triple, Triple][] = [
  [[0, 0.43, 0], [0.05, 1.49, 0.02]],
  [[0.03, 0.95, 0], [-0.39, 1.54, 0.02]], [[0.04, 1.12, 0], [0.35, 1.65, 0.12]],
  [[0.02, 1.22, 0], [0.02, 1.78, -0.27]], [[0.02, 1.23, 0.04], [0.03, 1.55, 0.37]],
  [[-0.17, 1.27, 0.01], [-0.5, 1.67, -0.18]], [[0.2, 1.41, 0.08], [0.46, 1.8, -0.12]],
]
const leafShape = new Shape()
leafShape.moveTo(0, -1)
leafShape.quadraticCurveTo(1.2, -0.22, 0, 1)
leafShape.quadraticCurveTo(-1.2, -0.22, 0, -1)
const leafCount = 630
const planter = [
  [0.16, 0], [0.21, 0.014], [0.245, 0.065], [0.3, 0.15], [0.328, 0.25],
  [0.315, 0.34], [0.265, 0.425], [0.29, 0.463], [0.302, 0.486], [0.266, 0.503],
].map(([radius, height]) => new Vector2(radius, height))

export function Olive({ x, z, scale = 1 }: { x: number; z: number; scale?: number }) {
  const leaves = useRef<InstancedMesh>(null)
  useLayoutEffect(() => {
    if (!leaves.current) return
    const leaf = new Object3D()
    const colors = ['#4b5836', '#75805b', '#9aa284', '#43503b', '#69734d'].map(color => new Color(color))
    for (let i = 0; i < leafCount; i++) {
      const a = i * 2.39996
      const [, tip] = branches[1 + i % (branches.length - 1)]
      const radius = 0.36 * Math.sqrt(((i * 17) % 103) / 103)
      const height = ((i * 11) % 71) / 71 - 0.36
      leaf.position.set(tip[0] + Math.cos(a) * radius, tip[1] + height * 0.46, tip[2] + Math.sin(a) * radius)
      leaf.rotation.set(i * 0.24, a, i * 0.43)
      leaf.scale.set(0.018 + 0.004 * (i % 4), 0.064 + (i % 9) * 0.004, 1)
      leaf.updateMatrix()
      leaves.current.setMatrixAt(i, leaf.matrix)
      leaves.current.setColorAt(i, colors[i % colors.length])
    }
    leaves.current.instanceMatrix.needsUpdate = true
    if (leaves.current.instanceColor) leaves.current.instanceColor.needsUpdate = true
  }, [])
  return <group position={[x, 0, z]} scale={scale}>
    <mesh castShadow receiveShadow>
      <latheGeometry args={[planter, 56]} />
      <meshStandardMaterial side={DoubleSide} color="#bf9773" roughness={0.78} />
    </mesh>
    <mesh position={[0, 0.476, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
      <circleGeometry args={[0.263, 32]} /><meshStandardMaterial color="#584635" />
    </mesh>
    {branches.map(([a, b], i) => {
      const from = new Vector3(...a), to = new Vector3(...b), axis = to.clone().sub(from)
      const mesh = new Object3D()
      mesh.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), axis.clone().normalize())
      return <mesh key={i} position={from.lerp(to, 0.5)} quaternion={mesh.quaternion} castShadow>
        <cylinderGeometry args={[0.012, i === 0 ? 0.067 : 0.035, axis.length(), 7]} />
        <meshStandardMaterial color="#705038" roughness={0.95} />
      </mesh>
    })}
    <instancedMesh ref={leaves} args={[undefined, undefined, leafCount]} castShadow>
      <shapeGeometry args={[leafShape, 4]} />
      <meshPhysicalMaterial side={DoubleSide} roughness={0.76} sheen={0.28} sheenColor="#b6bc81" />
    </instancedMesh>
  </group>
}

export function CoastalView({ position, rotation, size }: { position: Triple; rotation: Triple; size: [number, number] }) {
  const landscape = useTexture('/avira-coastal-view.webp')
  landscape.colorSpace = SRGBColorSpace
  landscape.anisotropy = 8
  return <mesh position={position} rotation={rotation}>
    <planeGeometry args={size} />
    <meshBasicMaterial map={landscape} color="#f5f7f6" toneMapped={false} />
  </mesh>
}

function Windows() {
  return <group>
    <CoastalView position={[0, -0.8, 11.8]} rotation={[0, Math.PI, 0]} size={[48, 21]} />
    {windowCenters.map(x => <group key={x} position={[x, 0, room.front]}>
      <Solid position={[-1.34, 2.22, 0]} size={[0.34, 4.45, 0.26]} color="#e9d8bd" />
      <Solid position={[1.34, 2.22, 0]} size={[0.28, 4.45, 0.26]} color="#e9d8bd" />
      <Solid position={[0, 0.35, 0]} size={[2.4, 0.7, 0.34]} color="#e9d8bd" />
      <Solid position={[0, 0.73, -0.04]} size={[2.48, 0.095, 0.44]} color="#dbc0a1" />
      <Solid position={[0, 4.08, 0]} size={[2.4, 0.74, 0.32]} color="#ecdbbf" />
      {[-1.18, 0, 1.18].map(center => <Solid key={center} position={[center, 2.2, 0.02]} size={[0.065, 3.04, 0.11]} color="#b5966e" />)}
      {[1.73, 2.73].map(height => <Solid key={height} position={[0, height, 0.02]} size={[2.39, 0.064, 0.11]} color="#b5966e" />)}
    </group>)}
  </group>
}

export function Architecture({ onFloor, reflections }: {
  onFloor: (event: ThreeEvent<MouseEvent>) => void
  reflections: boolean
}) {
  const [plasterImage, normalImage, stone, roughness] = useTexture(materialPaths)
  const [plaster, normal] = useMemo(() => {
    const surfaces = [plasterImage.clone(), normalImage.clone()]
    for (const surface of surfaces) {
      surface.wrapS = surface.wrapT = RepeatWrapping
      surface.repeat.set(0.58, 0.58)
      surface.anisotropy = 8
    }
    surfaces[0].colorSpace = SRGBColorSpace
    return surfaces
  }, [plasterImage, normalImage])
  const seat = useMemo(() => new RoundedBoxGeometry(bench.width, 0.13, bench.depth, 4, 0.048), [])
  useEffect(() => () => { plaster.dispose(); normal.dispose(); seat.dispose() }, [plaster, normal, seat])
  for (const surface of [plasterImage, normalImage]) {
    surface.wrapS = surface.wrapT = RepeatWrapping
    surface.repeat.set(6, 1.35)
    surface.anisotropy = 8
  }
  plasterImage.colorSpace = SRGBColorSpace
  for (const surface of [stone, roughness]) {
    surface.wrapS = surface.wrapT = RepeatWrapping
    surface.repeat.set(20 / 1.5, 7.8 / 1.5)
    surface.anisotropy = 12
  }
  stone.colorSpace = SRGBColorSpace
  const marble = { map: stone, roughnessMap: roughness, color: '#ebe1d4', roughness: 0.7 }
  return <>
    <color attach="background" args={['#dbe5e6']} />
    <hemisphereLight args={['#fffaf0', '#bda994', 1.92]} />
    <ambientLight intensity={0.42} />
    <directionalLight position={[-7.5, 2.75, 12]} color="#fff0d3" intensity={2.75} castShadow
      shadow-mapSize={reflections ? [3072, 3072] : [1536, 1536]}
      shadow-bias={-0.00019} shadow-normalBias={0.025} shadow-radius={4}
      shadow-camera-left={-13} shadow-camera-right={13} shadow-camera-bottom={-7} shadow-camera-top={7}
      shadow-camera-far={44}
    />
    <pointLight position={[-5.5, 3.6, 2.7]} color="#f5e9d8" intensity={18} distance={9} />
    <pointLight position={[5.8, 3.6, 2.7]} color="#f5e9d8" intensity={18} distance={9} />
    <group>
      <mesh position={[0, -0.014, 0.3]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow onClick={onFloor}>
        <planeGeometry args={[20, 7.8]} />
        {reflections ? <MeshReflectorMaterial {...marble}
          resolution={512} mixStrength={0.38} mirror={0.18} mixBlur={1} blur={[220, 140]} />
          : <meshStandardMaterial {...marble} />}
      </mesh>
      <mesh position={[0, 2.225, room.back]} receiveShadow>
        <planeGeometry args={[20, 4.45]} />
        <meshStandardMaterial map={plasterImage} normalMap={normalImage} normalScale={[0.28, 0.28]} color="#fff4e3" roughness={0.83} side={DoubleSide} />
      </mesh>
      {[room.left, room.right].map(x => <mesh key={x} position={[x, 2.225, 0.3]} rotation={[0, -Math.sign(x) * Math.PI / 2, 0]} receiveShadow>
        <planeGeometry args={[7.8, 4.45]} /><meshStandardMaterial map={plasterImage} normalMap={normalImage} normalScale={[0.2, 0.2]} color="#fff4e3" roughness={0.84} />
      </mesh>)}
      <mesh position={[0, room.height, 0.3]} rotation={[Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[20, 7.8]} /><meshStandardMaterial color="#f3e9da" emissive="#d8c6ad" emissiveIntensity={0.31} roughness={0.93} />
      </mesh>
      <Solid position={[0, 0.07, room.back + 0.025]} size={[20, 0.14, 0.05]} color="#c7aa88" />
      <Windows />
      <Archway plaster={plaster} normal={normal} />
      <mesh position={[bench.x, 0.47, bench.z]} geometry={seat} castShadow receiveShadow>
        <meshStandardMaterial color="#9f714d" roughness={0.54} />
      </mesh>
      {[-0.88, 0.88].map(x => <Solid key={x} position={[bench.x + x, 0.215, bench.z]} size={[0.14, 0.43, 0.44]} color="#875f43" />)}
      <mesh position={[pouf.x, 0.24, pouf.z]} castShadow receiveShadow>
        <cylinderGeometry args={[pouf.radius - 0.035, pouf.radius, 0.48, 48]} />
        <meshStandardMaterial color="#b7a18b" roughness={0.95} />
      </mesh>
      <mesh position={[pouf.x, 0.448, pouf.z]} rotation={[-Math.PI / 2, 0, 0]} castShadow receiveShadow>
        <torusGeometry args={[pouf.radius - 0.045, 0.014, 7, 48]} />
        <meshStandardMaterial color="#9f8a73" roughness={0.94} />
      </mesh>
      {planters.map(pot => <Olive key={pot.x} {...pot} />)}
    </group>
  </>
}
