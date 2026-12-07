import { beforeAll, it, expect } from 'vitest'
import { initPhysics } from '../src/physics/CapsuleWorld'
import { firstWave } from './runFixture'
beforeAll(initPhysics)
it('conclui a onda inicial usando apenas mira, disparo e recarga', () => {
  const result = firstWave('patio')
  expect(result.choices).toHaveLength(3)
  expect(result.commands.length).toBeGreaterThanOrEqual(10)
  expect(firstWave('patio')).toEqual(result)
})
