import type { CapsuleWorld } from '../../physics/CapsuleWorld'
import type { NavigationField } from '../../enemies/Navigation'
import type * as T from 'three'
import type R from '@dimforge/rapier3d-compat'
import type { Drawing } from '../../rendering/environment/drawing'
import type { Session } from '../../core/Session'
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
  colliders?: readonly { id: string; create: () => R.ColliderDesc }[]
  reflectiveBlocks?: readonly string[]
  enemySpawns?: readonly Vec3[]
  navigation?: {
    create?: (physics: CapsuleWorld, arena: Arena) => NavigationField
    spacing?: number
    bounds?: { min: Vec3; max: Vec3 }
  }
  spawnDistance?: number
  killY?: number
  menuCamera?: { at: Vec3; target: Vec3 }
  environment?: (drawing: Drawing) => {
    sun?: T.DirectionalLight
    layers?: T.Mesh[]
    dispose?: () => void
  }
  interactions?: (session: Session) => {
    step: (dt: number) => void
    dispose: () => void
  }
  name: string
  spawn: Vec3
  blocks: Block[]
  pads: JumpPad[]
  targets?: readonly TargetDefinition[]
}
