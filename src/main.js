import { Group, MathUtils } from 'three'
import { onScroll } from 'animejs'
import { studio } from './studio.js'
import { createProduct } from './product.js'
import { direct } from './director.js'
import { score } from './score.js'

const $ = (selector) => document.querySelector(selector)
const stage = $('#stage')
const canvas = $('canvas')
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
const narrow = matchMedia('(max-aspect-ratio: 11/10), (max-width: 760px)')
const step = $('#step'),
  tour = $('.tour'),
  menu = $('.menu')
const nav = [...document.querySelectorAll('nav button')]
const state = { reveal: 0, orbit: 0, macro: 0, cutaway: 0, spread: 0, close: 0, image: 0, finale: 0 }
let set,
  model,
  width,
  height,
  scrollRange,
  scenes,
  active = -1
let playing = 0,
  queue = 0,
  previous = -1
const clamp = (v) => MathUtils.clamp(v, 0, 1)

function draw() {
  queue = 0
  direct(set, model, state, width, height, narrow.matches, reduced.matches)
}
function requestDraw() {
  // Anime.js is already in the frame loop. Coalesce all channel writes
  // before this frame paints, without queuing a second requestAnimationFrame.
  if (queue) return
  queue = 1
  queueMicrotask(draw)
}
function measure() {
  width = stage.clientWidth
  height = stage.clientHeight
  scrollRange = Math.max(1, document.documentElement.scrollHeight - innerHeight)
  if (set) {
    const pixelRatio = Math.min(
      devicePixelRatio,
      narrow.matches ? 2 : 1.65,
      Math.sqrt(2900000 / (width * height)),
    )
    set.renderer.setPixelRatio(pixelRatio)
    set.renderer.setSize(width, height, false)
  }
}
function timing() {
  let time = 0
  const marks = scenes.map((tl, j) => {
    if (j === 0) return 0
    const stop = time + tl.duration * [0, 0.92, 0.91, 0.52, 0.85, 1][j]
    time += tl.duration
    return stop
  })
  return marks.map((v) => v / time)
}
function select(j) {
  if (j === active) return
  active = j
  nav.forEach((button, k) => {
    if (j === k) button.setAttribute('aria-current', 'step')
    else button.removeAttribute('aria-current')
  })
  $('output').textContent = '0' + (j + 1)
  step.lastElementChild.textContent =
    j === 5 ? '回到开场' : j === 0 ? (width > 760 ? '向下滚动探索' : '向下探索') : '继续探索'
  $('.arrow').style.transform = j === 5 ? 'rotate(180deg)' : ''
  stage.dataset.chapter = j + 1
}
function seek(p, force = false) {
  if (!scenes || (!force && previous === p)) return
  previous = p
  const marks = timing()
  let j = 0
  while (j < 5 && p >= (marks[j] + marks[j + 1]) * 0.5) j++
  if (reduced.matches) p = marks[j]
  if ((p > 0 || reduced.matches) && scenes[0].progress !== 1) {
    scenes[0].pause()
    scenes[0].seek(scenes[0].duration)
  }
  let time = p * scenes.slice(1).reduce((t, tl) => t + tl.duration, 0)
  for (let k = 1; k < scenes.length; k++) {
    const tl = scenes[k]
    const local = clamp(time / tl.duration)
    if (tl.progress !== local || force) tl.seek(local * tl.duration)
    time -= tl.duration
  }
  select(j)
  $('.track i').style.transform = 'scaleX(' + (1 + 5 * p) / 6 + ')'
  requestDraw()
}
function stopTour() {
  cancelAnimationFrame(playing)
  playing = 0
  tour.setAttribute('aria-pressed', 'false')
  tour.querySelector('span').textContent = '自动播放'
}
function jump(j) {
  stopTour()
  closeMenu()
  scrollTo({ top: timing()[j] * scrollRange, behavior: reduced.matches ? 'instant' : 'smooth' })
}
function toggleTour() {
  if (playing) return stopTour()
  closeMenu()
  const from = previous >= 0.999 ? 0 : previous
  const start = performance.now()
  const length = scenes.slice(1).reduce((t, tl) => t + tl.duration, 0) * 1.92
  tour.setAttribute('aria-pressed', 'true')
  tour.querySelector('span').textContent = '暂停播放'
  function tick(now) {
    const p = clamp(from + (now - start) / length)
    scrollTo(0, p * scrollRange)
    if (p < 1) playing = requestAnimationFrame(tick)
    else stopTour()
  }
  playing = requestAnimationFrame(tick)
}
function closeMenu() {
  $('header').classList.remove('expanded')
  menu.setAttribute('aria-expanded', 'false')
}
function resize() {
  measure()
  seek(clamp(scrollY / scrollRange), true)
}
async function init() {
  const photo = $('#landscape img')
  await photo.decode()
  if (canvas.getContext('webgl2', { antialias: true, alpha: true, powerPreference: 'high-performance' })) {
    set = studio(canvas)
    model = createProduct(photo)
    set.scene.add(model.root)
    canvas.addEventListener('webglcontextrestored', resize)
  } else {
    $('#fallback').hidden = false
    model = { screen: new Group() }
  }
  measure()
  // Setters also repaint edits made with editor callbacks temporarily muted.
  const controls = new Proxy(state, {
    set(target, prop, value) {
      target[prop] = value
      if (typeof value === 'number') requestDraw()
      return true
    },
  })
  scenes = score(controls, model.screen)
  seek(clamp(scrollY / scrollRange), true)
  if (!reduced.matches && !scrollY) scenes[0].play()
  onScroll({
    target: '#story',
    enter: 'start start',
    leave: 'end end',
    sync: true,
    onUpdate: (observer) => seek(observer.progress),
  })
  // ScrollObserver skips a jump directly between the two outer boundaries.
  addEventListener(
    'scroll',
    () => {
      if (scrollY <= 0 || scrollY >= scrollRange) seek(clamp(scrollY / scrollRange))
    },
    { passive: true },
  )
  addEventListener('resize', resize)
  reduced.addEventListener('change', () => {
    stopTour()
    resize()
  })
  document
    .querySelectorAll('[data-go]')
    .forEach((el) => el.addEventListener('click', () => jump(+el.dataset.go)))
  menu.addEventListener('click', () =>
    menu.setAttribute('aria-expanded', String($('header').classList.toggle('expanded'))),
  )
  step.addEventListener('click', () => jump((active + 1) % 6))
  tour.addEventListener('click', toggleTour)
  for (const event of ['wheel', 'touchstart', 'keydown'])
    addEventListener(
      event,
      (e) => {
        if (playing && (event === 'wheel' || !e.target.closest?.('.tour'))) stopTour()
      },
      { passive: true },
    )
  addEventListener('keydown', (e) => {
    if (e.target.closest('input, [contenteditable]')) return
    if (e.key === 'Escape') closeMenu()
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft')
      jump(MathUtils.clamp(active + (e.key === 'ArrowRight' ? 1 : -1), 0, 5))
  })
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopTour()
  })
  stage.dataset.ready = set ? 'webgl' : 'static'
}
init().catch((error) => {
  console.error(error)
  $('#fallback').hidden = false
})
