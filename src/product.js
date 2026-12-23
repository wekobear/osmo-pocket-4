import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { coating, grain, surface } from './studio.js'

const PI = Math.PI,
  turn = PI * 2
const material = (color, metalness, roughness, properties) =>
  new T.MeshStandardMaterial({ color, metalness, roughness, ...properties })
const polish = (color, metalness, roughness, clearcoat = 0.5) =>
  new T.MeshPhysicalMaterial({ color, metalness, roughness, clearcoat, clearcoatRoughness: 0.16 })

function place(parent, object, x, y, z) {
  parent.add(object)
  object.position.set(x, y, z)
  return object
}
const group = (parent, name, x = 0, y = 0, z = 0) => {
  const g = place(parent, new T.Group(), x, y, z)
  g.name = name
  return g
}
function mesh(parent, geometry, mat, x = 0, y = 0, z = 0) {
  return place(parent, new T.Mesh(geometry, mat), x, y, z)
}
const box = (p, mat, w, h, d, r, x, y, z, steps = 5) =>
  mesh(p, new RoundedBoxGeometry(w, h, d, steps, r), mat, x, y, z)
function axle(p, mat, r, length, x, y, z, axis = 'z', r2 = r) {
  const part = mesh(p, new T.CylinderGeometry(r, r2, length, 96), mat, x, y, z)
  if (axis === 'x') part.rotation.z = -PI / 2
  if (axis === 'z') part.rotation.x = PI / 2
  return part
}
const bead = (p, mat, r, width, x, y, z) => mesh(p, new T.TorusGeometry(r, width, 8, 96), mat, x, y, z)
function outline(width, height, r) {
  const w = width / 2,
    h = height / 2,
    s = new T.Shape()
  s.moveTo(-w + r, -h)
  s.lineTo(w - r, -h)
  s.absarc(w - r, -h + r, r, -PI / 2, 0)
  s.lineTo(w, h - r)
  s.absarc(w - r, h - r, r, 0, PI / 2)
  s.lineTo(-w + r, h)
  s.absarc(-w + r, h - r, r, PI / 2, PI)
  s.lineTo(-w, -h + r)
  s.absarc(-w + r, -h + r, r, PI, PI * 1.5)
  return s
}
function plate(p, mat, w, h, d, r, bevel, x, y, z, hole = 0) {
  const shape = outline(w - bevel * 2, h - bevel * 2, r - bevel)
  if (hole) {
    const bore = new T.Path()
    bore.absarc(0, 0, hole + bevel, 0, turn, true)
    // Explicit circular path with enough subdivisions for the macro shot.
    shape.holes.push(bore)
  }
  const geo = new T.ExtrudeGeometry(shape, {
    depth: d - bevel * 2,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 4,
    curveSegments: hole ? 56 : 10,
  })
  geo.translate(0, 0, bevel - d / 2)
  const part = mesh(p, geo, mat, x, y, z)
  return part
}
function face(p, mat, w, h, r, x, y, z) {
  const geo = new T.ShapeGeometry(outline(w, h, r), 12)
  const { position, uv } = geo.attributes
  for (let i = 0; i < uv.count; i++) uv.setXY(i, position.getX(i) / w + 0.5, position.getY(i) / h + 0.5)
  return mesh(p, geo, mat, x, y, z)
}
function washer(p, mat, outer, inner, d, z) {
  const t = Math.min(d * 0.23, (outer - inner) * 0.23)
  const profile = [
    [inner, 0],
    [inner, t - d / 2],
    [inner + t, -d / 2],
    [outer - t, -d / 2],
    [outer, t - d / 2],
    [outer, d / 2 - t],
    [outer - t, d / 2],
    [inner + t, d / 2],
    [inner, d / 2 - t],
    [inner, 0],
  ]
  const piece = mesh(
    p,
    new T.LatheGeometry(
      profile.map(([x, y]) => new T.Vector2(x, y)),
      128,
    ),
    mat,
    0,
    0,
    z,
  )
  piece.rotation.x = PI / 2
  return piece
}
function ink(map) {
  return new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false })
}
function mark(p, text, w, h, x, y, z, color = '#d9d9dd') {
  const map = surface(512, 128, (ctx, width, height) => {
    ctx.font = '600 96px Helvetica Neue, Arial'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = color
    ctx.fillText(text, width / 2, height * 0.53, width * 0.96)
  })
  return mesh(p, new T.PlaneGeometry(w, h), ink(map), x, y, z)
}

function optics(head, m) {
  const { nickel, metal, shadow, obsidian, black } = m
  const optical = group(head, 'Optical axis', 0, 0, 0.685)
  // The rear shell ends at z = 0 in this frame. Intervals increase in
  // optical order. All separation is applied to layer origins, never scales.
  const sensor = group(optical, 'Sensor carrier')
  const iris = group(optical, 'Diaphragm')
  const rear = group(optical, 'Rear element')
  const front = group(optical, 'Front element')
  const cover = group(optical, 'Lens surround')
  const layers = [sensor, iris, rear, front, cover]
  // Housing contact plate and locating screws.
  plate(optical, black, 1.64, 1.2, 0.023, 0.29, 0.007, 0, 0, 0.012)
  for (const x of [-0.64, 0.64])
    for (const y of [-0.39, 0.39]) {
      axle(optical, nickel, 0.044, 0.015, x, y, 0.028)
      box(optical, shadow, 0.058, 0.009, 0.005, 0.002, x, y, 0.037, 1).rotation.z = 0.45
    }
  plate(sensor, metal, 1.09, 0.88, 0.052, 0.078, 0.012, 0, 0, 0.067)
  plate(sensor, shadow, 0.89, 0.71, 0.019, 0.038, 0.004, 0, 0, 0.102)
  const chip = surface(512, 384, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, w, h)
    ;['#f9bc87', '#994568', '#343d9e', '#076c88', '#69b6b7', '#df876b'].forEach((c, i) =>
      g.addColorStop(i / 5, c),
    )
    ctx.fillStyle = g
    ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = '#0003'
    for (let j = 0; j < h; j += 4) ctx.fillRect(0, j, w, 1)
    for (let i = 0; i < w; i += 4) ctx.fillRect(i, 0, 1, h)
    ctx.strokeStyle = '#f5ca99'
    ctx.lineWidth = 12
    ctx.strokeRect(0, 0, w, h)
  })
  face(sensor, new T.MeshBasicMaterial({ map: chip, toneMapped: false }), 0.796, 0.608, 0.009, 0, 0, 0.114)
  const contacts = new T.InstancedMesh(
    new T.BoxGeometry(0.043, 0.035, 0.013),
    material(0xd9a95e, 0.8, 0.32),
    40,
  )
  for (let i = 0; i < 40; i++)
    contacts.setMatrixAt(
      i,
      new T.Matrix4().makeTranslation(((i % 20) - 9.5) * 0.047, i < 20 ? 0.393 : -0.393, 0.096),
    )
  sensor.add(contacts)

  washer(iris, metal, 0.484, 0.31, 0.073, 0.163)
  bead(iris, nickel, 0.43, 0.005, 0, 0, 0.199)
  for (let j = 0; j < 6; j++) {
    const a = (j * turn) / 6
    axle(iris, shadow, 0.022, 0.006, Math.sin(a) * 0.388, Math.cos(a) * 0.388, 0.203)
  }
  const blade = new T.Shape()
  blade.moveTo(0.112, -0.065)
  blade.quadraticCurveTo(0.239, -0.029, 0.348, -0.17)
  blade.lineTo(0.366, 0.134)
  blade.quadraticCurveTo(0.225, 0.091, 0.112, 0.045)
  blade.closePath()
  const bladeGeo = new T.ShapeGeometry(blade, 12)
  const leaf = material(0x282a2e, 0.49, 0.37)
  for (let i = 0; i < 9; i++) {
    const part = group(iris, 'Leaf ' + i, 0, 0, 0.166)
    part.rotation.z = (i * turn) / 9
    mesh(part, bladeGeo, leaf).rotation.x = 0.105
  }
  // Mechanical parts are illustrative. No variable aperture is claimed.
  // A dark light trap shields the sensor in the assembled view.
  const trap = axle(iris, material(0x02040b, 0.2, 0.34), 0.329, 0.008, 0, 0, 0.133)
  trap.name = 'Light trap'
  trap.material.transparent = true
  trap.material.depthWrite = false
  trap.renderOrder = 1
  const lens = (p, z, r, style, strength, order) => {
    washer(p, black, r + 0.05, r - 0.012, 0.073, z)
    bead(p, nickel, r + 0.024, 0.0045, 0, 0, z + 0.036)
    bead(p, shadow, r, 0.009, 0, 0, z + 0.036)
    const glass = mesh(p, new T.SphereGeometry(r, 96, 48), coating(strength, style), 0, 0, z)
    glass.scale.z = 0.157
    glass.renderOrder = order
  }
  lens(rear, 0.27, 0.34, 0x197e95, 0.79, 2)
  lens(front, 0.399, 0.39, 0x3d2484, 0.98, 3)
  // Two machined chamfers surround a transparent lens bore.
  plate(cover, metal, 1.85, 1.36, 0.075, 0.35, 0.021, 0, 0, 0.507, 0.407)
  plate(cover, obsidian, 1.8, 1.31, 0.049, 0.323, 0.012, 0, 0, 0.563, 0.404)
  plate(cover, m.champagne, 1.34, 0.996, 0.026, 0.256, 0.01, 0, 0, 0.602, 0.401)
  plate(cover, m.inset, 1.31, 0.964, 0.023, 0.241, 0.008, 0, 0, 0.627, 0.398)
  washer(cover, shadow, 0.409, 0.338, 0.16, 0.566)
  washer(cover, black, 0.405, 0.359, 0.036, 0.646)
  bead(cover, nickel, 0.405, 0.005, 0, 0, 0.656)
  for (let i = 0; i < 6; i++)
    bead(cover, i % 2 ? shadow : metal, 0.307 + i * 0.009, 0.0045, 0, 0, 0.635 + i * 0.003)
  const protector = mesh(cover, new T.SphereGeometry(0.321, 96, 48), coating(0.68, 0x244572), 0, 0, 0.602)
  protector.scale.z = 0.175
  protector.renderOrder = 4
  const focus = group(cover, 'Optical centre', 0, 0, 0.667)
  return { optical, layers, focus, trap }
}

function display(root, m, image) {
  // The offset pivot remains behind both the portrait and landscape screen.
  axle(root, m.black, 0.48, 0.119, 0, -4.27, 0.872)
  axle(root, m.metal, 0.447, 0.072, 0, -4.27, 0.891)
  const screen = group(root, 'Rotating OLED', 0, -3.88, 1.05)
  plate(screen, m.shadow, 3.94, 2.336, 0.259, 0.258, 0.043, 0, 0, 0)
  plate(screen, m.metal, 3.95, 2.354, 0.219, 0.251, 0.041, 0, 0, 0.042)
  plate(screen, m.nickel, 3.901, 2.306, 0.048, 0.235, 0.017, 0, 0, 0.147)
  plate(screen, m.obsidian, 3.866, 2.272, 0.054, 0.221, 0.02, 0, 0, 0.18)
  const map = surface(1280, 720, (ctx, w, h) => {
    const crop = (image.naturalWidth * 9) / 16
    ctx.filter = 'saturate(1.32) contrast(1.07) brightness(1.13)'
    ctx.drawImage(image, 0, (image.naturalHeight - crop) * 0.42, image.naturalWidth, crop, 0, 0, w, h)
    ctx.filter = 'none'
    const shade = ctx.createLinearGradient(0, 0, 0, h)
    shade.addColorStop(0, '#0b0f1544')
    shade.addColorStop(0.2, '#0000')
    shade.addColorStop(0.8, '#0000')
    shade.addColorStop(1, '#0006')
    ctx.fillStyle = shade
    ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = '#fff'
    ctx.strokeStyle = '#fff'
    ctx.lineWidth = 5
    ctx.font = '500 37px Helvetica Neue, Arial'
    for (let j = 0; j < 4; j++) ctx.fillRect(42 + 24 * (j % 2), 42 + 23 * (j >> 1), 18, 17)
    ctx.strokeRect(w - 107, 45, 61, 30)
    ctx.fillRect(w - 40, 53, 5, 14)
    ctx.fillRect(w - 102, 50, 44, 20)
    ctx.fillText('16:9', 113, h - 44)
    ctx.strokeRect(42, h - 73, 41, 30)
    ctx.fillStyle = '#ff4e25'
    ctx.beginPath()
    ctx.arc(w / 2 - 75, 63, 13, 0, turn)
    ctx.fill()
    ctx.fillStyle = '#fff'
    ctx.fillText('00:00', w / 2 - 48, 76)
    ctx.fillText('1.0×', w - 129, h - 45)
  })
  screen.userData.preview = map
  face(screen, new T.MeshBasicMaterial({ map, toneMapped: false }), 3.52, 1.98, 0.075, 0, 0, 0.209)
  const sheen = surface(512, 256, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, w, h)
    g.addColorStop(0, '#c7daff3d')
    g.addColorStop(0.44, '#e7eef507')
    g.addColorStop(0.45, '#ccdbfe02')
    g.addColorStop(1, '#fff1')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, w, h)
  })
  face(screen, ink(sheen), 3.82, 2.23, 0.19, 0, 0, 0.213)
  return screen
}

function grip(root, m) {
  const { metal, shadow, black, nickel, alloy, rubber } = m
  box(root, alloy, 2.46, 6.91, 1.55, 0.47, 0, -6.12, 0, 9)
  box(root, alloy, 2.26, 1.54, 1.52, 0.51, 0, -3.16, 0)
  axle(root, metal, 0.834, 0.295, 0, -2.47, 0, 'y', 1.005).scale.z = 0.83
  axle(root, shadow, 0.824, 0.075, 0, -2.304, 0, 'y').scale.z = 0.89
  // Recessed controls are exposed in landscape orientation.
  plate(root, black, 2.08, 3.54, 0.065, 0.24, 0.021, 0, -4.83, 0.783)
  for (let i = 0; i < 2; i++) {
    const x = i === 0 ? -0.52 : 0.52
    axle(root, shadow, 0.343, 0.02, x, -6.02, 0.823)
    axle(root, metal, 0.307, 0.049, x, -6.02, 0.853)
    axle(root, rubber, 0.277, 0.034, x, -6.02, 0.889)
    if (i === 0) {
      bead(root, metal, 0.085, 0.013, x - 0.016, -6.001, 0.909)
      box(root, metal, 0.097, 0.025, 0.014, 0.005, x + 0.08, -6.09, 0.911, 1).rotation.z = -0.82
    } else mark(root, 'C', 0.53, 0.204, x, -6.02, 0.914, '#8b8d92')
  }
  plate(root, shadow, 1.896, 2.332, 0.058, 0.3, 0.023, 0, -8.052, 0.786)
  face(
    root,
    material(0x25252a, 0.09, 0.61, { bumpMap: grain(true), bumpScale: 0.015 }),
    1.835,
    2.27,
    0.27,
    0,
    -8.052,
    0.818,
  )
  mark(root, 'O S M O', 1.04, 0.236, 0, -8.78, 0.822, '#101115')
  plate(root, black, 0.702, 0.157, 0.061, 0.068, 0.019, 0, -6.706, 0.791)
  for (let i = -7; i <= 7; i++) box(root, metal, 0.015, 0.079, 0.014, 0.004, i * 0.04, -6.706, 0.822, 1)
  axle(root, shadow, 0.079, 0.032, -0.64, -6.706, 0.802)
  axle(
    root,
    new T.MeshBasicMaterial({ color: 0x82fb82, toneMapped: false }),
    0.047,
    0.04,
    -0.64,
    -6.706,
    0.824,
  )
  const stick = group(root, 'Joystick', -0.635, -7.36, 0.782)
  axle(stick, alloy, 0.547, 0.128, 0, 0, 0.028)
  axle(stick, shadow, 0.446, 0.043, 0, 0, 0.105)
  bead(stick, metal, 0.404, 0.027, 0, 0, 0.13)
  axle(stick, rubber, 0.359, 0.114, 0, 0, 0.169, 'z', 0.387)
  axle(stick, metal, 0.324, 0.124, 0, 0, 0.24, 'z', 0.286)
  bead(stick, black, 0.292, 0.042, 0, 0, 0.304)
  const knurl = surface(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#212126'
    ctx.fillRect(0, 0, w, h)
    for (let y = 0; y < 270; y += 14)
      for (let x = 0; x < 270; x += 27) {
        const dx = x + (y % 28 === 0 ? 0 : 13)
        const g = ctx.createRadialGradient(dx - 3, y - 4, 1, dx, y, 9)
        g.addColorStop(0, '#93939a')
        g.addColorStop(0.48, '#4f4e52')
        g.addColorStop(1, '#101015')
        ctx.fillStyle = g
        ctx.beginPath()
        ctx.arc(dx, y, 9, 0, turn)
        ctx.fill()
      }
  })
  mesh(stick, new T.CircleGeometry(0.268, 72), material(0xffffff, 0.41, 0.48, { map: knurl }), 0, 0, 0.337)
  const rec = group(root, 'Record button', 0.493, -7.398, 0.822)
  axle(rec, shadow, 0.36, 0.062, 0, 0, 0.025)
  axle(rec, metal, 0.302, 0.055, 0, 0, 0.065)
  axle(rec, black, 0.267, 0.063, 0, 0, 0.092)
  bead(rec, material(0xff6124, 0.1, 0.3, { emissive: 0x9e2108 }), 0.168, 0.026, 0, 0, 0.122)
  // Card cover, mic ports and the lanyard eyelet are visible on the orbit.
  for (const s of [-1, 1]) {
    const side = group(root, 'Side details', s * 1.226, -3.64, 0)
    side.rotation.y = (PI * s) / 2
    plate(side, shadow, 0.52, 0.16, 0.027, 0.075, 0.009, 0, 0, 0)
    for (let i = -3; i <= 3; i++) axle(side, metal, 0.022, 0.014, i * 0.058, 0, 0.012)
    plate(side, shadow, 0.284, 1.258, 0.019, 0.127, 0.007, 0, -4.573, 0)
    plate(side, metal, 0.244, 1.202, 0.015, 0.111, 0.005, 0, -4.573, 0.011)
    plate(side, shadow, 0.68, 0.16, 0.021, 0.076, 0.006, 0, -5.362, 0)
  }
  plate(root, black, 1.77, 4.92, 0.132, 0.36, 0.045, 0, -6.533, -0.753)
}

export function createProduct(image) {
  const root = new T.Group()
  root.name = 'Osmo Pocket 4'
  root.rotation.order = 'ZXY'
  const fine = grain()
  const m = {
    alloy: material(0x434346, 0.57, 0.46, { bumpMap: fine, bumpScale: 0.0019 }),
    nickel: material(0x86858a, 0.9, 0.29),
    champagne: material(0xc3af94, 0.85, 0.28),
    inset: material(0x464749, 0.56, 0.43, { bumpMap: fine, bumpScale: 0.00068 }),
    metal: material(0x37383a, 0.69, 0.375, { bumpMap: fine, bumpScale: 0.0012 }),
    black: material(0x1b1b1f, 0.56, 0.333),
    shadow: material(0x08090c, 0.24, 0.51),
    rubber: material(0x25262b, 0.11, 0.64),
    obsidian: polish(0x0e0f12, 0.32, 0.237, 0.31),
  }
  // Fine, object-space grain breaks up broad specular bands without
  // introducing a screen-space noise layer over text or the OLED.
  for (const mat of [m.metal, m.alloy, m.rubber, m.inset, m.black]) {
    mat.onBeforeCompile = (shader) => {
      shader.vertexShader =
        'varying vec3 vLacquer;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\n vLacquer = position;',
        )
      shader.fragmentShader =
        'varying vec3 vLacquer;\n' +
        shader.fragmentShader
          .replace(
            '#include <color_fragment>',
            `#include <color_fragment>
          vec3 pebble = floor(vLacquer*212.);
          pebble = fract(pebble*.1031);
          pebble += dot(pebble,pebble.zyx+31.32);
          float dust = fract((pebble.x+pebble.y)*pebble.z)-.5;
          diffuseColor.rgb *= 1. + dust*.29;`,
          )
          .replace(
            '#include <roughnessmap_fragment>',
            '#include <roughnessmap_fragment>\n roughnessFactor += dust*.062;',
          )
    }
  }
  grip(root, m)
  const screen = display(root, m, image)
  const pan = group(root, 'Pan bearing', 0, -2.293, 0)
  axle(pan, m.metal, 0.811, 0.45, 0, 0.248, 0, 'y').scale.z = 0.92
  axle(pan, m.metal, 0.71, 0.163, 0, 0.551, 0, 'y', 0.809).scale.z = 0.92
  axle(pan, m.black, 0.66, 0.031, 0, 0.651, 0, 'y').scale.z = 0.9
  const arm = box(pan, m.rubber, 1.132, 1.99, 0.704, 0.245, 0, 1.303, -0.745)
  arm.rotation.x = -0.477
  plate(arm, m.black, 0.876, 1.54, 0.022, 0.098, 0.008, 0, 0, 0.354)
  plate(arm, m.rubber, 0.835, 1.44, 0.024, 0.098, 0.008, 0, 0, 0.366)
  for (const sign of [-1, 1]) {
    axle(arm, m.shadow, 0.047, 0.024, sign * 0.334, -0.346, 0.381)
    box(arm, m.metal, 0.054, 0.009, 0.006, 0.002, sign * 0.334, -0.346, 0.394, 1)
  }
  axle(pan, m.metal, 0.67, 0.628, 0, 2.293, -1.04)
  axle(pan, m.black, 0.613, 0.068, 0, 2.293, -1.372)
  const roll = group(pan, 'Roll bearing', 0, 2.293, 0)
  box(roll, m.black, 2.56, 1.055, 0.476, 0.217, 0, 0, -0.964)
  for (const s of [-1, 1]) {
    const side = group(roll, 'Tilt motor', s * 1.007, 0, 0)
    side.rotation.y = (s * PI) / 2
    plate(side, m.black, 1.844, 1.367, 0.314, 0.619, 0.089, s * 0.262, 0, 0.181)
    axle(side, m.shadow, 0.82, 0.082, 0, 0, 0.059)
    axle(side, m.metal, 0.812, 0.275, 0, 0, 0.227, 'z', 0.822)
    axle(side, m.black, 0.785, 0.029, 0, 0, 0.363)
    axle(side, m.alloy, 0.73, 0.045, 0, 0, 0.396, 'z', 0.775)
    bead(side, m.nickel, 0.733, 0.006, 0, 0, 0.416)
    bead(side, m.metal, 0.673, 0.006, 0, 0, 0.42)
    const brush = surface(512, 512, (ctx, w, h) => {
      const g = ctx.createConicGradient(0.24, w / 2, h / 2)
      ;['#47474a', '#818286', '#47474a', '#5f6066', '#404146', '#84878a', '#48484d', '#47474a'].forEach(
        (c, i) => g.addColorStop(i / 7, c),
      )
      ctx.fillStyle = g
      ctx.fillRect(0, 0, w, h)
      ctx.strokeStyle = '#0002'
      for (let i = 3; i < 256; i += 2) {
        ctx.beginPath()
        ctx.arc(256, 256, i, 0, turn)
        ctx.stroke()
      }
    })
    mesh(side, new T.CircleGeometry(0.667, 96), material(0xeeeeee, 0.72, 0.37, { map: brush }), 0, 0, 0.421)
  }
  const head = group(roll, 'Camera head')
  box(head, m.metal, 2.087, 2.006, 1.674, 0.496, 0, 0, -0.151, 10)
  const lens = optics(head, m)

  root.traverse((part) => {
    if (!part.isMesh || !part.material.isMeshStandardMaterial) return
    part.receiveShadow = true
    if (
      part.geometry.type === 'RoundedBoxGeometry' ||
      (part.geometry.type === 'ExtrudeGeometry' && part.parent === screen)
    )
      part.castShadow = true
  })
  return { root, screen, pan, roll, head, ...lens }
}
