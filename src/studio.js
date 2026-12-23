import * as T from 'three'

// A linear, high dynamic range cyclorama. Softboxes encode angular width,
// elevation and falloff so the reflected strips travel with the orbit.
function softboxes(renderer) {
  const w = 512,
    h = 256,
    pixels = new Float32Array(w * h * 4)
  const panels = [
    // azimuth, elevation, half-width, half-height, RGB radiance
    [-1.8, 0.26, 0.17, 1.02, 7.2, 8.4, 10.6],
    [-2.5, 0.55, 0.44, 0.54, 2.2, 2.5, 3.1],
    [-0.91, 0.43, 0.045, 0.65, 4, 4.7, 5.3],
    [0.3, 1.25, 1.85, 0.19, 6.2, 6.8, 7.8],
    [1.03, 0.57, 0.36, 0.55, 1.3, 1.25, 1.19],
    [1.55, 0.2, 0.041, 1.08, 8, 7.6, 7.2],
    [2.5, -0.02, 0.28, 0.91, 5.6, 6.4, 8.7],
    [0.14, -0.82, 0.98, 0.041, 0.68, 0.72, 0.91],
  ]
  for (let y = 0; y < h; y++) {
    const v = (y / h - 0.5) * Math.PI
    for (let x = 0; x < w; x++) {
      const u = (0.75 - x / w) * Math.PI * 2,
        k = (y * w + x) * 4
      pixels[k] = pixels[k + 1] = pixels[k + 2] = 0.009 + 0.018 * (1 + Math.sin(v))
      pixels[k + 3] = 1
      for (const [a, e, b, c, r, g, blue] of panels) {
        const d = Math.abs(u - a)
        const falloff = Math.max(Math.min(d, Math.PI * 2 - d) / b, Math.abs(v - e) / c)
        if (falloff >= 1) continue
        const t = 1 - falloff ** 4
        pixels[k] += r * t
        pixels[k + 1] += g * t
        pixels[k + 2] += blue * t
      }
    }
  }
  const env = new T.DataTexture(pixels, w, h, T.RGBAFormat, T.FloatType)
  env.mapping = T.EquirectangularReflectionMapping
  env.needsUpdate = true
  const pmrem = new T.PMREMGenerator(renderer)
  const target = pmrem.fromEquirectangular(env)
  env.dispose()
  pmrem.dispose()
  return target.texture
}

export function studio(canvas) {
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    powerPreference: 'high-performance',
  })
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.06
  const camera = new T.PerspectiveCamera(25, 1, 0.015, 130)
  const scene = new T.Scene()
  scene.environment = softboxes(renderer)
  scene.environmentIntensity = 0.85
  const light = (color, power, x, y, z) => {
    const lamp = new T.DirectionalLight(color, power)
    lamp.position.set(x, y, z)
    scene.add(lamp)
    return lamp
  }
  const key = light(0xf5f7ff, 2.25, -3, 5, 4)
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  key.castShadow = true
  key.shadow.mapSize.set(1024, 1024)
  Object.assign(key.shadow.camera, { left: -5.6, right: 5.6, top: 5.6, bottom: -5.6, near: 0.15, far: 30 })
  key.shadow.camera.updateProjectionMatrix()
  key.shadow.normalBias = 0.024
  key.shadow.bias = -0.0004
  key.shadow.radius = 3
  key.target.position.y = -3.8
  scene.add(key.target)
  const edge = light(0xbed8ff, 3.6, 3, 2, -3)
  light(0xfff0df, 0.65, 5, 1, 3)
  return { camera, scene, renderer, key, edge }
}

export function surface(w, h, draw) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  draw(canvas.getContext('2d'), w, h)
  const texture = new T.CanvasTexture(canvas)
  texture.colorSpace = T.SRGBColorSpace
  texture.anisotropy = 4
  return texture
}

export function grain(leather = false) {
  let seed = 2537
  const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
  const n = 32,
    grid = Array.from({ length: n * n }, () => [random(), random()])
  const texture = surface(512, 512, (ctx, w, h) => {
    const image = ctx.createImageData(w, h)
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const k = (y * w + x) * 4
        let val = random() * 255
        if (leather) {
          const u = (x * n) / w + 0.09 * Math.sin(0.23 * y),
            v = (y * n) / h + 0.09 * Math.cos(0.25 * x)
          let near = 4,
            next = 4
          for (let j = Math.floor(v) - 1; j <= Math.floor(v) + 1; j++) {
            for (let i = Math.floor(u) - 1; i <= Math.floor(u) + 1; i++) {
              const [fx, fy] = grid[((j + n) % n) * n + ((i + n) % n)]
              const d = (i + fx - u) ** 2 + (j + fy - v) ** 2
              if (d < near) {
                next = near
                near = d
              } else if (d < next) next = d
            }
          }
          val = 51 + Math.min(1, Math.sqrt(next - near) * 1.5) * 142 - near * 41 + val * 0.19
        }
        image.data[k] = image.data[k + 1] = image.data[k + 2] = val
        image.data[k + 3] = 255
      }
    ctx.putImageData(image, 0, 0)
  })
  texture.colorSpace = T.NoColorSpace
  texture.wrapS = texture.wrapT = T.RepeatWrapping
  texture.repeat.setScalar(leather ? 1.4 : 3.2)
  return texture
}

// Refraction of the studio and angle-dependent thin-film highlights, drawn
// over the actual aperture. No extra full-screen transmission buffer.
export function coating(amount, tint) {
  return new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.FrontSide,
    uniforms: { amount: { value: amount }, tint: { value: new T.Color(tint) } },
    vertexShader: `
      varying vec3 point, n;
      varying vec2 local;
      void main() {
        vec4 p = modelViewMatrix * vec4(position, 1.);
        point = -p.xyz;
        local = normalize(position).xy;
        n = normalMatrix * normal;
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: `
      varying vec3 point, n;
      varying vec2 local;
      uniform float amount;
      uniform vec3 tint;
      float oval(vec2 p, vec2 r) { return exp(-dot(p/r,p/r)); }
      void main() {
        vec3 V=normalize(point), N=normalize(n);
        vec3 R=reflect(-V,N), T=refract(-V,N,1./1.54);
        vec2 q=mat2(.88,.475,-.475,.88)*R.xy;
        float fresnel=.042+.958*pow(1.-max(0.,dot(N,V)),4.);
        vec2 p=local+V.xy*.38;
        float r=length(p), angle=atan(p.y,p.x);
        float outer=pow(clamp(length(local),0.,1.),4.);
        float rim=exp(-abs(r-.86)*26.)*(.6+.4*sin(angle*3.));
        vec2 rot=mat2(.803,.596,-.596,.803)*p;
        float top=oval(rot-vec2(.07,.47),vec2(.46,.09));
        float sparkle=oval(rot-vec2(.1,.48),vec2(.17,.038));
        float aqua=oval(p-vec2(.4,.4),vec2(.34,.312));
        float indigo=oval(p-vec2(-.43,-.45),vec2(.27,.28));
        float amber=oval(rot-vec2(.24,-.55),vec2(.33,.065));
        float violet=oval(T.xy+vec2(.27,.12),vec2(.15,.075));
        float streak=oval(q-vec2(-.22,.53),vec2(.52,.071));
        vec3 color=tint*.063+vec3(.16,.49,.54)*top+vec3(.78,.94,1.)*sparkle
          +vec3(.015,.194,.131)*aqua+vec3(.081,.072,.37)*indigo
          +vec3(.49,.194,.105)*amber+vec3(.24,.11,.52)*violet
          +vec3(.086,.226,.456)*rim+vec3(.68,.79,.96)*streak;
        float alpha=.07+fresnel+outer*.31+.5*rim+.7*aqua+.68*indigo+.64*top+
                    .72*amber+.76*violet+.84*streak;
        gl_FragColor=vec4(color,clamp(amount*alpha,0.,.976));
        #include <colorspace_fragment>
      }`,
  })
}
