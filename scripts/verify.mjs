import { chromium } from 'playwright'
import { mkdirSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'

const out = '/tmp/osmo-pocket-4-verify'
const base = process.env.PREVIEW || 'http://127.0.0.1:4174'
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu'] })
const errors = [],
  results = []
const marks = [0, 0.167, 0.335, 0.504, 0.824, 1]
const ids = ['reveal', 'body-orbit', 'lens-macro', 'explode', 'imaging', 'finale']
const pause = (ms) => new Promise((r) => setTimeout(r, ms))
mkdirSync(out, { recursive: true })

async function open(width, height, port = base) {
  const page = await browser.newPage({
    viewport: { width, height },
    isMobile: width === 390,
    hasTouch: width === 390,
    deviceScaleFactor: width === 390 ? 3 : 1,
  })
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error' && port === base) errors.push(m.text())
  })
  await page.goto(port)
  await page.waitForSelector('[data-ready="webgl"]')
  await pause(1500)
  return page
}
async function go(page, p) {
  await page.evaluate((p) => scrollTo(0, p * (document.documentElement.scrollHeight - innerHeight)), p)
  await page.waitForFunction(
    (p) => {
      const bar = document.querySelector('.track i')
      return Math.abs(new DOMMatrix(getComputedStyle(bar).transform).a - (1 + 5 * p) / 6) < 0.002
    },
    p,
    { timeout: 2600 },
  )
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
}
async function current(page, k) {
  const status = await page.evaluate((k) => {
    const el = document.querySelectorAll('#captions section')[k],
      rect = el.getBoundingClientRect()
    return [
      Number(document.querySelector('#stage').dataset.chapter) - 1,
      Number(el.style.opacity),
      rect.left >= 0 && rect.right <= innerWidth + 1 && rect.bottom <= innerHeight,
    ]
  }, k)
  assert.deepEqual(status, [k, 1, true])
}
async function benchmark(page) {
  return page.evaluate(async () => {
    const gl = document.querySelector('canvas').getContext('webgl2')
    const gpu = gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)
    const range = document.documentElement.scrollHeight - innerHeight
    const times = []
    let first,
      updates = 0
    const observer = new MutationObserver(() => updates++)
    observer.observe(document.querySelector('.opening'), {
      attributes: true,
      attributeFilter: ['aria-hidden'],
    })
    await new Promise((resolve) => {
      function step(t) {
        if (first === undefined) first = t
        times.push(t)
        const p = Math.min(1, (t - first) / 8050)
        scrollTo(0, p * range)
        if (p < 1) requestAnimationFrame(step)
        else resolve()
      }
      requestAnimationFrame(step)
    })
    observer.disconnect()
    const dt = times
      .slice(1)
      .map((t, i) => t - times[i])
      .sort((a, b) => a - b)
    const secs = (times.at(-1) - times[0]) / 1000
    const num = (x) => +x.toFixed(1)
    return {
      gpu,
      seconds: num(secs),
      frames: dt.length,
      fps: num(dt.length / secs),
      sceneUpdatesPerSecond: num(updates / secs),
      p95ms: num(dt[Math.floor(0.95 * dt.length)]),
      over33ms: dt.filter((v) => v > 33.7).length,
    }
  })
}
// Compare decoded pixels, reporting quantization noise separately from
// changes that could indicate a directional animation mismatch.
async function compare(page, forward, reverse) {
  if (forward.equals(reverse)) return { max: 0, mean: 0 }
  return page.evaluate(
    async (urls) => {
      const [a, b] = await Promise.all(
        urls.map(async (url) => {
          const img = new Image()
          img.src = url
          await img.decode()
          const ctx = new OffscreenCanvas(img.width, img.height).getContext('2d')
          ctx.drawImage(img, 0, 0)
          return ctx.getImageData(0, 0, img.width, img.height).data
        }),
      )
      let max = 0,
        sum = 0
      for (let j = 0; j < a.length; j++) {
        const diff = Math.abs(a[j] - b[j])
        sum += diff
        if (diff > max) max = diff
      }
      return { max, mean: +(sum / a.length).toFixed(6) }
    },
    [forward, reverse].map((buf) => 'data:image/png;base64,' + buf.toString('base64')),
  )
}
async function check(page, w, h) {
  const directory = out + '/' + w
  mkdirSync(directory, { recursive: true })
  const bench = await benchmark(page)
  const record = { w, h, ...bench }
  console.log(record)
  const seen = []
  for (const k of marks.keys()) {
    await go(page, marks[k])
    await current(page, k)
    await pause(360)
    seen.push(await page.screenshot({ path: directory + '/0' + (k + 1) + '-' + ids[k] + '.png' }))
  }
  const reverse = []
  record.pixelDeltas = {}
  for (let k = 4; k >= 0; k--) {
    await go(page, marks[k])
    await current(page, k)
    await pause(360)
    const shot = await page.screenshot()
    const delta = await compare(page, seen[k], shot)
    record.pixelDeltas['chapter-' + (k + 1)] = delta
    if (delta.mean > 0.05 || delta.max > 16) {
      reverse.push(k + 1)
      writeFileSync(directory + '/reverse-' + (k + 1) + '.png', shot)
    }
  }
  record.reverseDifferences = reverse
  console.log('Reverse pixel comparison', reverse)
  // Sample between chapter stops to catch direction-sensitive keyframes.
  if (w === 1440 || w === 390) {
    const style = await page.addStyleTag({ content: '*,*::before,*::after {transition:none!important}' })
    const samples = [0.08, 0.115, 0.238, 0.402, 0.444, 0.478, 0.581, 0.606, 0.697, 0.738, 0.89]
    const forwards = new Map()
    for (const p of samples) {
      await go(page, p)
      forwards.set(p, await page.screenshot({ scale: 'css' }))
    }
    record.intermediateReverseDifferences = []
    for (const p of samples.reverse()) {
      await go(page, p)
      const snap = await page.screenshot({ scale: 'css' })
      const delta = await compare(page, forwards.get(p), snap)
      record.pixelDeltas[p] = delta
      if (delta.mean > 0.05 || delta.max > 16) {
        record.intermediateReverseDifferences.push(p)
        writeFileSync(directory + '/forward-' + p + '.png', forwards.get(p))
        writeFileSync(directory + '/reverse-' + p + '.png', snap)
      }
    }
    console.log('Intermediate reverse pixel comparison', record.intermediateReverseDifferences)
    await style.evaluate((s) => s.remove())
    await go(page, 0)
  }
  await page.locator('.tour').click()
  await pause(620)
  assert(await page.evaluate(() => scrollY > 15))
  await page.mouse.wheel(0, 150)
  await pause(230)
  assert.equal(await page.locator('.tour').getAttribute('aria-pressed'), 'false')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await pause(390)
  assert.equal(await page.locator('.tour').isVisible(), false)
  record.reduced = []
  for (const k of marks.keys()) {
    if (w === 390) await page.locator('.menu').click()
    await page.locator('nav button').nth(k).click()
    await pause(160)
    await current(page, k)
    record.reduced.push(k + 1)
    if (k === 3) await page.screenshot({ path: directory + '/reduced.png' })
  }
  await page.locator('#step').click()
  await pause(200)
  await current(page, 0)
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await pause(350)
  await page.keyboard.press('ArrowRight')
  await pause(1250)
  await current(page, 1)
  results.push(record)
  await page.close()
}
async function optics() {
  const page = await open(1280, 720)
  const spans = await page.evaluate(async () => {
    const { createProduct } = await import('/src/product.js')
    const product = createProduct(document.querySelector('#landscape img'))
    return product.layers.map((layer) => {
      layer.updateMatrixWorld(true)
      let start = Infinity,
        end = -Infinity
      layer.traverse((child) => {
        if (!child.geometry) return
        const geometry = child.isInstancedMesh ? child : child.geometry
        geometry.computeBoundingBox()
        const bounds = geometry.boundingBox.clone().applyMatrix4(child.matrixWorld)
        start = Math.min(start, bounds.min.z)
        end = Math.max(end, bounds.max.z)
      })
      return [layer.name, +start.toFixed(5), +end.toFixed(5)]
    })
  })
  console.log('axial bounds in model units', spans)
  for (let i = 1; i < spans.length; i++) assert(spans[i - 1][2] < spans[i][1])
  await page.close()
  return spans
}
async function editor() {
  const page = await open(1440, 900, 'http://127.0.0.1:4175/')
  await page.getByTitle('Objects', { exact: true }).click()
  for (const id of ids)
    await page
      .getByText('pocket4-' + id, { exact: true })
      .first()
      .waitFor({ state: 'visible' })
  await page.screenshot({ path: out + '/editor-ids.png' })
  await page.getByText('Studio light', { exact: true }).first().click()
  const duration = await page.locator('input[type=text]').nth(3).inputValue()
  console.log('Editor durations read back from source', duration)
  await page.keyboard.press('Meta+;')
  await pause(220)
  for (const k of marks.keys()) {
    await go(page, marks[k])
    await current(page, k)
  }
  await page.close()
  return duration
}
try {
  for (const [w, h] of [
    [1440, 900],
    [390, 844],
    [1920, 1080],
    [1280, 720],
  ]) {
    if (process.env.WIDTH && w !== Number(process.env.WIDTH)) continue
    const page = await open(w, h)
    if (process.argv.includes('--perf')) {
      const bench = await benchmark(page)
      console.log(w, bench)
      results.push({ w, h, ...bench })
      await page.close()
    } else await check(page, w, h)
  }
  if (process.argv.includes('--perf')) writeFileSync(out + '/perf.json', JSON.stringify(results, null, 2))
  else {
    const report = {
      browser: browser.version(),
      results,
      spans: await optics(),
      studioLight: await editor(),
      errors,
    }
    writeFileSync(out + '/checks.json', JSON.stringify(report, null, 2))
    console.log(JSON.stringify(report, null, 2))
    assert.deepEqual(errors, [])
  }
} finally {
  await browser.close()
}
