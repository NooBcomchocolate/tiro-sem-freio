import { test, expect, type Locator, type Page } from '@playwright/test'
import { combatConfig } from '../../src/config/combat'
import { controlIds } from '../../src/input/touchControls'
import { advance, framesPerSecond, installArenaClock } from './arenaClock'
import {
  mobileDefaults,
  mobileStorageKey,
} from '../../src/services/mobilePreferences'

test.use({ hasTouch: true, isMobile: true, deviceScaleFactor: 2 })

async function open(
  page: Page,
  options: {
    width?: number
    height?: number
    permissions?: boolean
    debug?: boolean
    custom?: boolean
  } = {},
) {
  await page.setViewportSize({
    width: options.width ?? 844,
    height: options.height ?? 390,
  })
  await page.addInitScript(
    ({ permissions, debug, custom, defaults, storageKey }) => {
      if (!permissions) {
        Element.prototype.requestFullscreen = () =>
          Promise.reject(new DOMException('denied', 'NotAllowedError'))
        if (screen.orientation)
          Object.defineProperty(screen.orientation, 'lock', {
            value: () =>
              Promise.reject(new DOMException('denied', 'NotAllowedError')),
          })
      }
      Element.prototype.requestPointerLock = () => {
        Reflect.set(window, 'lockRequested', true)
        return Promise.resolve()
      }
      if (debug) localStorage.setItem('tsf.preferences.v1', '{"debug":true}')
      if (!localStorage.getItem(storageKey)) {
        localStorage.setItem(
          storageKey,
          JSON.stringify({
            version: 1,
            preferences: custom
              ? {
                  ...defaults,
                  quality: 'Baixo',
                  handedness: 'left',
                  buttonSize: 72,
                  layout: Object.fromEntries(
                    Object.keys(defaults.layout).map((id) => [
                      id,
                      { x: 0.51, y: 0.53, scale: 1.5 },
                    ]),
                  ),
                }
              : { ...defaults, quality: 'Baixo' },
          }),
        )
      }
    },
    { ...options, defaults: mobileDefaults, storageKey: mobileStorageKey },
  )
  await page.goto('/')
  await expect(
    page.getByRole('button', { name: 'Treinamento', exact: true }),
  ).toBeEnabled()
}

async function start(page: Page) {
  await page.getByRole('button', { name: 'Treinamento', exact: true }).tap()
  await expect(page.getByRole('button', { name: 'Pausar jogo' })).toBeVisible()
  expect(
    await page.evaluate(() => Reflect.get(window, 'lockRequested')),
  ).toBeUndefined()
}

const viewportCases = [
  [640, 360],
  [740, 360],
  [800, 360],
  [844, 390],
  [932, 430],
]
for (const [width, height] of viewportCases) {
  test(`mobile ${width}×${height} mantém viewport, pausa e controles acessíveis`, async ({
    page,
  }) => {
    await open(page, {
      width,
      height,
      custom: width !== 640 && width !== 844,
    })
    if (width === 740) {
      await page.addStyleTag({
        content:
          '.game { --safe-left: 50px; --safe-right: 45px; --safe-bottom: 24px }',
      })
    }
    await start(page)
    const geometry = await page.evaluate(() => {
      const area = document
        .querySelector('.touch-area')!
        .getBoundingClientRect()
      const canvas = document.querySelector('canvas')!
      const reticle = document
        .querySelector('.reticle')!
        .getBoundingClientRect()
      const pause = document
        .querySelector('.hud-pause')!
        .getBoundingClientRect()
      const weapon = document
        .querySelector('.weapon-hud')!
        .getBoundingClientRect()
      const controls = [...document.querySelectorAll('.touch-control')].map(
        (el) => {
          const box = el.getBoundingClientRect()
          const hit = document.elementFromPoint(
            box.x + box.width / 2,
            box.y + box.height / 2,
          )
          return { rect: box.toJSON(), hits: hit === el || el.contains(hit) }
        },
      )
      return {
        area: area.toJSON(),
        reticle: reticle.toJSON(),
        pause: pause.toJSON(),
        weapon: weapon.toJSON(),
        controls,
        viewport: [innerWidth, innerHeight],
        canvas: [canvas.clientWidth, canvas.clientHeight],
        internal: canvas.width,
        document: [
          document.documentElement.scrollWidth,
          document.documentElement.scrollHeight,
        ],
        touchAction: getComputedStyle(canvas).touchAction,
      }
    })
    const { area, controls } = geometry
    expect(geometry.viewport).toEqual([width, height])
    expect(geometry.canvas).toEqual([width, height])
    expect(geometry.document).toEqual([width, height])
    expect(geometry.internal).toBeLessThanOrEqual(width * 0.81)
    expect(geometry.touchAction).toBe('none')
    expect(controls).toHaveLength(controlIds.length)
    for (const [index, { rect, hits }] of controls.entries()) {
      expect(hits).toBe(true)
      expect(rect.width).toBeGreaterThanOrEqual(44)
      expect(rect.left + 0.01).toBeGreaterThanOrEqual(area.left)
      expect(rect.right - 0.01).toBeLessThanOrEqual(area.right)
      expect(rect.top + 0.01).toBeGreaterThanOrEqual(area.top)
      expect(rect.bottom - 0.01).toBeLessThanOrEqual(area.bottom)
      for (const other of [
        geometry.reticle,
        geometry.pause,
        geometry.weapon,
        ...controls.slice(index + 1).map((c) => c.rect),
      ]) {
        const overlap =
          rect.left < other.right &&
          rect.right > other.left &&
          rect.top < other.bottom &&
          rect.bottom > other.top
        expect(overlap).toBe(false)
      }
    }
    await page.getByRole('button', { name: 'Pausar jogo' }).tap()
    await expect(page.getByRole('button', { name: 'Continuar' })).toBeVisible()
  })
}

async function center(locator: Locator) {
  const box = (await locator.boundingBox())!
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}

async function touchSession(page: Page) {
  const session = await page.context().newCDPSession(page)
  type Touch = { id: number; x: number; y: number }
  return (
    type: 'touchStart' | 'touchMove' | 'touchCancel' | 'touchEnd',
    ...touchPoints: Touch[]
  ) => session.send('Input.dispatchTouchEvent', { type, touchPoints })
}

test('mobile combina joystick, dash, ADS e disparo e conserva a recarga ativa na pausa', async ({
  browserName,
  page,
}) => {
  test.skip(browserName !== 'chromium', 'Multitouch nativo usa CDP')
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await installArenaClock(page)
  await open(page, { debug: true })
  await start(page)
  await advance(page, 4)

  const button = (name: string) =>
    page.getByRole('button', { name, exact: true })
  const aim = button('Mirar (ADS)')
  const fire = button('Disparar')
  const reload = button('Recarregar')
  const ammo = page.locator('[aria-label="Munição atual"]')
  const scope = page.locator('.scope-mask')
  const debug = page.locator('.debug')
  const progress = page.getByRole('progressbar', { name: 'Recarga ativa' })
  const fingers = await touchSession(page)
  const touch = async (id: number, control: Locator) => ({
    id,
    ...(await center(control)),
  })
  const joy = await touch(1, page.locator('[data-touch=joystick]'))
  const ads = await touch(2, aim)
  const shot = await touch(3, fire)
  const dash = await touch(4, button('Dash'))

  await fingers('touchStart', shot)
  await expect(fire).toHaveAttribute('data-pressed', 'true')
  await fingers('touchCancel')
  await expect(fire).not.toHaveAttribute('data-pressed', 'true')
  await advance(page, 4)
  await expect(ammo).toHaveText('5')

  await fingers('touchStart', joy, ads)
  await advance(page, 2)
  await expect(aim).toHaveAttribute('aria-pressed', 'true')
  await expect(scope).toHaveAttribute('data-ads', 'true')
  joy.y -= 42
  ads.x += 12
  await fingers('touchMove', joy, ads)
  await fingers('touchStart', joy, ads, dash, shot)
  await advance(page, 2)
  await expect(debug).toContainText('Dash    1')
  await expect(debug).not.toContainText('Visão   0.000 / 0.000')
  await expect(ammo).toHaveText('4')
  await expect(page.getByText(/Cinético \+\d+%/).first()).toBeVisible()
  await advance(page, 24)
  await expect(ammo).toHaveText('4')
  await fingers('touchEnd')
  await advance(page, 6)
  await expect(scope).toHaveAttribute('data-ads', 'false')

  await reload.tap()
  await advance(page, 5)
  const before = Number(await progress.getAttribute('aria-valuenow'))
  expect(before).toBeGreaterThan(0)
  await expect(page.locator('.reload-caption kbd')).toHaveText('Recarga')
  const bar = (await page.locator('.active-reload').boundingBox())!
  for (const control of await page.locator('.touch-control').all()) {
    const box = (await control.boundingBox())!
    expect(
      box.x >= bar.x + bar.width ||
        box.x + box.width <= bar.x ||
        box.y >= bar.y + bar.height ||
        box.y + box.height <= bar.y,
    ).toBe(true)
  }
  await button('Pausar jogo').tap()
  await advance(page, 75)
  await button('Continuar').tap()
  await expect(progress).toBeVisible()
  const resumed = Number(await progress.getAttribute('aria-valuenow'))
  const { duration, perfect } = combatConfig.sniper.reload
  // O snapshot antes da pausa pode estar um frame atrás da simulação.
  expect(resumed).toBeGreaterThanOrEqual(before)
  expect(resumed - before).toBeLessThanOrEqual(
    Math.ceil(100 / (framesPerSecond * duration)),
  )
  await expect(page.locator('.touch-control[data-pressed]')).toHaveCount(0)
  const target = (perfect[0] + perfect[1]) / 2
  await advance(
    page,
    Math.round((target - resumed / 100) * duration * framesPerSecond),
  )
  await reload.tap()
  await advance(page, 3)
  await expect(
    page.getByText('Recarga perfeita', { exact: true }),
  ).toBeVisible()
  await expect(page.getByText('Próximo tiro +30%')).toBeVisible()
  await expect(ammo).toHaveText('5')
  await fire.tap()
  await advance(page, 4)
  await expect(ammo).toHaveText('4')
  await expect(page.getByText('Próximo tiro +30%')).toHaveCount(0)
  await reload.tap()
  await advance(page, 3)
  await expect(progress).toBeVisible()

  await button('Pausar jogo').tap()
  await button('Reiniciar').tap()
  await advance(page, 4)
  await expect(ammo).toHaveText('5')
  await expect(progress).toHaveCount(0)
  await expect(scope).toHaveAttribute('data-ads', 'false')
  await expect(debug).toContainText('Dash    2')
  expect(errors).toEqual([])
})

test('mobile roda com joystick, câmera, pulo e dash ao mesmo tempo e limpa interrupções', async ({
  browserName,
  page,
}) => {
  test.skip(
    browserName !== 'chromium',
    'Multitouch nativo usa o protocolo de Chromium',
  )
  await open(page, { debug: true })
  await page.evaluate(() => {
    const ids: Record<string, number> = {}
    Reflect.set(window, 'testPointerIds', ids)
    window.addEventListener('gotpointercapture', (event) => {
      if ((event.target as HTMLElement).dataset.touch === 'jump')
        Reflect.set(window, 'jumpGotCapture', true)
    })
    window.addEventListener('pointerdown', (event) => {
      const id = (event.target as HTMLElement).closest<HTMLElement>(
        '[data-touch]',
      )?.dataset.touch
      if (id) ids[id] = event.pointerId
    })
  })
  await start(page)
  const fingers = await touchSession(page)
  const joy = {
    id: 1,
    ...(await center(page.locator('[data-touch=joystick]'))),
  }
  const look = { id: 2, x: 640, y: 145 }
  const jump = {
    id: 3,
    ...(await center(page.getByRole('button', { name: 'Pular' }))),
  }
  const dash = {
    id: 4,
    ...(await center(page.getByRole('button', { name: 'Dash', exact: true }))),
  }
  const grounded = page.locator('.debug')
  await expect(grounded).toContainText('Solo    sim')
  await fingers('touchStart', joy, look)
  await expect(grounded).toContainText('Visão   0.000 / 0.000')
  joy.y -= 42
  look.x += 38
  look.y -= 30
  await fingers('touchMove', joy, look)
  const direction = 'Visão   -0.228 / 0.153'
  await expect(grounded).toContainText(direction)
  const speed = () => page.locator('.telemetry strong').innerText().then(Number)
  await expect.poll(speed).toBeGreaterThan(3)
  await fingers('touchStart', joy, look, jump, dash)
  await expect(page.locator('[data-touch=jump]')).toHaveAttribute(
    'data-pressed',
    'true',
  )
  await expect(page.locator('[data-touch=dash]')).toHaveAttribute(
    'data-pressed',
    'true',
  )
  await expect(grounded).toContainText('Dash    1')
  await expect(grounded).toContainText('Solo    não')
  jump.x -= 20
  dash.x += 30
  await fingers('touchMove', joy, look, jump, dash)
  jump.x -= 18
  await fingers('touchMove', joy, look, jump, dash)
  await expect
    .poll(() => page.evaluate(() => Reflect.get(window, 'jumpGotCapture')))
    .toBe(true)
  await expect(grounded).toContainText(direction)

  await page.locator('[data-touch=jump]').evaluate((button) => {
    const ids = Reflect.get(window, 'testPointerIds')
    if (!button.hasPointerCapture(ids.jump)) throw new Error('Pulo sem captura')
    document.querySelector('canvas')!.setPointerCapture(ids.jump)
  })
  jump.y -= 43
  await fingers('touchMove', joy, look, jump, dash)
  await expect(page.locator('[data-touch=jump]')).not.toHaveAttribute(
    'data-pressed',
    'true',
  )
  await expect(page.locator('[data-touch=dash]')).toHaveAttribute(
    'data-pressed',
    'true',
  )
  await fingers('touchCancel')
  await expect(page.locator('.touch-control[data-pressed]')).toHaveCount(0)
  expect(await page.evaluate(() => scrollX + scrollY)).toBe(0)

  const original = {
    id: 11,
    ...(await center(page.locator('[data-touch=joystick]'))),
  }
  const hold = {
    id: 12,
    ...(await center(page.getByRole('button', { name: 'Slide', exact: true }))),
  }
  await fingers('touchStart', original, hold)
  await fingers('touchMove', { ...original, y: original.y - 50 }, hold)
  await expect(page.locator('.touch-control[data-pressed]')).toHaveCount(2)
  await page.evaluate(() => dispatchEvent(new Event('blur')))
  await expect(page.getByRole('button', { name: 'Continuar' })).toBeVisible()
  await fingers('touchEnd')
  await page.getByRole('button', { name: 'Continuar' }).tap()
  await expect(page.locator('.touch-control[data-pressed]')).toHaveCount(0)
  await expect.poll(speed, { timeout: 12000 }).toBeLessThan(0.6)
  await expect(grounded).toContainText(direction)
})

test('mobile aciona slide mantido e gira a câmera com joystick flutuante', async ({
  browserName,
  page,
}) => {
  test.skip(
    browserName !== 'chromium',
    'Multitouch nativo usa o protocolo de Chromium',
  )
  await open(page, { debug: true })
  await page.getByRole('button', { name: 'Configurações' }).tap()
  await page
    .getByRole('combobox', { name: 'Joystick', exact: true })
    .selectOption('floating')
  await page.getByRole('button', { name: 'Concluir' }).tap()
  await start(page)
  const session = await page.context().newCDPSession(page)
  const speed = () => page.locator('.telemetry strong').innerText().then(Number)
  const joy = { id: 1, x: 18, y: 190 }
  const drag = { id: 2, x: 635, y: 165 }
  const debug = page.locator('.debug')
  await expect(debug).toContainText('Solo    sim')
  await session.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [joy, drag],
  })
  await expect(page.locator('[data-touch=joystick]')).toHaveAttribute(
    'data-pressed',
    'true',
  )
  await expect.poll(speed).toBeLessThan(0.2)
  joy.y -= 65
  await session.send('Input.dispatchTouchEvent', {
    type: 'touchMove',
    touchPoints: [joy, drag],
  })
  await expect.poll(speed).toBeGreaterThan(3)
  const slide = {
    id: 3,
    ...(await center(page.getByRole('button', { name: 'Slide', exact: true }))),
  }
  await session.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [joy, drag, slide],
  })
  await expect(debug).toContainText('Estado  Slide')
  drag.x += 26
  await session.send('Input.dispatchTouchEvent', {
    type: 'touchMove',
    touchPoints: [joy, drag, slide],
  })
  await expect(debug).toContainText('Visão   -0.156 / 0.000')
  await session.send('Input.dispatchTouchEvent', {
    type: 'touchEnd',
    touchPoints: [],
  })
  await expect(debug).not.toContainText('Estado  Slide')
})

test('mobile conserva a subida ao ativar Slide no ar e aceita curva pelo joystick e câmera', async ({
  browserName,
  page,
}) => {
  test.skip(browserName !== 'chromium', 'Multitouch nativo usa CDP')
  await installArenaClock(page)
  await open(page, { debug: true })
  await start(page)
  await advance(page, 4)
  const fingers = await touchSession(page)
  const debug = page.locator('.debug')
  const slideButton = page.getByRole('button', { name: 'Slide', exact: true })
  const joystick = page.locator('[data-touch=joystick]')
  const canvas = page.locator('canvas')
  await canvas.evaluate((element) => {
    const surface = element as HTMLCanvasElement
    surface.addEventListener('pointermove', (event) => {
      element.setAttribute('data-test-look-x', String(event.clientX))
    })
  })
  const joy = {
    id: 1,
    ...(await center(joystick)),
  }
  const jump = {
    id: 2,
    ...(await center(page.getByRole('button', { name: 'Pular', exact: true }))),
  }
  const slide = { id: 3, ...(await center(slideButton)) }
  const look = { id: 4, x: 630, y: 145 }
  const velocity = async () => {
    const row = (await debug.innerText())
      .split('\n')
      .find((line) => line.startsWith('Vel.'))!
    return row.slice(4).trim().split(' / ').map(Number)
  }
  await fingers('touchStart', joy, look)
  joy.y -= 42
  await fingers('touchMove', joy, look)
  await advance(page, 12)
  await fingers('touchStart', joy, look, jump)
  await advance(page, 4)
  expect((await velocity())[1]).toBeGreaterThan(0)
  await fingers('touchStart', joy, look, jump, slide)
  joy.x += 45
  joy.y += 42
  look.x += 30
  await fingers('touchMove', joy, look, jump, slide)
  // Chromium can deliver pointer moves after dispatchTouchEvent returns.
  await expect(canvas).toHaveAttribute('data-test-look-x', String(look.x))
  await expect
    .poll(() =>
      joystick.evaluate((element) =>
        parseFloat(element.style.getPropertyValue('--stick-x')),
      ),
    )
    .toBeGreaterThan(10)
  await advance(page, 4)
  await expect(slideButton).toHaveAttribute('aria-pressed', 'true')
  await expect(debug).toContainText('Estado  Slide')
  await expect(debug).toContainText('Solo    não')
  await expect(debug).toContainText('Visão   -0.180 / 0.000')
  const [right, up, forward] = await velocity()
  expect(up).toBeGreaterThan(0)
  expect(right).toBeGreaterThan(0)
  expect(forward).toBeLessThan(0)
  await advance(page, 27)
  await expect(debug).toContainText('Solo    sim')
  await expect(slideButton).toHaveAttribute('aria-pressed', 'true')
  await fingers('touchEnd')
  await advance(page, 4)
  await expect(slideButton).toHaveAttribute('aria-pressed', 'false')
})

test('mobile gira a viewport, pausa e retoma sem aplicar toques antigos', async ({
  page,
}) => {
  await open(page, { width: 390, height: 844, debug: true })
  await page.getByRole('button', { name: 'Treinamento', exact: true }).tap()
  await expect(
    page.getByRole('heading', { name: 'GIRE O CELULAR' }),
  ).toBeVisible()
  await expect(page.locator('.touch-control')).toHaveCount(0)
  await page.setViewportSize({ width: 844, height: 390 })
  await start(page)
  await page.keyboard.down('w')
  await expect
    .poll(() => page.locator('.telemetry strong').innerText().then(Number))
    .toBeGreaterThan(1)
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(
    page.getByRole('heading', { name: 'GIRE O CELULAR' }),
  ).toBeVisible()
  await page.setViewportSize({ width: 844, height: 390 })
  await page.getByRole('button', { name: 'Continuar' }).tap()
  await expect(page.locator('.touch-control[data-pressed]')).toHaveCount(0)
  await expect
    .poll(() => page.locator('.telemetry strong').innerText().then(Number))
    .toBeLessThan(0.6)
  await page.keyboard.up('w')
})

test('mobile persiste layout arrastado e redimensionado e restaura o padrão', async ({
  browserName,
  page,
}) => {
  await open(page, { width: 640, height: 360 })
  await page.getByRole('button', { name: 'Configurações' }).tap()
  await page.getByLabel('Mão dominante').selectOption('left')
  await page.getByRole('button', { name: 'Editar layout' }).tap()
  const dialog = page.getByRole('dialog')
  const jump = dialog.getByRole('button', { name: 'Pular' })
  await jump.scrollIntoViewIfNeeded()
  const point = await center(jump)
  if (browserName === 'chromium') {
    const touch = await page.context().newCDPSession(page)
    await touch.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ id: 1, ...point }],
    })
    await touch.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ id: 1, x: point.x + 35, y: point.y - 32 }],
    })
    await touch.send('Input.dispatchTouchEvent', {
      type: 'touchEnd',
      touchPoints: [],
    })
  } else {
    await page.mouse.move(point.x, point.y)
    await page.mouse.down()
    await page.mouse.move(point.x + 35, point.y - 32, { steps: 5 })
    await page.mouse.up()
  }
  const slider = dialog.getByRole('slider', { name: 'Tamanho individual' })
  await slider.focus()
  await slider.press('End')
  const read = () =>
    page.evaluate(
      (key) => JSON.parse(localStorage.getItem(key)!).preferences,
      mobileStorageKey,
    )
  const before = await read()
  expect(before.handedness).toBe('left')
  expect(before.layout.jump.x).not.toBe(mobileDefaults.layout.jump.x)
  expect(before.layout.jump.scale).toBe(1.5)
  await page.reload()
  await expect.poll(read).toEqual(before)
  await start(page)
  const jumpGame = page.getByRole('button', { name: 'Pular' })
  await expect.poll(() => jumpGame.boundingBox().then((b) => b!.width)).toBe(72)
  expect(
    (await center(page.locator('[data-touch=joystick]'))).x,
  ).toBeGreaterThan(320)
  await page.getByRole('button', { name: 'Pausar jogo' }).tap()
  await page.getByRole('button', { name: 'Configurações' }).tap()
  await page.getByRole('button', { name: 'Editar layout' }).tap()
  await page.getByRole('button', { name: 'Restaurar layout padrão' }).tap()
  expect((await read()).layout).toEqual(mobileDefaults.layout)
})

test('mobile pausa ao sair de tela cheia e preserva a sessão após restaurar WebGL', async ({
  browserName,
  page,
}) => {
  test.skip(
    browserName !== 'chromium',
    'A permissão de tela cheia depende do ambiente',
  )
  await open(page, { permissions: true, debug: true })
  await start(page)
  await expect
    .poll(() => page.evaluate(() => document.fullscreenElement?.tagName))
    .toBe('MAIN')
  await page.evaluate(() => document.exitFullscreen())
  await expect(page.getByRole('button', { name: 'Continuar' })).toBeVisible()
  await page.getByRole('button', { name: 'Continuar' }).tap()
  await page.evaluate(() => {
    const gl = document.querySelector('canvas')!.getContext('webgl2')!
    const extension = gl.getExtension('WEBGL_lose_context')!
    Reflect.set(window, 'restoreTestContext', () => extension.restoreContext())
    extension.loseContext()
  })
  await expect(page.getByRole('status')).toContainText('Aguardando recuperação')
  await expect(page.getByRole('button', { name: 'Continuar' })).toBeDisabled()
  await page.evaluate(() => Reflect.get(window, 'restoreTestContext')())
  await expect(page.getByRole('button', { name: 'Continuar' })).toBeEnabled()
  await page.getByRole('button', { name: 'Continuar' }).tap()
  await expect(page.getByRole('button', { name: 'Pausar jogo' })).toBeVisible()
  await expect(page.locator('canvas')).toHaveCount(1)
})

test('mobile deixa um dispositivo híbrido trocar mouse por touch durante a partida', async ({
  page,
}) => {
  await open(page, { debug: true })
  await page.getByRole('button', { name: 'Treinamento', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Pausar jogo' })).toBeVisible()
  expect(await page.evaluate(() => Reflect.get(window, 'lockRequested'))).toBe(
    true,
  )
  await expect(page.locator('.touch-control')).toHaveCount(0)
  await page.touchscreen.tap(620, 167)
  await expect(page.locator('.touch-control')).toHaveCount(controlIds.length)
  await page.keyboard.down('w')
  await expect
    .poll(() => page.locator('.telemetry strong').innerText().then(Number))
    .toBeGreaterThan(1)
  await page.keyboard.up('w')
})
