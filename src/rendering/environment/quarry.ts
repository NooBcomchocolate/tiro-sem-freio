import * as T from 'three'
import { random, tones } from '../surface'
import type { Finish } from '../../world/arenas/contracts'
import type { Drawing } from './drawing'
export function lightYard(scene: T.Scene) {
  const mat = new T.ShaderMaterial({
    side: T.BackSide,
    depthWrite: false,
    uniforms: { sun: { value: new T.Vector3(0.53, 0.265, -0.81).normalize() } },
    vertexShader:
      'varying vec3 vDir;void main(){vDir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 vDir;uniform vec3 sun;void main(){vec3 n=normalize(vDir);float h=max(n.y,0.);vec3 sky=mix(vec3(.95,.58,.36),vec3(.22,.40,.48),pow(smoothstep(0.,.66,h),.60));float d=length(sun-n);sky+=vec3(.46,.23,.07)*exp(-d*6.);sky=mix(sky,vec3(1.,.92,.70),1.-smoothstep(.055,.057,d));gl_FragColor=vec4(sky,1.);
 #include <colorspace_fragment>
 }`,
  })
  scene.add(new T.Mesh(new T.SphereGeometry(205, 40, 24), mat))
  scene.fog = new T.FogExp2('#d2ad87', 0.0068)
  const hemi = new T.HemisphereLight('#ffe1c4', '#82776a', 1.55)
  scene.add(hemi)
  const sun = new T.DirectionalLight('#ffd1a0', 2.65)
  sun.position.set(-31, 43, -30)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  Object.assign(sun.shadow.camera, {
    left: -61,
    right: 61,
    top: 61,
    bottom: -61,
    far: 160,
  })
  sun.shadow.normalBias = 0.04
  sun.shadow.bias = -0.00025
  scene.add(sun)
  return sun
}
export function makeQuarry(drawing: Drawing) {
  const rand = random(73)
  const layers: T.Mesh[] = []
  // A low-poly escarpment around a dry quarry. All terrain outside the course is scenery.
  for (let layer = 0; layer < 3; layer++) {
    const n = 92,
      positions: number[] = [],
      colors: number[] = []
    const points: T.Vector3[][] = []
    for (let i = 0; i <= n; i++) {
      const a = ((i % n) * 2 * Math.PI) / n
      const r = 66 + layer * 29 + rand() * 9
      const mesa =
        Math.sin(a * 7.5 + layer) * 0.55 +
        Math.cos(a * 11 + layer) * 0.25 +
        Math.sin(a * 3.2) * 0.32
      const peak =
        5 +
        layer * 4 +
        Math.min(1, Math.max(0, mesa + 0.35)) * 12 +
        rand() * 2.5
      points.push([
        new T.Vector3(Math.sin(a) * (r - 16), -11, Math.cos(a) * (r - 16)),
        new T.Vector3(Math.sin(a) * r, peak - 3 - rand() * 2, Math.cos(a) * r),
        new T.Vector3(Math.sin(a) * (r + 6), peak, Math.cos(a) * (r + 6)),
      ])
    }
    points[n] = points[0]
    const base = new T.Color(['#9f8468', '#b79979', '#bea487'][layer])
    const face = (a: T.Vector3, b: T.Vector3, c: T.Vector3) => {
      const tone = base.clone().multiplyScalar(0.78 + rand() * 0.33)
      for (const v of [a, b, c]) {
        positions.push(v.x, v.y, v.z)
        colors.push(tone.r, tone.g, tone.b)
      }
    }
    for (let i = 0; i < n; i++)
      for (let j = 0; j < 2; j++) {
        const a = points[i],
          b = points[i + 1]
        face(a[j], b[j], a[j + 1])
        face(b[j], b[j + 1], a[j + 1])
      }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    g.computeVertexNormals()
    const mesh = new T.Mesh(
      g,
      new T.MeshStandardMaterial({
        vertexColors: true,
        side: T.DoubleSide,
        flatShading: true,
      }),
    )
    layers.push(mesh)
    drawing.scene.add(mesh)
  }
  const far: Finish = 'rust'
  for (let i = 0; i < 15; i++) {
    const x = -75 + i * 10
    const z = -62 - rand() * 11,
      h = 3 + rand() * 8
    drawing.box(x, h / 2 - 2, z, 5 + rand() * 8, h, 7, tones[far])
    drawing.box(x, h - 1.8, z, 7, 0.6, 8, '#756f61')
  }
  drawing.box(0, -9.5, 0, 330, 1, 330, '#ac9272')
  return layers
}
