'use client'

import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { MeshReflectorMaterial } from '@react-three/drei'
import { type ThreeEvent } from '@react-three/fiber'
import {
  CanvasTexture, Color, DoubleSide, ExtrudeGeometry, InstancedMesh, Object3D,
  RepeatWrapping, Shape, SRGBColorSpace, Vector3,
} from 'three'
import { arch, bench, planters, pouf, room } from './gallery-space'

type Triple = [number, number, number]

function surface(kind: 'plaster' | 'stone') {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 256
  const ctx = canvas.getContext('2d')!
  const pixels = ctx.createImageData(256, 256)
  const stone = kind === 'stone'
  let seed = stone ? 5652 : 2192
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    const noise = seed / 4294967296 - 0.5
    const wave = Math.sin(x / 16 + Math.cos(y / 30) * 2) * Math.sin(y / 17 + x / 80)
    const vein = stone ? 5 * Math.pow(Math.cos((y + 24 * Math.sin(x / 43) + x * .52) / 13), 15) : 0
    const grout = stone && (x < 2 || y < 2) ? -15 : 0
    const base = (stone ? 211 : 223) + noise * 13 + wave * (stone ? 3 : 7) + vein + grout
    const i = (y * 256 + x) * 4
    pixels.data.set([base + 12, base + 2, base - 12, 255], i)
  }
  ctx.putImageData(pixels, 0, 0)
  const texture = new CanvasTexture(canvas)
  texture.wrapS = texture.wrapT = RepeatWrapping
  texture.repeat.set(stone ? 18 : 6, stone ? 7 : 2)
  texture.colorSpace = SRGBColorSpace
  texture.anisotropy = 4
  return texture
}

function Solid({ position, size, color, roughness = 0.72 }: {
  position: Triple; size: Triple; color: string; roughness?: number
}) {
  return <mesh position={position} castShadow receiveShadow>
    <boxGeometry args={size} />
    <meshStandardMaterial color={color} roughness={roughness} />
  </mesh>
}

function Archway() {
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
    const moulding = new ExtrudeGeometry(trim, { depth: arch.thickness + 0.11, bevelEnabled: false, curveSegments: 32 })
    return { wall, moulding }
  }, [])
  useEffect(() => () => { geometry.wall.dispose(); geometry.moulding.dispose() }, [geometry])
  return <group position={[arch.thickness / 2, 0, room.back]} rotation={[0, -Math.PI / 2, 0]}>
    <mesh geometry={geometry.wall} castShadow receiveShadow>
      <meshStandardMaterial color="#ead8bd" roughness={0.88} />
    </mesh>
    <mesh geometry={geometry.moulding} position={[0, 0, -0.055]} castShadow receiveShadow>
      <meshStandardMaterial color="#f5e5cb" roughness={0.79} />
    </mesh>
  </group>
}

const branches: [Triple, Triple][] = [
  [[0, 0.43, 0], [0.05, 1.49, 0.02]],
  [[0.03, 0.95, 0], [-0.39, 1.54, 0.02]], [[0.04, 1.12, 0], [0.35, 1.65, 0.12]],
  [[0.02, 1.22, 0], [0.02, 1.78, -0.27]], [[0.02, 1.23, 0.04], [0.03, 1.55, 0.37]],
  [[-0.17, 1.27, 0.01], [-0.5, 1.67, -0.18]], [[0.2, 1.41, 0.08], [0.46, 1.8, -0.12]],
]

function Olive({ x, z }: { x: number; z: number }) {
  const leaves = useRef<InstancedMesh>(null)
  useLayoutEffect(() => {
    if (!leaves.current) return
    const leaf = new Object3D()
    const colors = ['#596038', '#76804d', '#858c58', '#4f572f'].map(color => new Color(color))
    for (let i = 0; i < 350; i++) {
      const a = i * 2.39996, level = (i + 0.5) / 350
      const radius = Math.sqrt(1 - (2 * level - 1) ** 2) * (0.34 + 0.24 * (i % 11) / 11)
      leaf.position.set(Math.cos(a) * radius, 1.15 + level * 0.9, Math.sin(a) * radius * 0.88)
      leaf.rotation.set(i * 0.24, a, i * 0.43)
      leaf.scale.set(0.025 + 0.012 * (i % 3), 0.073 + (i % 9) * 0.005, 0.013)
      leaf.updateMatrix()
      leaves.current.setMatrixAt(i, leaf.matrix)
      leaves.current.setColorAt(i, colors[i % colors.length])
    }
    leaves.current.instanceMatrix.needsUpdate = true
    if (leaves.current.instanceColor) leaves.current.instanceColor.needsUpdate = true
  }, [])
  return <group position={[x, 0, z]}>
    <mesh position={[0, 0.255, 0]} castShadow receiveShadow>
      <cylinderGeometry args={[0.325, 0.23, 0.51, 36]} />
      <meshStandardMaterial color="#b47a59" roughness={0.86} />
    </mesh>
    <mesh position={[0, 0.5, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
      <circleGeometry args={[0.304, 32]} /><meshStandardMaterial color="#583e31" />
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
    <instancedMesh ref={leaves} args={[undefined, undefined, 350]} castShadow>
      <sphereGeometry args={[1, 5, 4]} /><meshStandardMaterial roughness={0.9} />
    </instancedMesh>
  </group>
}

function Windows() {
  return <group>
    {[-8.05, -5.05, -2.05, 2.05, 5.05, 8.05].map(x => <group key={x} position={[x, 0, room.front]}>
      <Solid position={[-1.34, 2.22, 0]} size={[0.34, 4.45, 0.26]} color="#e9d8bd" />
      <Solid position={[0, 0.35, 0]} size={[2.4, 0.7, 0.34]} color="#e9d8bd" />
      <Solid position={[0, 0.73, -0.04]} size={[2.48, 0.095, 0.44]} color="#dbc0a1" />
      <Solid position={[0, 4.08, 0]} size={[2.4, 0.74, 0.32]} color="#ecdbbf" />
      <Solid position={[0, 2.2, 0.02]} size={[0.058, 3.04, 0.08]} color="#987a56" />
      <Solid position={[0, 2.7, 0.02]} size={[2.39, 0.056, 0.08]} color="#987a56" />
    </group>)}
  </group>
}

export function Architecture({ onFloor, reflections }: {
  onFloor: (event: ThreeEvent<MouseEvent>) => void
  reflections: boolean
}) {
  const plaster = useMemo(() => surface('plaster'), [])
  const stone = useMemo(() => surface('stone'), [])
  useEffect(() => () => { plaster.dispose(); stone.dispose() }, [plaster, stone])
  const lightBias = -0.00014
  return <>
    <color attach="background" args={['#e9d4b8']} />
    <hemisphereLight args={['#fff2dc', '#a1856c', 1.85]} />
    <ambientLight intensity={0.24} />
    <directionalLight position={[-6.2, 6.4, 8.3]} color="#ffe6bb" intensity={2.2} castShadow
      shadow-mapSize={[1536, 1536]} shadow-bias={lightBias} shadow-normalBias={0.025}
      shadow-camera-left={-14} shadow-camera-right={14} shadow-camera-bottom={-9} shadow-camera-top={9}
    />
    <group>
      <mesh position={[0, -0.014, 0.3]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow onClick={onFloor}>
        <planeGeometry args={[20, 7.8]} />
        {reflections ? <MeshReflectorMaterial map={stone} color="#d3bd9f" roughness={0.82}
          resolution={256} mixStrength={0.24} mirror={0.14} mixBlur={0.85} blur={[170, 80]} />
          : <meshStandardMaterial map={stone} color="#d1b99c" roughness={0.73} />}
      </mesh>
      <mesh position={[0, 2.225, room.back]} receiveShadow>
        <planeGeometry args={[20, 4.45]} />
        <meshStandardMaterial map={plaster} color="#f4dfc5" roughness={0.9} side={DoubleSide} />
      </mesh>
      {[room.left, room.right].map(x => <mesh key={x} position={[x, 2.225, 0.3]} rotation={[0, -Math.sign(x) * Math.PI / 2, 0]} receiveShadow>
        <planeGeometry args={[7.8, 4.45]} /><meshStandardMaterial color="#e8d6bc" roughness={0.89} />
      </mesh>)}
      <mesh position={[0, room.height, 0.3]} rotation={[Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[20, 7.8]} /><meshStandardMaterial color="#eddeca" emissive="#bda88c" emissiveIntensity={0.28} roughness={0.95} />
      </mesh>
      <Solid position={[0, 0.07, room.back + 0.025]} size={[20, 0.14, 0.05]} color="#c7aa88" />
      <Windows />
      <Archway />
      <Solid position={[bench.x, 0.47, bench.z]} size={[bench.width, 0.13, bench.depth]} color="#a36c42" />
      {[-0.88, 0.88].map(x => <Solid key={x} position={[bench.x + x, 0.215, bench.z]} size={[0.14, 0.43, 0.44]} color="#8d5d3a" />)}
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
