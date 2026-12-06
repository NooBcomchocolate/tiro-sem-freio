import { describe, expect, it } from 'vitest'
import { ActionBuffer } from '../src/input/ActionBuffer'
import { TouchInput, stickAxis } from '../src/input/TouchInput'
import {
  mobileDefaults,
  parseMobilePreferences,
  validateMobilePreferences,
} from '../src/services/mobilePreferences'
import { placeControl, resolveTouchLayout } from '../src/ui/touchLayout'
import { controlIds } from '../src/input/touchControls'
import { FirstPerson } from '../src/player/camera/FirstPerson'
import { gameConfig } from '../src/config/game'
import { integrateMomentum } from '../src/player/movement/momentum'
import { emptyContacts } from '../src/player/movement/contracts'
import { vec } from '../src/shared/math'
import { FixedClock } from '../src/core/fixedClock'
import { MobileQuality } from '../src/rendering/MobileQuality'

const origin = { x: 75, y: 265 }
const stick = { kind: 'move' as const, stick: { origin, radius: 40 } }
const point = { x: 580, y: 150 }

describe('entrada touch', () => {
  it('remapeia a zona morta, preserva amplitude e limita a diagonal', () => {
    expect(stickAxis(3, 1, 40, 0.12)).toEqual({ x: 0, z: 0 })
    const half = stickAxis(22.4, 0, 40, 0.12)
    expect(half.x).toBeCloseTo(0.5)
    const diagonal = stickAxis(-80, 80, 40, 0.12)
    expect(diagonal.x).toBeCloseTo(-Math.SQRT1_2)
    expect(diagonal.z).toBeCloseTo(Math.SQRT1_2)
  })

  it('mantém movimento, visão e duas habilidades em quatro pointers independentes', () => {
    const actions = new ActionBuffer()
    const deltas: number[][] = []
    const touch = new TouchInput(
      actions,
      () => mobileDefaults,
      (x, y) => deltas.push([x, y]),
    )
    expect(touch.begin(12, stick, { ...origin })).toBe(true)
    expect(touch.begin(18, stick, { ...origin })).toBe(false)
    expect(touch.begin(18, { kind: 'look' }, { ...point })).toBe(true)
    expect(
      touch.begin(19, { kind: 'action', action: 'Crouch' }, { ...point }),
    ).toBe(true)
    expect(
      touch.begin(91, { kind: 'action', action: 'Jump' }, { ...point }),
    ).toBe(true)
    expect(touch.begin(12, { kind: 'look' }, { ...point })).toBe(false)
    expect(deltas).toEqual([])
    touch.move(12, origin.x, origin.y - 80)
    touch.move(18, point.x + 22, point.y - 14)
    touch.move(19, point.x - 100, point.y - 100)
    expect(deltas).toEqual([[22, -14]])
    expect(touch.axis).toEqual({ x: 0, z: -1 })
    expect([...actions.sample().pressed]).toEqual(['Crouch', 'Jump'])
    expect(actions.sample().pressed.size).toBe(0)
    touch.end(19)
    const now = actions.sample()
    expect(now.held.has('Jump')).toBe(true)
    expect(now.released.has('Crouch')).toBe(true)
    expect(touch.axis.z).toBe(-1)
    touch.end(18, true)
    expect(touch.begin(20, { kind: 'look' }, { x: 999, y: 8 })).toBe(true)
    expect(deltas).toHaveLength(1)
    touch.move(20, 990, 12)
    expect(deltas[1]).toEqual([-9, 4])
    touch.clear()
    expect(touch.axis).toEqual({ x: 0, z: 0 })
    expect(actions.sample().held.size).toBe(0)
  })

  it('isola cancelamentos e conserva bordas válidas entre passos físicos', () => {
    const actions = new ActionBuffer()
    const touch = new TouchInput(
      actions,
      () => mobileDefaults,
      () => {},
    )
    actions.press('Crouch', 'ControlLeft')
    actions.sample()
    touch.begin(1, { kind: 'action', action: 'Crouch' }, { ...point })
    touch.end(1, true)
    expect(actions.sample().pressed.has('Crouch')).toBe(false)
    expect(actions.held.has('Crouch')).toBe(true)
    touch.begin(1, { kind: 'action', action: 'Jump' }, { ...point })
    touch.end(1)
    touch.begin(1, { kind: 'action', action: 'Dash' }, { ...point })
    touch.end(1, true)
    expect([...actions.sample().pressed]).toEqual(['Jump'])
    actions.clear()
    expect(actions.sample().held.size).toBe(0)
  })

  it('aplica sensibilidades por eixo e o mesmo limite vertical em radianos', () => {
    const camera = new FirstPerson()
    camera.touchLook(20, -20, 1, 0.5)
    expect(camera.yaw).toBeCloseTo(-20 * gameConfig.camera.touchScale)
    expect(camera.pitch).toBeCloseTo(10 * gameConfig.camera.touchScale)
    camera.reset()
    camera.touchLook(20, -20, 1, 0.5, 0.4)
    expect(camera.yaw).toBeCloseTo(-8 * gameConfig.camera.touchScale)
    expect(camera.pitch).toBeCloseTo(4 * gameConfig.camera.touchScale)
    camera.touchLook(0, -10000, 1, 1)
    expect(camera.pitch).toBeCloseTo(
      (gameConfig.camera.pitchLimit * Math.PI) / 180,
    )
    camera.touchLook(0, 20000, 1, 1)
    expect(camera.pitch).toBeCloseTo(
      (-gameConfig.camera.pitchLimit * Math.PI) / 180,
    )
  })

  it('converte amplitude intermediária em controle de aceleração e velocidade de cruzeiro', () => {
    const c = gameConfig.movement
    const ground = { ...emptyContacts(), grounded: true }
    const v = vec()
    const i = {
      x: 0.5,
      z: 0,
      jump: false,
      dash: false,
      crouch: false,
      crouchPressed: false,
    }
    integrateMomentum(v, i, ground, false, 1 / 60, c)
    expect(v.x).toBeCloseTo((0.5 * c.groundAccel) / 60)
    for (let n = 0; n < 180; n++)
      integrateMomentum(v, i, ground, false, 1 / 60, c)
    expect(v.x).toBeCloseTo(c.base * 0.5)
  })
})

describe('preferências mobile', () => {
  it('valida versão, limites e propriedades individuais sem compartilhar referências', () => {
    expect(parseMobilePreferences('{')).toEqual(mobileDefaults)
    expect(
      parseMobilePreferences('{"version":55,"preferences":{"deadzone":0.35}}'),
    ).toEqual(mobileDefaults)
    const raw = {
      version: 1,
      preferences: {
        deadzone: 0.6,
        buttonSize: 2,
        handedness: 'left',
        quality: 'Inexistente',
        layout: { dash: { x: 2, y: -0.2, scale: 4 } },
      },
    }
    const p = parseMobilePreferences(JSON.stringify(raw))
    expect(p.deadzone).toBe(0.35)
    expect(p.buttonSize).toBe(44)
    expect(p.handedness).toBe('left')
    expect(p.quality).toBe('Auto')
    expect(p.layout.dash).toEqual({ x: 1, y: 0, scale: 1.5 })
    expect(p.layout.jump).toEqual(mobileDefaults.layout.jump)
    expect(p.layout.jump).not.toBe(mobileDefaults.layout.jump)
    for (const id of ['fire', 'aim', 'reload'] as const) {
      expect(p.layout[id]).toEqual(mobileDefaults.layout[id])
      expect(p.layout[id]).not.toBe(mobileDefaults.layout[id])
    }
  })

  it('mantém áreas atingíveis mesmo após espelhar, mover, redimensionar e trocar proporções', () => {
    const bad = Object.fromEntries(
      controlIds.map((id) => [id, { x: 0.5, y: 0.5, scale: 1.5 }]),
    )
    const p = validateMobilePreferences({
      ...mobileDefaults,
      handedness: 'left',
      buttonSize: 72,
      layout: bad,
    })
    p.layout = placeControl(p, 'jump', { x: -0.3, y: 2, scale: 1.5 }, 624, 344)
    const restored = parseMobilePreferences(
      JSON.stringify({ version: 1, preferences: p }),
    )
    for (const [w, h] of [
      [624, 344],
      [724, 344],
      [784, 344],
      [828, 374],
      [916, 414],
      [520, 260],
    ]) {
      const b = Object.values(resolveTouchLayout(restored, w, h))
      for (const [idx, a] of b.entries()) {
        expect(a.size).toBeGreaterThanOrEqual(44)
        expect(a.x - a.size / 2).toBeGreaterThanOrEqual(0)
        expect(a.x + a.size / 2).toBeLessThanOrEqual(w)
        expect(a.y - a.size / 2).toBeGreaterThanOrEqual(56)
        expect(a.y + a.size / 2).toBeLessThanOrEqual(h)
        for (const other of b.slice(idx + 1)) {
          const gap = Math.max(Math.abs(a.x - other.x), Math.abs(a.y - other.y))
          expect(gap + 0.01).toBeGreaterThanOrEqual(
            (a.size + other.size) / 2 + 8,
          )
        }
      }
      expect(b[0].x).toBeGreaterThan(w / 2)
    }
  })
})

describe('qualidade adaptativa', () => {
  it('estabiliza mudanças de resolução e perfil usando janela de frame time', () => {
    const q = new MobileQuality('Auto', 1.15, 3)
    expect(q.dpr).toBe(1.15)
    for (let i = 0; i < 38; i++) q.sample(0.04, 22)
    expect(q.dpr).toBe(1.15)
    for (let i = 0; i < 38; i++) q.sample(0.04, 22)
    expect(q.dpr).toBeLessThan(1.15)
    for (let i = 0; i < 540; i++) q.sample(0.04, 22)
    expect(q.profile).toBe('Baixo')
    for (let i = 0; i < 59; i++) q.sample(1 / 60, 2)
    expect(q.profile).toBe('Baixo')
    for (let i = 0; i < 4500; i++) q.sample(1 / 60, 2)
    expect(q.profile).toBe('Alto')
    expect(q.dpr).toBeLessThanOrEqual(1.15)
  })

  it('renderiza a 30 FPS sem interferir no relógio de 60 Hz', () => {
    const q = new MobileQuality('Baixo', 1.5, 2)
    const physics = new FixedClock()
    let steps = 0,
      renders = 0
    for (let i = 1; i <= 60; i++) {
      if (q.drawDelta((i * 1000) / 60) >= 0) renders++
      physics.advance(1 / 60, () => {
        steps++
      })
    }
    expect(steps).toBe(60)
    expect(renders).toBe(30)
  })
})
