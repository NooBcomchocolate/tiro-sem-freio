import { test, expect, type Page } from '@playwright/test'

const ammo = (page: Page) => page.locator('[aria-label="Munição atual"]')
const play = (page: Page) =>
  page.getByRole('button', { name: 'Jogar', exact: true })
const reload = (page: Page) =>
  page.getByRole('progressbar', { name: 'Recarga ativa' })

async function clockedArena(page: Page, fallback = false) {
  await page.addInitScript((useFallback) => {
    const preferences = { quality: 'Baixa', volume: 0 }
    localStorage.setItem('tsf.preferences.v1', JSON.stringify(preferences))
    if (useFallback)
      Element.prototype.requestPointerLock = () =>
        Promise.reject(new DOMException('denied', 'NotAllowedError'))
    let time = 100
    let sequence = 0
    let callbacks = new Map<number, FrameRequestCallback>()
    window.requestAnimationFrame = (fn) => {
      callbacks.set(++sequence, fn)
      return sequence
    }
    window.cancelAnimationFrame = (id) => {
      callbacks.delete(id)
    }
    Object.assign(window, {
      advanceArena(frames: number) {
        for (let frame = 0; frame < frames; frame++) {
          const pending = callbacks
          callbacks = new Map()
          time += 1000 / 30
          pending.forEach((fn) => fn(time))
        }
      },
    })
  }, fallback)
  await page.goto('/')
  await expect(play(page)).toBeEnabled()
}

const advance = (page: Page, frames: number) =>
  page.evaluate((n) => Reflect.get(window, 'advanceArena')(n), frames)

test('sniper com pointer lock, Quick-Scope, recarga durante a pausa e reinício', async ({
  page,
}) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await clockedArena(page)
  await play(page).click()
  await expect
    .poll(() => page.evaluate(() => document.pointerLockElement?.tagName))
    .toBe('CANVAS')
  await advance(page, 2)
  await expect(ammo(page)).toHaveText('5')
  await expect(page.locator('[aria-label="Reserva infinita"]')).toHaveText('∞')

  await page.mouse.down()
  await advance(page, 4)
  await expect(ammo(page)).toHaveText('4')
  await expect(page.locator('.hit-confirm')).toBeVisible()
  await expect(page.locator('.trickshot')).toHaveText('No-Scope')
  await advance(page, 22)
  await expect(ammo(page)).toHaveText('4')
  await page.mouse.up()

  await page.mouse.down({ button: 'right' })
  await advance(page, 2)
  await expect(page.locator('.scope-mask')).toHaveAttribute('data-ads', 'true')
  await page.mouse.click(480, 320)
  await advance(page, 2)
  await expect(ammo(page)).toHaveText('3')
  await expect(page.locator('.trickshot')).toContainText('Quick-Scope')
  await page.mouse.up({ button: 'right' })

  await page.keyboard.down('r')
  await advance(page, 2)
  await page.keyboard.down('r')
  await advance(page, 4)
  await expect(page.getByText('Recarga falha', { exact: true })).toHaveCount(0)
  const beforePause = +(await reload(page).getAttribute('aria-valuenow'))!
  expect(beforePause).toBeGreaterThan(0)
  await page.keyboard.press('Escape')
  await advance(page, 70)
  await expect(page.getByRole('button', { name: 'Continuar' })).toBeVisible()
  await page.keyboard.up('r')
  await page.getByRole('button', { name: 'Continuar' }).click()
  await expect
    .poll(() => page.evaluate(() => document.pointerLockElement?.tagName))
    .toBe('CANVAS')
  await advance(page, 3)
  const afterPause = +(await reload(page).getAttribute('aria-valuenow'))!
  expect(afterPause).toBeGreaterThanOrEqual(beforePause)
  expect(afterPause - beforePause).toBeLessThan(7)
  await advance(page, Math.round((72 - afterPause) * 0.54))
  await page.keyboard.press('r')
  await advance(page, 4)
  await expect(
    page.getByText('Recarga perfeita', { exact: true }),
  ).toBeVisible()
  await expect(page.getByText('Próximo tiro +30%')).toBeVisible()
  await expect(ammo(page)).toHaveText('5')
  await page.mouse.click(480, 320)
  await advance(page, 4)
  await expect(ammo(page)).toHaveText('4')
  await expect(page.getByText('Próximo tiro +30%')).toHaveCount(0)

  await page.keyboard.press('r')
  await advance(page, 4)
  await page.keyboard.press('r')
  await advance(page, 2)
  await expect(page.getByText('Recarga falha', { exact: true })).toBeVisible()
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Reiniciar' }).click()
  await expect
    .poll(() => page.evaluate(() => document.pointerLockElement?.tagName))
    .toBe('CANVAS')
  await advance(page, 4)
  await expect(ammo(page)).toHaveText('5')
  await expect(reload(page)).toHaveCount(0)
  await expect(page.locator('.scope-mask')).toHaveAttribute('data-ads', 'false')
  await expect(page.locator('.trickshot')).toHaveCount(0)
  expect(errors).toEqual([])
})

test('modo de arraste preserva o gesto de olhar e dispara somente ao clicar na arena', async ({
  page,
}) => {
  await clockedArena(page, true)
  await page.getByRole('button', { name: 'Configurações' }).click()
  await page.getByRole('button', { name: 'Concluir' }).click()
  await play(page).click()
  await expect(page.getByText(/arraste para olhar/i)).toBeVisible()
  await advance(page, 3)
  await expect(ammo(page)).toHaveText('5')
  await page.mouse.move(440, 300)
  await page.mouse.down()
  await page.mouse.move(460, 300)
  await page.mouse.up()
  await advance(page, 4)
  await expect(ammo(page)).toHaveText('5')
  await page.mouse.click(460, 300)
  await advance(page, 4)
  await expect(ammo(page)).toHaveText('4')
  await page.getByRole('button', { name: 'Pausar jogo' }).click()
  await page.getByRole('button', { name: 'Continuar' }).click()
  await advance(page, 4)
  await expect(ammo(page)).toHaveText('4')
})
