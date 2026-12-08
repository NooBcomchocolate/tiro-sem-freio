import * as T from 'three'
import { QueryFilterFlags } from '@dimforge/rapier3d-compat'
import { gameConfig, type Quality } from '../config/game'
import type { Arena } from '../world/arenas/contracts'
import type { CapsuleWorld } from '../physics/CapsuleWorld'
import { Scenery } from './Scenery'
import { mobileProfiles, type MobileQuality } from './MobileQuality'
export class ArenaRenderer {
  readonly scene = new T.Scene()
  readonly camera = new T.PerspectiveCamera(
    55,
    1,
    gameConfig.render.near,
    gameConfig.render.far,
  )
  readonly gl: T.WebGLRenderer
  readonly viewmodel = new T.Scene()
  private viewCamera = new T.PerspectiveCamera(53, 1, 0.025, 8)
  private stage: Scenery
  private desktopProfile: Quality = 'Média'
  private mobile?: MobileQuality
  private width = 0
  private height = 0
  private dpr = 0
  private debugLines: T.LineSegments | null = null
  private debugMaterials: T.LineBasicMaterial[] = []
  private normals: T.LineSegments | null = null
  objects = 0
  private countObjects = false
  constructor(
    private canvas: HTMLCanvasElement,
    private arena: Arena,
    coarseDevice = false,
  ) {
    this.gl = new T.WebGLRenderer({
      canvas,
      antialias: !coarseDevice,
      powerPreference: coarseDevice ? 'default' : 'high-performance',
    })
    this.gl.shadowMap.type = T.PCFSoftShadowMap
    this.gl.toneMapping = T.ACESFilmicToneMapping
    this.gl.toneMappingExposure = 1.02
    this.stage = new Scenery(this.scene, arena)
    this.setQuality(this.desktopProfile)
    this.menuCamera()
  }
  setQuality(quality: Quality, mobile?: MobileQuality) {
    this.desktopProfile = quality
    this.mobile = mobile
    const desktop = gameConfig.render.profiles[quality]
    const profile = mobile && mobileProfiles[mobile.profile]
    const shadows = profile ? profile.shadow : desktop.shadows ? 2048 : 0
    const type =
      profile && shadows === 1024 ? T.BasicShadowMap : T.PCFSoftShadowMap
    if (
      this.gl.shadowMap.enabled !== Boolean(shadows) ||
      this.gl.shadowMap.type !== type
    )
      this.gl.shadowMap.needsUpdate = true
    this.gl.shadowMap.enabled = Boolean(shadows)
    this.gl.shadowMap.type = type
    this.gl.shadowMap.autoUpdate = false
    if (profile) this.stage.detail(shadows, profile.scenery)
    else this.stage.detail(shadows, 3)
    // A troca de tamanho do mapa troca também seu render target.
    if (shadows && this.shadowSize !== shadows)
      this.gl.shadowMap.needsUpdate = true
    this.shadowSize = shadows
    this.resize()
  }
  private shadowSize = 0
  restore(quality: Quality, mobile?: MobileQuality) {
    this.width = this.height = this.dpr = 0
    this.setQuality(quality, mobile)
    this.gl.shadowMap.needsUpdate = true
  }
  resize() {
    const w = this.canvas.clientWidth || 1,
      h = this.canvas.clientHeight || 1
    const dpr =
      this.mobile?.dpr ??
      Math.min(
        window.devicePixelRatio || 1,
        gameConfig.render.profiles[this.desktopProfile].dpr,
      )
    if (w === this.width && h === this.height && dpr === this.dpr) return
    if (w !== this.width || h !== this.height) {
      this.viewCamera.aspect = this.camera.aspect = w / h
      this.viewCamera.updateProjectionMatrix()
      this.camera.updateProjectionMatrix()
    }
    this.width = w
    this.height = h
    this.dpr = dpr
    this.gl.setDrawingBufferSize(w, h, dpr)
  }
  menuCamera() {
    const cam = this.camera
    cam.fov = 48
    const pose = this.arena.menuCamera
    const at = pose?.at ?? this.arena.spawn,
      target = pose?.target
    cam.position.set(at.x, at.y, at.z)
    cam.lookAt(target?.x ?? at.x, target?.y ?? at.y, target?.z ?? at.z - 1)
    cam.updateProjectionMatrix()
  }
  countSubmissions(enabled: boolean) {
    this.countObjects = enabled
    this.scene.traverse((obj) => {
      if (obj instanceof T.Mesh)
        obj.onAfterRender = enabled
          ? () => {
              this.objects += obj instanceof T.InstancedMesh ? obj.count : 1
            }
          : T.Object3D.prototype.onAfterRender
    })
  }
  debug(physics: CapsuleWorld, enabled: boolean) {
    if (!enabled) {
      if (this.debugLines) {
        this.debugLines.visible = false
        this.normals!.visible = false
      }
      return
    }
    if (!this.debugLines) {
      const wire = new T.LineBasicMaterial({
          vertexColors: true,
          depthTest: false,
          transparent: true,
          opacity: 0.8,
        }),
        normal = new T.LineBasicMaterial({ color: '#42ffd1', depthTest: false })
      this.debugMaterials.push(wire, normal)
      this.debugLines = new T.LineSegments(new T.BufferGeometry(), wire)
      this.normals = new T.LineSegments(new T.BufferGeometry(), normal)
      this.debugLines.renderOrder = 8
      this.normals.renderOrder = 9
      this.scene.add(this.debugLines, this.normals)
    }
    const buffers = physics.world.debugRender(QueryFilterFlags.EXCLUDE_SENSORS)
    const lines = this.debugLines,
      normal = this.normals!
    lines.visible = normal.visible = true
    // Debug buffers come from Rapier. Dispose old GPU attributes before replacement.
    lines.geometry.dispose()
    lines.geometry = new T.BufferGeometry()
    lines.geometry.setAttribute(
      'position',
      new T.BufferAttribute(buffers.vertices, 3),
    )
    lines.geometry.setAttribute(
      'color',
      new T.BufferAttribute(buffers.colors, 4),
    )
    const { feet: f, contacts: c } = physics
    const coords: number[] = []
    const add = (y: number, n: { x: number; y: number; z: number }) =>
      coords.push(
        f.x,
        y,
        f.z,
        f.x + n.x * gameConfig.debug.normalLength,
        y + n.y * gameConfig.debug.normalLength,
        f.z + n.z * gameConfig.debug.normalLength,
      )
    if (c.grounded) add(f.y + 0.03, c.normal)
    if (c.wall) add(f.y + physics.height / 2, c.wall.normal)
    normal.geometry.dispose()
    normal.geometry = new T.BufferGeometry()
    normal.geometry.setAttribute(
      'position',
      new T.Float32BufferAttribute(coords, 3),
    )
  }
  draw(showWeapon = false) {
    if (this.countObjects) this.objects = 0
    this.gl.render(this.scene, this.camera)
    if (showWeapon) {
      this.gl.autoClear = false
      this.gl.clearDepth()
      this.gl.render(this.viewmodel, this.viewCamera)
      this.gl.autoClear = true
    }
  }
  dispose() {
    this.debugLines?.geometry.dispose()
    this.normals?.geometry.dispose()
    this.debugMaterials.forEach((m) => m.dispose())
    this.stage.dispose()
    this.scene.clear()
    this.viewmodel.clear()
    this.gl.dispose()
  }
}
