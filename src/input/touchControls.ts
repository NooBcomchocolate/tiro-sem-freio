import type { Action } from '../config/game'

export type ControlId = keyof typeof touchControls
interface TouchBinding {
  action: Action
  lookWhileHeld?: boolean
}

export const touchControls = {
  joystick: { label: 'Joystick', text: 'Mover' },
  jump: { label: 'Pular', text: 'Pulo', binding: { action: 'Jump' } },
  dash: { label: 'Dash', text: 'Dash', binding: { action: 'Dash' } },
  crouch: {
    label: 'Slide / Ground Slam',
    text: 'Slide',
    binding: { action: 'Crouch' },
  },
  fire: { label: 'Disparar', text: 'Tiro', binding: { action: 'Fire' } },
  aim: {
    label: 'Mirar (ADS)',
    text: 'Mira',
    binding: { action: 'Aim', lookWhileHeld: true },
  },
  reload: {
    label: 'Recarregar',
    text: 'Recarga',
    binding: { action: 'Reload' },
  },
} satisfies Record<
  string,
  { label: string; text: string; binding?: TouchBinding }
>

export const controlIds = Object.keys(touchControls) as ControlId[]

export function touchBinding(id: string | undefined): TouchBinding | undefined {
  if (!id || !Object.hasOwn(touchControls, id)) return
  const control = touchControls[id as ControlId]
  if ('binding' in control) return control.binding
}
