/**
 * What comes into a room once the door can be opened fades in, 0.6 s, instead of standing there of a sudden. Until its pictures are on the card and
 * its programs are built it is hidden, so that no picture of the visit waits for it.
 */
import { useThree, type RootState } from '@react-three/fiber'
import { useContext, useLayoutEffect, useRef, type ReactNode } from 'react'
import type * as THREE from 'three'
import { requestShadowRefresh } from '../lighting/SkyAndSun'
import { InMuseumScene } from '../models/sceneContext'
import { useMuseum } from '../state/store'
import { arriving } from '../navigation/whole'
import { isWebGPU } from '../utils/renderer'
import { fade, FADE_MS } from './fade'
import { makeReady } from './Precompile'
import { preparation } from './preparation'

function arrive(piece: THREE.Object3D, get: () => RootState): () => void {
  let over = false
  let end = () => {}
  piece.visible = false
  piece.updateWorldMatrix(true, false)
  const { elements: e } = piece.matrixWorld
  // nobody comes to see its room before it stands there
  const stands = arriving({ x: e[12], z: e[14] })
  // after the effects of what is inside, which still change its materials
  const t = setTimeout(async () => {
    const { gl, scene, camera } = get()
    try {
      await makeReady(gl, scene, camera, piece, () => over)
    } catch (e) {
      console.warn('[museum] a piece could not be made ready ahead', e)
    }
    if (over) return
    piece.visible = true
    end = fade(piece, undefined, () => requestShadowRefresh(2))
    setTimeout(() => (end(), stands()), FADE_MS + 100)
  }, 50)
  return () => {
    over = true
    clearTimeout(t)
    end()
    stands()
    piece.visible = true
  }
}

/** `inRoom`: said by what is not within <SceneObjects/> but never stands in the 3D viewer either. */
export function FadeIn({ inRoom = false, children }: { inRoom?: boolean; children: ReactNode }) {
  const ref = useRef<THREE.Group>(null)
  const get = useThree((s) => s.get)
  const inMuseum = useContext(InMuseumScene) || inRoom
  useLayoutEffect(() => {
    // until the first room stands Precompile makes all ready, and nobody sees it
    if (!inMuseum || !ref.current || isWebGPU() || (useMuseum.getState().phase !== 'entered' && !preparation.standing)) return
    return arrive(ref.current, get)
  }, [get, inMuseum])
  return <group ref={ref}>{children}</group>
}
