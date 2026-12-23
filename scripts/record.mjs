// Capture the actual composited browser, including the DOM, SVG and WebGL.
// The CDP timestamps set playback time. Held frames preserve the real pauses.
import { chromium } from 'playwright'
import { mkdirSync, writeFileSync } from 'node:fs'
import { spawn, execFileSync } from 'node:child_process'
import { once } from 'node:events'

const out = '/tmp/osmo-pocket-4-verify'
const name = process.argv[2] || 'scroll-showcase'
const viewport = { width: 1920, height: 1080 }
const frames = []
mkdirSync(out, { recursive: true })
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--enable-gpu', '--window-size=1920,1200'],
})
const page = await browser.newPage({ viewport })
const cdp = await page.context().newCDPSession(page)
// Chrome's native headless window includes a toolbar inset on macOS.
// Resolve its size from the compositor instead of cropping the footer.
const { windowId } = await cdp.send('Browser.getWindowForTarget')
const initialFrame = new Promise((resolve) => cdp.once('Page.screencastFrame', resolve))
await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 75 })
const { metadata, sessionId } = await initialFrame
await cdp.send('Page.screencastFrameAck', { sessionId })
await cdp.send('Page.stopScreencast')
await cdp.send('Browser.setWindowBounds', {
  windowId,
  bounds: {
    width: viewport.width * 2 - metadata.deviceWidth,
    height: viewport.height * 2 - metadata.deviceHeight,
  },
})
await page.waitForTimeout(200)
cdp.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
  cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {})
  if (metadata.deviceWidth === 1920 && metadata.deviceHeight === 1080)
    frames.push({ ts: metadata.timestamp, img: Buffer.from(data, 'base64') })
})
await cdp.send('Page.startScreencast', {
  format: 'jpeg',
  quality: 95,
  maxWidth: 1920,
  maxHeight: 1080,
  everyNthFrame: 1,
})
await page.goto('http://127.0.0.1:4174/')
await page.waitForSelector('[data-ready="webgl"]')
if (!frames.length) throw Error('Check Chrome capture dimensions')
const slates = Math.max(0, frames.length - 1)
await page.waitForTimeout(2080)
await page.locator('.tour').click()
await page.mouse.move(16, 850)
await page.waitForSelector('#stage[data-chapter="6"]', { timeout: 44000 })
await page.waitForFunction(() => document.querySelector('.tour').getAttribute('aria-pressed') === 'false')
await page.waitForFunction(() => scrollY + innerHeight >= document.documentElement.scrollHeight - 1)
await page.waitForTimeout(1100)
await cdp.send('Page.stopScreencast')
await browser.close()
frames.splice(0, slates)
const fps = 60
const start = frames[0].ts
const seconds = frames.at(-1).ts - start + 1.1
const report = { frames: frames.length, seconds, first: frames[0].img.length, last: frames.at(-1).img.length }
console.log(report)
writeFileSync(out + '/' + name + '-capture.json', JSON.stringify(report, null, 2))
const file = out + '/' + name + '.mp4'
const encoder = spawn(
  'ffmpeg',
  [
    '-loglevel',
    'error',
    '-y',
    '-f',
    'image2pipe',
    '-vcodec',
    'mjpeg',
    '-framerate',
    String(fps),
    '-i',
    'pipe:0',
    '-c:v',
    'libx264',
    '-preset',
    'veryfast',
    '-pix_fmt',
    'yuv420p',
    '-crf',
    '15',
    '-movflags',
    '+faststart',
    file,
  ],
  { stdio: ['pipe', 'ignore', 'inherit'] },
)
const completed = once(encoder, 'exit')
let n = 0
for (let tick = 0; tick < Math.round(seconds * fps); tick++) {
  while (n < frames.length - 1 && frames[n + 1].ts - start <= (tick + 0.5) / fps) n++
  if (!encoder.stdin.write(frames[n].img)) await once(encoder.stdin, 'drain')
}
encoder.stdin.end()
if ((await completed)[0] !== 0) throw Error('Encoding failed')
execFileSync('ffmpeg', [
  '-loglevel',
  'error',
  '-y',
  '-i',
  file,
  '-vf',
  'fps=' + 30 / seconds + ',scale=430:-2,tile=5x6',
  '-frames:v',
  '1',
  '-q:v',
  '3',
  out + '/' + name + '-review.jpg',
])
