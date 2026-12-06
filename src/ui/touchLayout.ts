import { controlIds, type ControlId } from '../input/touchControls'
import { clamp } from '../shared/math'
import type {
  ControlPosition,
  MobilePreferences,
} from '../services/mobilePreferences'

export interface ControlBox {
  x: number
  y: number
  size: number
}
interface Bounds {
  left: number
  right: number
  top: number
  bottom: number
}

const gap = 8

export function resolveTouchLayout(
  p: MobilePreferences,
  width: number,
  height: number,
  last?: ControlId,
) {
  const boxes = {} as Record<ControlId, ControlBox>
  const reserved: Bounds[] = [
    {
      left: width / 2 - 69,
      right: width / 2 + 69,
      top: height / 2 - 28,
      bottom: height / 2 + 56,
    },
    {
      left: width / 2 - 93,
      right: width / 2 + 93,
      top: height / 2 + 43,
      bottom: height / 2 + 83,
    },
  ]
  const mirror = p.handedness === 'left'
  const ids = last
    ? [...controlIds.filter((id) => id !== last), last]
    : controlIds
  for (const id of ids) {
    const saved = p.layout[id]
    const joystick = id === 'joystick'
    const size = joystick
      ? clamp(104 * saved.scale, 70, Math.max(70, Math.min(138, height * 0.38)))
      : clamp(
          p.buttonSize * saved.scale,
          44,
          Math.max(44, Math.min(93, height * 0.29)),
        )
    const radius = size / 2
    const minX = joystick && mirror ? width / 2 + radius : radius
    const maxX = joystick && !mirror ? width / 2 - radius : width - radius
    const minY = Math.min(56, height / 3) + radius
    const maxY = height - radius
    const goalX = (mirror ? 1 - saved.x : saved.x) * width,
      goalY = saved.y * height
    const xs = [goalX, minX, maxX],
      ys = [goalY, minY, maxY]
    for (const bounds of reserved) {
      xs.push(bounds.left - radius - gap, bounds.right + radius + gap)
      ys.push(bounds.top - radius - gap, bounds.bottom + radius + gap)
    }
    let best = {
      x: clamp(goalX, minX, maxX),
      y: clamp(goalY, minY, maxY),
      size,
    }
    let distance = Infinity
    for (const x of xs) {
      const cx = clamp(x, minX, maxX)
      for (const y of ys) {
        const cy = clamp(y, minY, maxY)
        const cost = (cx - goalX) ** 2 + (cy - goalY) ** 2
        if (cost >= distance) continue
        const overlap = reserved.some(
          (b) =>
            cx + radius > b.left - gap + 0.01 &&
            cx - radius < b.right + gap - 0.01 &&
            cy + radius > b.top - gap + 0.01 &&
            cy - radius < b.bottom + gap - 0.01,
        )
        if (overlap) continue
        best = { x: cx, y: cy, size }
        distance = cost
      }
    }
    boxes[id] = best
    reserved.push({
      left: best.x - radius,
      right: best.x + radius,
      top: best.y - radius,
      bottom: best.y + radius,
    })
  }
  return boxes
}

export function placeControl(
  p: MobilePreferences,
  id: ControlId,
  position: ControlPosition,
  width: number,
  height: number,
) {
  const layout = { ...p.layout, [id]: position }
  const box = resolveTouchLayout({ ...p, layout }, width, height, id)[id]
  const x = box.x / width
  return {
    ...layout,
    [id]: {
      ...position,
      x: p.handedness === 'left' ? 1 - x : x,
      y: box.y / height,
    },
  }
}
