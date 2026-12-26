'use client'

import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { useTexture } from '@react-three/drei'
import { Suspense, useEffect, useRef, useState, type RefObject } from 'react'
import { Euler, MathUtils, PerspectiveCamera, SRGBColorSpace, type Texture } from 'three'
import { Architecture } from './gallery-architecture'
import { artworkStop, paintingPosition, paintingSize, route, turnBetween, type FloorPoint, type GalleryArtwork } from './gallery-space'

type SceneProps = {
  artworks: readonly GalleryArtwork[]
  selected: number | null
  tourStop?: number | null
  viewport: RefObject<HTMLDivElement | null>
  onSelect: (index: number) => void
  onReady: () => void
  onUnavailable: () => void
  visible: boolean
  lite: boolean
}

const galleryEntrance: [number, number, number] = [-7.33, 1.66, 3.58]
function Painting({ art, texture, index, selected, nearby, onClick }: {
  art: GalleryArtwork; texture: Texture; index: number; selected: boolean; nearby: boolean;
  onClick: (event: ThreeEvent<MouseEvent>) => void
}) {
  texture.colorSpace = SRGBColorSpace
  texture.anisotropy = 8
  const position = paintingPosition(index)
  const { width: w, height: h } = paintingSize(art.aspect)
  const frame = '#a27644'
  const [hovered, setHovered] = useState(false)
  return <group position={[position.x, position.y, position.z]} rotation={[0, position.rotation, 0]} userData={{ inspect: index }}
    onClick={onClick} onPointerOver={() => setHovered(true)} onPointerOut={() => setHovered(false)}>
    <mesh position={[0, 0, -0.02]}>
      <planeGeometry args={[w + 0.23, h + 0.23]} />
      <meshBasicMaterial color="#ba8b5b" transparent opacity={selected || nearby || hovered ? 0.29 : 0.12} depthWrite={false} />
    </mesh>
    <mesh castShadow receiveShadow>
      <boxGeometry args={[w + 0.105, h + 0.105, 0.083]} />
      <meshStandardMaterial color={frame} metalness={0.3} roughness={0.43} />
    </mesh>
    <mesh position={[0, 0, 0.047]}>
      <planeGeometry args={[w, h]} />
      <meshBasicMaterial map={texture} toneMapped={false} />
    </mesh>
    {!selected && (nearby || hovered) && <group position={[0, -h / 2 - .135, .061]}>
      <mesh>
        <circleGeometry args={[.045, 24]} />
        <meshBasicMaterial color="#7b5e3d" transparent opacity={.81} />
      </mesh>
      <mesh position={[0, 0, .003]}>
        <ringGeometry args={[.028, .037, 24]} />
        <meshBasicMaterial color="#ffefd0" toneMapped={false} />
      </mesh>
    </group>}
    {[-1, 1].map(sign => <group key={sign}>
      <mesh position={[sign * (w / 2 + 0.041), 0, 0.049]}>
        <boxGeometry args={[0.012, h + 0.1, 0.018]} />
        <meshStandardMaterial color="#dcbb80" metalness={0.38} roughness={0.38} />
      </mesh>
      <mesh position={[0, sign * (h / 2 + 0.041), 0.049]}>
        <boxGeometry args={[w + 0.1, 0.012, 0.018]} />
        <meshStandardMaterial color="#dcbb80" metalness={0.38} roughness={0.38} />
      </mesh>
    </group>)}
  </group>
}

function Paintings({ artworks, selected, nearby, onClick }: {
  artworks: readonly GalleryArtwork[]
  selected: number | null
  nearby: number | null
  onClick: (index: number, event: ThreeEvent<MouseEvent>) => void
}) {
  const paintings = useTexture(artworks.map(art => `/${art.id}.webp`))
  return artworks.map((art, index) => <Painting key={art.id} art={art} texture={paintings[index]} index={index}
    selected={selected === index} nearby={nearby === index} onClick={event => onClick(index, event)} />)
}

function GalleryTour({ artworks, selected, tourStop = null, viewport, onSelect, onReady, lite }: SceneProps) {
  const { camera, gl, invalidate, size } = useThree()
  const fov = size.height > size.width ? 83 : 56
  const viewportAspect = size.width / Math.max(1, size.height)
  const artworkAspect = tourStop === null ? undefined : artworks[tourStop]?.aspect
  const motion = useRef({ path: [] as FloorPoint[], speed: 0, yaw: -.45, pitch: -.035, ready: false, reduced: false })
  const rotation = useRef(new Euler(0, 0, 0, 'YXZ'))

  useEffect(() => {
    const state = motion.current
    camera.position.set(...galleryEntrance)
    camera.rotation.set(state.pitch, state.yaw, 0, 'YXZ')
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)')
    const update = () => { state.reduced = preference.matches; invalidate() }
    update()
    preference.addEventListener('change', update)
    return () => preference.removeEventListener('change', update)
  }, [camera, invalidate])

  useEffect(() => {
    if (camera instanceof PerspectiveCamera) {
      camera.fov = fov
      camera.updateProjectionMatrix()
      invalidate()
    }
  }, [camera, fov, invalidate])

  useEffect(() => {
    const host = viewport.current
    if (!host) return
    const focus = () => host.focus({ preventScroll: true })
    const inspect = (event: KeyboardEvent) => {
      const index = tourStop ?? 0
      if (!artworks[index] || (event.key !== 'Enter' && event.key !== ' ')) return
      event.preventDefault()
      onSelect(index)
    }
    gl.domElement.addEventListener('pointerdown', focus)
    host.addEventListener('keydown', inspect)
    return () => {
      gl.domElement.removeEventListener('pointerdown', focus)
      host.removeEventListener('keydown', inspect)
    }
  }, [artworks, gl, onSelect, tourStop, viewport])

  useEffect(() => {
    if (tourStop === null || artworkAspect === undefined) return
    const stop = artworkStop(tourStop, artworkAspect, fov, viewportAspect)
    motion.current.path = route(camera.position, stop)
    invalidate()
  }, [artworkAspect, camera, fov, invalidate, tourStop, viewportAspect])

  useFrame((_, delta) => {
    const state = motion.current
    if (!state.ready) {
      gl.shadowMap.autoUpdate = false
      gl.shadowMap.needsUpdate = true
      state.ready = true
      onReady()
    }
    if (tourStop === null || artworkAspect === undefined) return
    const pos = camera.position
    const dt = Math.min(delta, 0.1)
    if (state.path.length) {
      const end = state.path[state.reduced ? state.path.length - 1 : 0]
      const dx = end.x - pos.x, dz = end.z - pos.z
      const gap = Math.hypot(dx, dz)
      const targetSpeed = state.path.length === 1 ? MathUtils.clamp(gap * 3, .65, 3.4) : 3.4
      state.speed = MathUtils.lerp(state.speed, targetSpeed, 1 - Math.exp(-dt * 6))
      const step = state.speed * dt
      if (state.reduced || gap <= step) {
        pos.x = end.x
        pos.z = end.z
        if (state.reduced) state.path = []
        else state.path.shift()
        if (!state.path.length) state.speed = 0
      } else {
        pos.x += dx * step / gap
        pos.z += dz * step / gap
      }
    }
    const painting = paintingPosition(tourStop)
    const dx = painting.x - pos.x, dz = painting.z - pos.z
    const gap = Math.hypot(dx, dz)
    const waypoint = state.path.length > 1 && pos.x * painting.x < 0 ? state.path[0] : null
    const yaw = waypoint ? Math.atan2(pos.x - waypoint.x, pos.z - waypoint.z) : Math.atan2(-dx, -dz)
    const eyeHeight = waypoint ? galleryEntrance[1] : MathUtils.lerp(painting.y - .09, galleryEntrance[1], MathUtils.smoothstep(gap, 1.5, 3.2))
    const pitch = waypoint ? -.035 : Math.atan2(painting.y - pos.y, gap)
    const blend = state.reduced ? 1 : 1 - Math.exp(-dt * 4.5)
    pos.y = MathUtils.lerp(pos.y, eyeHeight, blend)
    state.yaw += turnBetween(state.yaw, yaw) * blend
    state.pitch = MathUtils.lerp(state.pitch, pitch, blend)
    camera.quaternion.setFromEuler(rotation.current.set(state.pitch, state.yaw, 0, 'YXZ'))
    if (state.path.length || Math.abs(turnBetween(state.yaw, yaw)) > .001 || Math.abs(state.pitch - pitch) > .001 ||
        Math.abs(pos.y - eyeHeight) > .001) invalidate()
  })

  return <>
    <Architecture reflections={!lite} />
    <Paintings artworks={artworks} selected={selected} nearby={tourStop}
      onClick={(index, event) => {
        if (event.delta > 7) return
        event.stopPropagation()
        onSelect(index)
      }} />
  </>
}

export default function Gallery3DScene(props: SceneProps) {
  return <Canvas
    aria-hidden="true"
    camera={{ fov: 56, near: 0.1, far: 55, position: [...galleryEntrance] }}
    dpr={props.lite ? [1, 1.25] : [1, 1.6]}
    shadows="percentage"
    frameloop={props.visible ? 'demand' : 'never'}
    gl={{ antialias: true, alpha: false, powerPreference: 'high-performance' }}
    onCreated={({ gl }) => {
      gl.setClearColor('#e9d4b8')
      gl.domElement.addEventListener('webglcontextlost', props.onUnavailable, { once: true })
    }}
  >
    <Suspense fallback={null}><GalleryTour {...props} /></Suspense>
  </Canvas>
}
