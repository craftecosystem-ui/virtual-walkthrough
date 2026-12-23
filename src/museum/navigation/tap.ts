import type { ThreeEvent } from '@react-three/fiber'

/** How far (px) the pointer may stray between press and release: a finger is less steady than a mouse. */
export const strayLimit = (pointerType: string | undefined) => (pointerType === 'touch' ? 12 : 6)

/** The click ended a drag (the visitor was looking round), so it means nothing here. */
export const wasDrag = (e: ThreeEvent<MouseEvent>) => e.delta > strayLimit((e.nativeEvent as PointerEvent).pointerType)
