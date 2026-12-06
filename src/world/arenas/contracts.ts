import type { TargetDefinition } from '../targets/definitions'
import type { Vec3 } from '../../shared/math'
import type { PadImpulse } from '../../player/movement/contracts'
export type Finish =
  'concrete' | 'chalk' | 'rust' | 'metal' | 'orange' | 'asphalt' | 'sand'
export interface Block {
  id: string
  at: Vec3
  size: Vec3
  finish: Finish
  pitch: number
  roll?: number
}
export interface JumpPad extends PadImpulse {
  at: Vec3
  radius: number
}
export interface Arena {
  name: string
  spawn: Vec3
  blocks: Block[]
  pads: JumpPad[]
  targets?: readonly TargetDefinition[]
}
