import { test, expect, type Page } from '@playwright/test'
async function settings(page: Page) {
  await page.getByRole('button', { name: 'Configurações' }).click()
  return page.getByRole('dialog')
}
async function menu(page: Page) {
  await page.goto('/')
  await expect(
    page.getByRole('button', { name: 'Treinamento', exact: true }),
  ).toBeEnabled()
}
test('preferências e tela cheia pelo menu, arena e reinício sem loops duplicados', async ({
  page,
}) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.addInitScript(() => {
    const original = window.requestAnimationFrame.bind(window),
      pending = new Set<number>()
    let maximum = 0
    window.requestAnimationFrame = (fn) => {
      const id = original((t) => {
        pending.delete(id)
        fn(t)
      })
      pending.add(id)
      maximum = Math.max(maximum, pending.size)
      return id
    }
    Object.defineProperty(window, 'maxPendingFrames', { get: () => maximum })
  })
  await menu(page)
  await page.getByRole('button', { name: 'Tela cheia' }).click()
  await expect(
    page.getByRole('button', { name: 'Sair da tela cheia' }),
  ).toBeVisible()
  await page.getByRole('button', { name: 'Sair da tela cheia' }).click()
  let dialog = await settings(page)
  await dialog.getByLabel('Qualidade gráfica').selectOption('Baixa')
  await dialog.getByLabel('Depuração').check()
  await dialog.getByRole('button', { name: 'Concluir' }).click()
  await page.reload()
  await expect(
    page.getByRole('button', { name: 'Treinamento', exact: true }),
  ).toBeEnabled()
  dialog = await settings(page)
  await expect(dialog.getByLabel('Qualidade gráfica')).toHaveValue('Baixa')
  await expect(dialog.getByLabel('Depuração')).toBeChecked()
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await page.getByRole('button', { name: 'Treinamento', exact: true }).click()
  await expect
    .poll(() => page.evaluate(() => document.pointerLockElement?.tagName))
    .toBe('CANVAS')
  const dbg = page.locator('.debug')
  await expect(dbg).toContainText('Solo    sim')
  await page.keyboard.down('w')
  await expect
    .poll(async () =>
      Number(await page.locator('.telemetry strong').innerText()),
    )
    .toBeGreaterThan(6)
  await page.keyboard.press('BracketRight')
  await expect(dbg).toContainText('Base 10.5 m/s')
  await page.evaluate(() => window.dispatchEvent(new Event('blur')))
  await expect(page.getByRole('button', { name: 'Continuar' })).toBeVisible()
  await page.getByRole('button', { name: 'Continuar' }).click()
  await expect
    .poll(async () =>
      Number(await page.locator('.telemetry strong').innerText()),
    )
    .toBeLessThan(0.8)
  await page.keyboard.up('w')
  for (let i = 0; i < 3; i++) {
    await page.evaluate(() => document.exitPointerLock())
    await expect(page.getByRole('button', { name: 'Reiniciar' })).toBeVisible()
    await page.getByRole('button', { name: 'Reiniciar' }).click()
    await expect(dbg).toContainText('Pos.    0.0 / 0.')
    await expect(dbg).toContainText('Dash    2')
    await expect(dbg).toContainText('Saltos  1')
    await expect(page.locator('canvas')).toHaveCount(1)
  }
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Menu principal' }).click()
  await expect(
    page.getByRole('button', { name: 'Treinamento', exact: true }),
  ).toBeVisible()
  expect(
    await page.evaluate(() => Reflect.get(window, 'maxPendingFrames')),
  ).toBe(1)
  expect(errors).toEqual([])
})
test('permissões negadas mantêm o jogo utilizável e ocultar a aba pausa', async ({
  page,
}) => {
  await page.addInitScript(() => {
    Element.prototype.requestPointerLock = () =>
      Promise.reject(new DOMException('denied', 'NotAllowedError'))
    Element.prototype.requestFullscreen = () =>
      Promise.reject(new DOMException('denied', 'NotAllowedError'))
  })
  await menu(page)
  await page.getByRole('button', { name: 'Tela cheia' }).click()
  await expect(page.getByRole('status')).toContainText(
    'Tela cheia indisponível',
  )
  await page.getByRole('button', { name: 'Treinamento', exact: true }).click()
  await expect(page.getByRole('status')).toContainText('arraste para olhar')
  await page.keyboard.down('w')
  await expect
    .poll(async () =>
      Number(await page.locator('.telemetry strong').innerText()),
    )
    .toBeGreaterThan(1)
  await page.keyboard.up('w')
  await page.mouse.move(410, 280)
  await page.mouse.down()
  await page.mouse.move(530, 290, { steps: 4 })
  await page.mouse.up()
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', {
      configurable: true,
      value: true,
    })
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await expect(page.getByRole('button', { name: 'Continuar' })).toBeVisible()
})
