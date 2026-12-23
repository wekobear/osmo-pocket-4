import { MathUtils, Vector3 } from 'three'

const { lerp, degToRad, smoothstep } = MathUtils
export const smooth = (a, b, t) => smoothstep(t, a, b)
const lens = new Vector3(),
  centre = new Vector3(),
  focus = new Vector3()
const gaps = [1.38, 2.56, 3.61, 4.69, 6.04]
const anchors = [
  [4, 0.64, 0.39],
  [3, -0.37, 0.4],
  [1, 0.42, 0.16],
  [0, -0.4, 0.1],
]
const paths = [...document.querySelectorAll('#leaders g')]
const leaders = document.querySelector('#leaders')
const plates = [...document.querySelectorAll('#captions section')]
const haze = document.querySelector('.haze')
const landscape = document.querySelector('#landscape')
const photo = landscape.firstElementChild

function annotate(model, camera, width, height, small, opacity) {
  leaders.style.opacity = opacity
  if (!opacity) return
  anchors.forEach(([i, y, z], j) => {
    const pt = model.layers[i].localToWorld(new Vector3(0, y, z)).project(camera)
    const x = ((pt.x + 1) * width) / 2,
      v = ((1 - pt.y) * height) / 2
    const [path, dot, label] = paths[j].children
    const s = j % 2 ? 1 : -1
    const dx = small ? 9 : width * 0.027
    const ty = v + s * (small ? height * (j === 3 ? 0.073 : 0.099) : height * 0.121)
    const tx = MathUtils.clamp(x + (j < 2 ? -1 : 1) * dx, small ? 40 : 74, width - (small ? 40 : 74))
    path.setAttribute('d', 'M' + x + ' ' + v + ' V' + (ty - s * dx) + ' L' + tx + ' ' + ty)
    dot.setAttribute('cx', x)
    dot.setAttribute('cy', v)
    label.setAttribute('text-anchor', 'middle')
    label.setAttribute('x', tx)
    label.setAttribute('y', ty + (s > 0 ? 23 : -11))
    label.style.opacity = smooth(0.3, 0.82, opacity)
  })
}

// Anchor the moving camera to the world-space optical centre. Off-axis
// projection holds that point through the macro and exploded views.
export function direct(studio, model, q, width, height, small, reduced) {
  const { reveal: r, orbit: b, macro: m, cutaway: e, image: i, finale: f } = q
  const spread = MathUtils.clamp(q.spread - q.close, 0, 1)
  const body = smooth(0.03, 0.81, b),
    macro = smooth(0.02, 0.8, m)
  const out = smooth(0, 0.398, e),
    back = smooth(0.646, 1, e)
  const explode = out - back,
    dive = smooth(0.0, 0.6, i)
  const seePhoto = smooth(0.26, 0.58, i) * (1 - smooth(0.08, 0.61, f))
  const bodyWeight = body - macro
  const captions = [
    1 - smooth(0, 0.29, b),
    smooth(0.54, 0.78, b) * (1 - smooth(0.04, 0.305, m)),
    smooth(0.54, 0.797, m) * (1 - smooth(0.01, 0.215, e)),
    smooth(0.275, 0.391, e) * (1 - smooth(0.637, 0.756, e)),
    smooth(0.47, 0.64, i) * (1 - smooth(0.015, 0.29, f)),
    smooth(0.55, 0.9, f),
  ]
  plates.forEach((section, j) => {
    const a = captions[j]
    section.style.opacity = a
    section.style.transform = reduced ? '' : 'translateY(' + (1 - a) * 22 + 'px)'
    section.setAttribute('aria-hidden', String(a < 0.32))
  })
  landscape.style.opacity = seePhoto
  if (seePhoto && !reduced) {
    const blur = 12 * (1 - smooth(0.24, 0.58, i)) + 7 * smooth(0.03, 0.5, f)
    photo.style.filter = blur > 0.05 ? 'blur(' + blur + 'px)' : ''
    photo.style.transform = 'scale(' + (1.38 - 0.26 * smooth(0.215, 0.67, i) - 0.112 * i) + ')'
    // A feathered pupil opens inside the glass, without a sharp wipe.
    const size = smooth(0.23, 0.57, i) * 90
    landscape.style.maskImage =
      size < 89.9
        ? `radial-gradient(circle at center, black ${Math.max(0, size - 16)}vmax, transparent ${size}vmax)`
        : ''
  } else {
    landscape.style.maskImage = ''
    photo.style.transform = ''
    photo.style.filter = ''
  }
  haze.style.opacity = (0.28 + 0.72 * r) * (0.94 - 0.33 * macro + 0.18 * explode)
  const offset = small ? -0.075 : -0.39 * bodyWeight - 0.15 * explode - 0.19 * back
  haze.style.transform =
    'translate3d(' + offset * width + 'px,' + (0.06 - 0.12 * b + 0.09 * m) * height + 'px,0)'
  if (!studio) return
  const { renderer, camera, scene, key, edge } = studio
  const { root, screen, pan, roll, head, layers } = model
  const aspect = width / height
  const after = i > 0.65
  const tilt = lerp(small ? -12 : -13, 9, body) - 16 * macro + 15 * explode + 7 * back
  const yaw = lerp(-27, 33, body) - 45 * macro - 48 * explode + 12 * back
  root.rotation.set(
    degToRad(after ? lerp(12, 1, f) : 7 - 12 * body + 11 * macro - 10 * explode - 6 * back),
    degToRad(after ? lerp(39, -13, f) : yaw + 9 * (b - body) - 7 * (m - macro)),
    degToRad(after ? lerp(10, -3, f) : tilt),
  )
  pan.rotation.y = degToRad(after ? 9 : 10 - 21 * body + 17 * macro - 6 * out)
  roll.rotation.z = degToRad(after ? 1 : 4 - 8 * body + 5 * macro - 1 * out)
  head.rotation.x = degToRad(after ? -1 : -8 + 13 * body - 9 * macro + 4 * out)
  // Every layer travels farther than the layer behind it, even on reverse.
  layers.forEach((layer, j) => {
    layer.position.z = gaps[j] * spread
  })
  // Keep the protective glass and aperture visually distinct on separation.
  model.trap.material.opacity = 1 - smooth(0.025, 0.21, spread)
  // Keep the preview level as the screen changes orientation.
  const angle = screen.rotation.z
  const map = screen.userData.preview
  const c = Math.cos(angle),
    s = Math.sin(angle),
    ratio = 16 / 9
  // Transform in physical display coordinates, then centre-crop in UV
  // space. A raw UV rotation in a rectangular screen stretches the image.
  const zoom = 1 / (Math.abs(c) + ratio * Math.abs(s))
  const a = c * zoom,
    bUV = (-s * zoom) / ratio,
    cUV = s * zoom * ratio
  map.matrixAutoUpdate = false
  map.matrix.set(a, bUV, 0.5 - 0.5 * (a + bUV), cUV, a, 0.5 - 0.5 * (cUV + a), 0, 0, 1)
  key.position.x = -3 + 4.2 * b - 4.8 * m + 2.6 * e
  edge.intensity = 3.7 + 3 * (1 - r) + 1.2 * explode
  scene.environmentRotation.y = -0.4 + 0.75 * b - 0.76 * m + 0.9 * e - 0.94 * (1 - r)
  scene.environmentIntensity = 0.45 + 0.19 * macro + 0.09 * spread
  renderer.toneMappingExposure = 1.17 - 0.03 * body + 0.025 * macro + 0.07 * explode
  renderer.domElement.style.opacity = (0.04 + 0.96 * r) * (1 - smooth(0.52, 0.64, i) + smooth(0.01, 0.35, f))
  if (seePhoto >= 1 && !explode) {
    leaders.style.opacity = 0
    return
  }
  root.updateMatrixWorld(true)
  model.focus.getWorldPosition(lens)
  centre.set(0, -4.15, 0).applyMatrix4(root.matrixWorld)
  focus.copy(lens).lerp(centre, after ? 1 : bodyWeight)
  if (spread > 0) {
    const rear = layers[0].getWorldPosition(new Vector3())
    focus.lerp(rear, 0.54 * spread)
  }
  let x = lerp(small ? 0.64 : 0.72, small ? 0.5 : 0.326, body)
  let y = lerp(small ? 0.436 : 0.269, small ? 0.597 : 0.508, body)
  x = lerp(x, small ? 0.51 : 0.68, macro)
  y = lerp(y, small ? 0.547 : 0.493, macro)
  x = lerp(x, small ? 0.423 : 0.449, out)
  x = lerp(x, 0.5, back)
  y = lerp(y, small ? 0.52 : 0.555, out)
  y = lerp(y, 0.5, back)
  const opening = small ? Math.max(13.3, 5.7 / aspect) : Math.max(7.65, 10.69 / aspect)
  let span = lerp(opening + (1 - r) * 0.57, small ? 18.8 : 13.22, body)
  span = lerp(span, small ? Math.max(5.56, 2.27 / aspect) : Math.max(2.39, 3.6 / aspect), macro)
  span *= 1 - 0.11 * m
  span = lerp(span, Math.max(5.6, (small ? 9.25 : 9.82) / aspect), out)
  span = lerp(span, small ? 4.7 : 2.38, back)
  span *= Math.exp(-3.56 * dive)
  if (after) {
    x = 0.5
    y = small ? 0.449 : 0.436
    span = lerp(11.2, small ? 18.3 : 16.57, f)
  }
  camera.position.copy(focus)
  camera.position.z += span / (2 * Math.tan(degToRad(camera.fov / 2)))
  camera.near = Math.max(0.01, span * 0.55)
  camera.far = span * 2.35 + 18
  camera.setViewOffset(width, height, (0.5 - x) * width, (0.5 - y) * height, width, height)
  camera.updateMatrixWorld()
  annotate(model, camera, width, height, small, smooth(0.304, 0.44, e) * (1 - smooth(0.61, 0.684, e)))
  renderer.render(scene, camera)
}
