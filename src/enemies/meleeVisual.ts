import {
  Box3,
  BoxGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  Object3D,
  Vector3,
  type BufferGeometry,
} from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import type { Enemy } from './Enemy'
import type { EnemyVisual } from './models'
import { armPose, gauntletDrop } from './meleePose'

const cache = new Map<string, { model: Promise<Group>; users: number }>()
function acquire(asset: string) {
  let entry = cache.get(asset)
  if (!entry) {
    entry = {
      model: new GLTFLoader()
        .loadAsync(import.meta.env.BASE_URL + 'melees/' + asset + '.glb')
        .then((g) => g.scene),
      users: 0,
    }
    cache.set(asset, entry)
  }
  entry.users++
  return entry
}
export const meleeVisual =
  (asset: string) =>
  (enemy: Enemy): EnemyVisual => {
    const root = new Group(),
      entry = acquire(asset)
    let alive = true,
      wheel: Group | undefined
    const pieces: { node: Object3D; base: Vector3 }[] = []
    const arms = new Map<number, Group>()
    let skinGeometry: BufferGeometry | undefined
    void entry.model
      .then((source) => {
        if (!alive) return
        const model = source.clone(true)
        const height = new Box3().setFromObject(model).getSize(new Vector3()).y
        model.scale.setScalar(enemy.height / height)
        for (const node of [...model.children]) {
          if (/^(Tambor|Pneu|Placa.radial|Cubo)/.test(node.name)) {
            if (!wheel) {
              wheel = new Group()
              wheel.position.y = asset === 'Investidor' ? 0.77 : 0.48
              model.add(wheel)
            }
            node.position.y -= wheel.position.y
            wheel.add(node)
          } else if (
            (asset === 'Perseguidor' || asset === 'Duelista') &&
            /^(Antebraço|Punho|Cabo|Faca|Espada|Guarda|Empunhadura|Mão)/.test(
              node.name,
            )
          ) {
            const side = Math.sign(node.position.x)
            let arm = arms.get(side)
            if (!arm) {
              arm = new Group()
              arm.position.set(
                side * (asset === 'Perseguidor' ? 0.45 : 0.28),
                asset === 'Perseguidor' ? 1.35 : 2.12,
                0,
              )
              model.add(arm)
              arms.set(side, arm)
            }
            if (node.name === 'Faca' && node instanceof Mesh) {
              switch ((enemy.life - 1) % 4) {
                case 1:
                  node.scale.z *= 1.45
                  break
                case 2:
                  skinGeometry = new BoxGeometry(0.28, 0.13, 0.18)
                  break
                case 3:
                  skinGeometry = new CylinderGeometry(
                    0.1,
                    0.045,
                    0.56,
                    12,
                  ).rotateX(Math.PI / 2)
                  break
              }
              if (skinGeometry) node.geometry = skinGeometry
            }
            node.position.sub(arm.position)
            arm.add(node)
          } else pieces.push({ node, base: node.position.clone() })
        }
        root.add(model)
      })
      .catch((error) => console.error('Modelo melee', asset, error))
    return {
      root,
      animate: (e, now) => {
        if (wheel)
          wheel.rotation.x = e.odometer / (asset === 'Investidor' ? 0.75 : 0.46)
        const active = e.phase === 'attack',
          ready = e.phase === 'windup'
        for (const [side, arm] of arms) {
          const pose = armPose(e, side)
          arm.rotation.y = pose.angle
          arm.position.z = pose.forward
        }
        for (const { node, base } of pieces) {
          node.position.copy(base)
          if (asset === 'Investidor' && (active || ready)) {
            node.position.y -= 0.36
            node.position.z += 0.48
          }
          if (asset === 'Avancador' && active && node.name.startsWith('Cone'))
            node.position.x = 0
          if (asset === 'Saltador') {
            node.position.y += ready
              ? -0.13
              : e.phase === 'move'
                ? 0.07 * Math.abs(Math.sin(now * 12))
                : 0
            if (/^(Manopla|Nó)/.test(node.name))
              node.position.y += gauntletDrop(e)
          }
        }
      },
      dispose: () => {
        alive = false
        skinGeometry?.dispose()
        root.clear()
        if (--entry.users === 0) {
          cache.delete(asset)
          void entry.model
            .then((model) =>
              model.traverse((node) => {
                if (node instanceof Mesh) {
                  node.geometry.dispose()
                  for (const m of [node.material].flat()) m.dispose()
                }
              }),
            )
            .catch(() => {})
        }
      },
    }
  }
