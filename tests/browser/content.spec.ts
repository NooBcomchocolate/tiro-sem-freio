import { test, expect } from '@playwright/test'
import { build, preview, type PreviewServer } from 'vite'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { installArenaClock, advance } from './arenaClock'

let directory: string
let server: PreviewServer
let url: string
test.use({
  hasTouch: true,
  isMobile: true,
  viewport: { width: 844, height: 390 },
})
test.beforeAll(async () => {
  directory = await mkdtemp(join(tmpdir(), 'tsf-content-'))
  const config = {
    logLevel: 'error' as const,
    build: {
      outDir: directory,
      rollupOptions: { input: resolve('tests/browser/fixtures/catalog.html') },
    },
  }
  await build(config)
  server = await preview({ ...config, preview: { host: '127.0.0.1', port: 0 } })
  const address = server.httpServer.address()
  if (!address || typeof address === 'string')
    throw Error('Fixture sem endereço')
  url =
    'http://127.0.0.1:' + address.port + '/tests/browser/fixtures/catalog.html'
})
test.afterAll(async () => {
  if (server) await server.close()
  if (directory) await rm(directory, { recursive: true, force: true })
})

for (const [variant, arena, card, max] of [
  ['add', 'Pista de integração', 'Reserva', 107],
  ['replace', 'Pista substituta', 'Reserva II', 113],
] as const) {
  test('conteúdo pelo menu e draft: ' + variant, async ({ page }) => {
    await installArenaClock(page)
    await page.goto(url + '?variant=' + variant)
    await page.getByRole('combobox', { name: 'Arena' }).selectOption('fixture')
    await expect(page.getByLabel('Arena 3D ' + arena)).toBeVisible()
    await page.getByRole('button', { name: 'Sobrevivência', exact: true }).tap()
    await advance(page, 74)
    await page.locator('[data-touch="fire"]').tap()
    await advance(page, 3)
    await page
      .getByRole('button', { name: new RegExp(card) })
      .first()
      .tap()
    await page.getByRole('button', { name: 'Confirmar melhoria' }).tap()
    await advance(page, 12)
    await expect(page.getByLabel('Vida', { exact: true })).toHaveAttribute(
      'max',
      String(max),
    )
  })
}
test('botão direito no draft não altera a escolha nem abre menu', async ({ page }) => {
  await installArenaClock(page)
  await page.goto(url + '?variant=add')
  await page.getByRole('combobox', { name: 'Arena' }).selectOption('fixture')
  await page.getByRole('button', { name: 'Sobrevivência', exact: true }).tap()
  await advance(page, 74)
  await page.locator('[data-touch="fire"]').tap()
  await advance(page, 3)

  const panel = page.getByLabel('Seleção de cartas')
  const cards = panel.locator('.draft-card')
  const confirm = panel.getByRole('button', { name: 'Confirmar melhoria' })
  await expect(panel).toBeVisible()
  await cards.first().click({ button: 'right' })
  await expect(confirm).toBeDisabled()
  await cards.first().tap()
  await cards.nth(1).click({ button: 'right' })
  await expect(cards.first()).toHaveAttribute('aria-pressed', 'true')
  await expect(cards.nth(1)).toHaveAttribute('aria-pressed', 'false')
  expect(
    await panel.evaluate((element) => {
      const event = new MouseEvent('contextmenu', { bubbles: true, cancelable: true })
      element.querySelector('h2')!.dispatchEvent(event)
      return {
        prevented: event.defaultPrevented,
        selection: getComputedStyle(element.querySelector('h2')!).userSelect,
      }
    }),
  ).toEqual({ prevented: true, selection: 'none' })
  await confirm.tap()
  await advance(page, 12)
  await expect(panel).toHaveCount(0)
})
test('remoção pela composição de inicialização', async ({ page }) => {
  await installArenaClock(page)
  await page.goto(url + '?variant=remove')
  await expect(page.getByLabel('Arena 3D Pátio Solar')).toBeVisible()
  await expect(page.getByRole('combobox', { name: 'Arena' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Sobrevivência', exact: true }).tap()
  await advance(page, 55)
  await expect(
    page.getByText('A onda não tem inimigos elegíveis com spawn acessível.'),
  ).toBeVisible()
  await expect(page.getByLabel('Seleção de cartas')).toHaveCount(0)
})

test('carrega e renderiza os cinco GLBs canônicos pela sobrevivência', async ({
  page,
}) => {
  const models = new Set<string>(),
    errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (msg) => {
    if (msg.type() === 'error' && msg.text().includes('Modelo melee'))
      errors.push(msg.text())
  })
  page.on('response', (response) => {
    const match = response
      .url()
      .match(
        /\/(Avancador|Duelista|Investidor|Perseguidor|Saltador)(?:-[^/]+)?\.glb$/,
      )
    if (match && response.ok()) models.add(match[1])
  })
  await installArenaClock(page)
  await page.goto(url + '?variant=melees')
  await page.getByRole('combobox', { name: 'Arena' }).selectOption('fixture')
  await page.getByRole('button', { name: 'Sobrevivência', exact: true }).tap()
  await expect(page.getByLabel('Vida', { exact: true })).toBeVisible()
  for (let i = 0; i < 9 && models.size < 5; i++) await advance(page, 24)
  await expect
    .poll(() => [...models].sort())
    .toEqual(['Avancador', 'Duelista', 'Investidor', 'Perseguidor', 'Saltador'])
  await advance(page, 12)
  expect(errors).toEqual([])
})
