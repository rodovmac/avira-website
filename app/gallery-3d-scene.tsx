'use client'

import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { useTexture } from '@react-three/drei'
import { Suspense, useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import { Euler, MathUtils, PerspectiveCamera, Raycaster, SRGBColorSpace, Vector2, type Texture } from 'three'
import { Architecture } from './gallery-architecture'
import { canWalk, galleryLook, paintingPosition, paintingSize, route, turnBetween, type FloorPoint, type GalleryArtwork } from './gallery-space'
import { StudioArchitecture, studioCanWalk } from './artist-studio-space'

type SceneProps = {
  artworks: readonly GalleryArtwork[]
  selected: number | null
  studio?: boolean
  viewport: RefObject<HTMLDivElement | null>
  onSelect: (index: number) => void
  onExplore: () => void
  onReady: () => void
  onUnavailable: () => void
  visible: boolean
  lite: boolean
}

const galleryEntrance: [number, number, number] = [-7.33, 1.66, 3.58]
const studioEntrance: [number, number, number] = [0, 1.64, 3.57]
const pointerCenter = new Vector2()
const walkKeys = new Set(['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'])
const physicalKeys: Record<string, string> = { KeyW: 'w', KeyA: 'a', KeyS: 's', KeyD: 'd' }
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

function World({ artworks, selected, studio, viewport, onSelect, onExplore, onReady, lite }: SceneProps) {
  const { camera, gl, invalidate, scene, size } = useThree()
  const portrait = size.height > size.width
  const [initialYaw, initialPitch] = useRef(studio ? [portrait ? 0.19 : 0.02, portrait ? -0.11 : -0.035] : [-0.45, -0.035]).current
  const isWalkable = studio ? studioCanWalk : canWalk
  const control = useRef({
    desiredYaw: initialYaw, desiredPitch: initialPitch, yaw: initialYaw, pitch: initialPitch,
    keys: new Set<string>(), path: [] as FloorPoint[],
    touch: null as { id: number; x: number; y: number; moved: boolean } | null,
    moved: false, reduced: false, guided: false, guideTimer: 0,
  })
  const rendered = useRef(false)
  const orientation = useRef(new Euler(0, 0, 0, 'YXZ'))
  const ray = useRef(new Raycaster())
  const [nearby, setNearby] = useState<number | null>(null)
  const nearbyIndex = useRef<number | null>(null)

  const cancelGuide = useCallback(() => {
    window.clearTimeout(control.current.guideTimer)
    control.current.guided = false
  }, [])

  const armGuide = useCallback(() => {
    if (studio) return
    const c = control.current
    cancelGuide()
    c.guideTimer = window.setTimeout(() => {
      if (c.touch || c.keys.size || c.path.length) return
      const { adjustment } = galleryLook(camera.position, c.desiredYaw, c.desiredPitch, artworks)
      if (!adjustment) return
      c.guided = true
      c.desiredYaw = adjustment.yaw
      c.desiredPitch = adjustment.pitch
      invalidate()
    }, 1450)
  }, [artworks, camera, cancelGuide, invalidate, studio])

  useEffect(() => cancelGuide, [cancelGuide])

  useEffect(() => {
    camera.position.set(...(studio ? studioEntrance : galleryEntrance))
    camera.rotation.set(initialPitch, initialYaw, 0, 'YXZ')
    control.current.reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  }, [camera, initialPitch, initialYaw, studio])

  useEffect(() => {
    if (camera instanceof PerspectiveCamera) {
      camera.fov = portrait ? 83 : 56
      camera.updateProjectionMatrix()
      invalidate()
    }
  }, [camera, invalidate, portrait])

  useEffect(() => {
    const host = viewport.current
    if (!host) return
    const c = control.current
    const dom = gl.domElement
    const down = (event: PointerEvent) => {
      if (event.button !== 0 || !event.isPrimary) return
      cancelGuide()
      host.focus({ preventScroll: true })
      c.touch = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false }
      c.moved = false
    }
    const move = (event: PointerEvent) => {
      const p = c.touch
      if (!p || p.id !== event.pointerId) return
      const dx = event.clientX - p.x, dy = event.clientY - p.y
      if (!p.moved && Math.hypot(dx, dy) < 5) return
      if (!p.moved) {
        dom.setPointerCapture(event.pointerId)
        dom.style.cursor = 'grabbing'
        onExplore()
      }
      p.moved = c.moved = true
      p.x = event.clientX
      p.y = event.clientY
      c.path = []
      c.desiredYaw -= dx * 0.0038
      c.desiredPitch = MathUtils.clamp(c.desiredPitch - dy * 0.0038, -1.07, 1.07)
      invalidate()
    }
    const up = (event: PointerEvent) => {
      if (c.touch?.id !== event.pointerId) return
      const lookedAround = c.touch.moved
      c.touch = null
      dom.style.cursor = ''
      if (lookedAround) armGuide()
    }
    const keydown = (event: KeyboardEvent) => {
      const key = physicalKeys[event.code] ?? event.key.toLowerCase()
      if (event.altKey || event.ctrlKey || event.metaKey) return
      if (key === 'enter' || key === ' ') {
        event.preventDefault()
        cancelGuide()
        ray.current.setFromCamera(pointerCenter, camera)
        for (const hit of ray.current.intersectObjects(scene.children, true)) {
          let object = hit.object
          while (object.parent && typeof object.userData.inspect !== 'number') object = object.parent
          if (typeof object.userData.inspect === 'number') {
            onSelect(object.userData.inspect)
            break
          }
        }
        return
      }
      if (!walkKeys.has(key)) return
      event.preventDefault()
      cancelGuide()
      if (!c.keys.size) onExplore()
      c.keys.add(key)
      c.path = []
      invalidate()
    }
    const keyup = (event: KeyboardEvent) => {
      if (c.keys.delete(physicalKeys[event.code] ?? event.key.toLowerCase()) && !c.keys.size) armGuide()
    }
    const clear = () => { c.keys.clear(); c.touch = null; dom.style.cursor = ''; cancelGuide() }
    dom.addEventListener('pointerdown', down)
    dom.addEventListener('pointermove', move)
    dom.addEventListener('pointerleave', up)
    dom.addEventListener('lostpointercapture', up)
    window.addEventListener('pointerup', up)
    dom.addEventListener('pointercancel', up)
    host.addEventListener('keydown', keydown)
    window.addEventListener('keyup', keyup)
    host.addEventListener('blur', clear)
    window.addEventListener('blur', clear)
    return () => {
      dom.removeEventListener('pointerdown', down)
      dom.removeEventListener('pointermove', move)
      dom.removeEventListener('pointerleave', up)
      dom.removeEventListener('lostpointercapture', up)
      window.removeEventListener('pointerup', up)
      dom.removeEventListener('pointercancel', up)
      host.removeEventListener('keydown', keydown)
      window.removeEventListener('keyup', keyup)
      host.removeEventListener('blur', clear)
      window.removeEventListener('blur', clear)
      clear()
    }
  }, [armGuide, camera, cancelGuide, gl, invalidate, onExplore, onSelect, scene, viewport])

  useFrame((_, delta) => {
    const c = control.current, pos = camera.position
    if (!rendered.current) {
      gl.shadowMap.autoUpdate = false
      gl.shadowMap.needsUpdate = true
      rendered.current = true
      onReady()
    }
    const dt = Math.min(delta, 0.05)
    if (c.keys.size) {
      const forward = Number(c.keys.has('w') || c.keys.has('arrowup')) - Number(c.keys.has('s') || c.keys.has('arrowdown'))
      const side = Number(c.keys.has('d') || c.keys.has('arrowright')) - Number(c.keys.has('a') || c.keys.has('arrowleft'))
      const speed = (2.55 * dt) / (Math.hypot(forward, side) || 1)
      const x = pos.x + (-Math.sin(c.yaw) * forward + Math.cos(c.yaw) * side) * speed
      const z = pos.z + (-Math.cos(c.yaw) * forward - Math.sin(c.yaw) * side) * speed
      if (isWalkable({ x, z: pos.z })) pos.x = x
      if (isWalkable({ x: pos.x, z })) pos.z = z
    }
    if (c.path.length) {
      const end = c.path[0]
      const dx = end.x - pos.x, dz = end.z - pos.z
      const gap = Math.hypot(dx, dz)
      const step = (c.reduced ? 8 : c.path.length === 1 ? MathUtils.clamp(gap * 3, 0.65, 4.2) : 4.2) * dt
      if (gap <= step) {
        pos.x = end.x
        pos.z = end.z
        c.path.shift()
        if (!c.path.length) armGuide()
      } else {
        pos.x += dx * step / gap
        pos.z += dz * step / gap
      }
    }
    const blend = c.reduced ? 1 : 1 - Math.exp(-dt * (c.guided ? 2.5 : 9))
    c.yaw += turnBetween(c.yaw, c.desiredYaw) * blend
    c.pitch = MathUtils.lerp(c.pitch, c.desiredPitch, blend)
    camera.quaternion.setFromEuler(orientation.current.set(c.pitch, c.yaw, 0, 'YXZ'))
    if (!studio) {
      const next = galleryLook(pos, c.yaw, c.pitch, artworks).nearby
      if (nearbyIndex.current !== next) {
        nearbyIndex.current = next
        setNearby(next)
      }
    }
    if (c.keys.size || c.path.length || Math.abs(turnBetween(c.yaw, c.desiredYaw)) > 0.001 ||
        Math.abs(c.pitch - c.desiredPitch) > 0.001) invalidate()
  })

  function walk(event: ThreeEvent<MouseEvent>) {
    if (control.current.moved || event.delta > 7) return
    event.stopPropagation()
    const point = { x: event.point.x, z: event.point.z }
    const path = route(camera.position, point, isWalkable)
    if (!path.length) return
    onExplore()
    control.current.path = path
    invalidate()
  }

  function inspect(index: number, event: ThreeEvent<MouseEvent>) {
    if (control.current.moved || event.delta > 7) return
    event.stopPropagation()
    cancelGuide()
    onSelect(index)
  }

  if (studio) return <StudioArchitecture onFloor={walk} onInspect={inspect} />
  return <>
    <Architecture onFloor={walk} reflections={!lite} />
    <Paintings artworks={artworks} selected={selected} nearby={nearby} onClick={inspect} />
  </>
}

export default function Gallery3DScene(props: SceneProps) {
  return <Canvas
    aria-hidden="true"
    camera={{ fov: 56, near: 0.1, far: 55, position: [...(props.studio ? studioEntrance : galleryEntrance)] }}
    dpr={props.lite ? [1, 1.25] : [1, 1.6]}
    shadows="percentage"
    frameloop={props.visible ? 'demand' : 'never'}
    gl={{ antialias: true, alpha: false, powerPreference: 'high-performance' }}
    onCreated={({ gl }) => {
      gl.setClearColor('#e9d4b8')
      gl.domElement.addEventListener('webglcontextlost', props.onUnavailable, { once: true })
    }}
  >
    <Suspense fallback={null}><World {...props} /></Suspense>
  </Canvas>
}
