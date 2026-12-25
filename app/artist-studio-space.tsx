'use client'

import type { ThreeEvent } from '@react-three/fiber'
import { useTexture } from '@react-three/drei'
import { SRGBColorSpace, type Texture } from 'three'
import type { FloorPoint } from './gallery-space'

type Point = [number, number, number]
type Hit = ThreeEvent<MouseEvent>

const studio = { left: -5, right: 5, front: 4.19, back: -3.59, height: 3.7 }
const easel: Point = [-2.12, 0, -1.52]
const desk: Point = [2.38, 0, -1.75]
const cabinet: Point = [3.35, 0, -3.15]

const footprints = [
  { x: easel[0], z: easel[2], width: 1.78, depth: .94 },
  { x: desk[0], z: desk[2], width: 2.2, depth: .94 },
  { x: cabinet[0], z: cabinet[2], width: 2.2, depth: .55 },
  { x: -3.18, z: -2.95, width: 1.65, depth: .7 },
  { x: -3.98, z: .8, width: .82, depth: .82 },
]

export function studioCanWalk({ x, z }: FloorPoint) {
  const clearance = .26
  return x > studio.left + clearance && x < studio.right - clearance &&
    z > studio.back + clearance && z < studio.front - clearance &&
    !footprints.some(item => Math.abs(x - item.x) < item.width / 2 + clearance &&
      Math.abs(z - item.z) < item.depth / 2 + clearance)
}

const oak = '#9b6540'
const wood = '#654028'
const linen = '#e5d4b9'

function Box({ at, size, color, texture, tilt = [0, 0, 0] }: {
  at: Point; size: Point; color: string; texture?: Texture; tilt?: Point
}) {
  return <mesh position={at} rotation={tilt} castShadow receiveShadow>
    <boxGeometry args={size} />
    <meshStandardMaterial color={color} map={texture} roughness={.8} />
  </mesh>
}

function Vessel({ at, top, bottom, height, color }: {
  at: Point; top: number; bottom: number; height: number; color: string
}) {
  return <mesh position={at} castShadow receiveShadow>
    <cylinderGeometry args={[top, bottom, height, 20]} />
    <meshStandardMaterial color={color} roughness={.72} />
  </mesh>
}

export function StudioArchitecture({ onFloor, onInspect }: {
  onFloor: (event: Hit) => void; onInspect: (index: number, event: Hit) => void
}) {
  const [mainArt, rearArt, spareArt, plaster] = useTexture(['/4.webp', '/7.webp', '/2.webp', '/gallery-plaster-diffuse.webp'])
  mainArt.colorSpace = rearArt.colorSpace = spareArt.colorSpace = plaster.colorSpace = SRGBColorSpace

  return <>
    <ambientLight intensity={.48} color="#fff0da" />
    <hemisphereLight args={['#fff6e6', '#928172', 1.85]} />
    <directionalLight position={[-8, 4, 2.4]} color="#ffe7c3" intensity={3.2} castShadow
      shadow-mapSize-width={1024} shadow-mapSize-height={1024}
      shadow-camera-left={-7} shadow-camera-right={7} shadow-camera-top={6} shadow-camera-bottom={-6}
      shadow-bias={-.00025} shadow-normalBias={.025} />
    <pointLight position={[1.1, 3.1, 2.6]} color="#ffdfb8" intensity={14} distance={9} />

    <mesh position={[0, -.015, .3]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow onClick={onFloor}>
      <planeGeometry args={[10, 7.8]} />
      <meshStandardMaterial color="#bc9470" roughness={.58} />
    </mesh>
    {Array.from({ length: 28 }, (_, i) => <mesh key={i} position={[-4.8 + i * .355, -.009, .3]}
      rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
      <planeGeometry args={[.346, 7.77]} />
      <meshStandardMaterial color={['#bb9472', '#b78e68', '#c39d76', '#bd9874'][i % 4]} roughness={.68} />
    </mesh>)}
    <mesh position={[.08, -.004, .86]} rotation={[-Math.PI / 2, 0, .03]} receiveShadow onClick={onFloor}>
      <planeGeometry args={[4.14, 2.8]} />
      <meshStandardMaterial color="#b9a58c" roughness={1} />
    </mesh>
    {[-1.98, 1.98].map(x => <Box key={x} at={[x, -.001, .86]} size={[.042, .002, 2.77]} color="#805a40" />)}

    <Box at={[0, 1.86, studio.back - .08]} size={[10, 3.72, .17]} color="#fff3de" texture={plaster} />
    <Box at={[5.08, 1.85, .3]} size={[.17, 3.7, 7.8]} color="#fff3e0" texture={plaster} />
    <Box at={[0, 1.85, 4.25]} size={[10, 3.7, .12]} color="#f5e6ce" texture={plaster} />
    <Box at={[0, 3.72, .3]} size={[10, .08, 7.8]} color="#d8c7ae" />
    <Box at={[0, .075, -3.48]} size={[10, .15, .05]} color="#b49572" />

    <mesh position={[-5.22, 1.85, -.4]} rotation={[0, Math.PI / 2, 0]}>
      <planeGeometry args={[7.8, 3.7]} />
      <meshBasicMaterial color="#e6d8b8" />
    </mesh>
    <Box at={[-5.01, .42, .3]} size={[.19, .84, 7.8]} color="#dbc3a5" />
    <Box at={[-5.01, 3.48, .3]} size={[.19, .45, 7.8]} color="#e4cdb2" />
    {[ -3.48, -1.2, 1.15, 3.9 ].map(z => <Box key={z} at={[-4.99, 2.05, z]} size={[.22, 2.45, .115]} color={oak} />)}
    <Box at={[-4.99, 1.93, .3]} size={[.21, .082, 7.7]} color={oak} />
    <Box at={[-4.94, .87, .3]} size={[.29, .085, 7.7]} color={linen} />

    <group position={easel} rotation={[0, .14, 0]} userData={{ inspect: 0 }} onClick={event => onInspect(0, event)}>
      <Box at={[-.57, .96, .06]} size={[.085, 1.97, .09]} color={oak} tilt={[.12, 0, -.1]} />
      <Box at={[.57, .96, .06]} size={[.085, 1.97, .09]} color={oak} tilt={[.12, 0, .1]} />
      <Box at={[0, .96, -.27]} size={[.095, 1.99, .09]} color={wood} tilt={[-.43, 0, 0]} />
      <Box at={[0, 1.58, .038]} size={[.09, 2.12, .095]} color={oak} tilt={[.12, 0, 0]} />
      <Box at={[0, 1.08, .218]} size={[1.84, .075, .26]} color={oak} />
      <group position={[0, 1.65, .255]} rotation={[.08, 0, 0]}>
        <Box at={[0, 0, 0]} size={[1.72, 1.05, .08]} color="#a38054" />
        <mesh position={[0, 0, .047]}><planeGeometry args={[1.64, .96]} /><meshBasicMaterial map={mainArt} toneMapped={false} /></mesh>
      </group>
      <Box at={[0, 2.2, .23]} size={[.25, .085, .18]} color={wood} />
    </group>

    <group position={desk} rotation={[0, -.09, 0]} userData={{ inspect: 1 }} onClick={event => onInspect(1, event)}>
      <Box at={[0, .93, 0]} size={[2.18, .11, .95]} color={oak} />
      {[-.94, .94].flatMap(x => [-.34, .34].map(z => <Box key={`${x}:${z}`} at={[x, .47, z]} size={[.105, .94, .105]} color={wood} />))}
      <Box at={[0, .73, .35]} size={[1.96, .24, .13]} color="#8a5938" />
      <Box at={[0, .75, .43]} size={[.17, .035, .045]} color="#ceab72" />
      <Box at={[-.13, 1.01, .06]} size={[.53, .054, .41]} tilt={[0, -.16, 0]} color="#877455" />
      <Box at={[-.13, 1.041, .06]} size={[.504, .013, .37]} tilt={[0, -.16, 0]} color="#f6e5c8" />
      <Vessel at={[.65, 1.09, -.13]} top={.125} bottom={.105} height={.22} color="#a8835e" />
      {[-.09, -.045, 0, .045, .09].map((x, i) => <group key={x} position={[.65 + x, 1.21, -.12]} rotation={[.13, 0, (2 - i) * .13]}>
        <Vessel at={[0, .096, 0]} top={.011} bottom={.009} height={.32} color={oak} />
        <Vessel at={[0, .27, 0]} top={.018} bottom={.01} height={.054} color="#423324" />
      </group>)}
      <Vessel at={[-.69, 1.015, .06]} top={.19} bottom={.19} height={.033} color="#caad7d" />
      {['#c45b38', '#465788', '#ada949', '#e3c9a2'].map((color, i) => <Vessel key={color} at={[-.8 + i * .07, 1.04, .08 + (i % 2) * .055]} top={.029} bottom={.034} height={.018} color={color} />)}
    </group>

    <group position={[.38, 1.93, -3.47]} userData={{ inspect: 2 }} onClick={event => onInspect(2, event)}>
      <Box at={[0, 0, 0]} size={[1.24, 1.05, .08]} color={oak} />
      <mesh position={[0, 0, .048]}><planeGeometry args={[1.13, .94]} /><meshBasicMaterial map={rearArt} toneMapped={false} /></mesh>
    </group>

    <group position={cabinet}>
      <Box at={[0, .36, 0]} size={[2.18, .72, .54]} color={wood} />
      <Box at={[0, .75, 0]} size={[2.23, .085, .61]} color={oak} />
      {[-.74, 0, .74].map(x => <Box key={x} at={[x, .38, .281]} size={[.67, .62, .038]} color="#a46e46" />)}
      <Vessel at={[.63, 1.01, 0]} top={.15} bottom={.12} height={.43} color="#b79877" />
      <Box at={[-.42, .81, .07]} size={[.5, .07, .39]} color="#706448" />
    </group>

    <group position={[-3.18, .72, -2.95]} rotation={[-.17, -.12, -.07]}>
      <Box at={[0, 0, 0]} size={[1.49, 1.26, .11]} color={oak} />
      <mesh position={[0, 0, .063]}><planeGeometry args={[1.39, 1.15]} /><meshBasicMaterial map={spareArt} toneMapped={false} /></mesh>
    </group>
    <Vessel at={[-3.98, .26, .8]} top={.36} bottom={.28} height={.52} color="#997956" />
    <mesh position={[-3.98, .52, .8]} rotation={[-Math.PI / 2, 0, 0]}>
      <circleGeometry args={[.329, 24]} />
      <meshStandardMaterial color="#644c32" />
    </mesh>
    {[0, 1, 2, 3, 4, 5].map(i => {
      const angle = i * Math.PI / 3
      return <group key={i} position={[-3.98, .52, .8]} rotation={[0, angle, 0]}>
        <Box at={[.16, .48, 0]} size={[.019, 1.06, .019]} tilt={[0, 0, -.3]} color="#726344" />
        <mesh position={[.34, .83 + (i % 2) * .13, 0]} rotation={[.45, 0, -.4]} scale={[.14, .28, .07]} castShadow>
          <sphereGeometry args={[1, 8, 5]} />
          <meshStandardMaterial color={i % 2 ? '#878956' : '#595d38'} />
        </mesh>
      </group>
    })}
  </>
}
