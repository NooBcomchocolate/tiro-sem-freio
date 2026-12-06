import type * as T from 'three'
export interface Drawing {
  scene: T.Scene
  box(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    color: string,
    rx?: number,
    ry?: number,
    rz?: number,
  ): void
  label(
    text: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    color: string,
    ground?: boolean,
  ): void
  mat(color: string): T.MeshStandardMaterial
}
export const dark = '#3e4440',
  safety = '#e87338',
  trim = '#d7c5a0'
