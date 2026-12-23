import { createTimeline, stagger, svg } from 'animejs'
import 'animejs/adapters/three'

// Each tween owns one independent channel. Seeking in reverse never depends
// on the previous frame, including across a chapter jump.
export function score(channels, screen) {
  const reveal = createTimeline({ id: 'pocket4-reveal', autoplay: false })
  reveal.add(
    channels,
    {
      id: 'Studio light',
      reveal: { from: 0, to: 1 },
      duration: 1320,
      ease: 'out(3)',
    },
    0,
  )
  reveal.add(
    '.opening > *',
    {
      id: 'Title',
      opacity: { from: 0, to: 1 },
      translateY: { from: 18, to: 0 },
      delay: stagger(95),
      duration: 720,
      ease: 'out(3)',
    },
    260,
  )
  reveal.init()

  const body = createTimeline({ id: 'pocket4-body-orbit', autoplay: false })
  body.add(
    channels,
    {
      id: 'Body orbit',
      orbit: { from: 0, to: 1 },
      duration: 2900,
      ease: 'linear',
    },
    0,
  )
  body.add(
    screen,
    {
      id: 'Rotate OLED',
      rotateZ: { from: 0, to: 90 },
      y: { from: -3.88, to: -4.66 },
      duration: 1200,
      ease: 'inOut(2)',
    },
    1210,
  )
  body.init()

  const macro = createTimeline({ id: 'pocket4-lens-macro', autoplay: false })
  macro.add(
    channels,
    {
      id: 'Dolly in',
      macro: { from: 0, to: 1 },
      duration: 2700,
      ease: 'linear',
    },
    0,
  )
  macro.init()

  const explode = createTimeline({ id: 'pocket4-explode', autoplay: false })
  explode.add(
    channels,
    {
      id: 'Move around lens',
      cutaway: { from: 0, to: 1 },
      duration: 4700,
      ease: 'linear',
    },
    0,
  )
  explode.add(
    channels,
    {
      id: 'Separate optics',
      spread: { from: 0, to: 1 },
      duration: 1450,
      ease: 'inOut(2)',
    },
    410,
  )
  explode.add(
    svg.createDrawable('#leaders path'),
    {
      id: 'Leader lines',
      draw: ['0 0', '0 1'],
      duration: 510,
      ease: 'out(2)',
      delay: stagger(60),
    },
    1510,
  )
  explode.add(
    channels,
    {
      id: 'Reassemble',
      close: { from: 0, to: 1 },
      duration: 1410,
      ease: 'inOut(2)',
    },
    3050,
  )
  explode.init()

  const imaging = createTimeline({ id: 'pocket4-imaging', autoplay: false })
  imaging.add(
    channels,
    {
      id: 'Through the glass',
      image: { from: 0, to: 1 },
      duration: 3350,
      ease: 'linear',
    },
    0,
  )
  imaging.init()

  const finale = createTimeline({ id: 'pocket4-finale', autoplay: false })
  finale.add(
    channels,
    {
      id: 'Return to studio',
      finale: { from: 0, to: 1 },
      duration: 2350,
      ease: 'out(2)',
    },
    0,
  )
  finale.init()
  return [reveal, body, macro, explode, imaging, finale]
}
