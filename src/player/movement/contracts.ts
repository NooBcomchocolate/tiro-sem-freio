import type { Vec3 } from '../../shared/math'
export interface WallContact {
  id: string
  normal: Vec3
}
export interface Contacts {
  grounded: boolean
  normal: Vec3
  groundDistance: number
  wall: WallContact | null
}
export interface PadImpulse {
  id: string
  impulse: Vec3
  carry: number
}
export const emptyContacts = (): Contacts => ({
  grounded: false,
  normal: { x: 0, y: 1, z: 0 },
  groundDistance: Infinity,
  wall: null,
})
