import { test, expect } from '@playwright/test'
import { initPhysics } from '../../src/physics/CapsuleWorld'
import { firstWave } from '../runFixture'
import { installArenaClock, advance } from './arenaClock'
import { gameConfig } from '../../src/config/game'
import {
  mobileDefaults,
  mobileStorageKey,
} from '../../src/services/mobilePreferences'

test.use({ hasTouch: true, isMobile: true, deviceScaleFactor: 1 })
let tape: ReturnType<typeof firstWave>
test.beforeAll(async () => {
  await initPhysics()
  tape = firstWave('patio')
})
for (const [width, height] of [
  [640, 360],
  [740, 360],
  [800, 360],
  [844, 390],
  [932, 430],
]) {
  test(
    'sobrevivência touch ' +
      width +
      ' × ' +
      height +
      ' do primeiro disparo à segunda onda',
    async ({ page }) => {
      await page.setViewportSize({ width, height })
      await installArenaClock(page)
      await page.addInitScript(
        ({ key, defaults }) => {
          localStorage.setItem(
            key,
            JSON.stringify({
              version: 1,
              preferences: { ...defaults, quality: 'Baixo' },
            }),
          )
          localStorage.setItem(
            'tsf.preferences.v1',
            JSON.stringify({ volume: 0, quality: 'Baixa' }),
          )
        },
        { key: mobileStorageKey, defaults: mobileDefaults },
      )
      await page.goto('/')
      await page.getByLabel('Seed da run').fill('patio')
      await page
        .getByRole('button', { name: 'Sobrevivência', exact: true })
        .tap()
      await expect(page.getByLabel('Vida', { exact: true })).toBeVisible()
      await page.evaluate(
        ({ tape, scale, vertical }) => {
          const forward = (n: number) => Reflect.get(window, 'advanceArena')(n)
          const pointer = (
            target: EventTarget,
            type: string,
            id: number,
            x = 0,
            y = 0,
          ) =>
            target.dispatchEvent(
              new PointerEvent(type, {
                pointerType: 'touch',
                pointerId: id,
                bubbles: true,
                button: 0,
                clientX: x,
                clientY: y,
              }),
            )
          let frame = 0,
            yaw = 0,
            pitch = 0
          const canvas = document.querySelector('canvas')!
          forward(1)
          for (const c of tape.commands) {
            forward(c.frame - frame)
            frame = c.frame
            const x = innerWidth * 0.7,
              y = innerHeight * 0.4
            pointer(canvas, 'pointerdown', 71, x, y)
            pointer(
              window,
              'pointermove',
              71,
              x + (yaw - c.yaw) / scale,
              y + (pitch - c.pitch) / (scale * vertical),
            )
            pointer(window, 'pointerup', 71)
            yaw = c.yaw
            pitch = c.pitch
            const control = document.querySelector(
              c.fire ? '[data-touch="fire"]' : '[data-touch="reload"]',
            )!
            pointer(control, 'pointerdown', 72)
            pointer(window, 'pointerup', 72)
          }
          forward(tape.frames - frame + 4)
        },
        {
          tape,
          scale: gameConfig.camera.touchScale,
          vertical: mobileDefaults.vertical,
        },
      )
      const confirm = page.getByRole('button', { name: 'Confirmar melhoria' })
      await expect(confirm).toBeDisabled()
      const options = page.locator('.draft-card')
      await expect(options).toHaveCount(3)
      for (const btn of await options.all()) {
        const box = await btn.boundingBox()
        expect(box!.height).toBeGreaterThanOrEqual(44)
        expect(box!.x).toBeGreaterThanOrEqual(0)
        expect(box!.x + box!.width).toBeLessThanOrEqual(width + 1)
        expect(box!.y + box!.height).toBeLessThanOrEqual(height)
      }
      await advance(page, 90)
      await options.first().tap()
      const name = await options.first().locator('strong').innerText()
      await confirm.tap()
      await advance(page, 48)
      await expect(page.getByLabel('Sobrevivência')).toContainText('Onda 2')
      await expect(page.getByLabel('Munição atual')).toHaveText(
        String(tape.ammo),
      )
      await page.getByRole('button', { name: 'Pausar jogo' }).tap()
      await page.getByRole('button', { name: 'Build atual' }).tap()
      await expect(page.locator('.run-build')).toContainText(name)
      await expect(page.locator('.run-build')).toContainText('patio')
    },
  )
}
test('morte, reinício e retorno do modo sobrevivência', async ({ page }) => {
  await installArenaClock(page)
  await page.goto('/')
  await page.getByLabel('Seed da run').fill('patio')
  await page.getByRole('button', { name: 'Sobrevivência', exact: true }).click()
  await advance(page, 900)
  await expect(
    page.getByRole('heading', { name: 'Fim da partida' }),
  ).toBeVisible()
  await expect(page.locator('.run-stats')).toContainText('Eliminações 0')
  await page.getByRole('button', { name: 'Reiniciar' }).click()
  await expect(page.getByLabel('Sobrevivência')).toContainText('100 / 100 HP')
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Menu principal' }).click()
  await page.getByRole('button', { name: 'Treinamento', exact: true }).click()
  await expect(page.getByLabel('Sobrevivência')).toHaveCount(0)
})
