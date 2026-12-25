'use client'

import type { ThreeEvent } from '@react-three/fiber'
import { useTexture } from '@react-three/drei'
import { useEffect, useMemo } from 'react'
import { RepeatWrapping, SRGBColorSpace, Vector2, type Texture } from 'three'
import { CoastalView, Olive } from './gallery-architecture'
import type { FloorPoint } from './gallery-space'

type Point = [number, number, number]
type Hit = ThreeEvent<MouseEvent>

const studio = { left: -5, right: 5, front: 4.19, back: -3.59, height: 4.68 }
const easel: Point = [-2.12, 0, -1.52]
const desk: Point = [2.38, 0, -1.75]
const cabinet: Point = [3.35, 0, -3.15]
const plantPositions = [{ x: -3.98, z: .8, scale: .86 }, { x: -.93, z: -2.85, scale: .65 }, { x: 4.14, z: -.62, scale: .85 }]

const footprints = [
  { x: easel[0], z: easel[2], width: 1.78, depth: .94 },
  { x: desk[0], z: desk[2], width: 2.2, depth: .94 },
  { x: cabinet[0], z: cabinet[2], width: 2.2, depth: .55 },
  { x: -3.18, z: -2.95, width: 1.65, depth: .7 },
  ...plantPositions.map(({ x, z }) => ({ x, z, width: .65, depth: .65 })),
  { x: .97, z: -1.62, width: .54, depth: .54 },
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
const vaseProfile = [[.05, 0], [.075, .025], [.095, .085], [.08, .155], [.045, .20], [.049, .234]]
  .map(([radius, height]) => new Vector2(radius, height))

function Box({ at, size, color, texture, normal, tilt = [0, 0, 0] }: {
  at: Point; size: Point; color: string; texture?: Texture; normal?: Texture; tilt?: Point
}) {
  return <mesh position={at} rotation={tilt} castShadow receiveShadow>
    <boxGeometry args={size} />
    <meshStandardMaterial color={color} map={texture} normalMap={normal} normalScale={[.18, .18]} roughness={.81} />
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

function Bouquet({ at }: { at: Point }) {
  return <group position={at}>
    <mesh castShadow receiveShadow>
      <latheGeometry args={[vaseProfile, 24]} />
      <meshStandardMaterial color="#ead9bb" roughness={.74} />
    </mesh>
    {['#eace94', '#fff2d4', '#c78a55', '#eabf77', '#fff3dc', '#e8c799', '#f2d29e'].map((color, i) => {
      const height = .31 + (i % 3) * .055
      return <group key={color} rotation={[.04, i * 2.399, .16 + (i % 3) * .15]}>
        <Vessel at={[0, .25, 0]} top={.004} bottom={.005} height={height} color="#64704a" />
        <mesh position={[0, .25 + height / 2, 0]} scale={[1, .52, 1]} castShadow>
          <sphereGeometry args={[.040, 10, 7]} />
          <meshStandardMaterial color={color} roughness={.81} />
        </mesh>
        <mesh position={[.023, .31, 0]} rotation={[0, .1, -.65]} scale={[.02, .053, .008]} castShadow>
          <sphereGeometry args={[1, 6, 4]} /><meshStandardMaterial color="#737d51" />
        </mesh>
      </group>
    })}
  </group>
}

export function StudioArchitecture({ onFloor, onInspect }: {
  onFloor: (event: Hit) => void; onInspect: (index: number, event: Hit) => void
}) {
  const [mainArt, rearArt, spareArt, plasterImage, normalImage, parquet] = useTexture([
    '/4.webp', '/7.webp', '/2.webp', '/gallery-plaster-diffuse.webp', '/gallery-plaster-normal.webp', '/avira-studio-parquet.webp',
  ])
  const [plaster, normal] = useMemo(() => [plasterImage, normalImage].map(image => {
    const surface = image.clone()
    surface.wrapS = surface.wrapT = RepeatWrapping
    surface.repeat.set(1.4, 1.1)
    surface.anisotropy = 8
    surface.needsUpdate = true
    return surface
  }), [plasterImage, normalImage])
  useEffect(() => () => { plaster.dispose(); normal.dispose() }, [plaster, normal])
  mainArt.colorSpace = rearArt.colorSpace = spareArt.colorSpace = plaster.colorSpace = parquet.colorSpace = SRGBColorSpace
  parquet.wrapS = parquet.wrapT = RepeatWrapping
  parquet.repeat.set(2.85, 2.22)
  parquet.anisotropy = 12

  const renderWall = (at: Point, size: Point) =>
    <Box at={at} size={size} color="#fff4e2" texture={plaster} normal={normal} />

  return <>
    <ambientLight intensity={.63} color="#fff3e5" />
    <hemisphereLight args={['#f3f7ff', '#b9a38a', 1.8]} />
    <directionalLight position={[-7.3, 6.3, -4.95]} color="#fff0d7" intensity={3.05} castShadow
      shadow-mapSize={[2048, 2048]} shadow-radius={3}
      shadow-camera-left={-7} shadow-camera-right={7} shadow-camera-top={6} shadow-camera-bottom={-6}
      shadow-bias={-.00017} shadow-normalBias={.018} />
    <pointLight position={[1.2, 3.1, 2.6]} color="#fff0d8" intensity={16} distance={10} />

    <mesh position={[0, -.015, .3]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow onClick={onFloor}>
      <planeGeometry args={[10, 7.8]} />
      <meshStandardMaterial map={parquet} color="#fff2e0" roughness={.58} />
    </mesh>
    <mesh position={[.08, -.004, .86]} rotation={[-Math.PI / 2, 0, .03]} receiveShadow onClick={onFloor}>
      <planeGeometry args={[4.14, 2.8]} />
      <meshStandardMaterial color="#cabb9e" roughness={1} />
    </mesh>
    {[-1.98, 1.98].map(x => <Box key={x} at={[x, -.001, .86]} size={[.042, .002, 2.77]} color="#805a40" />)}

    {renderWall([-3.56, 2.34, -3.68], [2.88, 4.68, .17])}
    {renderWall([2.96, 2.34, -3.68], [4.08, 4.68, .17])}
    {renderWall([-.60, .35, -3.68], [3.04, .7, .17])}
    {renderWall([-.60, 4.49, -3.68], [3.04, .38, .17])}
    {renderWall([5.08, 2.34, .3], [.17, 4.68, 7.8])}
    {renderWall([0, 2.34, 4.25], [10, 4.68, .12])}
    <mesh position={[0, studio.height, .3]} rotation={[Math.PI / 2, 0, 0]} receiveShadow>
      <planeGeometry args={[10, 7.8]} />
      <meshStandardMaterial color="#f4e5cd" emissive="#efd5ac" emissiveIntensity={.16} roughness={.92} />
    </mesh>
    {[-4.79, 4.79].map(x => <Box key={x} at={[x, 4.54, .3]} size={[.40, .22, 7.8]} color="#ebdcc4" />)}
    <Box at={[0, .075, -3.48]} size={[10, .15, .05]} color="#b49572" />

    <CoastalView position={[0, 1.7, -10.2]} rotation={[0, 0, 0]} size={[29.9, 13]} />
    <CoastalView position={[-11, 1.45, .35]} rotation={[0, Math.PI / 2, 0]} size={[30.8, 13.4]} />
    <Box at={[-.60, .716, -3.56]} size={[3.19, .10, .29]} color={linen} />
    {[-2.105, -1.353, -.60, .153, .905].map(x => <Box key={x} at={[x, 2.51, -3.56]} size={[.072, 3.58, .19]} color="#b08e65" />)}
    {[.76, 2.39, 3.66, 4.29].map(y => <Box key={y} at={[-.60, y, -3.56]} size={[3.06, .083, .19]} color="#b28f66" />)}

    {renderWall([-5.04, .36, .3], [.19, .72, 7.8])}
    {renderWall([-5.04, 4.49, .3], [.19, .38, 7.8])}
    {[-3.48, -1.71, .25, 2.18, 4.06].map((z, i) =>
      <Box key={z} at={[-4.99, 2.51, z]} size={[.22, 3.59, i % 2 === 0 ? .15 : .062]} color="#b09068" />)}
    {[.78, 2.39, 3.66, 4.27].map(y => <Box key={y} at={[-4.99, y, .3]} size={[.21, .083, 7.7]} color="#ab8a63" />)}
    <Box at={[-4.94, .735, .3]} size={[.34, .09, 7.7]} color={linen} />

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
      <Box at={[-.13, 1.05, .06]} size={[.012, .007, .343]} tilt={[0, -.16, 0]} color="#c4a67e" />
      <Vessel at={[.65, 1.09, -.13]} top={.125} bottom={.105} height={.22} color="#a8835e" />
      {[-.09, -.045, 0, .045, .09].map((x, i) => <group key={x} position={[.65 + x, 1.21, -.12]} rotation={[.13, 0, (2 - i) * .13]}>
        <Vessel at={[0, .096, 0]} top={.011} bottom={.009} height={.32} color={oak} />
        <Vessel at={[0, .27, 0]} top={.018} bottom={.01} height={.054} color="#423324" />
      </group>)}
      <Vessel at={[-.69, 1.015, .06]} top={.19} bottom={.19} height={.033} color="#caad7d" />
      {['#c45b38', '#465788', '#ada949', '#e3c9a2'].map((color, i) => <Vessel key={color} at={[-.8 + i * .07, 1.04, .08 + (i % 2) * .055]} top={.029} bottom={.034} height={.018} color={color} />)}
      <Bouquet at={[-.83, .986, -.25]} />
      <Box at={[.52, .997, .25]} size={[.25, .028, .075]} tilt={[0, -.55, 0]} color="#c1a17b" />
      <Box at={[.77, 1.004, .245]} size={[.20, .032, .06]} tilt={[0, .25, 0]} color="#876b52" />
    </group>

    <group position={[1.75, 2.08, -3.47]} userData={{ inspect: 2 }} onClick={event => onInspect(2, event)}>
      <Box at={[0, 0, 0]} size={[1.24, 1.05, .08]} color={oak} />
      <mesh position={[0, 0, .048]}><planeGeometry args={[1.13, .94]} /><meshBasicMaterial map={rearArt} toneMapped={false} /></mesh>
    </group>

    <group position={cabinet}>
      <Box at={[0, .36, 0]} size={[2.18, .72, .54]} color={wood} />
      <Box at={[0, .75, 0]} size={[2.23, .085, .61]} color={oak} />
      {[-.74, 0, .74].map(x => <Box key={x} at={[x, .38, .281]} size={[.67, .62, .038]} color="#a46e46" />)}
      <Bouquet at={[.61, .8, .03]} />
      {['#706448', '#ad8054', '#d5c5a2', '#84725e'].map((color, i) =>
        <Box key={color} at={[-.42, .825 + .046 * i, .07]} size={[.52 - i * .023, .046, .38]} tilt={[0, (.12 - i * .10), 0]} color={color} />)}
    </group>

    <group position={[-3.18, .72, -2.95]} rotation={[-.17, -.12, -.07]}>
      <Box at={[0, 0, 0]} size={[1.49, 1.26, .11]} color={oak} />
      <mesh position={[0, 0, .063]}><planeGeometry args={[1.39, 1.15]} /><meshBasicMaterial map={spareArt} toneMapped={false} /></mesh>
    </group>
    <group position={[.97, 0, -1.62]}>
      <Vessel at={[0, .46, 0]} top={.27} bottom={.27} height={.068} color="#a7724b" />
      {[-.16, .16].flatMap(x => [-.16, .16].map(z => <Box key={`${x}:${z}`} at={[x, .21, z]} size={[.058, .43, .058]}
        tilt={[-z * .6, 0, x * .6]} color={oak} />))}
    </group>
    {plantPositions.map(plant => <Olive key={plant.x} {...plant} />)}
  </>
}
