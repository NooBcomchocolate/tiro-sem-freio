import { expect, test } from '@playwright/test'
import { advance, installArenaClock } from './arenaClock'

test.use({
  hasTouch: true,
  isMobile: true,
  viewport: { width: 740, height: 360 },
})
test('a seed de inspeção carrega os cinco GLBs no renderer da sobrevivência', async ({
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
    const match = response.url().match(/\/melees\/(\w+)\.glb$/)
    if (match && response.ok()) models.add(match[1])
  })
  await installArenaClock(page)
  await page.goto('/')
  await page.getByLabel('Seed da run').fill('melee:todos')
  await page.getByRole('button', { name: 'Sobrevivência', exact: true }).tap()
  await expect(page.getByLabel('Vida', { exact: true })).toBeVisible()
  for (let i = 0; i < 8 && models.size < 5; i++) await advance(page, 25)
  await expect
    .poll(() => [...models].sort())
    .toEqual(['Avancador', 'Duelista', 'Investidor', 'Perseguidor', 'Saltador'])
  await advance(page, 6)
  expect(errors).toEqual([])
})
